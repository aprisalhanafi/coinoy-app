const limits = {
  help: {space:60, project:180},
  guide: {space:24, project:60},
  notice: {space:40, project:200},
  insight: {space:12, project:120},
};

export async function reserveAiFeature(db, feature, space, now) {
  const day = new Date(now * 1000).toISOString().slice(0, 10);
  const limit = limits[feature];
  // Reserve both budgets in one write so concurrent requests cannot overdraw either limit.
  const reservation = await db.prepare(`
    INSERT INTO ai_feature_usage (feature, space_id, day, used)
    SELECT ?, ?, ?, 1
    WHERE (SELECT COALESCE(SUM(used), 0) FROM ai_feature_usage WHERE feature=? AND day=?) < ?
    ON CONFLICT (feature, space_id) DO UPDATE SET
      day=excluded.day,
      used=CASE WHEN ai_feature_usage.day=excluded.day THEN ai_feature_usage.used+1 ELSE 1 END
    WHERE ai_feature_usage.day<excluded.day
      OR (ai_feature_usage.day=excluded.day AND ai_feature_usage.used<?)
    RETURNING used`)
    .bind(feature, space, day, feature, day, limit.project, limit.space).first();
  return Boolean(reservation);
}
