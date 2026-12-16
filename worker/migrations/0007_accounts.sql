-- Personal accounts (Google sign-in). Each route belongs to one account; an account can be shared with others.
ALTER TABLE modules ADD COLUMN owner TEXT;
UPDATE modules SET owner = lower(json_extract(emails, '$.to[0]')) WHERE owner IS NULL;
UPDATE modules SET owner = 'point2955@gmail.com' WHERE owner IS NULL OR owner = '';
CREATE INDEX modules_owner ON modules (owner);
CREATE TABLE shares (
  owner TEXT NOT NULL,        -- account that shares its routes
  viewer TEXT NOT NULL,       -- Google address that may see and edit them
  created_at TEXT NOT NULL,
  PRIMARY KEY (owner, viewer)
);
CREATE INDEX shares_viewer ON shares (viewer);
