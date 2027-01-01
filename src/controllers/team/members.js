/** Team members. Used by the team panel AND (re-exported) by the admin panel. */
import wrap from '../../utils/wrap.js';
import TeamMember from '../../models/TeamMember.js';
import DeletedTeamMember from '../../models/DeletedTeamMember.js';
import archive from '../../utils/archive.js';
import { bust, getTeamCategories } from '../../utils/cache.js';
import { pick, str, upper } from '../../utils/helpers.js';
import { isEmail, isPhone, MSG } from '../../utils/validators.js';
import audit from '../../utils/audit.js';

const entry = (req, action, m) => ({ module: req.user?.role === 'team' ? 'TEAM' : 'ADMIN', action, targetType: 'TeamMember', targetId: m._id, targetLabel: `${m.name} · ${m.teamCategory}` });

export const list = wrap(async (req, res) => {
  const [active, deleted] = await Promise.all([TeamMember.find().lean(), DeletedTeamMember.find().lean()]);
  res.json({ active, deleted });
});

/** Cleans one row; returns { data } or { error }. */
const parse = (input, categories) => {
  const data = pick(input || {}, ['name', 'email', 'phone', 'teamCategory', 'position']);
  data.name = upper(data.name);
  data.email = str(data.email).toLowerCase();
  data.phone = str(data.phone);
  data.position = upper(data.position);

  if (!data.name) return { error: 'Name is required.' };
  if (!isEmail(data.email)) return { error: MSG.email };
  if (!isPhone(data.phone)) return { error: MSG.phone };
  const category = categories.find((c) => upper(c.name) === upper(data.teamCategory));
  if (!category) return { error: 'Please select a team category.' };
  return { data: { ...data, teamCategory: category.name } };
};

export const create = wrap(async (req, res) => {
  const { data, error } = parse(req.body, await getTeamCategories());
  if (error) return res.status(400).json({ message: error });

  const member = await TeamMember.create(data);
  bust('team');
  audit(req, entry(req, 'CREATED', member));
  res.status(201).json(member);
});

/** POST /team/members/bulk { members: [...] } : all rows are checked first, then ONE insertMany (all or nothing). */
export const bulkCreate = wrap(async (req, res) => {
  const input = Array.isArray(req.body?.members) ? req.body.members : [];
  if (!input.length || input.length > 100) return res.status(400).json({ message: 'Submit between 1 and 100 members.' });

  const categories = await getTeamCategories();
  const rows = input.map((row) => parse(row, categories));
  const failed = rows.flatMap((r, i) => (r.error ? [`Row ${i + 1}: ${r.error}`] : []));
  if (failed.length) return res.status(400).json({ message: failed.join(' ') });

  await TeamMember.insertMany(rows.map((r) => r.data));
  bust('team');
  audit(req, rows.map((r) => entry(req, 'CREATED', r.data)));
  res.status(201).json({ saved: rows.length });
});

export const remove = wrap(async (req, res) => {
  const member = await TeamMember.findById(req.params.id, 'name teamCategory').lean();
  const ok = member && await archive(TeamMember, DeletedTeamMember, req.params.id);
  bust('team');
  if (ok) audit(req, entry(req, 'DELETED', member));
  ok ? res.json({ ok: true }) : res.status(404).json({ message: 'Not found' });
});
