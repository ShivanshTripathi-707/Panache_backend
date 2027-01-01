/** Admin: team categories (add / rename / delete). */
import wrap from '../../utils/wrap.js';
import TeamCategory from '../../models/TeamCategory.js';
import TeamMember from '../../models/TeamMember.js';
import { bust } from '../../utils/cache.js';
import { upper } from '../../utils/helpers.js';
import audit from '../../utils/audit.js';

const done = () => bust('tcat', 'team');
const log = (req, action, label, changes) => audit(req, { module: req.user?.role === 'team' ? 'TEAM' : 'ADMIN', action, targetType: 'TeamCategory', targetLabel: label, changes });
const exists = (res, name) => res.status(409).json({ message: `The category "${name}" already exists.` });

export const create = wrap(async (req, res) => {
  const name = upper(req.body.name);
  if (!name) return res.status(400).json({ message: 'Enter a category name.' });

  try {
    const category = await TeamCategory.create({ name });
    done();
    log(req, 'CREATED', name);
    res.status(201).json(category);
  } catch (e) {
    if (e.code === 11000) return exists(res, name);
    throw e;
  }
});

/** Renaming also moves the members, so nobody is left in a category that no longer exists. */
export const update = wrap(async (req, res) => {
  const name = upper(req.body.name);
  if (!name) return res.status(400).json({ message: 'Enter a category name.' });

  const old = await TeamCategory.findById(req.params.id).lean();
  if (!old) return res.status(404).json({ message: 'Category not found.' });

  try {
    await TeamCategory.updateOne({ _id: old._id }, { name });
  } catch (e) {
    if (e.code === 11000) return exists(res, name);
    throw e;
  }
  await TeamMember.updateMany({ teamCategory: old.name }, { teamCategory: name });
  done();
  log(req, 'EDITED', name, { name: { from: old.name, to: name } });
  res.json({ ok: true });
});

export const remove = wrap(async (req, res) => {
  const category = await TeamCategory.findById(req.params.id).lean();
  if (!category) return res.status(404).json({ message: 'Category not found.' });

  const members = await TeamMember.countDocuments({ teamCategory: category.name });
  if (members) {
    return res.status(409).json({ message: `Cannot delete "${category.name}": ${members} member(s) belong to it. Delete or move them first.` });
  }

  await TeamCategory.deleteOne({ _id: category._id });
  done();
  log(req, 'DELETED', category.name);
  res.json({ ok: true });
});
