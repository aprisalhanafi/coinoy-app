CREATE INDEX shared_finances_invitations_by_email ON shared_finances(invite_email_hash, updated_at DESC)
  WHERE invite_hash IS NOT NULL AND active = 1 AND partner_hash IS NULL;
