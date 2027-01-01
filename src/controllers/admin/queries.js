/** Admin: questions sent from the public Query page. */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import Query from '../../models/Query.js';
import audit from '../../utils/audit.js';

const log = (action, q, changes) => ({ module: 'ADMIN', action, targetType: 'Query', targetId: q._id, targetLabel: `Query from ${q.name} · ${q.department}`, changes });

export const list = wrap(async (req, res) => res.json(await Query.find().sort('-createdAt').limit(300).lean()));

export const setStatus = wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !['new', 'resolved'].includes(req.body?.status)) {
    return res.status(400).json({ message: 'Invalid request.' });
  }
  const query = await Query.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, lean: true });
  if (query) audit(req, log('EDITED', query, { status: query.status }));
  query ? res.json(query) : res.status(404).json({ message: 'Query not found.' });
});

export const remove = wrap(async (req, res) => {
  const query = await Query.findByIdAndDelete(req.params.id).lean();
  if (query) audit(req, log('DELETED', query));
  res.json({ ok: true });
});
