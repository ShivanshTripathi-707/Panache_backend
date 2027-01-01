/**
 * middleware/errorHandler.js
 * The ONE place where unexpected errors become a clear JSON message for the browser.
 */

// Which unique field was duplicated -> sentence shown to the user
const DUPLICATE = {
  email: 'This email is already registered.',
  enrollment: 'This enrollment number is already registered.',
  erp: 'This ERP number is already registered.',
  name: 'A record with this name already exists.',
  teamName: 'A team with this name already exists in this event.',
  'members.studentId': 'This student is already in a team for this event.',
  oldStudentId: 'A replacement request for this student and event is already pending.',
};

import HttpError from '../utils/httpError.js';

export default (err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
  if (err?.type === 'entity.too.large') return res.status(413).json({ message: 'The upload is too large (image limit is 5 MB).' });

  // Duplicate value in a unique field
  if (err?.code === 11000) {
    const keys = Object.keys(err.keyPattern || {});
    const field = keys.find((k) => DUPLICATE[k] && k !== 'eventId') || keys[0] || (String(err.message).match(/index: (\w+?)_1/) || [])[1];
    return res.status(409).json({ message: DUPLICATE[field] || 'This record already exists.' });
  }

  // A model rule failed (bad email, phone...)
  if (err?.name === 'ValidationError') {
    const first = Object.values(err.errors)[0];
    return res.status(400).json({ message: first?.kind === 'required' ? `${first.path} is required.` : first?.message || 'Invalid data.' });
  }

  if (err?.name === 'CastError') return res.status(400).json({ message: 'Invalid request.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid request data.' });

  console.error(err);
  res.status(500).json({ message: 'Something went wrong on the server. Please try again, or email the student council if it continues.' });
};
