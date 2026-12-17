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
import re, json
for i in range(2):
    t = open(f"page{i}.html").read()
    for m in re.finditer(r"AF_initDataCallback\(\{key: '(ds:\d+)'.*?data:(.*?), sideChannel", t, re.S):
        d = m.group(2)
        print("DS", i, m.group(1), len(d), "CTS" in d, "Scoot" in d or "TR" in d[:0], d.count("CTS"), flush=True)
    for w in ["Scoot", "Tigerair", "EVA Air", "China Airlines", "STARLUX", "CTS", "9,3", "NT$", "TWD"]:
        print("CNT", i, w, t.count(w), [m.start() for m in re.finditer(re.escape(w), t)][:3], flush=True)
    j = t.find("Scoot")
    if j > 0:
        print("CTX", i, re.sub(r"\s+", " ", t[max(0, j - 300): j + 200]), flush=True)
