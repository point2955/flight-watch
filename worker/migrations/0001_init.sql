CREATE TABLE modules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  emails TEXT NOT NULL,            -- JSON: {to:[],cc:[],bcc:[]}
  config TEXT NOT NULL,            -- JSON: search settings and rule thresholds
  mail TEXT NOT NULL,              -- JSON: mail layout settings
  is_public INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending / active / paused
  token_hash TEXT NOT NULL,
  baseline_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE email_confirms (
  email TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  confirmed_at TEXT,
  last_sent TEXT,
  bounces INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE queries (
  key TEXT PRIMARY KEY,
  spec TEXT NOT NULL,              -- JSON understood by runner/scan.py
  created_at TEXT NOT NULL
);
CREATE TABLE module_queries (
  module_id TEXT NOT NULL,
  key TEXT NOT NULL,
  PRIMARY KEY (module_id, key)
);
CREATE TABLE prices (              -- history: one row per key / departure / day / slot
  key TEXT NOT NULL,
  dep TEXT NOT NULL,
  obs_day TEXT NOT NULL,
  slot TEXT NOT NULL,              -- am / pm
  price INTEGER NOT NULL,
  PRIMARY KEY (key, dep, obs_day, slot)
) WITHOUT ROWID;
CREATE TABLE latest (              -- newest outcome per key / departure
  key TEXT NOT NULL,
  dep TEXT NOT NULL,
  state TEXT NOT NULL,             -- ok / none / fail
  price INTEGER,
  seen_day TEXT NOT NULL,
  suspicious INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, dep)
) WITHOUT ROWID;
CREATE TABLE alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id TEXT NOT NULL,
  key TEXT NOT NULL,
  dep TEXT NOT NULL,
  price INTEGER NOT NULL,
  rules TEXT NOT NULL,
  detail TEXT,
  sent_at TEXT NOT NULL
);
CREATE INDEX alerts_module ON alerts (module_id, key, dep);
CREATE TABLE runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  slot TEXT NOT NULL,
  stats TEXT
);
CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
