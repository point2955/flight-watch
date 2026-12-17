"""One-off price check: what the scanner would store (prices and carriers only)."""
import json
from runner.scan import fetch_one
AL = ["BR", "CI", "CX", "JL", "JX", "KE", "NH", "OZ"]
Q = [({"o": "TPE", "d": "NRT", "days": 10, "time": "any", "stops": 0, "cabin": "ECONOMY", "adults": 1, "al": AL}, ["2027-03-16", "2027-03-14", "2026-12-28"]),
     ({"o": "TPE", "d": "NRT", "days": 10, "time": "any", "stops": 0, "cabin": "ECONOMY", "adults": 1}, ["2027-03-16", "2027-03-14"]),
     ({"o": "TPE", "d": "CTS", "days": 7, "time": "any", "stops": 1, "cabin": "ECONOMY", "adults": 1}, ["2027-03-25"])]
for q, ds in Q:
    for d in ds:
        r = fetch_one({**q, "ret": ds}, d)
        a = r.get("a") or {}
        print("RES", json.dumps({"al": bool(q.get("al")), "route": f'{q["o"]}-{q["d"]}', "dep": d, "s": r["s"], "p": r.get("p"),
                                 "out": [g["c"] + g["f"] for g in a.get("l", [])], "ret": [g["c"] + g["f"] for g in a.get("r", [])]}), flush=True)
