import { createClient } from '@supabase/supabase-js';
import { config } from '../../config/env.js';
import { HttpError } from '../../middleware/errors.js';

// Logins stored in Supabase: Supabase Auth keeps the passwords, the `profiles` table
// keeps username, role, status and the user code that reports in the Sheet refer to.
// Only this server talks to Supabase (with the secret key); the website never does.

const CLIENT_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const COLUMNS = 'id, username, name, role, status, user_code, must_change_password, reset_requested_at, approved_by, approved_at, created_at';
const CACHE_MS = 15_000; // how long a looked-up user is reused (deactivation applies within this time)

let adminClient;
const db = () => (adminClient ||= createClient(config.supabase.url, config.supabase.secretKey, CLIENT_OPTIONS));

// Supabase needs an email per account. People only ever use their username, so the email is
// a hidden address made from it (hex keeps any allowed username valid). Nothing is ever sent to it.
export const hiddenEmail = (username) =>
  `u${Buffer.from(String(username).trim().toLowerCase(), 'utf8').toString('hex')}@users.ops-app.invalid`;

const toAccount = (p) => p && ({
  id: p.user_code,
  authId: p.id,
  username: p.username,
  name: p.name,
  role: p.role,
  status: p.status,
  mustChangePassword: !!p.must_change_password,
  resetRequestedAt: p.reset_requested_at,
  approvedBy: p.approved_by,
  approvedAt: p.approved_at,
  createdAt: p.created_at,
});

const FIELD_MAP = {
  name: 'name', role: 'role', status: 'status', mustChangePassword: 'must_change_password',
  resetRequestedAt: 'reset_requested_at', approvedBy: 'approved_by', approvedAt: 'approved_at', id: 'user_code',
};

function fail(error, what) {
  const err = new Error(`Supabase ${what} failed: ${error.message || error.code || error}`);
  err.status = 502;
  throw err;
}

const cache = new Map(); // user code -> { at, account }
const remember = (a) => (a && cache.set(a.id, { at: Date.now(), account: a }), a);

export const supabaseAccounts = {
  name: 'supabase',
  selfService: true, // sign up, forgot password and forced password changes are available

  async list() {
    const { data, error } = await db().from('profiles').select(COLUMNS).order('created_at');
    if (error) fail(error, 'reading users');
    return data.map((p) => remember(toAccount(p)));
  },

  async get(id, { fresh = false } = {}) {
    if (!id) return null;
    const hit = cache.get(id);
    if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.account;
    const { data, error } = await db().from('profiles').select(COLUMNS).eq('user_code', id).maybeSingle();
    if (error) fail(error, 'reading a user');
    if (!data) cache.delete(id);
    return remember(toAccount(data));
  },

  async findByUsername(username) {
    const wanted = String(username || '').trim().toLowerCase();
    if (!wanted) return null;
    // ilike = case-insensitive; escape the LIKE wildcards that usernames may contain (_).
    const pattern = wanted.replace(/[\\%_]/g, (c) => `\\${c}`);
    const { data, error } = await db().from('profiles').select(COLUMNS).ilike('username', pattern);
    if (error) fail(error, 'finding a user');
    return remember(toAccount(data.find((p) => p.username.toLowerCase() === wanted)) || null);
  },

  // true / false for the password. Uses a throwaway client so no session is kept.
  async verifyPassword(account, password) {
    const client = createClient(config.supabase.url, config.supabase.secretKey, CLIENT_OPTIONS);
    const { error } = await client.auth.signInWithPassword({ email: hiddenEmail(account.username), password });
    if (!error) {
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
      return true;
    }
    if (error.code === 'invalid_credentials' || error.status === 400) return false;
    if (error.status === 429) throw new HttpError(429, 'Too many login attempts. Please wait a few minutes and try again.');
    return fail(error, 'checking the password');
  },

  // Creates the Supabase login; the database trigger adds the profile (agent, pending), then
  // the requested role / status / user code are applied. Rolled back if that last step fails.
  async create({ name, username, password, passwordHash, role = 'agent', status = 'pending', mustChangePassword = false, id }) {
    const attrs = { email: hiddenEmail(username), email_confirm: true, user_metadata: { username, name } };
    if (passwordHash) attrs.password_hash = passwordHash;
    else attrs.password = password;
    const { data, error } = await db().auth.admin.createUser(attrs);
    if (error) {
      if (error.code === 'email_exists' || /already (been )?registered|already exists/i.test(error.message)) {
        throw new HttpError(409, `Username "${username}" is already taken`);
      }
      if (error.code === 'weak_password') throw new HttpError(400, error.message);
      fail(error, 'creating the login');
    }
    const authId = data.user.id;
    const row = { role, status, must_change_password: mustChangePassword };
    if (id) row.user_code = id;
    const { data: profile, error: upErr } = await db().from('profiles').update(row).eq('id', authId).select(COLUMNS).single();
    if (upErr) {
      await db().auth.admin.deleteUser(authId).catch(() => {});
      fail(upErr, 'saving the new user');
    }
    return remember(toAccount(profile));
  },

  async update(id, patch) {
    const row = {};
    for (const [k, v] of Object.entries(patch)) if (FIELD_MAP[k] && v !== undefined) row[FIELD_MAP[k]] = v;
    cache.delete(id);
    const { data, error } = await db().from('profiles').update(row).eq('user_code', id).select(COLUMNS).maybeSingle();
    if (error) fail(error, 'updating a user');
    return remember(toAccount(data));
  },

  async setPassword(id, password) {
    const account = await this.get(id, { fresh: true });
    if (!account) throw new HttpError(404, 'User not found');
    const { error } = await db().auth.admin.updateUserById(account.authId, { password });
    if (error) {
      if (error.code === 'weak_password') throw new HttpError(400, error.message);
      fail(error, 'changing the password');
    }
  },
};
