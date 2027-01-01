/**
 * One day's breakdown rows (pure functions, no database).
 * A day's total is ALWAYS the sum of its rows.
 */
import { norm } from '../utils/helpers.js';

export const round = (n) => Math.round(n * 100) / 100;
export const totalOfRows = (rows) => round(rows.reduce((sum, r) => sum + r.points, 0));
export const rowKey = (r) => (r.sourceType === 'EVENT' ? `e:${r.eventId}` : `m:${norm(r.label)}`);

/**
 * The saved rows of one day in the current shape. Earlier versions typed the day's Point by hand:
 * any difference between that Point and the rows becomes a visible manual row, so no marks are lost
 * and no rank changes on upgrade. Nothing is written until somebody edits the day.
 */
export const rowsOfDay = (standing, k) => {
  const rows = (standing?.breakdown?.[k] || []).map((r) => ({
    sourceType: r.sourceType === 'EVENT' && r.eventId ? 'EVENT' : 'MANUAL',
    ...(r.sourceType === 'EVENT' && r.eventId && { eventId: String(r.eventId) }),
    label: r.label ?? r.key ?? '',
    points: r.points ?? r.value ?? 0,
  }));
  const point = standing?.days?.[k];
  if (point !== undefined && point !== null) {
    const missing = round(point - totalOfRows(rows));
    if (missing) rows.push({ sourceType: 'MANUAL', label: rows.length ? 'EARLIER ADJUSTMENT' : 'EARLIER POINTS', points: missing });
  }
  return rows;
};
