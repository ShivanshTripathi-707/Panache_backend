/**
 * utils/wrap.js
 * Wraps an async controller so a thrown error reaches the central error handler
 * (no try/catch needed in every controller).
 */
export default (handler) => (req, res, next) => handler(req, res, next).catch(next);
