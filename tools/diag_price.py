"""One-off price check (prices and carriers only)."""
import json, traceback
from runner import scan as S
from fli.search._tfs import apply_client_side_filters, build_tfs, fetch_payload, page_url
from fli.search.client import get_client
from fli.search.dates import _flights_in

import time
for q, d in 3 * [({"o": "TPE", "d": "NRT", "days": 10, "time": "any", "stops": 0, "cabin": "ECONOMY", "adults": 1}, "2027-03-16"),
             ({"o": "TPE", "d": "CTS", "days": 7, "time": "any", "stops": 1, "cabin": "ECONOMY", "adults": 1}, "2027-03-25")]:
    f, dates = S.build(q, d)
    url = page_url(build_tfs(f, travel_dates=dates), "TWD", None, None)
    payload = fetch_payload(get_client(), url)
    raw = _flights_in(payload) if payload is not None else None
    fl = [x for x in apply_client_side_filters(raw or [], f) if x.price]
    time.sleep(2)
    print("ROW", q["d"], d, "payload", payload is not None, "plen", len(json.dumps(payload)) if payload is not None else 0, "raw", len(raw or []), "kept", len(fl), sorted(round(x.price) for x in fl)[:5])
    if fl:
        ob = min(fl, key=lambda x: x.price)
        print("OB", [l.airline.name + str(l.flight_number) for l in ob.legs])
        try:
            rets = S.returns_for(f, ob)
            print("RETS", len(rets), [(round(x.price), [l.airline.name + str(l.flight_number) for l in x.legs]) for x in sorted(rets, key=lambda x: x.price)[:6]])
        except Exception:
            traceback.print_exc()
