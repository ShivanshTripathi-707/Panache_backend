/**
 * services/leaderboardService.js
 * Builds the whole leaderboard from ONE database query (departments come from the cache).
 */
import Standing from '../models/Standing.js';
import { getDepartments, getEvents } from '../utils/cache.js';
import { rankBy } from './ranking.js';
import { rowsOfDay } from './leaderboardRows.js';

/** The four leaderboards and the score each one is ranked by. */
export const VIEW_SCORE = {
  overall: (e) => e.total,
  d1: (e) => e.days[0],
  d2: (e) => e.days[1],
  d3: (e) => e.days[2],
};
const DAY_KEYS = ['d1', 'd2', 'd3'];

/** Sum of the days that have marks (null when no day has marks yet). */
const totalOf = (days) => {
  const entered = days.filter((d) => d !== null);
  return entered.length ? Math.round(entered.reduce((a, b) => a + b, 0) * 100) / 100 : null;
};

export const loadBoard = async () => {
  const [departments, standings] = await Promise.all([getDepartments(), Standing.find({ kind: 'department' }).lean()]);
  const ownStanding = new Map(standings.map((s) => [String(s.department), s]));

  const entries = departments.map((d) => {
    const standing = ownStanding.get(String(d._id));
    const days = DAY_KEYS.map((k) => standing?.days?.[k] ?? null);
    // key / value repeat label / points for anything that still reads the earlier shape
    const breakdown = Object.fromEntries(
      DAY_KEYS.map((k) => [k, rowsOfDay(standing, k).map((r) => ({ ...r, key: r.label, value: r.points }))]),
    );
    return {
      key: `d:${d._id}`, kind: 'department', id: String(d._id), name: d.name,
      days, breakdown, total: totalOf(days), eliminated: Boolean(standing?.eliminated),
    };
  });

  // Rank every entry in every view
  const rankMaps = Object.fromEntries(Object.entries(VIEW_SCORE).map(([view, score]) => [view, rankBy(entries, score)]));
  entries.forEach((e) => {
    e.ranks = Object.fromEntries(Object.keys(VIEW_SCORE).map((view) => [view, rankMaps[view].get(e.key) ?? null]));
  });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  return { entries };
};

/** What the leaderboard panel receives (includes marks) + the events for its dropdown (cached). */
export const boardPayload = async () => {
  const [board, events] = await Promise.all([loadBoard(), getEvents()]);
  const list = events.map((e) => ({ _id: e._id, name: e.name, category: e.category }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return { ...board, events: list };
};

/** Ranked first, then not-yet-scored, then eliminated. */
const orderForView = (entries, view) => {
  const bucket = (e) => (e.eliminated ? 2 : e.ranks[view] ? 0 : 1);
  return [...entries].sort(
    (a, b) => bucket(a) - bucket(b) || (a.ranks[view] ?? 0) - (b.ranks[view] ?? 0) || a.name.localeCompare(b.name),
  );
};

/** PUBLIC version: only rank + name (+ eliminated flag). Marks are never included. */
export const publicViews = (entries) =>
  Object.fromEntries(
    Object.keys(VIEW_SCORE).map((view) => [
      view,
      orderForView(entries, view).map((e) => ({ rank: e.ranks[view], name: e.name, eliminated: e.eliminated })),
    ]),
  );
