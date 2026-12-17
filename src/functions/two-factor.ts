import type { Db } from '../libs/db.ts';
import { hmac, safeEqual } from '../libs/crypto.ts';
import { AppError } from '../libs/errors.ts';
import { matchStep, newSecret } from '../libs/totp.ts';
import { getUser, type User } from './users.ts';

export const PENDING_MS = 5 * 60_000;

// The password hash is part of the signature, so a password reset cancels a half-finished sign-in.
const sign = (secret: string, user: User, expires: number) =>
  hmac(secret, `2fa|${user.id}|${expires}|${user.password_hash}`);

/** Proves the first factor passed, without giving a session yet. */
export function pendingCookie(secret: string, user: User, now = Date.now()) {
  const expires = now + PENDING_MS;
  return `${user.id}.${expires}.${sign(secret, user, expires)}`;
}

export async function pendingUser(db: Db, secret: string, cookie = '') {
  const [id, expires, signature] = cookie.split('.');
  if (!signature || !(Number(expires) > Date.now())) return undefined;
  const user = await getUser(db, Number(id));
  if (!user?.totp_secret || user.banned_at) return undefined;
  return safeEqual(signature, sign(secret, user, Number(expires))) ? user : undefined;
}

const WRONG = 'Wrong or already used code.';

/** Each code works once: its time step must be newer than the last one accepted. */
export const useCode = (db: Db, userId: number, code: string) => db.tx(async (q) => {
  const user = await q.get<User>('SELECT * FROM users WHERE id = ?', userId);
  const step = user?.totp_secret ? matchStep(user.totp_secret, code) : null;
  if (step === null || step <= user!.totp_last_step) throw new AppError(WRONG, 401);
  await q.run('UPDATE users SET totp_last_step = ? WHERE id = ?', step, userId);
});

export const pendingSecret = async (db: Db, userId: number) => (await getUser(db, userId))?.totp_pending ?? undefined;

/** Keeps an unfinished key, so reloading does not invalidate the one already scanned. */
export const startEnrolment = (db: Db, userId: number) => db.tx(async (q) => {
  const user = await q.get<User>('SELECT * FROM users WHERE id = ?', userId);
  if (user?.totp_secret) throw new AppError('Two-factor sign-in is already set up for this account.', 409);
  await q.run('UPDATE users SET totp_pending = ? WHERE id = ?', user?.totp_pending ?? newSecret(), userId);
});

/** The first correct code turns 2FA on, grants the role and ends every existing session. */
export const confirmEnrolment = (db: Db, userId: number, code: string) => db.tx(async (q) => {
  const user = await q.get<User>('SELECT * FROM users WHERE id = ?', userId);
  const step = user?.totp_pending ? matchStep(user.totp_pending, code) : null;
  if (step === null) throw new AppError(WRONG, 401);
  await q.run(`UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_last_step = ?, role = 'admin' WHERE id = ?`,
    step, userId);
  await q.run('DELETE FROM sessions WHERE user_id = ?', userId);
});
