/** POST /admin/mail/test : sends a real test email and returns the real reason if it fails. */
import wrap from '../../utils/wrap.js';
import { sendMail, explainMailError } from '../../config/mailer.js';
import { str } from '../../utils/helpers.js';
import { isEmail } from '../../utils/validators.js';
import audit from '../../utils/audit.js';

export const test = wrap(async (req, res) => {
  const to = str(req.body.to).toLowerCase();
  if (!isEmail(to)) return res.status(400).json({ message: 'Enter a valid email address to send the test to (it must contain @).' });

  try {
    await sendMail({ to, subject: 'Panache test email', html: '<p>This is a test email from the Panache website. Email is working.</p>' });
    audit(req, { module: 'ADMIN', action: 'EMAIL_SENT', targetType: 'Mail', targetLabel: `Test email to ${to}` });
    res.json({ ok: true, message: `Test email sent to ${to}. Check the inbox (and spam).` });
  } catch (e) {
    res.status(502).json({ message: `Email failed: ${explainMailError(e)}` });
  }
});
