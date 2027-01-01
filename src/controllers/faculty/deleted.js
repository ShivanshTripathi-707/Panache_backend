/** GET /faculty/deleted : removed registrations of this department (the "Deleted" tab). */
import wrap from '../../utils/wrap.js';
import DeletedStudent from '../../models/DeletedStudent.js';

export const list = wrap(async (req, res) => {
  const rows = await DeletedStudent.find(
    { departmentId: req.faculty.departmentId },
    'name erp enrollment email phone eventName category createdAt registrations',
  ).sort('-createdAt').limit(500).lean();
  res.json(rows);
});
