/** GET /admin/overview : everything the admin dashboard needs, in ONE parallel batch of queries. */
import wrap from '../../utils/wrap.js';
import env from '../../config/env.js';
import Department from '../../models/Department.js';
import Event from '../../models/Event.js';
import Faculty from '../../models/Faculty.js';
import PendingFaculty from '../../models/PendingFaculty.js';
import Student from '../../models/Student.js';
import TeamMember from '../../models/TeamMember.js';
import TeamCategory from '../../models/TeamCategory.js';
import Query from '../../models/Query.js';
import { mailMode } from '../../config/mailer.js';
import { getSettings } from '../../utils/cache.js';

export const overview = wrap(async (req, res) => {
  const [settings, departments, events, faculties, pending, students, team, teamCategories, newQueries] = await Promise.all([
    getSettings(),
    Department.find().sort('name').lean(),
    Event.find().sort('category name').lean(),
    Faculty.find({}, '-passwordHash -deviceLabel').populate('department', 'name').lean(),
    PendingFaculty.find({}, '-passwordHash').lean(),
    Student.find({}, 'name enrollment erp phone email department registrations').limit(1000).lean(),
    TeamMember.find().lean(),
    TeamCategory.find().sort('createdAt').lean(),
    Query.countDocuments({ status: 'new' }),
  ]);

  res.json({
    settings, departments, events, pending, students, team, teamCategories, newQueries,
    // the session id itself never leaves the server
    faculties: faculties.map(({ activeSessionId, ...f }) => ({ ...f, loggedIn: Boolean(activeSessionId) && f.sessionExpiresAt > new Date() })),
    mail: { mode: mailMode(), configured: mailMode() !== 'none', from: env.mail.from },
    creds: { team: env.team, leaderboard: env.lb },
  });
});
