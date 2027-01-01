/**
 * utils/helpers.js
 * Small, dependency-free helpers.
 */

/** Copies only the listed keys from an object (stops clients from setting fields we did not allow). */
export const pick = (object, keys) =>
  Object.fromEntries(keys.filter((key) => object[key] !== undefined).map((key) => [key, object[key]]));

/** Any value -> trimmed string ('' for null / undefined). */
export const str = (value) => String(value ?? '').trim();

/** Normalises a name for comparing: 'Computer Science & App' == 'computer science and app'. */
export const norm = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');

/** Trimmed UPPERCASE text. Used for every user-entered value except emails, passwords, tokens and URLs. */
export const upper = (value) => str(value).toUpperCase();

/** Escapes text so it can be used safely inside a RegExp. */
export const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
