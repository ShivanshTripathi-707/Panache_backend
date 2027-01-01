/**
 * utils/audit.js
 * Writes the activity trail. It never delays or fails the request that is being logged.
 */
import AuditLog from '../models/AuditLog.js';
import env from '../config/env.js';
import { getDepartments } from './cache.js';

const PANEL_ID = { admin: () => env.admin.id, team: () => env.team.id, leaderboard: () => env.lb.id, attendance: () => env.attendance.id, monitor: () => env.monitor.id };

/** Who is making this request. */
export const actorOf = (req) => {
  if (req.faculty) return { actorRole: 'faculty', actorId: String(req.faculty.id), actorName: req.faculty.name, actorDepartmentId: req.faculty.departmentId };
  const user = req.user || {};
  return {
    actorRole: user.role || 'system',
    actorId: user.fid || user.id ? String(user.fid || user.id) : undefined,
    actorName: req.actor?.name || (user.by && user.by !== 'Fixed ID' ? user.by : PANEL_ID[user.role]?.()) || 'SYSTEM',
    actorDepartmentId: req.actor?.departmentId,
  };
};

const write = async (actor, list) => {
  const departments = new Map((await getDepartments()).map((d) => [String(d._id), d.name]));
  const { actorDepartmentId, ...who } = actor;
  await AuditLog.insertMany(list.map((entry) => {
    const departmentId = entry.departmentId || actorDepartmentId;
    return {
      ...who, ...entry,
      departmentId,
      departmentName: departments.get(String(departmentId)),
      targetId: entry.targetId && String(entry.targetId),
      search: [who.actorName, entry.targetLabel, ...(entry.people || [])].filter(Boolean).join(' ').toUpperCase().slice(0, 20000),
    };
  }), { ordered: false });
};

/** audit(req, entry | [entries], actorOverride?) */
export default (req, entries, actor) => {
  const list = [].concat(entries).filter(Boolean);
  if (list.length) write(actor || actorOf(req), list).catch((e) => console.error('audit log failed:', e.message));
};

/** 'NAME · ERP 123 · ENROLLMENT' */
export const personLabel = (s = {}) => [s.name, s.erp && `ERP ${s.erp}`, s.enrollment].filter(Boolean).join(' · ');

/** { field: { from, to } } for the fields that really changed. */
export const diff = (before = {}, after = {}) =>
  Object.fromEntries(
    Object.keys(after)
      .filter((k) => String(before?.[k] ?? '') !== String(after[k] ?? ''))
      .map((k) => [k, { from: before?.[k] ?? null, to: after[k] ?? null }]),
  );
