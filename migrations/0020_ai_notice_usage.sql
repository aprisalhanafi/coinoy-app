-- Bank emails in an unknown layout are read by AI under their own daily allowance ("notice").
-- SQLite cannot change a CHECK constraint, so the table is rebuilt with the same rows.
CREATE TABLE ai_feature_usage_next (
  feature TEXT NOT NULL CHECK (feature IN ('help', 'guide', 'notice')),
  space_id TEXT NOT NULL,
  day TEXT NOT NULL,
  used INTEGER NOT NULL CHECK (used > 0),
  PRIMARY KEY (feature, space_id)
);

INSERT INTO ai_feature_usage_next (feature, space_id, day, used)
  SELECT feature, space_id, day, used FROM ai_feature_usage;

DROP TABLE ai_feature_usage;
ALTER TABLE ai_feature_usage_next RENAME TO ai_feature_usage;

CREATE INDEX ai_feature_usage_by_day ON ai_feature_usage (feature, day);
