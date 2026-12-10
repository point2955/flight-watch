ALTER TABLE latest ADD COLUMN typ_lo INTEGER;
ALTER TABLE latest ADD COLUMN typ_hi INTEGER;
CREATE TABLE tokens (              -- extra management tokens (other devices of the same owner)
  token_hash TEXT PRIMARY KEY,
  module_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX tokens_module ON tokens (module_id);
CREATE TABLE claims (              -- one-time "find my monitors" links sent by e-mail
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires TEXT NOT NULL
);
