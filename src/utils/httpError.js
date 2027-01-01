/** An expected failure: the error handler sends `message` with `status`. */
export default class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}
