-- Phone notifications (web push): one row per browser / device that turned notifications on.
CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX push_subs_email ON push_subs (email);
