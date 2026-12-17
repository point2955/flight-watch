"""Price scanner. Runs WITHOUT any secrets: reads a plan file, writes a results file.

Usage: python -m runner.scan plan.json results.json [shard_index shard_count]
Outcome per date: ok (priced) / none (page loaded, no matching flight) / fail (never loaded).
"""
from __future__ import annotations

import datetime as dt
from copy import deepcopy
import json
import logging
import sys
import time

from fli.models import Airline, Airport, DateSearchFilters, FlightSearchFilters, FlightSegment, PassengerInfo
from fli.models.google_flights.base import MaxStops, SeatType, TimeRestrictions, TripType
from fli.search._tfs import apply_client_side_filters, build_tfs, fetch_payload, page_url
from fli.search import SearchFlights
from fli.search.client import get_client
from fli.search.dates import _flights_in

logging.getLogger("fli").setLevel(logging.ERROR)

GAP = 1.0            # seconds between requests (Google throttles bursts, ADR-069)
BREAK_AFTER = 5      # consecutive failures before pausing
PAUSES = [60, 120, 180, 240, 300, 300]  # escalating waits; after the last one this shard stops
RETRY_ROUNDS = 2
DEAD_ROUTE = 12   # empty pages in a row on a route with no price yet in this run: stop trying it
SALE_HORIZON = 300   # days ahead; a failure past this is "not on sale yet", not a network problem
STOPS = {0: MaxStops.NON_STOP, 1: MaxStops.ONE_STOP_OR_FEWER, 2: MaxStops.ANY}
WINDOWS = {"morning": (6, 12), "afternoon": (12, 18)}


def _airlines(codes):
    out = []
    for c in codes or []:
        m = Airline.__members__.get(c) or Airline.__members__.get("_" + c)   # codes starting with a digit are stored as _7C
        if m:
            out.append(m)
    return out or None


def filtered_client_side(q: dict) -> bool:
    """True when the price is narrowed after Google answers, so Google's own history no longer describes it."""
    return bool(q.get("al") or q.get("ax") or q.get("maxh") or q.get("time") in WINDOWS)


def build(q: dict, dep: str):
    """q: o (origin), d (destination), r (return-to airport), days (0 = one way), time, stops, cabin, adults, children, infants."""
    tr = None
    if q.get("time") in WINDOWS:
        lo, hi = WINDOWS[q["time"]]
        tr = TimeRestrictions(earliest_departure=lo, latest_departure=hi)
    segs = [FlightSegment(departure_airport=[[Airport[q["o"]], 0]], arrival_airport=[[Airport[q["d"]], 0]],
                          travel_date=dep, time_restrictions=tr)]
    dates = [dep]
    days = int(q.get("days") or 0)
    if days:
        ret = (dt.date.fromisoformat(dep) + dt.timedelta(days=days)).isoformat()
        segs.append(FlightSegment(departure_airport=[[Airport[q["d"]], 0]],
                                  arrival_airport=[[Airport[q.get("r") or q["o"]], 0]], travel_date=ret))
        dates.append(ret)
    f = DateSearchFilters(
        trip_type=TripType.ROUND_TRIP if days else TripType.ONE_WAY,
        passenger_info=PassengerInfo(adults=q.get("adults", 1), children=q.get("children", 0),
                                     infants_on_lap=q.get("infants", 0)),
        stops=STOPS[q.get("stops", 1)], seat_type=SeatType[q.get("cabin", "ECONOMY")],
        flight_segments=segs, from_date=dep, to_date=dep, duration=days or None,
        airlines=_airlines(q.get("al")), airlines_exclude=_airlines(q.get("ax")),
        max_duration=int(q["maxh"]) * 60 if q.get("maxh") else None)
    return f, dates


def flight_info(fl) -> dict:
    legs = fl.legs or []
    return {
        "airline": fl.primary_airline_name or (legs[0].airline.name if legs and legs[0].airline else ""),
        "flights": [f"{l.airline.name if l.airline else ''}{l.flight_number or ''}" for l in legs],
        "dep": legs[0].departure_datetime.isoformat() if legs else None,
        "arr": legs[-1].arrival_datetime.isoformat() if legs else None,
        "via": [l.arrival_airport.name for l in legs[:-1]],
        "stops": fl.stops, "duration": fl.duration,
    }


def insights(payload) -> dict | None:
    """Google's price insights for this exact trip: ~60 days of daily lowest prices and the typical range.

    The last history point is today's price, so it is left out of the baseline.
    """
    try:
        box = payload[5]
        hist = [x[1] for x in box[10][0] if x and x[1]][:-1]
        g = {"lo": box[4][1], "hi": box[5][1]}
        if len(hist) >= 2:
            m = sum(hist) / len(hist)
            last30 = hist[-30:]
            g.update(n=len(hist), m=round(m, 1), sd=round((sum((p - m) ** 2 for p in hist) / (len(hist) - 1)) ** 0.5, 1),
                     n30=len(last30), mn30=min(last30))
        return g
    except Exception:  # noqa: BLE001 — the block is optional and its shape is not documented
        return None


ERRORS: list[str] = []


def note_error(e: Exception):
    """Keep the first few unexpected fetch errors for the shard log (they are otherwise only counted as fails)."""
    if len(ERRORS) < 5:
        import traceback
        ERRORS.append("".join(traceback.format_exception_only(type(e), e)).strip()[:300])


def throttled(payload) -> bool:
    """Google's error envelope in ds:1 with code 8 (RESOURCE_EXHAUSTED): the request was refused for volume."""
    try:
        return isinstance(payload, list) and len(payload) > 1 and payload[0] and payload[0][2] == 0 \
            and isinstance(payload[1], list) and payload[1] and payload[1][0][0] in (8, 13)
    except (IndexError, TypeError, KeyError):
        return False


def returns_for(f, outbound):
    """Return options for one outbound, each priced as the full round trip; the caller's airline / duration filters
    are applied to the return leg itself (fli only filters the leg still being chosen)."""
    rf = FlightSearchFilters(trip_type=f.trip_type, passenger_info=f.passenger_info, stops=f.stops, seat_type=f.seat_type,
                             flight_segments=deepcopy(f.flight_segments), airlines=f.airlines, airlines_exclude=f.airlines_exclude,
                             max_duration=f.max_duration)
    rf.flight_segments[0].selected_flight = outbound
    rf.flight_segments[1].time_restrictions = None      # the departure window is for the outbound only
    err = None
    for attempt in range(2):           # one more try on an empty page, as for the outbound page
        if attempt:
            time.sleep(1.5)
        try:
            got = SearchFlights()._fetch_flights(rf, currency="TWD", language=None, country=None, capture_session=False) or []
        except Exception as e:     # noqa: BLE001
            err, got = e, []
        got = [x for x in got if x and x.legs and x.price]
        if got:
            return got
    if err:
        raise err
    return []


def priced_round_trip(f, flights, strict: bool, want_ret: bool = True):
    """(price, outbound, return) for the cheapest valid round trip.

    Google prices each outbound row as outbound + its cheapest return of ANY airline (separate tickets included).
    strict (airline / duration filters set): the return must pass the filters too, so returns are fetched for the
    cheapest outbounds until none could still beat the best valid total.
    Not strict: the row price stands; the return shown is the one whose total matches it.
    """
    order = sorted(flights, key=lambda x: x.price)
    if not strict:
        ob = order[0]
        if not want_ret:               # return details are fetched only for the dates the site shows them on
            return round(ob.price), ob, None
        try:
            rets = returns_for(f, ob)
        except Exception:   # noqa: BLE001 — the return leg is detail; the price is Google's own row price
            rets = []
        same = [x for x in rets if abs(round(x.price) - round(ob.price)) <= 2]
        return round(ob.price), ob, (min(same, key=lambda x: x.price) if same else None)
    best = None
    for ob in order[:4]:
        if best and ob.price >= best[0]:
            break                      # a row price is a floor for every return under that outbound
        rets = returns_for(f, ob)      # errors propagate: a filtered price we could not verify is not stored
        if rets:
            r = min(rets, key=lambda x: x.price)
            if not best or r.price < best[0]:
                best = (round(r.price), ob, r)
    return best


def fetch_one(q: dict, dep: str, detail: bool = False) -> dict:
    if q.get("split") and q.get("days"):
        ret = (dt.date.fromisoformat(dep) + dt.timedelta(days=int(q["days"]))).isoformat()
        out = fetch_one({**q, "split": 0, "days": 0}, dep, detail)
        if out["s"] != "ok":
            return out
        back = fetch_one({**q, "split": 0, "days": 0, "o": q["d"], "d": q.get("r") or q["o"], "time": "any"}, ret, False)
        if back["s"] != "ok":
            return {"s": back["s"]}
        out.pop("g", None)           # insights describe one ticket, not the sum of two
        return {**out, "p": out["p"] + back["p"]}
    try:
        f, dates = build(q, dep)
        url = page_url(build_tfs(f, travel_dates=dates), q.get("currency", "TWD"), None, None)
        # An empty board comes in two kinds. ds:1 = [[..], [[8, ...]]] is Google's RESOURCE_EXHAUSTED (code 8):
        # we are being throttled — never retry it here, the shard loop backs off. Any other page without rows
        # gets one more try (Google occasionally serves one); still empty = unknown, never "no flights".
        payload, raw = None, []
        for attempt in range(2):
            if attempt:
                time.sleep(1.5)
            payload = fetch_payload(get_client(), url)
            if payload is None:
                break
            if throttled(payload):
                return {"s": "fail", "t": 1}
            try:
                raw = _flights_in(payload) or []
            except Exception:      # noqa: BLE001
                raw = []
            if raw:
                break
        if payload is None:
            return {"s": "fail"}
        if not raw:
            return {"s": "fail", "e": 1}
        flights = [x for x in apply_client_side_filters(raw, f) if x.price]
    except KeyError as e:          # unknown airport code: a plan error, not a network one
        return {"s": "none", "err": f"bad code {e}"}
    except Exception as e:         # noqa: BLE001
        note_error(e)
        return {"s": "fail"}
    if not flights:
        return {"s": "none"}
    days = int(q.get("days") or 0)
    ret = None
    if days:
        strict = bool(q.get("al") or q.get("ax") or q.get("maxh"))
        try:
            got = priced_round_trip(f, flights, strict, dep in (q.get("ret") or ()) and not q.get("split"))
        except Exception:          # noqa: BLE001
            return {"s": "fail"}
        if not got:
            return {"s": "none"}
        price, best, ret = got
    else:
        best = min(flights, key=lambda x: x.price)
        price = round(best.price)
    out = {"s": "ok", "p": price}
    g = None if filtered_client_side(q) else insights(payload)
    if g:
        out["g"] = g
    try:                           # who flies it and when: shown next to the price, never used for rules
        legs = best.legs or []
        out["a"] = {"n": (best.primary_airline_name or (legs[0].airline.name if legs and legs[0].airline else ""))[:40],
                    "t": legs[0].departure_datetime.strftime("%H:%M") if legs else "", "s": int(best.stops or 0), "m": int(best.duration or 0)}
        def _leg(lg):              # outbound legs: times, airports, aircraft and cabin amenities as Google reports them
            am = lg.amenities
            code = getattr(lg.airline, "name", "") or ""
            return {"c": code.lstrip("_")[:3], "f": str(lg.flight_number or "")[:8],
                    "o": getattr(lg.departure_airport, "name", "")[:4], "d": getattr(lg.arrival_airport, "name", "")[:4],
                    "dt": lg.departure_datetime.strftime("%H:%M"), "at": lg.arrival_datetime.strftime("%H:%M"),
                    "on": lg.departure_datetime.date() != lg.arrival_datetime.date(), "m": int(lg.duration or 0),
                    "ac": (lg.aircraft or "")[:30], "lr": (lg.legroom or "")[:20],
                    "tv": getattr(am, "in_seat_video", None), "pw": getattr(am, "power", None), "usb": getattr(am, "usb_power", None), "wf": getattr(am, "wifi", None)}
        out["a"]["l"] = [_leg(lg) for lg in legs[:3]]
        if ret is not None:
            out["a"]["r"] = [_leg(lg) for lg in ret.legs[:3]]
    except Exception:              # noqa: BLE001
        pass
    if detail:
        out["f"] = flight_info(best)
        out["url"] = url
    return out


def beyond_sale(q: dict, dep: str) -> bool:
    """Airlines open sales roughly 330 days ahead; Google answers later dates with an error, every time."""
    last = dt.date.fromisoformat(dep) + dt.timedelta(days=int(q.get("days") or 0))
    return (last - dt.date.today()).days > SALE_HORIZON


def scan(queries: list[dict]) -> dict:
    results = {q["key"]: {} for q in queries}
    todo = [(q, d) for q in queries for d in q["dates"]]
    pauses = 0
    seen = {q["key"]: [0, 0] for q in queries}     # per route: [priced, empty pages] — a route Google never prices
    for rnd in range(RETRY_ROUNDS + 1):             # (e.g. no service) is not retried date after date
        failed, streak = [], 0
        for i, (q, d) in enumerate(todo):
            if pauses >= len(PAUSES):
                failed += todo[i:]
                break
            k = seen[q["key"]]
            if k[0] == 0 and k[1] >= DEAD_ROUTE:
                results[q["key"]][d] = {"s": "fail", "e": 1}
                continue
            r = fetch_one(q, d, q.get("detail", False))
            if r["s"] == "ok":
                k[0] += 1
            elif r.get("e"):
                k[1] += 1
            if r["s"] == "fail" and beyond_sale(q, d):
                r = {"s": "none", "far": 1}     # not on sale yet: no retry, and not a sign of throttling
            results[q["key"]][d] = r
            if r["s"] == "fail" and r.get("e"):   # empty page (not throttling): retried next round, short breather
                failed.append((q, d))
                time.sleep(2)
            elif r["s"] == "fail":
                failed.append((q, d))
                streak += 1
                if streak >= BREAK_AFTER:
                    streak = 0
                    print(f"pause {PAUSES[pauses]}s ({pauses + 1}/{len(PAUSES)})", flush=True)
                    time.sleep(PAUSES[pauses])
                    pauses += 1
            else:
                streak = 0
            time.sleep(GAP)
        for q, d in failed:
            results[q["key"]].setdefault(d, {"s": "fail"})
        print(f"round {rnd}: tried {len(todo)}, failed {len(failed)}", flush=True)
        todo = failed
        if not todo or pauses >= len(PAUSES):
            break
        time.sleep(20)
    return results


def main(argv):
    plan = json.load(open(argv[1]))
    queries = plan["queries"]
    if len(argv) > 4:
        i, n = int(argv[3]), int(argv[4])
        # spread individual dates, so one long route is shared by every shard
        out, k = [], 0
        for q in queries:
            mine = []
            for d in q["dates"]:
                if k % n == i:
                    mine.append(d)
                k += 1
            if mine:
                out.append({**q, "dates": mine})
        queries = out
    from runner import relay
    print("page relay:", "on" if relay.install(plan.get("page"), sys.modules[__name__]) else "off (direct)")
    t0 = time.time()
    results = scan(queries)
    json.dump({"run": plan.get("run"), "results": results}, open(argv[2], "w"))
    for key, r in results.items():
        c = {s: sum(1 for v in r.values() if v["s"] == s) for s in ("ok", "none", "fail")}
        prices = [v["p"] for v in r.values() if v["s"] == "ok"]
        print(f"{key}: {c} min={min(prices) if prices else None}")
    if relay.ACTIVE:
        print("paths:", relay.ACTIVE.stats, "relay errors:", relay.ACTIVE.errors[:3])
    for e in ERRORS:
        print("fetch error:", e)
    print(f"secs={round(time.time() - t0)}")


if __name__ == "__main__":
    main(sys.argv)
