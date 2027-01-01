/** GET /student/me : the logged-in student's profile, events and teammates (read only). */
import wrap from '../../utils/wrap.js';
import Student from '../../models/Student.js';
import EventTeam from '../../models/EventTeam.js';
import { getEvents } from '../../utils/cache.js';
import { describeTeams } from '../../services/teamService.js';
import { EXPIRED } from '../../middleware/auth.js';

const MATE = 'name erp enrollment phone';

export const me = wrap(async (req, res) => {
  const [student, events, teams] = await Promise.all([
    Student.findById(req.user.id, 'name email enrollment department departmentId registrations.eventId registrations.eventName registrations.category').lean(),
    getEvents(),
    EventTeam.find({ 'members.studentId': req.user.id }).lean(),
  ]);
  if (!student) return res.status(401).json(EXPIRED);

  const eventOf = new Map(events.map((e) => [String(e._id), e]));
  // events without teams: classmates of the same department in the same event (ONE query for all of them)
  const solo = student.registrations.map((r) => r.eventId).filter((id) => !eventOf.get(String(id))?.isTeamEvent);
  const [described, mates] = await Promise.all([
    describeTeams(teams, 'erp enrollment phone'),
    solo.length
      ? Student.find({ departmentId: student.departmentId, 'registrations.eventId': { $in: solo } }, `${MATE} registrations.eventId`).limit(1000).lean()
      : [],
  ]);
  const teamOf = new Map(described.map((t) => [String(t.eventId), t]));
  const person = ({ name, erp, enrollment, phone }) => ({ name, erp, enrollment, phone });

  res.json({
    name: student.name, email: student.email, enrollment: student.enrollment, department: student.department,
    registrations: student.registrations.map((r) => {
      const id = String(r.eventId);
      const event = eventOf.get(id);
      const team = teamOf.get(id);
      const isTeam = Boolean(event?.isTeamEvent);
      const list = team ? team.members : isTeam ? [] : mates.filter((m) => m.registrations.some((x) => String(x.eventId) === id));
      return {
        category: r.category, eventName: event?.name || r.eventName,
        date: event?.date, time: event?.time, venue: event?.venue, hostName: event?.hostName,
        team: team && { teamId: team.teamId, teamName: team.teamName, maxSize: team.maxSize },
        memberCount: list.length,
        members: list.map(person),
      };
    }),
  });
});
