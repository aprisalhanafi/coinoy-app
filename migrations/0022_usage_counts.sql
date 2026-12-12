-- Daily counts of pilot feature use. No space, identity, amount or label is stored, only the day and the event name.
CREATE TABLE usage_counts (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  count INTEGER NOT NULL CHECK (count > 0),
  PRIMARY KEY (day, event)
);
