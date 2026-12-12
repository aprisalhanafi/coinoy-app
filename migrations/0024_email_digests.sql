-- Email summary settings per account: address, choices and sent-alert keys, sealed with the data key.
CREATE TABLE IF NOT EXISTS email_digests (
  account_hash TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
