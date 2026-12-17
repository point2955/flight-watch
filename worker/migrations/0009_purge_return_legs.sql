-- Return-leg details saved before V 2.3.5 could belong to a different return than the stored price
-- (first Google row instead of the matching one, and airline filters were not applied to returns).
-- Drop them; the next scans write return legs that match each price.
UPDATE latest SET info = json_remove(info, '$.r') WHERE info IS NOT NULL AND json_valid(info) AND json_extract(info, '$.r') IS NOT NULL;
