CREATE INDEX devices_by_identity_session ON devices (identity_hash, session_until) WHERE identity_hash IS NOT NULL;
CREATE INDEX space_devices_by_identity_session ON space_devices (identity_hash, session_until) WHERE identity_hash IS NOT NULL;
