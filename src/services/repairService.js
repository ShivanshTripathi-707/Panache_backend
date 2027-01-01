/**
 * services/repairService.js
 * Runs once at server start (safe to run again and again). It heals data written by older
 * versions of the project so logins, seats and the leaderboard never break on old records.
 */
import mongoose from 'mongoose';

const toObjectId = (value) => {
  try { return new mongoose.Types.ObjectId(value); } catch { return null; }
};

export default async () => {
  const db = mongoose.connection.db;
  const faculties = db.collection('faculties');
  const students = db.collection('students');
  const departments = db.collection('departments');

  // --- Team categories: defaults on the very first run; categories used by members are always kept ---
  const categories = db.collection('teamcategories');
  const have = (await categories.find({}, { projection: { name: 1 } }).toArray()).map((c) => c.name);
  const wanted = new Set(
    [
      ...(have.length ? [] : ['VOLUNTEERS', 'TECH TEAM', 'DISCIPLINE TEAM', 'FOOD & CATER TEAM']),
      ...(await db.collection('teammembers').distinct('teamCategory')),
    ].filter((name) => name && !have.includes(name)),
  );
  if (wanted.size) {
    await categories.insertMany([...wanted].map((name) => ({ name, createdAt: new Date(), updatedAt: new Date() })));
  }

  // --- Faculty: missing flags, department stored as text instead of an id ---
  await faculties.updateMany({ isActive: { $exists: false } }, { $set: { isActive: true } });
  await faculties.updateMany({ canAccessLeaderboard: { $exists: false } }, { $set: { canAccessLeaderboard: false } });
  for await (const f of faculties.find({ department: { $type: 'string' } }, { projection: { department: 1 } })) {
    const id = toObjectId(f.department);
    if (id) await faculties.updateOne({ _id: f._id }, { $set: { department: id } });
  }

  // --- Students ---
  const deptIdByName = new Map((await departments.find({}, { projection: { name: 1 } }).toArray()).map((d) => [d.name, d._id]));

  // only documents that can actually need a repair are read
  const broken = { $or: [{ departmentId: null }, { addedByFaculty: { $type: 'string' } }, { 'registrations.1': { $exists: true } }] };
  for await (const s of students.find(broken, { projection: { registrations: 1, addedByFaculty: 1, departmentId: 1, department: 1 } })) {
    const set = {};

    // department id (needed for seats) from the department name
    if (!s.departmentId && deptIdByName.has(s.department)) set.departmentId = deptIdByName.get(s.department);

    // addedByFaculty stored as text
    if (typeof s.addedByFaculty === 'string') {
      const id = toObjectId(s.addedByFaculty);
      if (id) set.addedByFaculty = id;
    }

    // remove duplicate registrations (the same event twice). Two events in one category are legitimate:
    // special departments and special events allow it.
    const regs = s.registrations || [];
    if (regs.length > 1) {
      const events = new Set();
      const keep = [];
      for (const r of regs) {
        const e = String(r.eventId);
        if (events.has(e)) continue;
        events.add(e);
        keep.push(r);
      }
      if (keep.length !== regs.length) set.registrations = keep;
    }

    if (Object.keys(set).length) await students.updateOne({ _id: s._id }, { $set: set });
  }

  // --- Leaderboard: the old "manual position" feature was removed ---
  await db.collection('standings').updateMany({ position: { $exists: true } }, { $unset: { position: 1 } });
};
