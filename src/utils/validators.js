/**
 * utils/validators.js
 * ONE definition of every input rule. Models, services and controllers all import from here,
 * so an email / phone / ERP is judged the same way everywhere.
 */

/** Needs exactly one @ with text before it, and a dot + 2 letters after it. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Letters, numbers, / and - only (e.g. 25TEC2CS741). */
export const ENROLLMENT_RE = /^[A-Za-z0-9/-]{3,30}$/;

export const isEmail = (value) => {
  const text = String(value ?? '').trim();
  return text.length <= 254 && EMAIL_RE.test(text);
};

/** Strict: exactly 10 digits, nothing else (no +91, no spaces, no letters). */
export const isPhone = (value) => /^[0-9]{10}$/.test(String(value ?? ''));

/** Digits only, 1..max long. Used for the ERP number. */
export const isDigits = (value, max = 20) => new RegExp(`^[0-9]{1,${max}}$`).test(String(value ?? ''));

/**
 * Lenient phone clean-up used ONLY for Google Form entries (people paste +91 / spaces there).
 * Returns the 10 digits, or '' when the number cannot be a valid Indian mobile number.
 */
export const normalizeFormPhone = (value) => {
  const text = String(value ?? '').trim().replace(/[\s-]/g, '');
  const match = /^(?:\+91|91|0)?([0-9]{10})$/.exec(text);
  return match ? match[1] : '';
};

/** Shared, human-readable messages for the rules above. */
export const MSG = {
  email: 'Enter a valid email address (it must contain @).',
  phone: 'Phone number must be exactly 10 digits (numbers only).',
  erp: 'ERP number must contain numbers only.',
  enrollment: 'Enter a valid enrollment number (letters and numbers only).',
};
