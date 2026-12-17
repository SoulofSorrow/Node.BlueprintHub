import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';

const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, fail) => {
  scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, key) => (error ? fail(error) : ok(key)));
});

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined) {
  // Always derive, so a missing account takes as long as a wrong password.
  const [salt, key] = (stored || `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const actual = await derive(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(actual, Buffer.from(key, 'hex')) && Boolean(stored);
}

export const token = () => randomBytes(32).toString('base64url');
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export const hmac = (secret: string, value: string) => createHmac('sha256', secret).update(value).digest('base64url');

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const SLUG_CHARS = 'abcdefghijkmnpqrstuvwxyz23456789';
export const slug = (length = 10) =>
  Array.from({ length }, () => SLUG_CHARS[randomInt(SLUG_CHARS.length)]).join('');
