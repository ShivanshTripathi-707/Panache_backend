/** GET / POST /admin/students/welcome-emails */
import wrap from '../../utils/wrap.js';
import { welcomeStatus, startBatch, MAX_PER_RUN } from '../../services/welcomeService.js';
import { mailMode } from '../../config/mailer.js';
import audit, { actorOf, personLabel } from '../../utils/audit.js';

export const status = wrap(async (req, res) => res.set('Cache-Control', 'no-store').json(await welcomeStatus()));

export const send = wrap(async (req, res) => {
  const count = Number(req.body?.count);
  if (!Number.isInteger(count) || count < 1 || count > MAX_PER_RUN) {
    return res.status(400).json({ message: `Enter how many students to email (1 to ${MAX_PER_RUN}).` });
  }
  if (mailMode() === 'none') return res.status(400).json({ message: 'Email is not configured. Set MAIL_PROVIDER and its keys first.' });

  const actor = actorOf(req);
  const result = await startBatch(count, (run, students) => {
    if (!students.length) return;
    audit(req, {
      module: 'ADMIN', action: 'EMAIL_SENT', targetType: 'Student',
      targetLabel: `Welcome emails: ${run.sent} sent, ${run.failed} failed`,
      changes: { students: students.map(personLabel) }, people: students.map(personLabel),
    }, actor);
  });
  if (result.busy) return res.status(409).json({ message: 'A batch is already being sent. Wait for it to finish.' });
  res.status(202).json({ ok: true, run: result.run });
});
