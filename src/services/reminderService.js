/** Reminder 5 minutes before an event. The atomic `reminderSentAt` claim sends it once, even with many servers. */
import Event from '../models/Event.js';
import Student from '../models/Student.js';
import { notify } from './pushService.js';

const tick = async () => {
  for (;;) {
    const now = Date.now();
    const event = await Event.findOneAndUpdate(
      { startsAt: { $gt: new Date(now), $lte: new Date(now + 5 * 60_000) }, reminderSentAt: null },
      { reminderSentAt: new Date() },
    ).lean();
    if (!event) return;

    const studentIds = await Student.distinct('_id', { 'registrations.eventId': event._id });
    await notify(
      {
        audience: 'EVENT', eventId: event._id,
        title: `${event.name} STARTS SOON`.slice(0, 120),   // the feed's length limits must never lose a reminder
        body: `STARTS AT ${event.time}${event.venue ? ` · ${event.venue}` : ''}`.slice(0, 600),
      },
      { studentId: { $in: studentIds } },
    ).catch((e) => console.error(`reminder for ${event.name} failed:`, e.message));
  }
};

let running = false;   // a slow tick is never run twice at once
const run = async () => {
  if (running) return;
  running = true;
  await tick().catch((e) => console.error('reminder failed:', e.message));
  running = false;
};

export const startReminders = () => {
  run();   // catch anything that became due while the server was restarting
  return setInterval(run, 30_000).unref();
};
