/**
 * services/ranking.js
 * Pure ranking rule (no database).
 */
const byName = (a, b) => a.name.localeCompare(b.name);

/**
 * Ranks entries by a score, highest first. Equal scores share a rank (1, 1, 3...).
 * Eliminated entries and entries without a score get no rank.
 * @returns {Map<string, number>} entry.key -> rank
 */
export const rankBy = (entries, scoreOf) => {
  const ranked = entries
    .filter((e) => !e.eliminated && scoreOf(e) !== null)
    .sort((a, b) => scoreOf(b) - scoreOf(a) || byName(a, b));

  const ranks = new Map();
  let previousScore = null;
  let previousRank = 0;

  ranked.forEach((entry, index) => {
    const score = scoreOf(entry);
    const rank = previousScore !== null && score === previousScore ? previousRank : index + 1;
    ranks.set(entry.key, rank);
    previousScore = score;
    previousRank = rank;
  });
  return ranks;
};
