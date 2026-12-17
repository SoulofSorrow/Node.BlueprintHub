import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const production = env.NODE_ENV === 'production';
  if (production && (env.SECRET ?? '').length < 32) {
    throw new Error('SECRET must be at least 32 characters in production.');
  }
  const port = Number(env.PORT || 3000);
  const dataDir = resolve(env.DATA_DIR || './data');
  return {
    production,
    port,
    host: env.HOST || '127.0.0.1',
    baseUrl: (env.BASE_URL || `http://localhost:${port}`).replace(/\/$/, ''),
    // A random development secret only invalidates forms opened before a restart.
    secret: env.SECRET || randomBytes(32).toString('hex'),
    trustProxy: env.TRUST_PROXY === 'true',
    rateLimit: env.RATE_LIMIT !== 'off',
    dataDir,
    dbPath: join(dataDir, 'blueprinthub.db'),
    uploadDir: join(dataDir, 'uploads'),
    // Blueprint images: served through a route that checks visibility, never as static files.
    mediaDir: join(dataDir, 'media'),
    backupDir: join(dataDir, 'backups'),
    maxPasteBytes: Number(env.MAX_PASTE_BYTES || 1_000_000),
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
      : null,
    smtpUrl: env.SMTP_URL || '',
    mailFrom: env.MAIL_FROM || 'BlueprintHub <no-reply@localhost>',
    discordUrl: env.DISCORD_URL || '',
    contactEmail: env.CONTACT_EMAIL || '',
    backupIntervalHours: Number(env.BACKUP_INTERVAL_HOURS ?? 24),
    backupKeep: Number(env.BACKUP_KEEP || 7),
  };
}

export type Config = ReturnType<typeof loadConfig>;
