import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { accounts, isActive } from '../services/accounts/index.js';

export function signToken(account) {
  return jwt.sign(
    { sub: account.id, name: account.name, role: account.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export const sessionUser = (a) => ({
  id: a.id,
  name: a.name,
  username: a.username,
  role: a.role,
  mustChangePassword: !!a.mustChangePassword,
});

// Checks the login token and that the account is still active (deactivated, rejected or
// removed users are logged out). Role and name always come from the account, not the token.
// After an admin password reset the user must choose a new password first: every route
// except the ones built with allowPasswordChange answers 403 PASSWORD_CHANGE_REQUIRED.
function authenticate({ allowPasswordChange = false } = {}) {
  return async (req, res, next) => {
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
      const account = await accounts.get(payload.sub);
      if (!account || !isActive(account)) return res.status(401).json({ error: 'Please log in again' });
      req.user = sessionUser(account);
      if (account.mustChangePassword && !allowPasswordChange) {
        return res.status(403).json({ error: 'Please choose a new password first', code: 'PASSWORD_CHANGE_REQUIRED' });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAuth = authenticate();
// For /auth/me and /auth/change-password, which must work while a password change is pending.
export const requireSession = authenticate({ allowPasswordChange: true });

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
}
