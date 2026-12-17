"""One-off: what does Google send back right now (shape only)."""
import json, time
from runner import scan as S
from fli.search._tfs import build_tfs, fetch_payload, page_url
from fli.search.client import get_client
from fli.search.dates import _flights_in
q = {"o": "TPE", "d": "CTS", "days": 7, "time": "any", "stops": 1, "cabin": "ECONOMY", "adults": 1}
for i in range(4):
    f, dates = S.build(q, "2027-03-25")
    url = page_url(build_tfs(f, travel_dates=dates), "TWD", None, None)
    p = fetch_payload(get_client(), url)
    s = json.dumps(p, ensure_ascii=False) if p is not None else ""
    try: n = len(_flights_in(p) or [])
    except Exception as e: n = f"err {e}"
    print("RES", i, len(s), n, s[:300].replace("\n", " "), flush=True)
    time.sleep(5)
