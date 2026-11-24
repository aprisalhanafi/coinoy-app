CREATE TABLE private_workspaces (
  account_hash TEXT PRIMARY KEY,
  version INTEGER NOT NULL CHECK(version>=1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE private_workspace_files (
  account_hash TEXT NOT NULL REFERENCES private_workspaces(account_hash),
  document_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK(version=1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  PRIMARY KEY(account_hash,document_id)
);
