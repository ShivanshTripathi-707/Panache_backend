/** Team events: create, search, add and remove members. Every capacity / duplicate rule is atomic. */
import crypto from 'crypto';
import EventTeam from '../models/EventTeam.js';
import Student from '../models/Student.js';
import HttpError from '../utils/httpError.js';
import { getDepartments } from '../utils/cache.js';
import { upper, escapeRe } from '../utils/helpers.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I / O / 0 / 1: easy to read aloud
const DIGITS = '23456789';

const newTeamId = () => {
  for (;;) {
    const id = Array.from({ length: 4 }, () => (LETTERS + DIGITS)[crypto.randomInt(32)]).join('');
    if (/[A-Z]/.test(id) && /[0-9]/.test(id)) return id;
  }
};

/** Finds the team named in the request, or creates it. Returns { team, created }. */
export const resolveTeam = async ({ event, departmentId, teamId, teamName }) => {
  if (teamId) {
    const team = await EventTeam.findOne({ teamId: upper(teamId), eventId: event._id }).lean();
    if (!team) throw new HttpError(404, 'No team with this Team ID exists in this event.');
    return { team, created: false };
  }
  const name = upper(teamName);
  if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Enter a team name (2 to 60 characters) or choose an existing team.');

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const team = await EventTeam.create({
        teamId: newTeamId(), teamName: name, eventId: event._id,
        createdByDepartment: departmentId, members: [], maxSize: event.teamSize,
      });
      return { team: team.toObject(), created: true };
    } catch (e) {
      if (e.code !== 11000 || !e.keyPattern?.teamId) throw e;   // only a Team ID clash is retried
    }
  }
  throw new HttpError(503, 'Could not create a Team ID. Please try again.');
};

/** Adds several members in ONE atomic update; false when the team no longer has room. */
export const addMembers = async (team, studentIds, faculty) => {
  const result = await EventTeam.updateOne(
    {
      _id: team._id,
      'members.studentId': { $nin: studentIds },
      $expr: { $lte: [{ $size: '$members' }, team.maxSize - studentIds.length] },
    },
    { $push: { members: { $each: studentIds.map((studentId) => ({ studentId, departmentId: faculty.departmentId, addedByFacultyId: faculty.id })) } } },
  );
  return result.matchedCount === 1;
};

/** Takes a student out of their team(s); a team left empty is deleted. */
export const pullFromTeams = async (studentId, eventId, session) => {
  const filter = { 'members.studentId': studentId, ...(eventId && { eventId }) };
  const teams = await EventTeam.find(filter, '_id').session(session ?? null).lean();
  if (!teams.length) return;
  const ids = teams.map((t) => t._id);
  await EventTeam.updateMany({ _id: { $in: ids } }, { $pull: { members: { studentId } } }, { session });
  await EventTeam.deleteMany({ _id: { $in: ids }, members: { $size: 0 } }, { session });
};

/** Adds member names (ONE extra query for all teams together). `fields` = extra student fields to include. */
export const describeTeams = async (teams, fields = '') => {
  if (!teams.length) return [];
  const [students, departments] = await Promise.all([
    Student.find({ _id: { $in: teams.flatMap((t) => t.members.map((m) => m.studentId)) } }, `name department ${fields}`).lean(),
    getDepartments(),
  ]);
  const studentOf = new Map(students.map((s) => [String(s._id), s]));
  const departmentName = new Map(departments.map((d) => [String(d._id), d.name]));

  return teams.map((t) => ({
    _id: t._id, teamId: t.teamId, teamName: t.teamName, eventId: t.eventId, maxSize: t.maxSize,
    createdBy: departmentName.get(String(t.createdByDepartment)) || '—',
    memberCount: t.members.length,
    members: t.members.map((m) => studentOf.get(String(m.studentId))).filter(Boolean),
  }));
};

/** Teams of an event, optionally filtered by Team ID or the start of the team name. */
export const searchTeams = async (eventId, query) => {
  const q = upper(query);
  const filter = { eventId, ...(q && { $or: [{ teamId: q }, { teamName: new RegExp(`^${escapeRe(q)}`) }] }) };
  return describeTeams(await EventTeam.find(filter).sort('teamName').limit(100).lean());
};
