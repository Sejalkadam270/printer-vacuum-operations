// Creates a login in the current data store (mock or Zoho Sheet).
// Usage: npm run user:create -- <username> <password> <agent|admin> "<Full Name>"

import bcrypt from 'bcryptjs';
import { store } from '../src/services/store/index.js';
import { ROLES } from '../src/config/constants.js';
import { newId, nowStamp } from '../src/utils/ids.js';

const [username, password, role, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(' ');

if (!username || !password || !ROLES.includes(role) || !name) {
  console.error('Usage: npm run user:create -- <username> <password> <agent|admin> "<Full Name>"');
  process.exit(1);
}
if (password.length < 8) {
  console.error('✗ Password must be at least 8 characters.');
  process.exit(1);
}
if (await store.findUserByUsername(username)) {
  console.error(`✗ Username "${username}" already exists.`);
  process.exit(1);
}

await store.createUser({
  UserID: newId('U'),
  Name: name,
  Username: username,
  PasswordHash: await bcrypt.hash(password, 10),
  Role: role,
  Active: 'Yes',
  CreatedAt: nowStamp(),
});
console.log(`✓ Created ${role} "${username}" in the ${store.name} store.`);
