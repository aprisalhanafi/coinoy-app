CREATE TABLE spaces (
  id TEXT PRIMARY KEY,
  code_hash TEXT UNIQUE,
  created_at INTEGER NOT NULL
);

INSERT INTO spaces (id, code_hash, created_at) VALUES ('legacy', NULL, 0);

CREATE TABLE space_devices (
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
  next_insight_at INTEGER NOT NULL DEFAULT 0,
  space_id TEXT NOT NULL REFERENCES spaces(id)
);

CREATE INDEX space_devices_by_room ON space_devices (space_id, expires_at);

CREATE TABLE space_invitations (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('owner', 'partner')),
  expires_at INTEGER NOT NULL,
  used_by TEXT,
  space_id TEXT NOT NULL REFERENCES spaces(id)
);

CREATE INDEX space_invites_by_room ON space_invitations (space_id, expires_at);

CREATE TABLE space_vaults (
  space_id TEXT PRIMARY KEY REFERENCES spaces(id),
  version INTEGER NOT NULL CHECK (version >= 1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE space_ai_days (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  day TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (space_id, day)
);
