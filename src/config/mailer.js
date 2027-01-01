/**
 * config/mailer.js
 * Provider-agnostic email. MAIL_PROVIDER = smtp | resend | sendgrid | mailgun | mailjet | postmark | brevo | webhook
 * MAIL_FALLBACK_PROVIDER (optional) is tried when the first one fails.
 */
import nodemailer from 'nodemailer';
import env from './env.js';

const cfg = env.mail;
const TIMEOUT = 20000;

/** Splits  'Panache Events <a@b.com>'  into { name, email }. */
const parseFrom = (text = '') => {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(text);
  return match
    ? { name: match[1].trim() || 'Panache Events', email: match[2].trim() }
    : { name: 'Panache Events', email: text.trim() };
};

const post = async (url, headers, body) => {
  const form = body instanceof URLSearchParams;
  const response = await fetch(url, {
    method: 'POST',
    headers: { ...(!form && { 'content-type': 'application/json' }), accept: 'application/json', ...headers },
    body: form ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) {
    const text = (await response.text().catch(() => '')).slice(0, 300);
    throw Object.assign(new Error(text || `HTTP ${response.status}`), { status: response.status });
  }
};

const basic = (user, pass) => `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
let transport;
const smtp = () =>
  (transport ??= nodemailer.createTransport({
    pool: true,
    host: cfg.smtp.host,
    port: cfg.smtp.port,
    secure: cfg.smtp.secure,              // false = STARTTLS is used when the server offers it
    auth: { user: cfg.smtp.user, pass: cfg.smtp.pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: TIMEOUT,
  }));

/** name -> { ready, send({ to, subject, html }) } */
const PROVIDERS = {
  smtp: {
    ready: () => cfg.smtp.host && cfg.smtp.user && cfg.smtp.pass,
    send: (m) => smtp().sendMail({ from: cfg.from, ...m }),
  },
  brevo: {
    ready: () => cfg.brevoKey,
    send: (m) => post(cfg.brevoUrl, { 'api-key': cfg.brevoKey },
      { sender: parseFrom(cfg.from), to: [{ email: m.to }], subject: m.subject, htmlContent: m.html }),
  },
  resend: {
    ready: () => cfg.resendKey,
    send: (m) => post('https://api.resend.com/emails', { authorization: `Bearer ${cfg.resendKey}` },
      { from: cfg.from, to: [m.to], subject: m.subject, html: m.html }),
  },
  sendgrid: {
    ready: () => cfg.sendgridKey,
    send: (m) => post('https://api.sendgrid.com/v3/mail/send', { authorization: `Bearer ${cfg.sendgridKey}` },
      { personalizations: [{ to: [{ email: m.to }] }], from: parseFrom(cfg.from), subject: m.subject, content: [{ type: 'text/html', value: m.html }] }),
  },
  mailgun: {
    ready: () => cfg.mailgunKey && cfg.mailgunDomain,
    send: (m) => post(`${cfg.mailgunUrl}/v3/${cfg.mailgunDomain}/messages`, { authorization: basic('api', cfg.mailgunKey) },
      new URLSearchParams({ from: cfg.from, to: m.to, subject: m.subject, html: m.html })),
  },
  mailjet: {
    ready: () => cfg.mailjetKey && cfg.mailjetSecret,
    send: (m) => {
      const from = parseFrom(cfg.from);
      return post('https://api.mailjet.com/v3.1/send', { authorization: basic(cfg.mailjetKey, cfg.mailjetSecret) },
        { Messages: [{ From: { Email: from.email, Name: from.name }, To: [{ Email: m.to }], Subject: m.subject, HTMLPart: m.html }] });
    },
  },
  postmark: {
    ready: () => cfg.postmarkToken,
    send: (m) => post('https://api.postmarkapp.com/email', { 'x-postmark-server-token': cfg.postmarkToken },
      { From: cfg.from, To: m.to, Subject: m.subject, HtmlBody: m.html }),
  },
  webhook: {
    ready: () => cfg.webhookUrl,
    send: (m) => post(cfg.webhookUrl, cfg.webhookToken ? { authorization: `Bearer ${cfg.webhookToken}` } : {}, { from: cfg.from, ...m }),
  },
};

// Old .env files (only BREVO_* values) keep working without MAIL_PROVIDER
const primary = cfg.provider || (cfg.brevoKey ? 'brevo' : 'smtp');
const chain = [...new Set([primary, cfg.fallback])].filter((name) => PROVIDERS[name]?.ready());

export const mailMode = () => chain[0] || 'none';

export const explainMailError = (e) => {
  const msg = String(e?.message || e);
  if (e?.code === 'EAUTH' || e?.responseCode === 535) return 'The SMTP server rejected the login. Check SMTP_USER and SMTP_PASS.';
  if (['ETIMEDOUT', 'ECONNECTION', 'ECONNREFUSED', 'ESOCKET', 'ENOTFOUND', 'EDNS'].includes(e?.code)) {
    return 'Could not connect to the SMTP server. The host may block SMTP ports: use an HTTPS provider (MAIL_PROVIDER).';
  }
  if (e?.status === 401 || e?.status === 403) return `The email provider refused the request (check the API key, sender and IP rules). ${msg}`;
  return msg === 'fetch failed' ? 'Could not reach the email provider.' : msg;
};

/** Sends ONE email through the provider chain. Throws when every provider fails. */
export const sendMail = async (message) => {
  if (!cfg.from) throw new Error('MAIL_FROM is empty. Set it to a sender your provider has verified.');
  if (!chain.length) throw new Error(`Email is not configured for MAIL_PROVIDER="${primary}". Check backend/.env and restart.`);

  let failure;
  for (const name of chain) {
    try {
      return await PROVIDERS[name].send(message);
    } catch (e) {
      failure = e;
      console.error(`mail provider ${name} failed:`, explainMailError(e));
    }
  }
  throw failure;
};

/** Sends many emails in small parallel groups. Never throws; callers do NOT await it. */
export const sendMany = async (list) => {
  for (let i = 0; i < list.length; i += 5) {
    await Promise.all(list.slice(i, i + 5).map((message) =>
      sendMail(message).catch((e) => console.error('mail FAILED ->', message.to, '|', explainMailError(e)))));
  }
};

export const verifyMail = async () => {
  if (!chain.length) return 'Email NOT configured: set MAIL_PROVIDER and its keys in backend/.env';
  if (chain[0] !== 'smtp') return `Email configured (${chain.join(' -> ')})`;
  try {
    await smtp().verify();
    return 'Email ready (SMTP)';
  } catch (e) {
    return `Email NOT working: ${explainMailError(e)}`;
  }
};
