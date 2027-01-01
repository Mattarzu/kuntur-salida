export class TrailError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "TrailError";
    this.code = code;
  }
}
