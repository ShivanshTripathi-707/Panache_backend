/**
 * Welcome emails to students, one admin-sized batch at a time.
 *  - a student is CLAIMED before sending, so two runs (or two servers) never email the same person
 *  - marked as sent only after the provider accepted the email; a failure stays in the queue
 *  - runs in the background (a proxy would time out on a long request); the page asks for progress
 * None of these writes touch `updatedAt`, which other screens use to detect real edits.
 */
import crypto from 'crypto';
import Student from '../models/Student.js';
import { sendMail, explainMailError } from '../config/mailer.js';
import { welcomeStudent } from '../utils/emailTemplates.js';

export const MAX_PER_RUN = 500;
const GROUP = 5;
const STALE_MS = 15 * 60_000;   // a claim left behind by a crashed server is freed after this
const QUIET = { timestamps: false };

let run = null;   // progress of the latest batch on this server

const unsent = () => ({
  welcomeEmailSent: { $ne: true },
  $or: [{ welcomeClaimAt: null }, { welcomeClaimAt: { $lt: new Date(Date.now() - STALE_MS) } }],
});

export const welcomeStatus = async () => {
  const [remaining, sent] = await Promise.all([
    Student.countDocuments({ welcomeEmailSent: { $ne: true } }),
    Student.countDocuments({ welcomeEmailSent: true }),
  ]);
  return { remaining, sent, run };
};

const deliver = async (current, students) => {
  for (let i = 0; i < students.length; i += GROUP) {
    const group = students.slice(i, i + GROUP);
    await Student.updateMany({ welcomeClaim: current.id }, { welcomeClaimAt: new Date() }, QUIET);   // still alive

    const results = await Promise.allSettled(group.map((s) => sendMail({ to: s.email, ...welcomeStudent(s) })));
    const ok = group.filter((_, j) => results[j].status === 'fulfilled');
    const bad = group.filter((_, j) => results[j].status === 'rejected');

    if (ok.length) {
      await Student.updateMany(
        { _id: { $in: ok.map((s) => s._id) } },
        { $set: { welcomeEmailSent: true, welcomeEmailSentAt: new Date() }, $unset: { welcomeClaim: 1, welcomeClaimAt: 1 } }, QUIET,
      );
    }
    if (bad.length) {
      await Student.updateMany(
        { _id: { $in: bad.map((s) => s._id) } },
        { $inc: { welcomeEmailAttempts: 1 }, $unset: { welcomeClaim: 1, welcomeClaimAt: 1 } }, QUIET,
      );
      current.error = explainMailError(results.find((r) => r.status === 'rejected').reason);
    }
    current.sent += ok.length;
    current.failed += bad.length;
  }
};

/** Returns { run } (sending continues afterwards) or { busy: true }. `onDone(run, students)` records the outcome. */
export const startBatch = async (count, onDone) => {
  if (run && !run.done) return { busy: true };
  const current = { id: crypto.randomUUID(), total: 0, sent: 0, failed: 0, done: false, startedAt: new Date() };
  const previous = run;
  run = current;   // taken before the first await, so a double click cannot start two runs

  try {
    const ids = (await Student.find(unsent(), '_id').sort({ welcomeEmailAttempts: 1, createdAt: 1 }).limit(count).lean()).map((s) => s._id);
    await Student.updateMany({ _id: { $in: ids }, ...unsent() }, { welcomeClaim: current.id, welcomeClaimAt: new Date() }, QUIET);
    const students = ids.length ? await Student.find({ welcomeClaim: current.id }, 'name email erp enrollment registrations.eventName').lean() : [];
    current.total = students.length;

    deliver(current, students)
      .catch((e) => { current.error = e.message; console.error('welcome emails stopped:', e.message); })
      .finally(() => { current.done = true; onDone(current, students); });
    return { run: current };
  } catch (e) {
    run = previous;
    throw e;
  }
};
