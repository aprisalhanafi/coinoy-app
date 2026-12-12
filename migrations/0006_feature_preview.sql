CREATE TABLE feature_previews (
  account_hash TEXT PRIMARY KEY,
  version INTEGER NOT NULL CHECK(version >= 1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
