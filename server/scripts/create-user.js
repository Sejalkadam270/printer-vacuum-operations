// Creates an active login (Supabase when configured, otherwise the current data store).
// Mainly for admin logins, which can't be created from the Users page.
// Usage: npm run user:create -- <username> <password> <admin|agent|warehouse> "<Full Name>"

import { accounts } from '../src/services/accounts/index.js';
import { ROLES } from '../src/config/constants.js';

const [username, password, role, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(' ');

if (!username || !password || !ROLES.includes(role) || !name) {
  console.error('Usage: npm run user:create -- <username> <password> <admin|agent|warehouse> "<Full Name>"');
  process.exit(1);
}
if (password.length < 8) {
  console.error('✗ Password must be at least 8 characters.');
  process.exit(1);
}
if (await accounts.findByUsername(username)) {
  console.error(`✗ Username "${username}" already exists.`);
  process.exit(1);
}

await accounts.create({ name, username, password, role, status: 'active' });
console.log(`✓ Created ${role} "${username}" in ${accounts.name}.`);
