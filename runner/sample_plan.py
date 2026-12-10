"""Build a sample plan (no server needed) to exercise the scanner end to end."""
import datetime as dt
import json
import sys

from runner.logic import plan_dates

today = dt.date.today()
base = [
    {"key": "TPE-CMB-TPE|7|any|1", "o": "TPE", "d": "CMB", "r": "TPE", "days": 7, "time": "any", "stops": 1},
    {"key": "TPE-TAS-KHH|10|morning|1", "o": "TPE", "d": "TAS", "r": "KHH", "days": 10, "time": "morning", "stops": 1},
]
for q in base:
    p = plan_dates(today, sys.argv[2] if len(sys.argv) > 2 else "full", {}, {})
    q["dates"] = [d.isoformat() for d in p["grid"] + p["watch"] + p["rotate"]]
    q["currency"] = "TWD"
json.dump({"run": today.isoformat(), "queries": base}, open(sys.argv[1], "w"))
print({q["key"]: len(q["dates"]) for q in base})
