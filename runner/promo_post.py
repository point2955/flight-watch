"""Judge the promotion check and send the verified ones to the site. Has the secret: standard library only.

Usage: python -m runner.promo_post promo_plan.json promo_results.json
A promotion counts as genuinely cheap only when the airline's own fare, found today, is below the low end of
Google's typical price range for the same trip. Promotions that cannot be priced are left out, never guessed.
"""
import json
import sys

from runner import api


def main(plan_path, res_path):
    plan, res = json.load(open(plan_path)), json.load(open(res_path))["results"]
    best = {}
    for c in plan["checks"]:
        own = [(v["p"], d) for d, v in res.get(c["key"] + "-al", {}).items() if v.get("s") == "ok"]
        g = next((v.get("g") for v in res.get(c["key"] + "-all", {}).values() if v.get("g")), None)
        if not own or not g or not g.get("lo"):
            continue
        p, dep = min(own)
        if p >= g["lo"]:
            continue
        row = {**{k: c[k] for k in ("al", "o", "d", "days", "watched")}, "p": p, "dep": dep, "lo": g["lo"], "hi": g.get("hi"), "off": round((g["lo"] - p) / g["lo"] * 100)}
        cur = best.get(c["promo"])
        if not cur or (row["watched"], row["off"]) > (cur["watched"], cur["off"]):
            best[c["promo"]] = row
    items = []
    for i, row in best.items():
        p = plan["promos"][i]
        items.append({k: p.get(k) for k in ("airline", "title", "sale", "travel", "end", "url")} | {"check": row})
    items.sort(key=lambda x: (not x["check"]["watched"], -x["check"]["off"]))
    api.call("POST", "/runner/promos", {"day": plan["day"], "items": items})
    print(f"checked={len(plan['checks'])} verified={len(items)}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
