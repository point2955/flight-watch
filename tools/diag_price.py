"""One-off: probe how Google answers right now (shape only)."""
import re, time
from runner import scan as S
from fli.search._tfs import build_tfs, page_url
from fli.search._tfs import fetch_payload
from fli.search.client import get_client
from fli.search.dates import _flights_in
q = {"o": "TPE", "d": "CTS", "days": 7, "time": "any", "stops": 1, "cabin": "ECONOMY", "adults": 1}
f, dates = S.build(q, "2027-03-25")
tfs = build_tfs(f, travel_dates=dates)
c = get_client()
for name, url in [("US-en", page_url(tfs, "TWD", None, None)), ("TW-zh", page_url(tfs, "TWD", "zh-TW", "TW")),
                  ("JP-ja", page_url(tfs, "TWD", "ja", "JP")), ("US-en-noCurr", page_url(tfs, None, None, None))]:
    for reset in (False, True):
        if reset:
            c._reset_cookies()
        r = c.get(url, impersonate="chrome", allow_redirects=True)
        t = r.text
        p = fetch_payload(c, url)
        try: n = len(_flights_in(p) or [])
        except Exception as e: n = "err"
        title = re.search(r"<title>(.*?)</title>", t)
        print("RES", name, "reset" if reset else "keep", r.status_code, len(t), (title.group(1)[:40] if title else "-"), "rows", n, "final", str(getattr(r, "url", ""))[:60], flush=True)
        time.sleep(3)
