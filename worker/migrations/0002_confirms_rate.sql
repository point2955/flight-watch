DROP TABLE email_confirms;
CREATE TABLE confirms (            -- one confirmation per module + address
  token_hash TEXT PRIMARY KEY,
  module_id TEXT NOT NULL,
  email TEXT NOT NULL,
  confirmed_at TEXT,
  sent_at TEXT
);
CREATE INDEX confirms_module ON confirms (module_id);
CREATE TABLE rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL);
ALTER TABLE queries ADD COLUMN split INTEGER NOT NULL DEFAULT 0;
