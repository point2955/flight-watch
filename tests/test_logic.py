import datetime as dt
from runner import logic as L

T = dt.date(2026, 12, 10)
D = lambda n: T + dt.timedelta(days=n)


def test_grid_density_and_anchor():
    a = L.allowed_dates(T)
    g = L.grid_dates(T, a)
    assert len(a) == 360
    assert sum((d - T).days <= 45 for d in g) == 45
    assert 130 <= len(g) <= 140
    # anchored: a far date in today's grid is still in tomorrow's grid
    g2 = set(L.grid_dates(D(1), L.allowed_dates(D(1))))
    assert all(d in g2 for d in g if 46 < (d - T).days <= 180)


def test_weekday_filter_keeps_even_sampling():
    a = L.allowed_dates(T, weekdays=[4])
    g = L.grid_dates(T, a, weekdays=[4])
    assert all(d.weekday() == 4 for d in g)
    mid = [d for d in g if 45 < (d - T).days <= 180]
    assert all((y - x).days == 21 for x, y in zip(mid, mid[1:]))


def test_plan_watch_and_rotate():
    a = L.allowed_dates(T)
    g = L.grid_dates(T, a)
    latest = {d: 20000 + i * 10 for i, d in enumerate(reversed(g))}
    cheap = [d for d in g if (d - T).days > 100][0]
    latest[cheap] = 15000
    p = L.plan_dates(T, "full", latest, {}, alerted=[D(200)], missing=[D(77)])
    assert not set(p["grid"]) & set(p["watch"]) and not set(p["watch"]) & set(p["rotate"])
    assert len(p["watch"]) <= 25 and 15 <= len(p["rotate"]) <= 45
    assert cheap + dt.timedelta(days=1) in p["watch"]
    assert D(200) in p["watch"] or D(200) in p["grid"]
    assert D(77) in p["grid"] or p["rotate"][0] == D(77)
    e = L.plan_dates(T, "near", latest, {})
    assert e["rotate"] == [] and all((d - T).days <= 45 for d in e["grid"])


def test_rules():
    st = {"n60": 9, "m60": 20100, "sd60": 87, "n30": 9, "min30": 20000}
    assert L.evaluate(18000, st, 19000, 20000) == (["A", "B"], None)
    assert L.evaluate(19950, st, 19000, 20000) == ([], None)            # tiny dip: sd floor + min drop
    assert L.evaluate(18000, {"n60": 2, "m60": 20000, "sd60": 0, "n30": 2, "min30": 20000}, 19000, 20000) == ([], None)  # cold start
    assert L.evaluate(18000, None, 19000, 20000) == ([], None)
    assert L.evaluate(18000, st, 19000, 20000, last_alert=18200) == ([], "renotify")
    assert L.evaluate(17000, st, 19000, 20000, last_alert=18200)[1] is None
    assert L.evaluate(9000, st, 19000, 20000) == (["E"], None)
    assert L.evaluate(21000, None, None, None, target=22000) == (["C"], None)
    assert L.evaluate(21000, None, None, None, target=22000, cap=20000) == ([], "over_cap")
    assert abs(L.hist_stats(3, 2.0, 14.0) - 1.0) < 1e-9                  # values 1, 2, 3


def test_confirm_valid_merge():
    assert L.confirmed(10000, 10150) and not L.confirmed(10000, 10300) and not L.confirmed(10000, None)
    g = [D(i) for i in range(1, 11)]
    assert L.run_is_valid(g, {d: "ok" for d in g[:7]}) and not L.run_is_valid(g, {d: "ok" for d in g[:6]})
    items = [{"key": "k", "date": D(i), "price": 100, "rules": ["B"]} for i in (1, 2, 3, 7)]
    m = L.merge_adjacent(items)
    assert [(x["date"], x["date_to"]) for x in m] == [(D(1), D(3)), (D(7), D(7))]


def test_judge_and_notify_pipeline():
    from runner.judge import judge_key
    from runner.notify import final_items
    a = L.allowed_dates(T)
    g = L.grid_dates(T, a)
    q = {"key": "TPE-CMB-TPE|7", "o": "TPE", "d": "CMB", "r": "TPE", "days": 7, "dates": [d.isoformat() for d in g]}
    res = {d.isoformat(): {"s": "ok", "p": 20000 + i * 10} for i, d in enumerate(g)}
    d1, d2 = g[60], g[61]
    res[d1.isoformat()]["p"] = res[d2.isoformat()]["p"] = 15000
    hist = {d: {"n": 9, "m": 20500.0, "ss": 9 * 20500.0 ** 2 + 8 * 100 ** 2} for d in g}
    st = {"latest": {}, "susp": set(), "alerts": {}, "s60": hist, "s30": {d: {"n": 9, "mn": 20000} for d in g}}
    sub = {"module": "m1", "baseline": 0, "rules": {"z": 2, "pct": 20, "renotify": 3}}
    c, b, susp, split, counts = judge_key(T, "am", q, res, [sub], st)
    assert not split and counts["ok"] == len(g) and len(b) == 3
    assert {x["dep"] for x in c} == {d1.isoformat(), d2.isoformat()} and c[0]["rules"] == ["A", "B"]
    # already alerted at a similar price -> silent
    st2 = {**st, "alerts": {("m1", d1): 15100, ("m1", d2): 15100}}
    assert judge_key(T, "am", q, res, [sub], st2)[0] == []
    # too many failures -> stored but not judged
    bad = {k: ({"s": "fail"} if i % 2 else v) for i, (k, v) in enumerate(res.items())}
    assert judge_key(T, "am", q, bad, [sub], st)[0] == []
    # nothing priced at all on a round trip -> switch to two one-way tickets
    none = {k: {"s": "none"} for k in res}
    assert judge_key(T, "am", q, none, [sub], st)[3] is True
    conf = {q["key"]: {d1.isoformat(): {"s": "ok", "p": 15100, "f": {"airline": "X"}}, d2.isoformat(): {"s": "ok", "p": 15100}}}
    items = final_items(c, conf)["m1"]
    if (d2 - d1).days == 1:
        assert len(items) == 1 and items[0]["deps"] == [d1.isoformat(), d2.isoformat()] and items[0]["price"] == 15100
    assert final_items(c, {q["key"]: {d1.isoformat(): {"s": "ok", "p": 17000}}}) == {}


def test_watch_mode_and_dense_months():
    today = dt.date(2026, 12, 14)
    latest = {today + dt.timedelta(days=i): 20000 for i in range(1, 300, 3)}
    for i in range(100, 130):
        latest[today + dt.timedelta(days=i)] = 9000
    w = L.plan_dates(today, "watch", latest, {})
    assert w["grid"] == [] and w["rotate"] == [] and 0 < len(w["watch"]) <= L.CFG["watch_cap"]
    f = L.plan_dates(today, "full", latest, {})
    cheap_months = {(d.year, d.month) for d, p in latest.items() if p == 9000}
    assert sum(1 for d in f["rotate"] if (d.year, d.month) in cheap_months) >= 10
    assert len(set(f["grid"] + f["watch"] + f["rotate"])) == len(f["grid"] + f["watch"] + f["rotate"])


def test_error_fare():
    # half the usual level: flagged at once, even without price history
    assert L.evaluate(9000, {}, 19000, 20000) == (["E"], None)
    # already mailed at about this price: not again
    assert L.evaluate(9000, {}, 19000, 20000, last_alert=9100) == ([], "renotify")
    # 60 % of the usual level is a normal low, not an error fare
    assert "E" not in L.evaluate(12000, {}, 19000, 20000)[0]
