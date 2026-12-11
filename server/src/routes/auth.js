import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { store } from '../services/store/index.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = loginSchema.parse(req.body);
  const user = await store.findUserByUsername(username);
  const ok = user && user.Active !== 'No' && (await bcrypt.compare(password, user.PasswordHash));
  if (!ok) throw new HttpError(401, 'Wrong username or password');
  res.json({ token: signToken(user), user: { id: user.UserID, name: user.Name, role: user.Role } });
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

export default router;
