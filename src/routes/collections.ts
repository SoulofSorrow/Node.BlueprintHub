import type { FastifyInstance } from 'fastify';
import { getBlueprint } from '../functions/blueprints.ts';
import {
  addToCollection, collectionItems, createCollection, deleteCollection, getCollection, myCollections,
  removeFromCollection, updateCollection,
} from '../functions/collections.ts';
import { body, param, requireUser, tight, type Ctx } from '../libs/web.ts';

export default function collectionRoutes(app: FastifyInstance, { db }: Ctx) {
  app.get('/collections', async (req, reply) => {
    if (!req.user) return reply.redirect('/login?next=/collections', 303);
    return reply.page('pages/collections', { title: 'My collections', collections: await myCollections(db, req.user.id) });
  });

  app.post('/collections', tight(20, '10 minutes'), async (req, reply) => {
    const b = body(req);
    const slug = await createCollection(db, requireUser(req), b.name ?? '', b.description ?? '', b.visibility ?? 'public');
    return reply.redirect(`/collection/${slug}`, 303);
  });

  app.get('/collection/:slug', async (req, reply) => {
    const collection = await getCollection(db, param(req, 'slug'), req.user);
    return reply.page('pages/collection', {
      title: collection.name, collection, rows: await collectionItems(db, collection, req.user),
    });
  });

  app.post('/collection/:slug', tight(30, '10 minutes'), async (req, reply) => {
    const user = requireUser(req);
    const slug = param(req, 'slug');
    const b = body(req);
    if (b.action === 'delete') {
      await deleteCollection(db, user, slug);
      return reply.redirect('/collections', 303);
    }
    await updateCollection(db, user, slug, b.name ?? '', b.description ?? '', b.visibility ?? 'public');
    return reply.redirect(`/collection/${slug}`, 303);
  });

  app.post('/collection/:slug/items/:id/delete', tight(60, '10 minutes'), async (req, reply) => {
    const slug = param(req, 'slug');
    await removeFromCollection(db, requireUser(req), slug, Number(param(req, 'id')));
    return reply.redirect(`/collection/${slug}`, 303);
  });

  app.post('/blueprint/:slug/collect', tight(60, '10 minutes'), async (req, reply) => {
    const user = requireUser(req);
    const bp = await getBlueprint(db, param(req, 'slug'), user);
    const target = body(req).collection ?? '';
    await addToCollection(db, user, target, bp);
    return reply.redirect(`/collection/${target}`, 303);
  });
}
