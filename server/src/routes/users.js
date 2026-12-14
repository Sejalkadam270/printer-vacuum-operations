import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { store } from '../services/store/index.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { newId, nowStamp } from '../utils/ids.js';

// User management (admins only; mounted behind requireRole('admin')).
// Admins create agent and warehouse logins, deactivate / reactivate them and reset passwords.
// Admin logins are still created with `npm run user:create`, so an admin can't lock others out here.

const router = Router();
const MANAGED_ROLES = ['agent', 'warehouse'];

const password = z.string().min(8, 'Password: at least 8 characters').max(100);
const publicUser = (u) => ({
  id: u.UserID, name: u.Name, username: u.Username, role: u.Role, active: u.Active !== 'No', createdAt: u.CreatedAt,
});

// GET /api/users -> every login (never the password hash).
router.get('/', asyncHandler(async (req, res) => {
  const users = await store.listUsers();
  res.json(users.map(publicUser).sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name)));
}));

// POST /api/users { name, username, password, role: agent|warehouse }
router.post('/', asyncHandler(async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2, 'Enter the full name').max(80),
    username: z.string().trim().min(3, 'Username: at least 3 characters').max(30)
      .regex(/^[A-Za-z0-9._-]+$/, 'Username: only letters, digits, dot, dash or underscore'),
    password,
    role: z.enum(MANAGED_ROLES, { errorMap: () => ({ message: 'Choose Agent or Warehouse' }) }),
  }).parse(req.body);

  if (await store.findUserByUsername(input.username)) {
    return res.status(400).json({ error: 'Please check the highlighted fields', fields: { username: `Username "${input.username}" is already taken` } });
  }
  const user = await store.createUser({
    UserID: newId('U'),
    Name: input.name,
    Username: input.username,
    PasswordHash: await bcrypt.hash(input.password, 10),
    Role: input.role,
    Active: 'Yes',
    CreatedAt: nowStamp(),
  });
  res.status(201).json(publicUser(user));
}));

// PATCH /api/users/:id { active?: boolean, password?: string } — agent / warehouse logins only.
router.patch('/:id', asyncHandler(async (req, res) => {
  const input = z.object({ active: z.boolean().optional(), password: password.optional() }).parse(req.body);
  const user = await store.getUser(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (!MANAGED_ROLES.includes(user.Role)) throw new HttpError(403, 'Admin logins can only be changed on the server');

  const patch = {};
  if (input.active !== undefined) patch.Active = input.active ? 'Yes' : 'No';
  if (input.password) patch.PasswordHash = await bcrypt.hash(input.password, 10);
  if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to change');
  res.json(publicUser(await store.updateUser(user.UserID, patch)));
}));

export default router;
