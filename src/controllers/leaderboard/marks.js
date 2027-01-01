/**
 * Leaderboard marks and elimination. A day's total is calculated here from its breakdown; it cannot be typed.
 *  PATCH /leaderboard/departments/:id/breakdown  { day, row: { sourceType, eventId?, label?, points } }  add / update one row
 *                                                { day, remove: { sourceType, eventId?, label? } }       remove one row
 *  PUT   /leaderboard/departments/:id/marks      { day, breakdown: [rows] }  replace the day   |  { day, score: '' }  clear it
 *  PATCH /leaderboard/departments/:id/eliminate  { eliminated: true|false }
 * Ranks are never stored: they are calculated from the marks every time.
 */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import Standing from '../../models/Standing.js';
import LeaderboardLog from '../../models/LeaderboardLog.js';
import { bust, getDepartments, getEvents, getSettings } from '../../utils/cache.js';
import { boardPayload } from '../../services/leaderboardService.js';
import { rowsOfDay, rowKey, totalOfRows, round } from '../../services/leaderboardRows.js';
import { upper } from '../../utils/helpers.js';
import { leaderboardChanged } from '../../services/pushService.js';
import HttpError from '../../utils/httpError.js';
import audit from '../../utils/audit.js';

const MAX_ROWS = 100;
const LABEL = /^[A-Za-z0-9 &/\-().]{1,40}$/;

const findDepartment = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid request.');
  const department = (await getDepartments()).find((d) => String(d._id) === id);
  if (!department) throw new HttpError(404, 'Department not found. Refresh the page.');
  return department;
};

const dayOf = (body) => {
  const day = Number(body?.day);
  if (![1, 2, 3].includes(day)) throw new HttpError(400, 'Choose Day 1, Day 2 or Day 3.');
  return day;
};

/** Checks one submitted row. Rows without a sourceType (earlier { key, value } shape) are manual. */
const parseRow = (item, events, needPoints = true) => {
  let row;
  if (item?.sourceType === 'EVENT') {
    if (!mongoose.isValidObjectId(item.eventId)) throw new HttpError(400, 'Choose an event.');
    const event = events.find((e) => String(e._id) === String(item.eventId));
    const label = event?.name || upper(item.label).slice(0, 100);
    row = { sourceType: 'EVENT', eventId: String(item.eventId), label, known: Boolean(event) };
  } else {
    const label = upper(item?.label ?? item?.key);
    if (!label) throw new HttpError(400, 'Every manual entry needs a name (for example Discipline).');
    // rows carried over from earlier versions keep their names
    if (needPoints && !LABEL.test(label)) throw new HttpError(400, `"${label}" is not a valid name. Use up to 40 letters, numbers, spaces and & - / ( ) .`);
    row = { sourceType: 'MANUAL', label };
  }
  if (needPoints) {
    const raw = item.points ?? item.value;
    const points = Number(raw);
    if (raw === '' || raw === null || raw === undefined || !Number.isFinite(points) || Math.abs(points) > 100000) {
      throw new HttpError(400, `Enter a valid number of points for "${row.label}".`);
    }
    row.points = round(points);
  }
  return row;
};

const clean = ({ known, ...row }) => row;

/**
 * Applies `change(rows)` to one day. Guarded by updatedAt and retried, so two people scoring the same
 * department at the same moment do not overwrite each other.
 */
const updateDay = async (id, day, change) => {
  const k = `d${day}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    const standing = await Standing.findOne({ kind: 'department', department: id }).lean();
    const before = rowsOfDay(standing, k);
    const rows = change(before);
    if (rows.length > MAX_ROWS) throw new HttpError(400, `A day can have at most ${MAX_ROWS} entries.`);

    const set = rows.length ? { [`breakdown.${k}`]: rows, [`days.${k}`]: totalOfRows(rows) } : null;
    const update = set ? { $set: set } : { $unset: { [`breakdown.${k}`]: 1, [`days.${k}`]: 1 } };
    const result = { from: before.length ? totalOfRows(before) : null, to: rows.length ? totalOfRows(rows) : null };

    if (standing) {
      const saved = await Standing.updateOne({ _id: standing._id, updatedAt: standing.updatedAt ?? null }, update);
      if (saved.matchedCount) return result;
    } else {
      if (!set) return result;
      try {
        await Standing.create({ kind: 'department', department: id, days: { [k]: totalOfRows(rows) }, breakdown: { [k]: rows } });
        return result;
      } catch (e) {
        if (e.code !== 11000) throw e;   // somebody created it first: read again
      }
    }
  }
  throw new HttpError(409, 'Others are updating this department right now. Please try again.');
};

/** Fresh board for the panel, the audit entry, and (if public) an alert to subscribers. */
const changed = async (req, res, department, { day, op, action = 'EDITED', changes, score }) => {
  bust('lb');
  LeaderboardLog.create({ kind: 'department', targetId: String(department._id), targetName: department.name, day, score: score ?? undefined, op, by: req.user.by }).catch(() => {});
  audit(req, {
    module: 'LEADERBOARD', action, targetType: 'Standing', targetId: department._id, departmentId: department._id,
    targetLabel: day ? `${department.name} · Day ${day}` : department.name, changes,
  });
  leaderboardChanged((await getSettings()).leaderboardPublic);
  res.json(await boardPayload());
};

export const setRow = wrap(async (req, res) => {
  const department = await findDepartment(req.params.id);
  const day = dayOf(req.body);
  const events = await getEvents();

  const removing = Boolean(req.body.remove);
  const row = parseRow(removing ? req.body.remove : req.body.row, events, !removing);
  const key = rowKey(row);
  if (!removing && row.sourceType === 'EVENT' && !row.known) throw new HttpError(404, 'This event no longer exists. Refresh the page.');

  const result = await updateDay(department._id, day, (rows) => {
    if (removing) return rows.filter((r) => rowKey(r) !== key);
    const next = clean(row);
    return rows.some((r) => rowKey(r) === key) ? rows.map((r) => (rowKey(r) === key ? next : r)) : [...rows, next];
  });

  await changed(req, res, department, {
    day, op: removing ? 'remove-row' : 'set-row', score: result.to, action: removing ? 'DELETED' : 'EDITED',
    changes: { entry: row.label, ...(!removing && { points: row.points }), total: result },
  });
});

export const setMarks = () =>
  wrap(async (req, res) => {
    const department = await findDepartment(req.params.id);
    const day = dayOf(req.body);

    const clearing = req.body.score === '' || req.body.score === null;
    let rows = [];
    if (!clearing) {
      if (!Array.isArray(req.body.breakdown)) throw new HttpError(400, 'Totals are calculated automatically: send the day\'s breakdown entries.');
      const events = await getEvents();
      rows = req.body.breakdown
        .filter((item) => item && (upper(item.label ?? item.key) || item.eventId))
        .map((item) => clean(parseRow(item, events)));
      const seen = new Set();
      for (const row of rows) {
        if (seen.has(rowKey(row))) throw new HttpError(400, `"${row.label}" is listed twice.`);
        seen.add(rowKey(row));
      }
    }

    const result = await updateDay(department._id, day, () => rows);
    await changed(req, res, department, { day, op: clearing ? 'clear' : 'set', score: result.to, action: clearing ? 'DELETED' : 'EDITED', changes: { total: result } });
  });

export const setEliminated = () =>
  wrap(async (req, res) => {
    const department = await findDepartment(req.params.id);
    const eliminated = Boolean(req.body?.eliminated);
    await Standing.updateOne({ kind: 'department', department: department._id }, { $set: { eliminated } }, { upsert: true });
    await changed(req, res, department, { op: eliminated ? 'eliminate' : 'reinstate', changes: { eliminated } });
  });
