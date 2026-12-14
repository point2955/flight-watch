"""Job 'judge' (has the secret, no third-party code): store prices, apply rules, list dates to re-check.

Usage: python -m runner.judge plan.json results_dir out_dir
"""
import datetime as dt
import glob
import json
import os
import sys

from runner import api
from runner.logic import CFG, allowed_dates, evaluate, grid_dates, grid_stats, hist_stats, run_is_valid
from runner.plan import load_state

MAX_CONFIRM_PER_MODULE = 30
BASELINE_PER_KEY = 3


def gf_url(spec, dep):
    q = f"Flights from {spec['o']} to {spec['d']} on {dep}"
    if spec.get("days"):
        q += f" through {(dt.date.fromisoformat(dep) + dt.timedelta(days=spec['days'])).isoformat()}"
    return "https://www.google.com/travel/flights?q=" + q.replace(" ", "%20") + "&curr=TWD"


def judge_key(today, slot, q, res, subs, st):
    """Pure decision for one route. Returns (candidates, baselines, suspicious_deps, turn_split_on, counts)."""
    D = dt.date.fromisoformat
    planned = {D(d) for d in q["dates"]}
    states = {D(d): v["s"] for d, v in res.items()}
    counts = {s: sum(1 for v in states.values() if v == s) for s in ("ok", "none", "fail")}
    grid_full = grid_dates(today, allowed_dates(today))
    valid = run_is_valid([d for d in grid_full if d in planned] or sorted(planned), states)   # a watch-only run has no skeleton dates
    if valid and counts["ok"] == 0 and q.get("days") and not q.get("split"):
        return [], [], [], True, counts          # no round-trip fares exist: price as two one-ways from now on
    merged = dict(st["latest"])
    merged.update({D(d): v["p"] for d, v in res.items() if v["s"] == "ok"})
    cands, bases, susp = [], [], set()
    if not valid:
        return cands, bases, sorted(d.isoformat() for d in st["susp"] & set(merged)), False, counts
    for sub in subs:
        r = sub.get("rules") or {}
        cfg = {**CFG, "window": sub.get("window") or CFG["window"], "z": r.get("z", CFG["z"]),
               "percentile": r.get("pct", CFG["percentile"]), "renotify_drop": r.get("renotify", 3) / 100}
        allowed = set(allowed_dates(today, sub.get("weekdays") or None,
                                    D(sub["date_from"]) if sub.get("date_from") else None,
                                    D(sub["date_to"]) if sub.get("date_to") else None, cfg))
        grid = [d for d in grid_full if d in allowed]
        p20, med = grid_stats(grid, merged, cfg)
        gp = sorted(merged[d] for d in grid if d in merged)
        low, avg = (gp[0], sum(gp) / len(gp)) if gp else (None, None)
        extra = lambda price: {"year_low": low, "year_avg": avg, "pct": 100 * sum(1 for x in gp if x <= price) / len(gp) if gp else None}
        for dep, v in res.items():
            d = D(dep)
            if v["s"] != "ok" or d not in allowed:
                continue
            a, b = st["s60"].get(d), st["s30"].get(d)
            g = v.get("g") or {}
            if g.get("n", 0) >= cfg["z_min_samples"]:   # Google's own daily history for this exact trip: usable from day one
                hs = {"n60": g["n"], "m60": g["m"], "sd60": g["sd"], "n30": g["n30"], "min30": g["mn30"]}
            else:
                hs = {"n60": a["n"] if a else 0, "m60": a["m"] if a else None, "sd60": hist_stats(a["n"], a["m"], a["ss"]) if a else 0,
                      "n30": b["n"] if b else 0, "min30": b["mn"] if b else None}
            last = st["alerts"].get((sub["module"], d))
            rules, status = evaluate(v["p"], hs, p20, med, last, sub.get("target"), sub.get("cap"), cfg)
            if status == "suspicious":
                susp.add(dep)
                if d not in st["susp"]:
                    continue                      # must be seen on two consecutive runs
            elif status is not None or not rules:
                continue
            cands.append({"module": sub["module"], "key": q["key"], "dep": dep, "price": v["p"], "rules": rules,
                          "prev": last or hs["m60"], **extra(v["p"])})
        if not sub.get("baseline") and p20 is not None:
            for price, d in sorted((merged[d], d) for d in grid if d in merged)[:BASELINE_PER_KEY]:
                bases.append({"module": sub["module"], "key": q["key"], "dep": d.isoformat(), "price": price, "rules": [],
                              "url": gf_url(q, d.isoformat()), **extra(price)})
    return cands, bases, sorted(susp), False, counts


def main(argv):
    plan = json.load(open(argv[1]))
    day, slot = plan["run"]["day"], plan["run"]["slot"]
    today = dt.date.fromisoformat(day)
    results = {}
    for f in glob.glob(os.path.join(argv[2], "**", "*.json"), recursive=True):
        for key, r in json.load(open(f))["results"].items():
            results.setdefault(key, {}).update(r)
    subs = {k["key"]: k["subs"] for k in api.call("GET", "/runner/keys")["keys"]}
    cands, bases, stats = [], [], {"ok": 0, "none": 0, "fail": 0, "keys": 0, "split_on": 0}
    for q in plan["queries"]:
        res = results.get(q["key"]) or {d: {"s": "fail"} for d in q["dates"]}
        st = load_state(q["key"], day, slot)
        c, b, susp, split, counts = judge_key(today, slot, q, res, subs.get(q["key"], []), st)
        api.call("POST", "/runner/prices", {"day": day, "slot": slot, "key": q["key"], "results": {} if split else res, "susp": susp, "split": split})
        cands += c
        bases += b
        stats["keys"] += 1
        stats["split_on"] += int(split)
        for s in ("ok", "none", "fail"):
            stats[s] += counts[s]
        print(f"{q['key']}: {counts} candidates={len(c)}{' -> split mode' if split else ''}")
    by_mod = {}
    for c in sorted(cands, key=lambda x: x["price"]):
        by_mod.setdefault(c["module"], [])
        if len(by_mod[c["module"]]) < MAX_CONFIRM_PER_MODULE:
            by_mod[c["module"]].append(c)
    cands = [c for l in by_mod.values() for c in l]
    need = {}
    for c in cands:
        need.setdefault(c["key"], set()).add(c["dep"])
    specs = {q["key"]: q for q in plan["queries"]}
    confirm = [{**specs[k], "dates": sorted(v), "detail": True} for k, v in need.items()]
    os.makedirs(argv[3], exist_ok=True)
    json.dump({"run": plan["run"], "queries": confirm}, open(os.path.join(argv[3], "confirm_plan.json"), "w"))
    json.dump({"run": plan["run"], "candidates": cands, "baselines": bases, "stats": stats}, open(os.path.join(argv[3], "judge.json"), "w"))
    print(f"stats={stats} candidates={len(cands)} baseline_items={len(bases)}")


if __name__ == "__main__":
    main(sys.argv)
