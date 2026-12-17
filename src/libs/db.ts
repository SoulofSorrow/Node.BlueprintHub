import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { migrations } from './migrations.ts';

export type Row = Record<string, any>;

export interface Query {
  all<T = Row>(sql: string, ...params: SQLInputValue[]): Promise<T[]>;
  get<T = Row>(sql: string, ...params: SQLInputValue[]): Promise<T | undefined>;
  run(sql: string, ...params: SQLInputValue[]): Promise<{ changes: number; id: number }>;
}

export interface Db extends Query {
  /** Atomic write. Inside `fn` use only the `q` it receives: calling `db.*` there deadlocks. */
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): void;
}

/**
 * The only file that knows about SQLite. The interface is async although node:sqlite
 * is synchronous, so a PostgreSQL version can replace it without touching callers.
 * One connection plus a queue means a read never sees another request's half-done transaction.
 */
export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new DatabaseSync(path);
  // busy_timeout covers other processes (admin scripts); inside this process the queue serialises.
  sqlite.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;`);
  migrate(sqlite);

  const direct: Query = {
    async all<T>(sql: string, ...p: SQLInputValue[]) { return sqlite.prepare(sql).all(...p) as T[]; },
    async get<T>(sql: string, ...p: SQLInputValue[]) { return sqlite.prepare(sql).get(...p) as T | undefined; },
    async run(sql: string, ...p: SQLInputValue[]) {
      const r = sqlite.prepare(sql).run(...p);
      return { changes: Number(r.changes), id: Number(r.lastInsertRowid) };
    },
  };

  let tail: Promise<unknown> = Promise.resolve();
  const queued = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = tail.then(fn, fn);
    tail = next.catch(() => {});
    return next;
  };

  return {
    all: <T>(sql: string, ...p: SQLInputValue[]) => queued(() => direct.all<T>(sql, ...p)),
    get: <T>(sql: string, ...p: SQLInputValue[]) => queued(() => direct.get<T>(sql, ...p)),
    run: (sql, ...p) => queued(() => direct.run(sql, ...p)),
    exec: (sql) => queued(async () => { sqlite.exec(sql); }),
    tx: (fn) => queued(async () => {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(direct);
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }),
    close: () => sqlite.close(),
  };
}

function migrate(sqlite: DatabaseSync) {
  const { user_version } = sqlite.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let i = user_version; i < migrations.length; i++) {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      sqlite.exec(migrations[i]);
      sqlite.exec(`PRAGMA user_version=${i + 1}`);
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
}
