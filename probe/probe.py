"""Throttle probe: sweep N departure dates sequentially and report success rate over time."""
import sys, time, json, datetime as dt
from fli.models import DateSearchFilters, FlightSegment, Airport, PassengerInfo
from fli.models.google_flights.base import TripType, MaxStops, SeatType
from fli.search._tfs import build_tfs, page_url, fetch_payload
from fli.search.dates import _flights_in
from fli.search.client import get_client

N = int(sys.argv[1]) if len(sys.argv) > 1 else 300
GAP = float(sys.argv[2]) if len(sys.argv) > 2 else 0.5
start = dt.date.today() + dt.timedelta(days=14)
ok = fail = 0
t0 = time.time()
for i in range(N):
    d = start + dt.timedelta(days=i)
    r = d + dt.timedelta(days=7)
    f = DateSearchFilters(trip_type=TripType.ROUND_TRIP, passenger_info=PassengerInfo(adults=1),
        stops=MaxStops.ANY, seat_type=SeatType.ECONOMY,
        flight_segments=[FlightSegment(departure_airport=[[Airport.TPE, 0]], arrival_airport=[[Airport.CMB, 0]], travel_date=d.isoformat()),
                         FlightSegment(departure_airport=[[Airport.CMB, 0]], arrival_airport=[[Airport.TPE, 0]], travel_date=r.isoformat())],
        from_date=d.isoformat(), to_date=d.isoformat(), duration=7)
    try:
        p = fetch_payload(get_client(), page_url(build_tfs(f, travel_dates=[d.isoformat(), r.isoformat()]), 'TWD', None, None))
        fl = _flights_in(p) if p else []
    except Exception as e:
        fl = None
    if fl:
        ok += 1
        price = min(x.price for x in fl if x.price)
    else:
        fail += 1
        price = None
    if i % 10 == 0 or i == N - 1:
        print(json.dumps({"i": i, "t": round(time.time() - t0), "ok": ok, "fail": fail, "date": d.isoformat(), "price": price}), flush=True)
    time.sleep(GAP)
print(f"DONE ok={ok} fail={fail} secs={round(time.time()-t0)}")
