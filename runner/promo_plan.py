"""Plan the promotion check. Has the signing secret, so it uses the standard library only.

Usage: python -m runner.promo_plan promo_plan.json
For every current promotion, picks the trips to price: the airline's own fare on a few dates in the
promotion's travel window, plus one unfiltered search that carries Google's typical price range.
"""
import datetime as dt
import json
import re
import sys

from runner import api

AIRLINE = {"台灣虎航": "IT", "虎航": "IT", "長榮": "BR", "星宇": "JX", "中華航空": "CI", "華航": "CI", "國泰": "CX", "樂桃": "MM",
           "酷航": "TR", "捷星": "GK", "亞洲航空": "AK", "亞航": "AK", "越捷": "VJ", "濟州": "7C", "真航空": "LJ", "德威": "TW",
           "釜山航空": "BX", "日本航空": "JL", "全日空": "NH", "大韓": "KE", "韓亞": "OZ", "泰國航空": "TG", "新加坡航空": "SQ",
           "菲律賓航空": "PR", "宿霧太平洋": "5J", "立榮": "B7", "華信": "AE", "易斯達": "ZE", "泰越捷": "VZ", "香港快運": "UO", "樂桃": "MM"}
ORIGIN = [("台中", "RMQ"), ("高雄", "KHH"), ("松山", "TSA")]          # anything else departs Taoyuan
METRO = [{"NRT", "HND"}, {"KIX", "ITM", "UKB"}, {"ICN", "GMP"}, {"PVG", "SHA"}, {"PEK", "PKX"}, {"CTS", "OKD"}]
PER_PROMO = 4       # destinations priced per promotion (watched destinations first)
DATES = 6           # departure dates priced per destination
STAY = 5            # round trips are priced as five-day trips


def code_of(name):
    return next((c for k, c in AIRLINE.items() if k in (name or "")), None)


def same(a, b):
    return a == b or any(a in m and b in m for m in METRO)


def window(text, today):
    days = [dt.date(int(y), int(m), int(d)) for y, m, d in re.findall(r"(20\d\d)/(\d{1,2})/(\d{1,2})", text or "")]
    lo = today + dt.timedelta(days=10)
    if len(days) >= 2:
        lo, hi = max(lo, days[0]), days[-1]
    elif len(days) == 1:
        hi = days[0]
    else:
        hi = today + dt.timedelta(days=180)
    hi = min(hi, today + dt.timedelta(days=290))
    return (lo, hi) if hi > lo else (None, None)


def spread(lo, hi, n):
    span = (hi - lo).days
    return sorted({(lo + dt.timedelta(days=round(span * (i + 0.5) / n))).isoformat() for i in range(n)})


def main(out):
    today = (dt.datetime.utcnow() + dt.timedelta(hours=8)).date()
    promos = json.load(open("worker/public/promos.json", encoding="utf-8")).get("items", [])   # the checked-out copy
    watched = {k["spec"]["d"] for k in api.call("GET", "/runner/keys").get("keys", [])}
    checks, queries = [], []
    for i, p in enumerate(promos):
        al = code_of(p.get("airline"))
        if not al or (p.get("end") and p["end"] < today.isoformat()):
            continue
        lo, hi = window(p.get("travel", ""), today)
        if not lo:
            continue
        title = p.get("title", "")
        o = next((c for k, c in ORIGIN if k in title), "TPE")
        days = 0 if "單程" in title else STAY
        dests = sorted(p.get("dests") or [], key=lambda d: (not any(same(d, w) for w in watched)))[:PER_PROMO]
        dates = spread(lo, hi, DATES)
        for d in dests:
            base = {"o": o, "d": d, "days": days, "stops": 1}
            k = f"promo{i}-{d}"
            queries.append({**base, "key": k + "-al", "al": [al], "dates": dates})
            queries.append({**base, "key": k + "-all", "dates": [dates[len(dates) // 2]]})
            checks.append({"promo": i, "al": al, "o": o, "d": d, "days": days, "key": k, "watched": any(same(d, w) for w in watched)})
    try:                       # run token for the check job's page relay (see runner/relay.py)
        page = api.call("POST", "/runner/pagetoken", {})
    except Exception:          # noqa: BLE001
        page = None
    json.dump({"day": today.isoformat(), "promos": promos, "checks": checks, "queries": queries, "page": page}, open(out, "w"), ensure_ascii=False)
    print(f"promotions={len(promos)} checks={len(checks)} requests={sum(len(q['dates']) for q in queries)}")


if __name__ == "__main__":
    main(sys.argv[1])
