import datetime as dt
from runner import logic as L

T = dt.date(2026, 12, 10)
D = lambda n: T + dt.timedelta(days=n)


def test_grid_density_and_anchor():
    a = L.allowed_dates(T)
    g = L.grid_dates(T, a)
    assert len(a) == 300
    assert sum((d - T).days <= 45 for d in g) == 45
    assert 100 <= len(g) <= 115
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
    assert len(p["watch"]) <= 25 and len(p["rotate"]) == 15
    assert cheap + dt.timedelta(days=1) in p["watch"]
    assert D(200) in p["watch"] or D(200) in p["grid"]
    assert D(77) in p["grid"] or p["rotate"][0] == D(77)
    e = L.plan_dates(T, "near", latest, {})
    assert e["rotate"] == [] and all((d - T).days <= 45 for d in e["grid"])


def test_rules():
    hist = [(i, 20000 + (i % 3) * 100) for i in range(1, 10)]
    assert L.evaluate(18000, hist, 19000, 20000) == (["A", "B"], None)
    assert L.evaluate(19950, hist, 19000, 20000) == ([], None)          # tiny dip: sd floor + min drop
    assert L.evaluate(18000, hist[:2], 19000, 20000) == ([], None)      # cold start: no flood
    assert L.evaluate(18000, hist, 19000, 20000, last_alert=18200) == ([], "renotify")
    assert L.evaluate(17000, hist, 19000, 20000, last_alert=18200)[1] is None
    assert L.evaluate(9000, hist, 19000, 20000) == (["A", "B"], "suspicious")
    assert L.evaluate(21000, [], None, None, target=22000) == (["C"], None)
    assert L.evaluate(21000, [], None, None, target=22000, cap=20000) == ([], "over_cap")


def test_confirm_valid_merge():
    assert L.confirmed(10000, 10150) and not L.confirmed(10000, 10300) and not L.confirmed(10000, None)
    g = [D(i) for i in range(1, 11)]
    assert L.run_is_valid(g, {d: "ok" for d in g[:7]}) and not L.run_is_valid(g, {d: "ok" for d in g[:6]})
    items = [{"key": "k", "date": D(i), "price": 100, "rules": ["B"]} for i in (1, 2, 3, 7)]
    m = L.merge_adjacent(items)
    assert [(x["date"], x["date_to"]) for x in m] == [(D(1), D(3)), (D(7), D(7))]
