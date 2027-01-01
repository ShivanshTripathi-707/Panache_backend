/** Monitoring dashboard. Apart from signing in, everything here only READS. */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import env from '../../config/env.js';
import safeEqual from '../../utils/safeEqual.js';
import audit from '../../utils/audit.js';
import AuditLog, { MODULES, ACTIONS } from '../../models/AuditLog.js';
import Student from '../../models/Student.js';
import EventTeam from '../../models/EventTeam.js';
import Query from '../../models/Query.js';
import ReplacementRequest from '../../models/ReplacementRequest.js';
import DeletedStudent from '../../models/DeletedStudent.js';
import { memo, getDepartments, getEvents } from '../../utils/cache.js';
import { escapeRe, upper, str } from '../../utils/helpers.js';
import { sign } from '../../middleware/auth.js';
import { fail, reset } from '../../middleware/rateLimiter.js';

export const login = wrap(async (req, res) => {
  const { id, password } = env.monitor;
  if (!id || !password) return res.status(503).json({ message: 'The monitoring dashboard is not set up. Add MONITOR_ID and MONITOR_PASSWORD on the server.' });
  if (!safeEqual(req.body?.id || '', id) || !safeEqual(req.body?.password || '', password)) return fail(req, res, 'Incorrect ID or password.');
  await reset(req);
  sign(res, { role: 'monitor' });
  audit(req, { module: 'ADMIN', action: 'LOGIN', targetType: 'Panel', targetLabel: 'MONITORING DASHBOARD' }, { actorRole: 'monitor', actorName: id });
  res.json({ ok: true });
});

const buildSummary = async () => {
  const [departments, events, people, registrations, teams, queries, replacements] = await Promise.all([
    getDepartments(),
    getEvents(),
    Student.aggregate([{ $group: { _id: '$departmentId', students: { $sum: 1 }, entries: { $sum: { $size: { $ifNull: ['$registrations', []] } } } } }]),
    Student.aggregate([
      { $unwind: '$registrations' },
      { $group: {
        _id: '$registrations.eventId',
        registered: { $sum: 1 },
        present: { $sum: { $cond: [{ $eq: ['$registrations.attendance', 'Present'] }, 1, 0] } },
        absent: { $sum: { $cond: [{ $eq: ['$registrations.attendance', 'Absent'] }, 1, 0] } },
      } },
    ]),
    EventTeam.aggregate([{ $group: { _id: '$eventId', teams: { $sum: 1 } } }]),
    Query.aggregate([{ $group: { _id: { $toUpper: '$department' }, total: { $sum: 1 }, open: { $sum: { $cond: [{ $eq: ['$status', 'new'] }, 1, 0] } } } }]),
    ReplacementRequest.aggregate([{ $group: { _id: { department: '$departmentId', status: '$status' }, count: { $sum: 1 } } }]),
  ]);

  const byId = (rows) => new Map(rows.map((r) => [String(r._id), r]));
  const peopleOf = byId(people);
  const registrationsOf = byId(registrations);
  const teamsOf = byId(teams);
  const queriesOf = byId(queries);
  const replacement = (id, status) => replacements.find((r) => String(r._id.department) === id && r._id.status === status)?.count || 0;

  return {
    generatedAt: new Date(),
    departments: departments.map((d) => {
      const id = String(d._id);
      const approved = replacement(id, 'APPROVED');
      const rejected = replacement(id, 'REJECTED');
      const pending = replacement(id, 'PENDING');
      return {
        id, name: d.name,
        students: peopleOf.get(id)?.students || 0,
        entries: peopleOf.get(id)?.entries || 0,
        queries: queriesOf.get(upper(d.name))?.total || 0,
        openQueries: queriesOf.get(upper(d.name))?.open || 0,
        replacements: { total: approved + rejected + pending, approved, rejected, pending },
      };
    }),
    events: events.map((e) => {
      const r = registrationsOf.get(String(e._id));
      return {
        id: String(e._id), name: e.name, category: e.category, isTeamEvent: Boolean(e.isTeamEvent),
        registered: r?.registered || 0, present: r?.present || 0, absent: r?.absent || 0, teams: teamsOf.get(String(e._id))?.teams || 0,
      };
    }).sort((a, b) => b.registered - a.registered || a.name.localeCompare(b.name)),
  };
};

/** GET /monitor/summary : one batch of grouped queries, shared for 15 seconds by every viewer. */
export const summary = wrap(async (req, res) => res.set('Cache-Control', 'no-store').json(await memo('monitor', 15_000, buildSummary)));

const pageOf = (req) => Math.min(1000, Math.max(1, Math.floor(Number(req.query.page)) || 1));
const LIMIT = 40;
const search = (req) => upper(str(req.query.q).slice(0, 60));

/** GET /monitor/activity?page=&module=&action=&departmentId=&q= */
export const activity = wrap(async (req, res) => {
  const { module, action, departmentId } = req.query;
  const filter = {};
  if (MODULES.includes(module)) filter.module = module;
  if (ACTIONS.includes(action)) filter.action = action;
  if (mongoose.isValidObjectId(departmentId)) filter.departmentId = departmentId;
  if (search(req)) filter.search = new RegExp(escapeRe(search(req)));

  const page = pageOf(req);
  const rows = await AuditLog.find(filter, '-search').sort({ createdAt: -1 }).skip((page - 1) * LIMIT).limit(LIMIT + 1).lean();
  res.set('Cache-Control', 'no-store').json({ items: rows.slice(0, LIMIT), page, hasMore: rows.length > LIMIT });
});

/** GET /monitor/removed?page=&departmentId=&q= : the archive of removed students / registrations. */
export const removed = wrap(async (req, res) => {
  const filter = {};
  if (mongoose.isValidObjectId(req.query.departmentId)) filter.departmentId = new mongoose.Types.ObjectId(req.query.departmentId);
  if (search(req)) {
    const re = new RegExp(escapeRe(search(req)), 'i');
    filter.$or = [{ name: re }, { erp: re }, { enrollment: re }];
  }
  const page = pageOf(req);
  const rows = await DeletedStudent.find(filter, 'name erp enrollment department eventName registrations.eventName deletedByRole createdAt')
    .sort({ createdAt: -1 }).skip((page - 1) * LIMIT).limit(LIMIT + 1).lean();
  res.set('Cache-Control', 'no-store').json({ items: rows.slice(0, LIMIT), page, hasMore: rows.length > LIMIT });
});
