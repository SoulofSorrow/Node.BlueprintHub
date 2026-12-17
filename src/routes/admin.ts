import { createReadStream } from 'node:fs';
import type { FastifyInstance, FastifyReply } from 'fastify';
import * as admin from '../functions/admin.ts';
import { backupPath, createBackup, listBackups } from '../functions/backup.ts';
import { verifyPassword } from '../libs/crypto.ts';
import { AppError, notFound } from '../libs/errors.ts';
import { body, param, query, tight, type Ctx } from '../libs/web.ts';

export default function adminRoutes(app: FastifyInstance, { db, config }: Ctx) {
  // A scoped plugin, so the guard covers every route registered inside it and nothing else.
  app.register(async (scope) => {
    scope.addHook('preHandler', async (req) => {
      if (req.user?.role !== 'admin') throw notFound();
    });
    const show = (reply: FastifyReply, tab: string, data: Record<string, unknown>, status = 200) =>
      reply.page(`admin/${tab}`, { title: 'Admin', tab, ...data }, status);

    scope.get('/admin', async (_req, reply) => show(reply, 'index', { stats: await admin.overview(db) }));

    scope.get('/admin/users', async (req, reply) => {
      const term = (query(req).q ?? '').slice(0, 100);
      return show(reply, 'users', { term, users: await admin.searchUsers(db, term) });
    });
    scope.post('/admin/users/:id', async (req, reply) => {
      const b = body(req);
      await admin.setBan(db, req.user!, Number(param(req, 'id')), b.action === 'ban', b.reason ?? '');
      return reply.redirect('/admin/users', 303);
    });

    scope.get('/admin/review', async (_req, reply) => show(reply, 'review', await admin.reviewQueue(db)));
    scope.post('/admin/blueprints/:slug', async (req, reply) => {
      await admin.moderate(db, req.user!, param(req, 'slug'), body(req).action ?? '');
      return reply.redirect('/admin/review', 303);
    });

    scope.get('/admin/cleanup', async (req, reply) =>
      show(reply, 'cleanup', { counts: await admin.cleanupPreview(db, config), done: query(req).done }));
    scope.post('/admin/cleanup', async (req, reply) => {
      const b = body(req);
      const names = Object.keys(b).filter((k) => k.startsWith('do_')).map((k) => k.slice(3));
      if (!b.confirm) throw new AppError('Tick the confirmation box first. Cleanup cannot be undone.');
      const done = await admin.cleanup(db, config, req.user!, names);
      return reply.redirect(`/admin/cleanup?done=${encodeURIComponent(done.join(', ') || 'nothing')}`, 303);
    });

    scope.get('/admin/backup', async (_req, reply) => show(reply, 'backup', { backups: await listBackups(config) }));
    scope.post('/admin/backup', tight(5, '1 minute'), async (req, reply) => {
      await admin.log(db, req.user!, 'backup:create', await createBackup(db, config));
      return reply.redirect('/admin/backup', 303);
    });
    scope.post('/admin/backup/download', tight(5, '1 minute'), async (req, reply) => {
      const b = body(req);
      const path = backupPath(config, b.name ?? '');
      if (!path || !(await listBackups(config)).some((x) => x.name === b.name)) throw notFound();
      // The snapshot holds password hashes and emails: an open session alone is not enough.
      if (!await verifyPassword(b.password ?? '', req.user!.password_hash)) {
        return show(reply, 'backup', { backups: await listBackups(config), error: 'Wrong password.' }, 403);
      }
      await admin.log(db, req.user!, 'backup:download', b.name);
      reply.header('Content-Disposition', `attachment; filename="${b.name}"`);
      return reply.type('application/octet-stream').send(createReadStream(path));
    });
    scope.post('/admin/export', tight(5, '1 minute'), async (req, reply) => {
      await admin.log(db, req.user!, 'export:json');
      reply.header('Content-Disposition', 'attachment; filename="blueprinthub-export.json"');
      return admin.exportJson(db);
    });

    scope.get('/admin/messages', async (_req, reply) => show(reply, 'messages', { messages: await admin.inbox(db) }));
    scope.post('/admin/messages/:id', async (req, reply) => {
      await admin.closeMessage(db, req.user!, Number(param(req, 'id')));
      return reply.redirect('/admin/messages', 303);
    });

    scope.get('/admin/log', async (_req, reply) => show(reply, 'log', { entries: await admin.adminLog(db) }));
  });
}
