// One-time copy of the logins in the Users tab (current DATA_SOURCE) into Supabase.
// Usage: npm run users:migrate            (dry run: only shows what would happen)
//        npm run users:migrate -- --apply
//
// Each user keeps their user code (so their reports stay theirs), role, active state and,
// if Supabase accepts the old bcrypt hash, their current password. If the hash isn't
// accepted, the account gets a random password and an admin resets it from the Users page.
// Users already in Supabase (same username) are skipped, so running it twice is safe.

import crypto from 'node:crypto';
import { store } from '../src/services/store/index.js';
import { supabaseConfigured } from '../src/services/accounts/index.js';
import { supabaseAccounts } from '../src/services/accounts/supabaseAccounts.js';

const apply = process.argv.includes('--apply');

if (!supabaseConfigured) {
  console.error('✗ Set SUPABASE_URL and SUPABASE_SECRET_KEY in server/.env first.');
  process.exit(1);
}

const users = await store.listUsers();
console.log(`${users.length} user(s) in the ${store.name} store. ${apply ? 'Copying…' : 'Dry run (add -- --apply to copy).'}\n`);

let created = 0;
for (const u of users) {
  const label = `${u.Username} (${u.Role}, ${u.UserID})`;
  if (await supabaseAccounts.findByUsername(u.Username)) {
    console.log(`- skip   ${label}: already in Supabase`);
    continue;
  }
  if (!apply) {
    console.log(`- copy   ${label}`);
    continue;
  }
  const base = { name: u.Name, username: u.Username, role: u.Role, status: u.Active === 'No' ? 'inactive' : 'active', id: u.UserID };
  try {
    await supabaseAccounts.create({ ...base, passwordHash: u.PasswordHash });
    console.log(`✓ copied ${label}: same password as before`);
  } catch (err) {
    if (err.status === 409) throw err;
    await supabaseAccounts.create({ ...base, password: crypto.randomBytes(24).toString('base64url') });
    console.log(`✓ copied ${label}: old password not accepted (${err.message}); reset it on the Users page`);
  }
  created += 1;
}
console.log(apply ? `\nDone: ${created} copied.` : '\nNothing changed.');
