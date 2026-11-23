CREATE TABLE login_identities (
  identity_hash TEXT PRIMARY KEY,
  space_id TEXT NOT NULL REFERENCES spaces(id),
  created_at INTEGER NOT NULL
);

ALTER TABLE devices ADD COLUMN identity_hash TEXT REFERENCES login_identities(identity_hash);
ALTER TABLE space_devices ADD COLUMN identity_hash TEXT REFERENCES login_identities(identity_hash);

CREATE INDEX login_identities_by_space ON login_identities(space_id);
