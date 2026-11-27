CREATE TABLE account_profiles (
  account_hash TEXT PRIMARY KEY REFERENCES login_identities(identity_hash),
  version INTEGER NOT NULL CHECK(version >= 1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
