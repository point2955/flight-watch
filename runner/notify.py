"""Job 'notify' (has the secret, no third-party code): final confirmation check, then ask the Worker to send mail.

Usage: python -m runner.notify judge.json confirm_results.json
"""
import datetime as dt
import json
import os
import sys

from runner import api
from runner.logic import confirmed, merge_adjacent


def final_items(cands, conf):
    """Keep candidates whose re-check price holds; merge neighbouring dates. Pure."""
    kept = []
    for c in cands:
        r = (conf.get(c["key"]) or {}).get(c["dep"]) or {}
        if r.get("s") == "ok" and confirmed(c["price"], r.get("p")):
            kept.append({**c, "price": r["p"], "detail": r.get("f"), "url": r.get("url"), "date": dt.date.fromisoformat(c["dep"])})
    out = {}
    for mod in {c["module"] for c in kept}:
        items = []
        for m in merge_adjacent([c for c in kept if c["module"] == mod]):
            n = (m["date_to"] - m["date"]).days
            items.append({k: v for k, v in m.items() if k not in ("date", "date_to", "module")} | {
                "dep": m["date"].isoformat(), "dep_to": m["date_to"].isoformat(),
                "deps": [(m["date"] + dt.timedelta(days=i)).isoformat() for i in range(n + 1)]})
        out[mod] = items
    return out


def main(argv):
    j = json.load(open(argv[1]))
    conf = json.load(open(argv[2]))["results"] if len(argv) > 2 and os.path.exists(argv[2]) else {}
    day, slot = j["run"]["day"], j["run"]["slot"]
    sent = failed = 0
    for mod, items in final_items(j["candidates"], conf).items():
        try:
            r = api.call("POST", "/runner/notify", {"day": day, "module": mod, "type": "alert", "items": items}, tries=1)
            sent += bool(r.get("sent"))
        except Exception as e:  # noqa: BLE001
            failed += 1
            print("notify failed:", e)
    bases = {}
    for b in j["baselines"]:
        bases.setdefault(b["module"], []).append(b)
    for mod, items in bases.items():
        try:
            r = api.call("POST", "/runner/notify", {"day": day, "module": mod, "type": "baseline", "items": items}, tries=1)
            sent += bool(r.get("sent"))
        except Exception as e:  # noqa: BLE001
            failed += 1
            print("baseline failed:", e)
    st = j["stats"]
    total = st["ok"] + st["none"] + st["fail"]
    stats = {**st, "candidates": len(j["candidates"]), "mails_sent": sent, "mails_failed": failed}
    api.call("POST", "/runner/run", {"day": day, "slot": slot, "stats": stats, "alert_admin": bool(total and st["fail"] / total > 0.5) or failed > 0})
    print(stats)


if __name__ == "__main__":
    main(sys.argv)
