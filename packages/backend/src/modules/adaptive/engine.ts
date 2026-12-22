/**
 * Adaptive learning engine (Phase 4) — Item Response Theory (2PL) helpers.
 * Ability θ and item difficulty b share a logit scale; probability of a correct
 * response is logistic in (θ − b). Mastery is the probability of answering a
 * median-difficulty item correctly.
 */

export function probabilityCorrect(theta: number, difficulty: number, discrimination = 1): number {
  return 1 / (1 + Math.exp(-discrimination * (theta - difficulty)));
}

/** Map an average score ratio (0..1) to an ability estimate on a −3..3 scale. */
export function estimateAbility(scoreRatios: number[]): number {
  if (scoreRatios.length === 0) return 0;
  const avg = scoreRatios.reduce((sum, r) => sum + r, 0) / scoreRatios.length;
  const clamped = Math.max(0, Math.min(1, avg));
  return (clamped - 0.5) * 6;
}

/** Mastery in 0..1: probability of answering a difficulty-0 item correctly. */
export function mastery(ability: number): number {
  return probabilityCorrect(ability, 0);
}

/** Pick the unanswered item whose difficulty is closest to the learner's ability. */
export function selectNextItem<T extends { id: string; difficulty: number }>(
  items: T[],
  ability: number,
  answered: ReadonlySet<string>,
): T | null {
  const pool = items.filter((item) => !answered.has(item.id));
  if (pool.length === 0) return null;
  return pool.reduce((best, item) =>
    Math.abs(item.difficulty - ability) < Math.abs(best.difficulty - ability) ? item : best,
  );
}