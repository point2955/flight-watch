"""Judge the promotion check and send the verified ones to the site. Has the secret: standard library only.

Usage: python -m runner.promo_post promo_plan.json promo_results.json
Every current promotion is sent with a verdict: cheap (the airline's own fare, found today, is below the low end of
Google's typical price range for the same trip), dear (priced, but not below that range) or unknown (could not be priced; never guessed).
"""
import json
import sys

from runner import api


def main(plan_path, res_path):
    plan, res = json.load(open(plan_path)), json.load(open(res_path))["results"]
    rows = {}       # per promotion: every trip that could be priced
    best = {}       # per promotion: the most telling priced trip (cheap ones first, then the closest to cheap)
    for c in plan["checks"]:
        own = [(v["p"], d) for d, v in res.get(c["key"] + "-al", {}).items() if v.get("s") == "ok"]
        g = next((v.get("g") for v in res.get(c["key"] + "-all", {}).values() if v.get("g")), None)
        if not own or not g or not g.get("lo"):
            continue
        p, dep = min(own)
        row = {**{k: c[k] for k in ("al", "o", "d", "days", "watched")}, "p": p, "dep": dep, "lo": g["lo"], "hi": g.get("hi"),
               "off": round((g["lo"] - p) / g["lo"] * 100), "cheap": p < g["lo"]}
        rank = (row["cheap"], row["watched"], row["off"])
        cur = best.get(c["promo"])
        if not cur or rank > (cur["cheap"], cur["watched"], cur["off"]):
            best[c["promo"]] = row
        rows.setdefault(c["promo"], []).append({k: row[k] for k in ("o", "d", "days", "p", "dep", "lo", "hi", "off", "cheap")})
    items = []
    for i, p in enumerate(plan["promos"]):
        if p.get("end") and p["end"] < plan["day"]:
            continue
        row = best.get(i)
        status = "cheap" if row and row["cheap"] else "dear" if row else "unknown"
        items.append({k: p.get(k) for k in ("airline", "title", "sale", "travel", "end", "url", "src")} | {"status": status, "check": row,
                     "checks": sorted(rows.get(i, []), key=lambda r: -r["off"]), "tried": [c["d"] for c in plan["checks"] if c["promo"] == i]})
    items.sort(key=lambda x: ({"cheap": 0, "dear": 1, "unknown": 2}[x["status"]], -(x["check"] or {}).get("off", -999), x.get("end") or "9"))
    api.call("POST", "/runner/promos", {"day": plan["day"], "items": items})
    print(f"checked={len(plan['checks'])} promotions={len(items)} cheap={sum(x['status'] == 'cheap' for x in items)}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
