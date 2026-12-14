import { Router } from 'express';
import { z } from 'zod';
import { accounts, isActive, nameSchema, passwordSchema, usernameSchema } from '../services/accounts/index.js';
import { signToken, sessionUser, requireSession } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { createLimiter, clientIp } from '../utils/rateLimit.js';

const router = Router();

const loginFailures = createLimiter({ max: 5, windowMs: 15 * 60_000 }); // per username
const loginPerIp = createLimiter({ max: 30, windowMs: 15 * 60_000 });
const signupPerIp = createLimiter({ max: 5, windowMs: 60 * 60_000 });
const forgotPerIp = createLimiter({ max: 5, windowMs: 15 * 60_000 });

function limit(limiter, key, message) {
  const r = limiter.check(key);
  if (!r.ok) throw new HttpError(429, `${message} Try again in ${r.minutes} minute${r.minutes === 1 ? '' : 's'}.`);
  limiter.hit(key);
}

const SELF_SERVICE_OFF = 'This needs the Supabase login setup (SUPABASE_URL / SUPABASE_SECRET_KEY on the server).';

// Explains why a correct password still can't log in.
const STATUS_MESSAGES = {
  pending: 'Your account is waiting for admin approval. You can log in once an admin approves it.',
  rejected: 'Your sign-up request was not approved. Please contact your admin.',
  inactive: 'Your account has been deactivated. Please contact your admin.',
};

// POST /api/auth/login { username, password }
router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = z.object({
    username: z.string().trim().min(1, 'Username is required'),
    password: z.string().min(1, 'Password is required'),
  }).parse(req.body);

  const key = username.toLowerCase();
  const locked = loginFailures.check(key);
  if (!locked.ok) {
    throw new HttpError(429, `Too many wrong passwords for this username. Try again in ${locked.minutes} minute${locked.minutes === 1 ? '' : 's'}, or use "Forgot password".`);
  }
  limit(loginPerIp, clientIp(req), 'Too many login attempts from this device.');

  const account = await accounts.findByUsername(username);
  const ok = account && (await accounts.verifyPassword(account, password));
  if (!ok) {
    loginFailures.hit(key);
    throw new HttpError(401, 'Wrong username or password');
  }
  loginFailures.clear(key);
  if (!isActive(account)) throw new HttpError(403, STATUS_MESSAGES[account.status] || STATUS_MESSAGES.inactive);
  res.json({ token: signToken(account), user: sessionUser(account) });
}));

// POST /api/auth/signup { name, username, password } -> account waits for admin approval.
router.post('/signup', asyncHandler(async (req, res) => {
  if (!accounts.selfService) throw new HttpError(503, `Sign up is not available. ${SELF_SERVICE_OFF}`);
  const input = z.object({ name: nameSchema, username: usernameSchema, password: passwordSchema }).parse(req.body);
  limit(signupPerIp, clientIp(req), 'Too many sign-ups from this device.');

  const taken = { error: 'Please check the highlighted fields', fields: { username: `Username "${input.username}" is already taken` } };
  if (await accounts.findByUsername(input.username)) return res.status(400).json(taken);
  try {
    await accounts.create({ ...input, role: 'agent', status: 'pending' });
  } catch (err) {
    if (err.status === 409) return res.status(400).json(taken);
    throw err;
  }
  res.status(201).json({ message: 'Account created. An admin must approve it before you can log in.' });
}));

// POST /api/auth/forgot { username } -> flags a reset request for the admins.
// Always the same answer, so nobody can find out which usernames exist.
router.post('/forgot', asyncHandler(async (req, res) => {
  if (!accounts.selfService) throw new HttpError(503, `Password reset requests are not available. ${SELF_SERVICE_OFF}`);
  const { username } = z.object({ username: z.string().trim().min(1, 'Enter your username').max(60) }).parse(req.body);
  limit(forgotPerIp, clientIp(req), 'Too many requests from this device.');

  const account = await accounts.findByUsername(username);
  if (account && isActive(account) && account.role !== 'admin') {
    await accounts.update(account.id, { resetRequestedAt: new Date().toISOString() });
  }
  res.json({ message: 'If this username exists, your admin has been notified. They will give you a temporary password.' });
}));

// POST /api/auth/change-password { currentPassword, newPassword }
// Also how a user leaves the "must choose a new password" state after an admin reset.
router.post('/change-password', requireSession, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = z.object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: passwordSchema,
  }).parse(req.body);
  if (newPassword === currentPassword) {
    return res.status(400).json({ error: 'Please check the highlighted fields', fields: { newPassword: 'Choose a password different from the current one' } });
  }

  const key = req.user.username.toLowerCase();
  const locked = loginFailures.check(key);
  if (!locked.ok) throw new HttpError(429, `Too many wrong passwords. Try again in ${locked.minutes} minute${locked.minutes === 1 ? '' : 's'}.`);
  const account = await accounts.get(req.user.id, { fresh: true });
  if (!(await accounts.verifyPassword(account, currentPassword))) {
    loginFailures.hit(key);
    return res.status(400).json({ error: 'Please check the highlighted fields', fields: { currentPassword: 'Current password is wrong' } });
  }
  loginFailures.clear(key);

  await accounts.setPassword(account.id, newPassword);
  const updated = await accounts.update(account.id, { mustChangePassword: false, resetRequestedAt: null });
  res.json({ user: sessionUser(updated) });
}));

router.get('/me', requireSession, (req, res) => res.json({ user: req.user }));

// Tells the login page whether sign up / forgot password can be offered.
router.get('/options', (req, res) => res.json({ selfService: accounts.selfService }));

export default router;
