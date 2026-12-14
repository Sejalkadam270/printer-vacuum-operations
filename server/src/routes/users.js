import { Router } from 'express';
import { z } from 'zod';
import {
  accounts, nameSchema, passwordSchema, publicAccount, temporaryPassword, usernameSchema,
} from '../services/accounts/index.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';

// User management (admins only; mounted behind requireRole('admin')).
// Approve / reject sign-ups, create logins, change roles, deactivate / reactivate and reset
// passwords. Admin logins can't be changed here, so an admin can't lock other admins out.

const router = Router();
const MANAGED_ROLES = ['agent', 'warehouse'];
const STATUSES = ['active', 'inactive', 'rejected'];
const roleSchema = z.enum(MANAGED_ROLES, { errorMap: () => ({ message: 'Choose Agent or Warehouse' }) });

// Pending sign-ups first, then reset requests, then everyone else by role and name.
const rank = (u) => (u.status === 'pending' ? 0 : u.resetRequestedAt && u.status === 'active' ? 1 : 2);

// GET /api/users -> every login (never passwords).
router.get('/', asyncHandler(async (req, res) => {
  const users = (await accounts.list()).map(publicAccount);
  res.json(users.sort((a, b) => rank(a) - rank(b) || a.role.localeCompare(b.role) || a.name.localeCompare(b.name)));
}));

// POST /api/users { name, username, password, role } -> active login; the person must pick
// their own password at the first login (the admin knows this one).
router.post('/', asyncHandler(async (req, res) => {
  const input = z.object({ name: nameSchema, username: usernameSchema, password: passwordSchema, role: roleSchema }).parse(req.body);
  const taken = { error: 'Please check the highlighted fields', fields: { username: `Username "${input.username}" is already taken` } };
  if (await accounts.findByUsername(input.username)) return res.status(400).json(taken);
  try {
    const account = await accounts.create({
      ...input,
      status: 'active',
      mustChangePassword: accounts.selfService,
    });
    const approved = await accounts.update(account.id, { approvedBy: req.user.id, approvedAt: new Date().toISOString() });
    res.status(201).json(publicAccount(approved || account));
  } catch (err) {
    if (err.status === 409) return res.status(400).json(taken);
    throw err;
  }
}));

async function managedAccount(req) {
  const account = await accounts.get(req.params.id, { fresh: true });
  if (!account) throw new HttpError(404, 'User not found');
  if (account.id === req.user.id) throw new HttpError(403, "You can't change your own login here");
  if (!MANAGED_ROLES.includes(account.role)) throw new HttpError(403, 'Admin logins can only be changed on the server');
  return account;
}

// PATCH /api/users/:id { status?, role? }
//   approve:  { status: 'active', role }      reject: { status: 'rejected' }
//   deactivate / reactivate: { status: 'inactive' | 'active' }     change role: { role }
router.patch('/:id', asyncHandler(async (req, res) => {
  const input = z.object({
    status: z.enum(STATUSES).optional(),
    role: roleSchema.optional(),
    // Back-compat with the old page: { active: true|false }
    active: z.boolean().optional(),
  }).parse(req.body);
  const account = await managedAccount(req);

  const patch = {};
  const status = input.status || (input.active === undefined ? undefined : input.active ? 'active' : 'inactive');
  if (status && status !== account.status) {
    patch.status = status;
    if (account.status === 'pending' && status === 'active') {
      patch.approvedBy = req.user.id;
      patch.approvedAt = new Date().toISOString();
    }
  }
  if (input.role && input.role !== account.role) patch.role = input.role;
  if (!Object.keys(patch).length) return res.json(publicAccount(account));
  res.json(publicAccount(await accounts.update(account.id, patch)));
}));

// POST /api/users/:id/reset-password -> { temporaryPassword }, shown to the admin once.
// The user logs in with it and must choose a new password straight away.
router.post('/:id/reset-password', asyncHandler(async (req, res) => {
  const account = await managedAccount(req);
  const password = temporaryPassword();
  await accounts.setPassword(account.id, password);
  const updated = await accounts.update(account.id, { mustChangePassword: true, resetRequestedAt: null });
  res.json({ user: publicAccount(updated || account), temporaryPassword: password });
}));

export default router;
