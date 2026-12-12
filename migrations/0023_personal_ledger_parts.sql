-- Transactions of the personal ledger, one encrypted and compressed row per month. The main row in personal_ledgers
-- points at the current nonce of each month; rows nobody points at are removed after the next successful write.
CREATE TABLE personal_ledgers_parts (
  account_hash TEXT NOT NULL,
  part TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version >= 1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  PRIMARY KEY (account_hash, part, nonce)
);
