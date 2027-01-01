/**
 * utils/emailTemplates.js
 * HTML for the emails the system sends.
 */
import env from '../config/env.js';

/** Escapes user text before putting it in HTML. */
const esc = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Welcome email for a student. The ERP number is their login secret, so it is not written in the email. */
export const welcomeStudent = ({ name, email, registrations = [] }) => {
  const events = registrations.map((r) => r.eventName).filter(Boolean);
  const link = env.client ? `${env.client.replace(/\/$/, '')}/student/login` : '';
  return {
    subject: 'Welcome to Panache',
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#10121a;color:#eceef5;border-radius:12px">
<h2 style="color:#ffb84d;margin-top:0">Welcome, ${esc(name)}</h2>
<p>You are registered for Panache.</p>
${events.length ? `<h3 style="color:#3dd6f5">Your events</h3><ul>${events.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
<p><b>Login ID:</b> ${esc(email)}<br><b>Password:</b> your ERP number</p>
${link ? `<p><a style="color:#ffb84d" href="${esc(link)}">Open your student dashboard</a> and tap "Enable alerts" to get a reminder before your events.</p>` : ''}
<p>Questions? Email <a style="color:#ffb84d" href="mailto:${esc(env.council)}">${esc(env.council)}</a>.</p>
<p style="color:#8d93a8;font-size:12px">Panache Event Team</p></div>`,
  };
};

/** Welcome email with the login details and the current Terms & Conditions. */
export const welcomeFaculty = (name, { email, password, terms } = {}) => ({
  subject: 'Welcome to the Panache website',
  html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#10121a;color:#eceef5;border-radius:12px">
<h2 style="color:#ffb84d;margin-top:0">Welcome, ${esc(name)}</h2>
<p>You have been <b>successfully added</b> to the Panache website.</p>
<p><b>Login ID:</b> ${esc(email || 'your college email ID')}<br><b>Password:</b> ${password ? esc(password) : 'the password you were given (or submitted in the form)'}</p>
<h3 style="color:#3dd6f5">Important guidelines</h3>
<ol>
  <li>Do not share your ID and password with anyone.</li>
  <li>Please add only students of <b>your own department</b>.</li>
  <li>For any issue, email the student council at <a style="color:#ffb84d" href="mailto:${esc(env.council)}">${esc(env.council)}</a>.</li>
</ol>
${terms ? `<h3 style="color:#3dd6f5">Terms &amp; Conditions</h3><p style="white-space:pre-wrap">${esc(terms)}</p>` : ''}
<p style="color:#8d93a8;font-size:12px">Panache Event Team</p></div>`,
});
