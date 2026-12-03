-- Browser notification subscriptions, waiting messages and sent-alert keys per account, sealed with the data key.
CREATE TABLE IF NOT EXISTS push_state (
  account_hash TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
