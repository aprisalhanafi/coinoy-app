CREATE TABLE account_read_grants (
  id TEXT NOT NULL,
  account_hash TEXT NOT NULL REFERENCES login_identities(identity_hash),
  token_hash TEXT NOT NULL UNIQUE,
  label_nonce TEXT NOT NULL,
  label_ciphertext TEXT NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('cash','transactions','plan')),
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at>issued_at),
  revoked_at INTEGER,
  PRIMARY KEY(account_hash,id)
);

CREATE INDEX account_read_grants_active ON account_read_grants(account_hash,expires_at) WHERE revoked_at IS NULL;
