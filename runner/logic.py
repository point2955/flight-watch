"""Pure decision logic: which dates to scan, and when a price is worth an alert.

No network and no secrets here, so everything is unit-testable.
"""
from __future__ import annotations

import datetime as dt
from statistics import median

CFG = {
    "near_days": 45, "mid_days": 180, "window": 360,
    "mid_step": 3, "far_step": 4,
    "watch_cap": 25, "rotate_cap": 15, "dense_months": 2, "dense_cap": 30,
    "percentile": 20, "min_grid_for_pct": 10,
    "z": 2.0, "z_min_samples": 7, "z_window": 60, "sd_floor": 0.02, "min_drop": 0.05,
    "low_window": 30, "low_min_samples": 3,
    "renotify_drop": 0.03, "confirm_tol": 0.02, "suspicious_ratio": 0.5,
    "valid_ratio": 0.7,
}
ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]


def _rank(d: dt.date, weekdays: list[int]) -> int:
    """Calendar-anchored index of d among allowed weekdays (stable across runs)."""
    o = d.toordinal() - 1  # 0001-01-01 is a Monday, so o % 7 == d.weekday()
    return (o // 7) * len(weekdays) + weekdays.index(d.weekday())


def allowed_dates(today, weekdays=None, date_from=None, date_to=None, cfg=CFG):
    weekdays = sorted(weekdays or ALL_WEEKDAYS)
    lo = max(today + dt.timedelta(days=1), date_from or dt.date.min)
    hi = min(today + dt.timedelta(days=cfg["window"]), date_to or dt.date.max)
    out, d = [], lo
    while d <= hi:
        if d.weekday() in weekdays:
            out.append(d)
        d += dt.timedelta(days=1)
    return out


def grid_dates(today, allowed, weekdays=None, cfg=CFG):
    """Fixed skeleton: dense near, sparse far, anchored to the calendar."""
    weekdays = sorted(weekdays or ALL_WEEKDAYS)
    out = []
    for d in allowed:
        i = (d - today).days
        step = 1 if i <= cfg["near_days"] else cfg["mid_step"] if i <= cfg["mid_days"] else cfg["far_step"]
        if _rank(d, weekdays) % step == 0:
            out.append(d)
    return out


def percentile(values, q):
    v = sorted(values)
    if not v:
        return None
    k = (len(v) - 1) * q / 100
    f = int(k)
    c = min(f + 1, len(v) - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def grid_stats(grid, latest, cfg=CFG):
    """p-th percentile and median over skeleton dates only (unbiased baseline)."""
    prices = [latest[d] for d in grid if latest.get(d) is not None]
    if len(prices) < cfg["min_grid_for_pct"]:
        return None, None
    return percentile(prices, cfg["percentile"]), median(prices)


def plan_dates(today, mode, latest, last_seen, alerted=(), missing=(),
               weekdays=None, date_from=None, date_to=None, cfg=CFG):
    """Return {'grid': [...], 'watch': [...], 'rotate': [...]} for one query key.

    mode: 'full' (daily), 'near' (evening: near tier + watchlist) or 'watch' (watchlist only, between the two).
    latest: {date: price} newest known price; last_seen: {date: date of last observation}.
    """
    allowed = allowed_dates(today, weekdays, date_from, date_to, cfg)
    aset = set(allowed)
    full_grid = grid_dates(today, allowed, weekdays, cfg)
    grid = full_grid if mode == "full" else [] if mode == "watch" else [d for d in full_grid if (d - today).days <= cfg["near_days"]]
    chosen = set(grid)

    p20, _ = grid_stats(full_grid, latest, cfg)
    cand = [d for d in sorted(alerted) if d in aset]
    if p20 is not None:
        centres = sorted((d for d in allowed if latest.get(d) is not None and latest[d] <= p20),
                         key=lambda d: (latest[d], d))
        for c in centres:
            cand += [c, c - dt.timedelta(days=1), c + dt.timedelta(days=1)]
    watch = []
    for d in cand:
        if d in aset and d not in chosen:
            chosen.add(d)
            watch.append(d)
            if len(watch) >= cfg["watch_cap"]:
                break

    rotate = []
    if mode == "full":
        miss = set(missing)
        # the cheapest months get every date checked, least recently seen first
        by_month = {}
        for d, p in latest.items():
            if d in aset and p is not None:
                by_month[(d.year, d.month)] = min(p, by_month.get((d.year, d.month), p))
        cheap = set(sorted(by_month, key=lambda m: (by_month[m], m))[: cfg["dense_months"]])
        dense = sorted((d for d in allowed if d not in chosen and (d.year, d.month) in cheap),
                       key=lambda d: (last_seen.get(d, dt.date.min), d))[: cfg["dense_cap"]]
        chosen.update(dense)
        rest = [d for d in allowed if d not in chosen]
        rest.sort(key=lambda d: (d not in miss, last_seen.get(d, dt.date.min), d))
        rotate = rest[: cfg["rotate_cap"]] + dense
    return {"grid": grid, "watch": watch, "rotate": rotate}


def evaluate(price, st, p20, grid_median, last_alert=None, target=None, cap=None, cfg=CFG):
    """Decide whether a price triggers.

    st: history aggregates for this departure date, taken before this run:
        n60 / m60 / sd60 (one morning price per day, last 60 days), n30 / min30 (all observations, last 30 days).
    Returns (rules, status): status is None (alert candidate), or a reason it is held back.
    """
    st = st or {}
    if cap and price > cap:
        return [], "over_cap"
    # far below this route's usual level: a possible error fare. It is re-checked minutes later in the same run
    # (the confirm job) and mailed at once if it holds, since such fares rarely last until the next run.
    if grid_median and price < cfg["suspicious_ratio"] * grid_median:
        if last_alert and price > last_alert * (1 - cfg["renotify_drop"]):
            return [], "renotify"
        return ["E"], None
    rules = []
    if st.get("n60", 0) >= cfg["z_min_samples"]:
        m = st["m60"]
        sd = max(st.get("sd60") or 0, cfg["sd_floor"] * m)
        if price <= m - cfg["z"] * sd and price <= m * (1 - cfg["min_drop"]):
            rules.append("A")
    if p20 is not None and price <= p20 and st.get("n30", 0) >= cfg["low_min_samples"] and price < st["min30"]:
        rules.append("B")
    if target and price <= target:
        rules.append("C")
    if not rules:
        return [], None
    if last_alert and price > last_alert * (1 - cfg["renotify_drop"]):
        return [], "renotify"
    return rules, None


def hist_stats(n, m, ss):
    """Sample standard deviation from count, mean and sum of squares (as SQL returns them)."""
    if not n or n < 2:
        return 0.0
    return max(0.0, (ss - n * m * m) / (n - 1)) ** 0.5


def confirmed(first, second, cfg=CFG):
    return second is not None and second <= first * (1 + cfg["confirm_tol"])


def run_is_valid(grid, results, cfg=CFG):
    """results: {date: 'ok'|'none'|'fail'}. A run with too many failed skeleton dates is stored but not judged."""
    if not grid:
        return False
    done = sum(1 for d in grid if results.get(d) in ("ok", "none"))
    return done / len(grid) >= cfg["valid_ratio"]


def merge_adjacent(items):
    """Collapse consecutive departure dates with the same key and price into one item."""
    out = []
    for it in sorted(items, key=lambda x: (x["key"], x["price"], x["date"])):
        last = out[-1] if out else None
        if last and last["key"] == it["key"] and last["price"] == it["price"] \
                and (it["date"] - last["date_to"]).days == 1:
            last["date_to"] = it["date"]
            last["rules"] = sorted(set(last["rules"]) | set(it["rules"]))
        else:
            out.append({**it, "date_to": it["date"]})
    return out


def baseline_top(grid, latest, n=5):
    """Cheapest skeleton dates, for the one-off baseline report on a new module."""
    priced = [(latest[d], d) for d in grid if latest.get(d) is not None]
    return [(d, p) for p, d in sorted(priced)[:n]]
