import type { Db, Row } from '../libs/db.ts';
import { slug as newSlug } from '../libs/crypto.ts';
import { AppError, notFound } from '../libs/errors.ts';
import { curatedList } from './blueprints.ts';
import { VISIBILITIES } from './constants.ts';
import { requireAccount } from './social.ts';
import type { User } from './users.ts';

const MAX_COLLECTIONS = 100;
const MAX_ITEMS = 200;

function clean(name: string, description: string, visibility: string) {
  const title = name.trim();
  if (!title || title.length > 80) throw new AppError('Name must be 1 to 80 characters.');
  if (!(VISIBILITIES as readonly string[]).includes(visibility)) throw new AppError('Invalid visibility.');
  return [title, description.trim().slice(0, 1000), visibility] as const;
}

export const myCollections = (db: Db, userId: number) => db.all(
  `SELECT c.*, (SELECT COUNT(*) FROM collection_items i WHERE i.collection_id=c.id) AS count
   FROM collections c WHERE c.user_id=? ORDER BY c.name`, userId);

export const publicCollections = (db: Db, userId: number) => db.all(
  `SELECT slug, name, description FROM collections WHERE user_id=? AND visibility='public' ORDER BY name`, userId);

export async function createCollection(db: Db, user: User, name: string, description: string, visibility: string) {
  requireAccount(user);
  const values = clean(name, description, visibility);
  return db.tx(async (q) => {
    if ((await q.get<{ n: number }>('SELECT COUNT(*) AS n FROM collections WHERE user_id=?', user.id))!.n >= MAX_COLLECTIONS) {
      throw new AppError('Too many collections.');
    }
    const slug = newSlug();
    await q.run('INSERT INTO collections (slug, user_id, name, description, visibility, created_at) VALUES (?,?,?,?,?,?)',
      slug, user.id, ...values, Date.now());
    return slug;
  });
}

/** A private or banned owner's collection does not exist for anyone else. */
export async function getCollection(db: Db, slug: string, viewer?: User): Promise<Row> {
  const c = await db.get(
    `SELECT c.*, u.username AS owner, u.banned_at FROM collections c JOIN users u ON u.id=c.user_id WHERE c.slug=?`, slug);
  const isOwner = !!c && viewer?.id === c.user_id;
  if (!c || (!isOwner && viewer?.role !== 'admin' && (c.visibility === 'private' || c.banned_at))) throw notFound();
  return { ...c, isOwner };
}

export const collectionItems = (db: Db, collection: Row, viewer?: User) => curatedList(db, viewer, collection.user_id,
  'b.id IN (SELECT blueprint_id FROM collection_items WHERE collection_id=?)', [collection.id],
  `(SELECT added_at FROM collection_items i WHERE i.collection_id=${Number(collection.id)} AND i.blueprint_id=b.id), b.id`,
  MAX_ITEMS);

async function owned(db: Db, user: User, slug: string) {
  const c = await getCollection(db, slug, user);
  if (!c.isOwner) throw notFound();
  return c;
}

export async function updateCollection(db: Db, user: User, slug: string, name: string, description: string, visibility: string) {
  const c = await owned(db, user, slug);
  await db.run('UPDATE collections SET name=?, description=?, visibility=? WHERE id=?', ...clean(name, description, visibility), c.id);
}

export async function deleteCollection(db: Db, user: User, slug: string) {
  await db.run('DELETE FROM collections WHERE id=?', (await owned(db, user, slug)).id);
}

/** `bp` comes from getBlueprint, so the user can see it. */
export async function addToCollection(db: Db, user: User, slug: string, bp: Row) {
  const c = await owned(db, user, slug);
  if ((await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM collection_items WHERE collection_id=?', c.id))!.n >= MAX_ITEMS) {
    throw new AppError('This collection is full.');
  }
  await db.run('INSERT OR IGNORE INTO collection_items (collection_id, blueprint_id, added_at) VALUES (?,?,?)', c.id, bp.id, Date.now());
}

export async function removeFromCollection(db: Db, user: User, slug: string, blueprintId: number) {
  const c = await owned(db, user, slug);
  await db.run('DELETE FROM collection_items WHERE collection_id=? AND blueprint_id=?', c.id, blueprintId);
}
