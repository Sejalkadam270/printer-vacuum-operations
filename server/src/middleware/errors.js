import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wraps async route handlers so thrown errors reach the error handler.
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function validate(schema, value) {
  return schema.parse(value);
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Please check the highlighted fields',
      fields: Object.fromEntries(err.issues.map((i) => [i.path.join('.'), i.message])),
    });
  }
  const status = err.status || 500;
  // HttpError messages are written for users (even 503 "not available"); other 5xx errors
  // (Zoho, Supabase, bugs) can contain internal details, so they get a generic message.
  const expose = err instanceof HttpError || status < 500;
  if (!expose) console.error(err);
  res.status(status).json({ error: expose ? err.message : 'Something went wrong on the server' });
}
