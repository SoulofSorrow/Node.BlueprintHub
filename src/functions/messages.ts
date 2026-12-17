import type { Db } from '../libs/db.ts';
import { AppError } from '../libs/errors.ts';

export async function saveMessage(db: Db, kind: 'contact' | 'feedback', name: string, email: string, body: string) {
  if (!body.trim() || body.length > 5000) throw new AppError('Write a message of up to 5,000 characters.');
  if (kind === 'contact' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('Enter an email address so we can reply.');
  await db.run('INSERT INTO messages (kind, name, email, body, created_at) VALUES (?,?,?,?,?)',
    kind, name.slice(0, 80), email.slice(0, 254), body.trim(), Date.now());
}
