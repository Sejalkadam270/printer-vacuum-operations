import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config/env.js';
import { supabaseAccounts } from './supabaseAccounts.js';
import { storeAccounts } from './storeAccounts.js';

// Every login-related read and write goes through `accounts`.
// Account shape: { id (user code used in reports), username, name, role, status, mustChangePassword, ... }
// status: pending (signed up, waiting for an admin) | active | inactive (deactivated) | rejected
export const supabaseConfigured = !!(config.supabase.url && config.supabase.secretKey);
export const accounts = supabaseConfigured ? supabaseAccounts : storeAccounts;

if (!supabaseConfigured && process.env.NODE_ENV === 'production') {
  console.warn('SUPABASE_URL / SUPABASE_SECRET_KEY are not set: logins use the old Users tab and sign up is off.');
}

// Everyone who may appear on a report: current logins plus, as inactive, people who exist only in
// the old Users tab. For showing names; the tab may be removed one day, so failing to read it is fine.
export async function listPeople() {
  if (!supabaseConfigured) return accounts.list();
  const [current, old] = await Promise.all([
    accounts.list(),
    storeAccounts.list().catch((err) => {
      console.warn('Could not read old user names:', err.message);
      return [];
    }),
  ]);
  const known = new Set(current.map((a) => a.id));
  return [...current, ...old.filter((a) => !known.has(a.id)).map((a) => ({ ...a, status: 'inactive' }))];
}

export const isActive =(a) => a?.status === 'active';

export const usernameSchema = z.string().trim()
  .min(3, 'Username: at least 3 characters')
  .max(30, 'Username: at most 30 characters')
  .regex(/^[A-Za-z0-9._-]+$/, 'Username: only letters, digits, dot, dash or underscore');
export const passwordSchema = z.string().min(8, 'Password: at least 8 characters').max(72, 'Password: at most 72 characters');
export const nameSchema = z.string().trim().min(2, 'Enter the full name').max(80);

// Temporary password an admin hands out, e.g. "Kp7m-Q4tz-R8wd" (no look-alike characters).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export function temporaryPassword() {
  const pick = (n) => Array.from({ length: n }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return `${pick(4)}-${pick(4)}-${pick(4)}`;
}

// What the admin Users page sees (never passwords).
export const publicAccount = (a) => ({
  id: a.id,
  name: a.name,
  username: a.username,
  role: a.role,
  status: a.status,
  active: isActive(a),
  mustChangePassword: a.mustChangePassword,
  resetRequestedAt: a.resetRequestedAt,
  approvedAt: a.approvedAt,
  createdAt: a.createdAt,
});
