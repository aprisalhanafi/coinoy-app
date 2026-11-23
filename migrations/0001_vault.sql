CREATE TABLE vault (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL CHECK (version >= 1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE devices (
  device_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('owner', 'partner')),
  pin_hash TEXT NOT NULL,
  label TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  session_hash TEXT,
  session_until INTEGER NOT NULL DEFAULT 0,
  next_insight_at INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX devices_session ON devices (session_hash) WHERE session_hash IS NOT NULL;

CREATE TABLE invitations (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('owner', 'partner')),
  expires_at INTEGER NOT NULL,
  used_by TEXT
);

CREATE TABLE ai_days (
  day TEXT PRIMARY KEY,
  used INTEGER NOT NULL
);
