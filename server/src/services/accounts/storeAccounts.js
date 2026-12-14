import bcrypt from 'bcryptjs';
import { store } from '../store/index.js';
import { HttpError } from '../../middleware/errors.js';
import { newId, nowStamp } from '../../utils/ids.js';

// Fallback when Supabase isn't configured: the old Users tab of the current data store
// (sample data or Zoho Sheet). Only for development: no sign up, no approval queue and
// no forgot-password requests, because that tab has no columns for them.

const toAccount = (u) => u && ({
  id: u.UserID,
  authId: u.UserID,
  username: u.Username,
  name: u.Name,
  role: u.Role,
  status: u.Active === 'No' ? 'inactive' : 'active',
  mustChangePassword: false,
  resetRequestedAt: null,
  approvedBy: null,
  approvedAt: null,
  createdAt: u.CreatedAt,
});

export const storeAccounts = {
  name: `${store.name}-users`,
  selfService: false,

  async list() {
    return (await store.listUsers()).map(toAccount);
  },
  async get(id) {
    return id ? toAccount(await store.getUser(id)) : null;
  },
  async findByUsername(username) {
    return toAccount(await store.findUserByUsername(username));
  },
  async verifyPassword(account, password) {
    const row = await store.getUser(account.id);
    return !!row && bcrypt.compare(password, row.PasswordHash);
  },
  async create({ name, username, password, passwordHash, role = 'agent', status = 'active', id }) {
    if (await store.findUserByUsername(username)) throw new HttpError(409, `Username "${username}" is already taken`);
    return toAccount(await store.createUser({
      UserID: id || newId('U'),
      Name: name,
      Username: username,
      PasswordHash: passwordHash || (await bcrypt.hash(password, 10)),
      Role: role,
      Active: status === 'active' ? 'Yes' : 'No',
      CreatedAt: nowStamp(),
    }));
  },
  async update(id, patch) {
    const row = {};
    if (patch.name !== undefined) row.Name = patch.name;
    if (patch.role !== undefined) row.Role = patch.role;
    if (patch.status !== undefined) row.Active = patch.status === 'active' ? 'Yes' : 'No';
    return toAccount(Object.keys(row).length ? await store.updateUser(id, row) : await store.getUser(id));
  },
  async setPassword(id, password) {
    if (!(await store.updateUser(id, { PasswordHash: await bcrypt.hash(password, 10) }))) throw new HttpError(404, 'User not found');
  },
};
