/**
 * Development only: lets open pages notice a change. `node --watch` restarts the server for source files, and
 * templates and browser files are read fresh, but nothing else tells the browser to load them again.
 */
import { watch } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';

export function devReload(app: FastifyInstance, root: string) {
  const started = Date.now();
  let changes = 0;
  const watchers = ['screens', 'public'].map((dir) => watch(join(root, dir), { recursive: true }, () => changes++));
  app.addHook('onClose', async () => { for (const watcher of watchers) watcher.close(); });
  // A new stamp means a file changed or the server restarted. Not rate limited: every open tab asks each second.
  app.get('/dev/version', { config: { rateLimit: false } }, async (_req, reply) => (
    reply.header('cache-control', 'no-store').send({ version: `${started}.${changes}` })));
}
