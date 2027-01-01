/** Admin: platform switches. */
import wrap from '../../utils/wrap.js';
import Settings from '../../models/Settings.js';
import { bust } from '../../utils/cache.js';
import { upper } from '../../utils/helpers.js';
import audit from '../../utils/audit.js';

const OPTIONS = { upsert: true, new: true, lean: true };
const log = (req, label, changes) => audit(req, { module: 'ADMIN', action: 'EDITED', targetType: 'Settings', targetLabel: label, changes });

/** PATCH /admin/settings/registration  { open } */
export const setRegistration = wrap(async (req, res) => {
  const settings = await Settings.findOneAndUpdate({}, { registrationOpen: Boolean(req.body.open) }, OPTIONS);
  bust('settings');
  log(req, 'Student registration', { registrationOpen: settings.registrationOpen });
  res.json(settings);
});

/** PATCH /admin/settings/leaderboard  { visible } */
export const setLeaderboard = wrap(async (req, res) => {
  const settings = await Settings.findOneAndUpdate({}, { leaderboardPublic: Boolean(req.body.visible) }, OPTIONS);
  bust('settings', 'lb');
  log(req, 'Public leaderboard', { leaderboardPublic: settings.leaderboardPublic });
  res.json(settings);
});

/** PATCH /admin/settings/editable | replacement  { open } */
const toggle = (field) => wrap(async (req, res) => {
  const settings = await Settings.findOneAndUpdate({}, { [field]: Boolean(req.body.open) }, OPTIONS);
  bust('settings');
  log(req, field === 'editableWindowOpen' ? 'Editable window' : 'Replacement window', { [field]: settings[field] });
  res.json(settings);
});
export const setEditable = toggle('editableWindowOpen');
export const setReplacement = toggle('replacementWindowOpen');

/** PUT /admin/settings/terms { text } : saving publishes a new version, which every faculty must accept. */
export const setTerms = wrap(async (req, res) => {
  const termsText = upper(req.body.text);
  if (termsText.length < 10 || termsText.length > 20000) return res.status(400).json({ message: 'Write the Terms & Conditions (10 to 20000 characters).' });
  const settings = await Settings.findOneAndUpdate({}, { $set: { termsText }, $inc: { termsVersion: 1 } }, OPTIONS);
  bust('settings');
  log(req, 'Faculty Terms & Conditions', { version: settings.termsVersion });
  res.json(settings);
});
