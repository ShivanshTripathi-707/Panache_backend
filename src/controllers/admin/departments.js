/** Admin: departments (add / edit / delete). Deleting also removes its seats and leaderboard rows. */
import wrap from '../../utils/wrap.js';
import Department from '../../models/Department.js';
import EventSeat from '../../models/EventSeat.js';
import Standing from '../../models/Standing.js';
import { bust } from '../../utils/cache.js';
import { pick, upper } from '../../utils/helpers.js';
import audit, { diff } from '../../utils/audit.js';

const FIELDS = ['name', 'maxCategories', 'facultyLoginAllowed', 'allowSameCategory'];

const clean = (body) => {
  const data = pick(body, FIELDS);
  if (data.name !== undefined) data.name = upper(data.name);
  return data;
};

const log = (req, action, d, changes) => audit(req, { module: 'ADMIN', action, targetType: 'Department', targetId: d._id, targetLabel: d.name, changes });

export const create = wrap(async (req, res) => {
  const department = await Department.create(clean(req.body));
  bust('dept', 'lb');
  log(req, 'CREATED', department);
  res.status(201).json(department);
});

export const update = wrap(async (req, res) => {
  const data = clean(req.body);
  const before = await Department.findById(req.params.id, FIELDS.join(' ')).lean();
  const department = await Department.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true, lean: true });
  bust('dept', 'lb');
  if (before) log(req, 'EDITED', department, diff(before, data));
  res.json(department);
});

export const remove = wrap(async (req, res) => {
  const { id } = req.params;
  const department = await Department.findByIdAndDelete(id).lean();
  await EventSeat.deleteMany({ department: id });                                       // its seats
  await Standing.deleteMany({ department: id });                                        // its leaderboard row
  bust('dept', 'lb');
  if (department) log(req, 'DELETED', department);
  res.json({ ok: true });
});
