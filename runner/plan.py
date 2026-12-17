"""Job 'plan' (has the secret, no third-party code): decide which dates each route is scanned for.

Usage: python -m runner.plan <am|pm|auto|new|watch> plan.json
"""
import datetime as dt
import json
import math
import os
import sys
from urllib.parse import quote

from runner import api
from runner.logic import allowed_dates, plan_dates

PER_SHARD = 120
PER_SHARD_NEW = 30   # a new route is spread over several runners so its first prices arrive in minutes
MAX_SHARDS = 20
RETURN_DETAIL = 10   # cheapest dates per route that also get their return flight (one extra request each)
FULL_BUDGET = 8000   # requests; while every date of every route fits, the daily scan checks all 12 months


def slot_now(arg):
    if arg in ("am", "pm"):
        return arg
    return "am" if (dt.datetime.utcnow() + dt.timedelta(hours=8)).hour < 15 else "pm"


def load_state(key, day, slot):
    st = api.call("GET", f"/runner/state?key={quote(key, safe='')}&day={day}&slot={slot}")
    D = dt.date.fromisoformat
    return {
        "latest": {D(r["dep"]): r["price"] for r in st["latest"] if r["state"] == "ok" and r["price"] is not None},
        "last_seen": {D(r["dep"]): D(r["seen_day"]) for r in st["latest"]},
        "missing": {D(r["dep"]) for r in st["latest"] if r["state"] == "fail"},
        "susp": {D(r["dep"]) for r in st["latest"] if r["suspicious"]},
        "s60": {D(r["dep"]): r for r in st["s60"]},
        "s30": {D(r["dep"]): r for r in st["s30"]},
        "alerts": {(r["module_id"], D(r["dep"])): r["price"] for r in st["alerts"]},
    }


def main(argv):
    only_new = argv[1] == "new"      # first scan for newly added routes, between the two daily runs
    watch = argv[1] == "watch"       # extra looks at the cheapest dates only, between the two daily runs
    slot = slot_now(argv[1])
    info = api.call("GET", "/runner/keys")
    day = info["day"]
    today = dt.date.fromisoformat(day)
    queries, total = [], 0
    every = sorted(allowed_dates(today))
    all_dates = slot == "am" and not watch and not only_new and len(info["keys"]) * len(every) <= FULL_BUDGET
    for k in info["keys"]:
        st = load_state(k["key"], day, slot)
        if only_new and st["last_seen"]:
            continue
        p = plan_dates(today, "watch" if watch else "full" if slot == "am" or only_new else "near", st["latest"], st["last_seen"],
                       alerted={d for (_, d) in st["alerts"]}, missing=st["missing"])
        dates = [d.isoformat() for d in (every if all_dates else p["grid"] + p["watch"] + p["rotate"])]
        if not dates:
            continue
        cheap = [d.isoformat() for d, _ in sorted(st["latest"].items(), key=lambda x: (x[1], x[0]))[:RETURN_DETAIL]]
        ret = [d for d in cheap if d in set(dates)]
        queries.append({**k["spec"], "key": k["key"], "dates": dates, "ret": ret})
        sp = k["spec"]   # split = two one-ways; airline/duration filters need the return fetched to verify the price
        total += len(dates) * (2 if sp.get("split") or (int(sp.get("days") or 0) and (sp.get("al") or sp.get("ax") or sp.get("maxh"))) else 1)
    try:                       # run token for the scan jobs' page relay (see runner/relay.py)
        page = api.call("POST", "/runner/pagetoken", {})
    except Exception as e:     # noqa: BLE001 — without it the scan fetches Google directly
        print("page token unavailable:", e)
        page = None
    json.dump({"run": {"day": day, "slot": slot}, "queries": queries, "page": page}, open(argv[2], "w"))
    shards = min(MAX_SHARDS, max(1, math.ceil(total / (PER_SHARD_NEW if only_new else PER_SHARD))))
    work = 1 if queries else 0
    print(f"all_dates={all_dates} slot={slot} keys={len(queries)} requests={total} shards={shards}")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write(f"shards={json.dumps(list(range(shards)))}\ncount={shards}\nslot={slot}\nwork={work}\n")


if __name__ == "__main__":
    main(sys.argv)
