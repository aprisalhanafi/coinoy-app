CREATE TABLE ai_feature_usage (
  feature TEXT NOT NULL CHECK (feature IN ('help', 'guide')),
  space_id TEXT NOT NULL,
  day TEXT NOT NULL,
  used INTEGER NOT NULL CHECK (used > 0),
  PRIMARY KEY (feature, space_id)
);

CREATE INDEX ai_feature_usage_by_day ON ai_feature_usage (feature, day);
