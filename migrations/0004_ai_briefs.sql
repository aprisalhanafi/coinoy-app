CREATE TABLE ai_briefs (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  scope TEXT NOT NULL CHECK (scope IN ('owner', 'partner', 'joint')),
  language TEXT NOT NULL CHECK (language IN ('id', 'en')),
  fingerprint TEXT NOT NULL,
  revision INTEGER NOT NULL,
  claim TEXT NOT NULL,
  retry_at INTEGER NOT NULL,
  nonce TEXT,
  ciphertext TEXT,
  PRIMARY KEY (space_id, scope, language)
);
