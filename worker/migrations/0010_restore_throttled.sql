-- 2026-12-16 evening: Google answered most scan requests with empty pages, which were stored as "no flights"
-- (state 'none' / 'fail') and hid fares that are still on sale. Restore those dates to their last real price;
-- the next scans overwrite them. Also undo the two-one-way switch that the same empty run triggered.
UPDATE latest SET state = 'ok' WHERE state IN ('none', 'fail') AND price IS NOT NULL AND seen_day >= '2026-12-15';
UPDATE queries SET split = 0 WHERE key IN ('TSA-AKJ-TSA|8|any|1|ECONOMY|1.0.0|TWD', 'TSA-AKJ-TSA|9|any|1|ECONOMY|1.0.0|TWD');
