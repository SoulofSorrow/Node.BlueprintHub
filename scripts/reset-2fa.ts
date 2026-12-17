// For a lost authenticator. Removes the two-factor key; enrol again at /admin/setup.
import { loadConfig } from '../src/config.ts';
import { openDb } from '../src/libs/db.ts';

const email = process.argv[2];
if (!email) {
  console.error('Usage: npm run admin:reset-2fa -- you@example.com');
  process.exit(1);
}
const db = openDb(loadConfig().dbPath);
const { changes } = await db.run('UPDATE users SET totp_secret=NULL, totp_pending=NULL, totp_last_step=0 WHERE email=?', email);
if (changes) await db.run('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email=?)', email);
db.close();
console.log(changes ? `Two-factor sign-in removed for ${email}.` : `No account with email ${email}.`);
process.exit(changes ? 0 : 1);
