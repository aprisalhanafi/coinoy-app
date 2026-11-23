CREATE TABLE cash_calendars (
  account_hash TEXT PRIMARY KEY,
  version INTEGER NOT NULL CHECK (version > 0),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
