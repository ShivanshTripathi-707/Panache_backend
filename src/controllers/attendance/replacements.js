/** Replacement queue: used by the attendance panel (permitted faculty). */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import ReplacementRequest from '../../models/ReplacementRequest.js';
import ProofImage from '../../models/ProofImage.js';
import { approveRequest } from '../../services/replacementService.js';
import audit, { personLabel, actorOf } from '../../utils/audit.js';
import { upper } from '../../utils/helpers.js';

const PAGE = 50;
const send = (res, status, message) => res.status(status).json({ message });
const reviewer = (req) => actorOf(req).actorName;

const log = (req, action, r, extra = {}) => audit(req, {
  module: 'REPLACEMENT', action, targetType: 'ReplacementRequest', targetId: r._id, departmentId: r.departmentId,
  targetLabel: `${r.eventName}: ${personLabel(r.oldStudent)} → ${personLabel(r.newStudentData)}`,
  changes: { removed: r.oldStudent, added: { name: r.newStudentData.name, erp: r.newStudentData.erp, enrollment: r.newStudentData.enrollment }, ...extra },
  people: [r.newStudentData.enrollment],
});

/** GET ?status=&page= : an array, newest first, 50 per page. */
export const list = wrap(async (req, res) => {
  const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(req.query.status) ? req.query.status : 'PENDING';
  const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  res.json(await ReplacementRequest.find({ status }).populate('facultyId', 'name email')
    .sort('-createdAt').skip((page - 1) * PAGE).limit(PAGE).lean());
});

export const proof = wrap(async (req, res) => {
  const request = mongoose.isValidObjectId(req.params.id) && await ReplacementRequest.findById(req.params.id, 'proofId').lean();
  const image = request && await ProofImage.findById(request.proofId);
  if (!image) return send(res, 404, 'Image not found.');
  res.set({ 'Content-Type': image.mime, 'Cache-Control': 'private, max-age=300' }).send(image.data);
});

export const approve = wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return send(res, 400, 'Invalid request.');
  const request = await approveRequest(req.params.id, reviewer(req));
  log(req, 'APPROVED', request);
  res.json({ ok: true });
});

export const reject = wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return send(res, 400, 'Invalid request.');
  const reason = upper(req.body?.reason);
  if (reason.length < 3 || reason.length > 300) return send(res, 400, 'Enter the rejection reason (3 to 300 characters).');
  const request = await ReplacementRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'PENDING' },
    { status: 'REJECTED', rejectionReason: reason, reviewedBy: reviewer(req), reviewedAt: new Date() },
  ).lean();
  if (!request) return send(res, 409, 'This request was already reviewed.');
  log(req, 'REJECTED', request, { reason });
  res.json({ ok: true });
});
