/** Admin: deleted students (read only), event teams and announcements. */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import DeletedStudent from '../../models/DeletedStudent.js';
import EventTeam from '../../models/EventTeam.js';
import Notification from '../../models/Notification.js';
import { describeTeams } from '../../services/teamService.js';
import { notify } from '../../services/pushService.js';
import { bust } from '../../utils/cache.js';
import { upper } from '../../utils/helpers.js';
import audit from '../../utils/audit.js';

const bad = (res, message) => res.status(400).json({ message });

export const deletedStudents = wrap(async (req, res) => {
  res.json(await DeletedStudent.find(
    { deletedByRole: { $ne: 'replacement' } },
    'name erp enrollment department eventName category deletedByRole registrations.eventName createdAt',
  ).sort('-createdAt').limit(300).lean());
});

export const teams = wrap(async (req, res) => {
  const filter = mongoose.isValidObjectId(req.query.eventId) ? { eventId: req.query.eventId } : {};
  res.json(await describeTeams(await EventTeam.find(filter).sort('-createdAt').limit(500).lean(), 'erp'));
});

export const announce = wrap(async (req, res) => {
  const title = upper(req.body?.title);
  const body = upper(req.body?.body);
  if (title.length < 3 || title.length > 120 || body.length < 3 || body.length > 600) return bad(res, 'Enter a title (3-120) and a message (3-600 characters).');
  const notice = await notify({ audience: 'PUBLIC', title, body });
  audit(req, { module: 'ADMIN', action: 'CREATED', targetType: 'Notification', targetId: notice._id, targetLabel: title, changes: { body } });
  res.status(201).json(notice);
});

export const removeNotice = wrap(async (req, res) => {
  const notice = await Notification.findByIdAndDelete(req.params.id).lean();
  bust('notices');
  if (notice) audit(req, { module: 'ADMIN', action: 'DELETED', targetType: 'Notification', targetId: notice._id, targetLabel: notice.title });
  res.json({ ok: true });
});
