/**
 * config/env.js
 * Reads every environment variable ONCE and exposes it as a single object,
 * so the rest of the code never touches process.env directly.
 */
import 'dotenv/config';

const e = process.env;

// ---- Secrets must exist and be strong. Weak ones only warn in development, but stop the server in production. ----
const PLACEHOLDER = /change_me/i;

if (!e.JWT_SECRET) throw new Error('JWT_SECRET is missing in backend/.env');

const problems = [];
if (e.JWT_SECRET.length < 32 || PLACEHOLDER.test(e.JWT_SECRET)) {
  problems.push('JWT_SECRET is weak: use a random value of at least 32 characters (anyone who guesses it can forge a login).');
}
for (const name of ['ADMIN_PASSWORD', 'TEAM_PANEL_PASSWORD', 'LEADERBOARD_PANEL_PASSWORD', 'ATTENDANCE_PANEL_PASSWORD', 'WEBHOOK_SECRET']) {
  if (!e[name] || PLACEHOLDER.test(e[name])) problems.push(`${name} still has the example value: change it.`);
}
if (problems.length) {
  if (e.NODE_ENV === 'production') throw new Error(`Unsafe configuration:\n - ${problems.join('\n - ')}`);
  console.warn(`\n[security warning] change these before going live:\n - ${problems.join('\n - ')}\n`);
}

// The monitoring dashboard is optional: it stays switched off rather than stopping the server.
let monitor = { id: e.MONITOR_ID, password: e.MONITOR_PASSWORD };
if (e.NODE_ENV === 'production' && PLACEHOLDER.test(e.MONITOR_PASSWORD || '')) {
  console.warn('[security warning] MONITOR_PASSWORD has the example value: the monitoring dashboard is disabled.');
  monitor = {};
}

export default {
  monitor,
  port: Number(e.PORT) || 5000,
  mongo: e.MONGO_URI,
  jwt: e.JWT_SECRET,
  tokenKey: e.TOKEN_ENCRYPTION_KEY,   // optional: a separate key that encrypts the login cookie
  client: e.CLIENT_URL,
  prod: e.NODE_ENV === 'production',

  // Fixed credentials for the admin, team and leaderboard panels
  admin: { id: e.ADMIN_ID, password: e.ADMIN_PASSWORD },
  team: { id: e.TEAM_PANEL_ID, password: e.TEAM_PANEL_PASSWORD },
  lb: { id: e.LEADERBOARD_PANEL_ID, password: e.LEADERBOARD_PANEL_PASSWORD },

  // Shared secret used by the Google Form (Apps Script) webhook
  webhookSecret: e.WEBHOOK_SECRET,
  council: e.COUNCIL_EMAIL || 'studentcouncil@vgu.ac.in',

  attendance: { id: e.ATTENDANCE_PANEL_ID, password: e.ATTENDANCE_PANEL_PASSWORD },
  eventTz: e.EVENT_TIMEZONE || 'Asia/Kolkata',
  push: { publicKey: e.VAPID_PUBLIC_KEY, privateKey: e.VAPID_PRIVATE_KEY, subject: e.VAPID_SUBJECT || `mailto:${e.COUNCIL_EMAIL || 'studentcouncil@vgu.ac.in'}` },

  // Email (see config/mailer.js). The BREVO_* names from older setups still work.
  mail: {
    provider: (e.MAIL_PROVIDER || '').toLowerCase(),
    fallback: (e.MAIL_FALLBACK_PROVIDER || '').toLowerCase(),
    from: e.MAIL_FROM,
    smtp: {
      host: e.SMTP_HOST || e.BREVO_SMTP_HOST,
      port: Number(e.SMTP_PORT || e.BREVO_SMTP_PORT) || 587,
      secure: e.SMTP_SECURE ? e.SMTP_SECURE === 'true' : Number(e.SMTP_PORT || e.BREVO_SMTP_PORT) === 465,
      user: e.SMTP_USER || e.BREVO_SMTP_USER,
      pass: e.SMTP_PASS || e.BREVO_SMTP_PASS,
    },
    brevoKey: e.BREVO_API_KEY,
    brevoUrl: e.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email',
    resendKey: e.RESEND_API_KEY,
    sendgridKey: e.SENDGRID_API_KEY,
    mailgunKey: e.MAILGUN_API_KEY,
    mailgunDomain: e.MAILGUN_DOMAIN,
    mailgunUrl: e.MAILGUN_API_URL || 'https://api.mailgun.net',
    mailjetKey: e.MAILJET_API_KEY,
    mailjetSecret: e.MAILJET_SECRET_KEY,
    postmarkToken: e.POSTMARK_TOKEN,
    webhookUrl: e.MAIL_WEBHOOK_URL,
    webhookToken: e.MAIL_WEBHOOK_TOKEN,
  },
};
