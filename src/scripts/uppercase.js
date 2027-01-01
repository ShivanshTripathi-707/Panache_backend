/**
 * One-time, optional: uppercase the text saved before the UPPERCASE rule.  Run: npm run uppercase
 * Emails, passwords and event categories are not touched. BACK UP the database first.
 */
import mongoose from 'mongoose';
import env from '../config/env.js';

const PLAN = {
  departments: ['name'], students: ['name', 'enrollment', 'department', 'addedByFacultyName'], faculties: ['name'],
  events: ['name', 'venue', 'hostName', 'date', 'time'], teamcategories: ['name'], teammembers: ['name', 'teamCategory', 'position'],
  pendingfaculties: ['name', 'departmentName'], queries: ['name', 'department', 'message'],
};
const up = (field) => ({ $cond: [{ $eq: [{ $type: `$${field}` }, 'string'] }, { $toUpper: `$${field}` }, '$$REMOVE'] });

await mongoose.connect(env.mongo);
const db = mongoose.connection.db;
for (const [name, fields] of Object.entries(PLAN)) {
  try {
    const result = await db.collection(name).updateMany({}, [{ $set: Object.fromEntries(fields.map((f) => [f, up(f)])) }]);
    console.log(name, result.modifiedCount);
  } catch (e) {
    console.error(`${name} NOT fully converted (two records may differ only by case):`, e.message);
  }
}
// event names copied inside registrations
await db.collection('students').updateMany({ 'registrations.0': { $exists: true } },
  [{ $set: { registrations: { $map: { input: '$registrations', as: 'r', in: { $mergeObjects: ['$$r', { eventName: { $toUpper: '$$r.eventName' } }] } } } } }]);
await mongoose.disconnect();
