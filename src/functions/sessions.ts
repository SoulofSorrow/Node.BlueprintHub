import type { Db } from '../libs/db.ts';
import { sha256, token } from '../libs/crypto.ts';
import type { User } from './users.ts';

export const SESSION_MS = 30 * 86_400_000;

/** Only the hash is stored, so a leaked database or backup holds no usable cookies. */
export async function createSession(db: Db, userId: number) {
  const id = token();
  await db.run('INSERT INTO sessions (id, user_id, expires_at) VALUES (?,?,?)', sha256(id), userId, Date.now() + SESSION_MS);
  return id;
}

/** The maintainer role only counts once two-factor sign-in is set up, so no admin power rests on a password alone. */
export async function sessionUser(db: Db, id: string) {
  const user = await db.get<User>(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > ? AND u.banned_at IS NULL`, sha256(id), Date.now());
  if (user?.role === 'admin' && !user.totp_secret) user.role = 'user';
  return user;
}

export const destroySession = (db: Db, id: string) => db.run('DELETE FROM sessions WHERE id = ?', sha256(id));
