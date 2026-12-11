import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { store } from '../services/store/index.js';

export function signToken(user) {
  return jwt.sign(
    { sub: user.UserID, name: user.Name, role: user.Role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not logged in' });
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Session expired, please log in again' });
  }
  try {
    // The user must still exist and be active in the current data store
    // (blocks deactivated users and logins left over from sample-data mode).
    const user = await store.getUser(payload.sub);
    if (!user || user.Active === 'No') return res.status(401).json({ error: 'Please log in again' });
    req.user = { id: user.UserID, name: user.Name, role: user.Role };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
}
