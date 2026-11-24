CREATE TABLE xendit_test_receipts (
  session_id TEXT PRIMARY KEY NOT NULL,
  reference_id TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('COMPLETED','EXPIRED')),
  received_at INTEGER NOT NULL
) STRICT;
