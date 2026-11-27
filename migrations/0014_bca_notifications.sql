CREATE TABLE bca_notification_connections (
  account_hash TEXT PRIMARY KEY REFERENCES login_identities(identity_hash),
  ledger_account TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'review' CHECK (mode IN ('review','auto')),
  ending TEXT NOT NULL DEFAULT '' CHECK (length(ending) IN (0,4)),
  push_hash TEXT UNIQUE,
  email_hash TEXT UNIQUE,
  inbox_hash TEXT UNIQUE,
  updated_at INTEGER NOT NULL
);
