CREATE TABLE personal_ledgers (
  account_hash TEXT PRIMARY KEY,
  version INTEGER NOT NULL CHECK(version >= 1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE verified_identity_contacts (
  identity_hash TEXT PRIMARY KEY REFERENCES login_identities(identity_hash),
  email_hash TEXT NOT NULL
);

CREATE TABLE shared_finances (
  id TEXT PRIMARY KEY,
  owner_hash TEXT NOT NULL,
  partner_hash TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  invite_hash TEXT,
  invite_email_hash TEXT,
  expires_at INTEGER,
  version INTEGER NOT NULL CHECK(version >= 1),
  nonce TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK(owner_hash <> partner_hash),
  CHECK(active = 1 OR (partner_hash IS NULL AND invite_hash IS NULL)),
  CHECK((invite_hash IS NULL) = (expires_at IS NULL)),
  CHECK((invite_hash IS NULL) = (invite_email_hash IS NULL))
);

CREATE UNIQUE INDEX shared_finances_one_active_owner ON shared_finances(owner_hash) WHERE active = 1;
CREATE UNIQUE INDEX shared_finances_pending_invite ON shared_finances(invite_hash) WHERE invite_hash IS NOT NULL;
CREATE INDEX shared_finances_owner ON shared_finances(owner_hash,updated_at DESC);
CREATE INDEX shared_finances_partner ON shared_finances(partner_hash,updated_at DESC);
