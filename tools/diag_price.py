"""One-off: save what Google returns for one search (public flight data only) to inspect its shape."""
import time
from runner import scan as S
from fli.search._tfs import build_tfs, page_url
from fli.search.client import get_client
q = {"o": "TPE", "d": "CTS", "days": 7, "time": "any", "stops": 1, "cabin": "ECONOMY", "adults": 1}
f, dates = S.build(q, "2027-03-25")
c = get_client()
for i, (hl, gl) in enumerate([(None, None), ("zh-TW", "TW")]):
    c._reset_cookies()
    r = c.get(page_url(build_tfs(f, travel_dates=dates), "TWD", hl, gl), impersonate="chrome", allow_redirects=True)
    open(f"page{i}.html", "w").write(r.text)
    print("RES", i, len(r.text), flush=True)
    time.sleep(3)
