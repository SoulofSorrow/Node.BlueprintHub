// Makes an existing account a maintainer. Server access is the only way to get the role.
import { loadConfig } from '../src/config.ts';
import { openDb } from '../src/libs/db.ts';

const email = process.argv[2];
if (!email) {
  console.error('Usage: npm run admin:promote -- you@example.com');
  process.exit(1);
}
const db = openDb(loadConfig().dbPath);
const { changes } = await db.run("UPDATE users SET role='admin' WHERE email=? AND is_guest=0", email);
db.close();
console.log(changes ? `${email} is now a maintainer. Admin pages open after two-factor setup at /admin/setup.` : `No account with email ${email}. Register it first.`);
process.exit(changes ? 0 : 1);
