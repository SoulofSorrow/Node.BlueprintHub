import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Config } from '../config.ts';
import type { Db } from '../libs/db.ts';

const NAME = /^blueprinthub-[0-9T-]+\.db$/;

export async function listBackups(config: Config) {
  await mkdir(config.backupDir, { recursive: true });
  const names = (await readdir(config.backupDir)).filter((n) => NAME.test(n)).sort().reverse();
  return Promise.all(names.map(async (name) => {
    const info = await stat(join(config.backupDir, name));
    return { name, size: info.size, created: info.mtimeMs };
  }));
}

/** VACUUM INTO writes a consistent copy while the site keeps running. */
export async function createBackup(db: Db, config: Config) {
  await mkdir(config.backupDir, { recursive: true });
  const name = `blueprinthub-${new Date().toISOString().replace(/[:.]/g, '-').replace('Z', '')}.db`;
  await db.exec(`VACUUM INTO '${join(config.backupDir, name).replaceAll("'", "''")}'`);
  for (const old of (await listBackups(config)).slice(Math.max(1, config.backupKeep))) {
    await rm(join(config.backupDir, old.name), { force: true });
  }
  return name;
}

export const backupPath = (config: Config, name: string) => (NAME.test(name) ? join(config.backupDir, name) : null);

export function scheduleBackups(db: Db, config: Config) {
  if (!config.backupIntervalHours) return () => {};
  const interval = config.backupIntervalHours * 3_600_000;
  const run = async () => {
    try {
      const [latest] = await listBackups(config);
      if (!latest || Date.now() - latest.created >= interval) await createBackup(db, config);
    } catch (error) {
      console.error('Automatic backup failed:', error);
    }
  };
  void run();
  const timer = setInterval(run, Math.min(interval, 3_600_000));
  timer.unref();
  return () => clearInterval(timer);
}
