import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  countView, createBlueprint, deleteBlueprint, getBlueprint, getVersion, listVersions, report,
  updateBlueprint, VersionConflict, type BlueprintInput,
} from '../functions/blueprints.ts';
import { listWorkspaces } from '../functions/workspaces.ts';
import { AppError, forbidden, notFound } from '../libs/errors.ts';
import { renderMarkdown } from '../libs/markdown.ts';
import { body, param, query, requireUser, tight, type Body, type Ctx } from '../libs/web.ts';

const toInput = (b: Body): BlueprintInput => ({
  title: b.title ?? '',
  // Browsers send CRLF from textareas; keep one form so versions compare cleanly.
  content: (b.content ?? '').replace(/\r\n/g, '\n'),
  ue_version: b.ue_version ?? '',
  class_tag: b.class_tag ?? '',
  description: (b.description ?? '').replace(/\r\n/g, '\n'),
  visibility: b.visibility ?? 'public',
  project_id: Number(b.project_id) || undefined,
  tags: b.tags ?? '',
  expiration: b.expiration,
  confirm_secrets: b.confirm_secrets === '1',
  reason: b.reason,
});

export default function blueprintRoutes(app: FastifyInstance, { db, config }: Ctx) {
  async function editor(req: FastifyRequest, reply: FastifyReply, data: Record<string, unknown>, status = 200) {
    return reply.page('pages/editor', {
      workspaces: req.user ? await listWorkspaces(db, req.user.id) : [],
      ...data,
    }, status);
  }

  app.get('/create', (req, reply) => editor(req, reply, {
    title: 'New blueprint', mode: 'create', values: { visibility: 'public', ue_version: '5.9', project_id: query(req).project },
  }));

  app.post('/create', tight(20, '10 minutes'), async (req, reply) => {
    const user = requireUser(req);
    const input = toInput(body(req));
    try {
      return reply.redirect(`/blueprint/${await createBlueprint(db, user, input, config.maxPasteBytes)}`, 303);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return editor(req, reply, {
        title: 'New blueprint', mode: 'create', values: body(req), error: error.message,
        askSecrets: error.status === 422,
      }, error.status);
    }
  });

  app.get('/blueprint/:slug', async (req, reply) => {
    const bp = await getBlueprint(db, param(req, 'slug'), req.user);
    const wanted = Number(query(req).v) || bp.current_version;
    const version = await getVersion(db, bp.id, wanted);
    if (!version) throw notFound();
    if (!bp.isOwner) await countView(db, bp.id);
    return reply.page('pages/blueprint', {
      title: bp.title, bp, version,
      versions: await listVersions(db, bp.id),
      description: renderMarkdown(bp.description),
      reported: query(req).reported === '1',
    });
  });

  app.get('/blueprint/:slug/edit', async (req, reply) => {
    const user = requireUser(req);
    const bp = await getBlueprint(db, param(req, 'slug'), user);
    if (!bp.isOwner) throw forbidden();
    const version = await getVersion(db, bp.id, bp.current_version);
    return editor(req, reply, {
      title: `Edit ${bp.title}`, mode: 'edit', slug: bp.slug,
      values: { ...bp, content: version!.content, tags: bp.tags ?? '', base_version: bp.current_version },
    });
  });

  app.post('/blueprint/:slug/edit', tight(20, '10 minutes'), async (req, reply) => {
    const user = requireUser(req);
    const slug = param(req, 'slug');
    const values = body(req);
    try {
      await updateBlueprint(db, user, slug, Number(values.base_version), toInput(values), config.maxPasteBytes);
      return reply.redirect(`/blueprint/${slug}`, 303);
    } catch (error) {
      if (!(error instanceof AppError) || error.status === 404 || error.status === 403) throw error;
      // After a conflict the next save is based on what is there now, once the user has seen the notice.
      const conflict = error instanceof VersionConflict ? error.currentVersion : undefined;
      return editor(req, reply, {
        title: 'Edit blueprint', mode: 'edit', slug, error: error.message, askSecrets: error.status === 422,
        conflict, values: { ...values, base_version: conflict ?? values.base_version },
      }, error.status);
    }
  });

  app.post('/blueprint/:slug/delete', async (req, reply) => {
    await deleteBlueprint(db, requireUser(req), param(req, 'slug'));
    return reply.redirect('/portal', 303);
  });

  app.post('/blueprint/:slug/report', tight(5, '10 minutes'), async (req, reply) => {
    const bp = await getBlueprint(db, param(req, 'slug'), req.user);
    await report(db, bp.id, req.user?.id ?? null, body(req).reason ?? '');
    return reply.redirect(`/blueprint/${bp.slug}?reported=1`, 303);
  });
}
