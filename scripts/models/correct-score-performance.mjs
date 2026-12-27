export function wasForecastSavedBeforeKickoff(createdAt, kickoffAt) {
  const created = Date.parse(createdAt);
  const kickoff = Date.parse(kickoffAt);
  return Number.isFinite(created) && Number.isFinite(kickoff) && created < kickoff;
}

export function scorelineHitFlags(scores, actualHome, actualAway) {
  const match = (item) => Number(item?.home) === Number(actualHome) && Number(item?.away) === Number(actualAway);
  const ranked = Array.isArray(scores) ? scores : [];
  return {
    top1_hit: ranked.slice(0, 1).some(match) ? 1 : 0,
    top3_hit: ranked.slice(0, 3).some(match) ? 1 : 0,
    top5_hit: ranked.slice(0, 5).some(match) ? 1 : 0,
  };
}
