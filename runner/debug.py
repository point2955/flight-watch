"""One-off diagnosis: why does a query return no rows?"""
import datetime as dt, time
from fli.search._tfs import apply_client_side_filters, build_tfs, fetch_payload, page_url
from fli.search.client import get_client
from fli.search.dates import _flights_in
from runner.scan import build

dep = (dt.date.today() + dt.timedelta(days=40)).isoformat()
cases = {
    "TAS open-jaw any": {"o": "TPE", "d": "TAS", "r": "KHH", "days": 10, "time": "any", "stops": 1},
    "TAS open-jaw anystops": {"o": "TPE", "d": "TAS", "r": "KHH", "days": 10, "time": "any", "stops": 2},
    "TAS return anystops": {"o": "TPE", "d": "TAS", "r": "TPE", "days": 10, "time": "any", "stops": 2},
    "TAS oneway anystops": {"o": "TPE", "d": "TAS", "days": 0, "time": "any", "stops": 2},
    "CMB open-jaw": {"o": "TPE", "d": "CMB", "r": "KHH", "days": 7, "time": "any", "stops": 1},
    "CMB return morning": {"o": "TPE", "d": "CMB", "r": "TPE", "days": 7, "time": "morning", "stops": 1},
}
for name, q in cases.items():
    for attempt in range(4):
        f, dates = build(q, dep)
        p = fetch_payload(get_client(), page_url(build_tfs(f, travel_dates=dates), "TWD", None, None))
        if p is not None:
            raw = _flights_in(p)
            flt = [x for x in apply_client_side_filters(raw, f) if x.price]
            hrs = sorted({x.legs[0].departure_datetime.hour for x in raw if x.legs})
            print(name, "raw", len(raw), "filtered", len(flt), "min", min((x.price for x in flt), default=None),
                  "stops", sorted({x.stops for x in raw}), "dep_hours", hrs, flush=True)
            break
        time.sleep(20)
    else:
        print(name, "FAILED to load", flush=True)
    time.sleep(1)
