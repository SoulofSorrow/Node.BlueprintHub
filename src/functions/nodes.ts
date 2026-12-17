// What an editor adds to single nodes: a link to another blueprint, and how variables replicate and start.
import type { Db, Query, Row } from '../libs/db.ts';
import { AppError, forbidden, notFound } from '../libs/errors.ts';
import { linkKey, parseNodes } from '../../public/js/viewer/parse.js';
import { curatedList, getBlueprint, parseNames } from './blueprints.ts';
import { summarize } from './graph.ts';
import type { User } from './users.ts';

const MAX_NODE_LINKS = 100;
const MAX_DEFAULTS = 200;
const MAX_DEFAULT_LENGTH = 1000;

export interface NodeLink { slug: string; title: string }

const stored = (json: string): Record<string, string> => JSON.parse(json || '{}');

/** The links `viewer` may follow, by node key. */
export async function nodeLinks(db: Db, bp: Row, viewer?: User) {
  const links = stored(bp.node_links);
  const slugs = [...new Set(Object.values(links))];
  const out: Record<string, NodeLink> = {};
  if (!slugs.length) return out;
  const rows = await curatedList(db, viewer, bp.user_id, `b.slug IN (${slugs.map(() => '?').join(',')})`, slugs);
  const titles = new Map(rows.map((r) => [r.slug as string, r.title as string]));
  for (const [key, slug] of Object.entries(links)) {
    const title = titles.get(slug);
    if (title !== undefined) out[key] = { slug, title };
  }
  return out;
}

/** Changes one setting, re-checking inside the transaction that the user may still edit. */
async function change(db: Db, user: User, slug: string, update: (q: Query, bp: Row, content: string) => Promise<void>) {
  if (!(await getBlueprint(db, slug, user)).canEdit) throw forbidden();
  await db.tx(async (q) => {
    const bp = await q.get('SELECT * FROM blueprints WHERE slug=? AND deleted_at IS NULL', slug);
    if (!bp) throw notFound();
    if (bp.user_id !== user.id && !await q.get('SELECT 1 FROM collaborators WHERE blueprint_id=? AND user_id=?', bp.id, user.id)) {
      throw forbidden();
    }
    const { content } = (await q.get<{ content: string }>(
      'SELECT content FROM blueprint_versions WHERE blueprint_id=? AND version=?', bp.id, bp.current_version))!;
    await update(q, bp, content);
  });
}

/** The slug in a pasted address, checked to be one `user` may see; empty to unlink. */
async function linkTarget(db: Db, user: User, slug: string, target: string) {
  if (!target.trim()) return '';
  const wanted = /(?:\/blueprint\/)?([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/.exec(target.trim().slice(0, 300))?.[1] ?? '';
  if (!wanted) throw new AppError('Paste the address of a blueprint.');
  await getBlueprint(db, wanted, user);
  if (wanted === slug) throw new AppError('A blueprint cannot link to itself.');
  return wanted;
}

function saveLink(q: Query, bp: Row, links: Record<string, string>, key: string, wanted: string) {
  if (wanted) links[key] = wanted;
  else delete links[key];
  if (Object.keys(links).length > MAX_NODE_LINKS) throw new AppError('Too many node links.');
  return q.run('UPDATE blueprints SET node_links=? WHERE id=?', JSON.stringify(links), bp.id);
}

/** Links everything that calls, casts to, or uses the macro `key` to another blueprint. */
export async function setNodeLink(db: Db, user: User, slug: string, key: string, target: string) {
  const wanted = await linkTarget(db, user, slug, target);
  await change(db, user, slug, async (q, bp, content) => {
    if (wanted && !parseNodes(content).some((n) => linkKey(n) === key)) throw new AppError('That node is not in this blueprint.');
    await saveLink(q, bp, stored(bp.node_links), key, wanted);
  });
}

export const REPLICATION = ['none', 'replicated', 'repnotify'] as const;
export type Replication = (typeof REPLICATION)[number];

/**
 * Sets how one variable replicates. For RepNotify, `target` links the blueprint that holds its OnRep
 * function; leave it undefined to keep the link as it is.
 */
export async function setReplication(db: Db, user: User, slug: string, variable: string, mode: string, target?: string) {
  const plain = (name: string) => name.replace(/[ _]/g, '').toLowerCase();
  const name = parseNames(variable);
  if (!name) throw new AppError('Unknown variable.');
  if (!(REPLICATION as readonly string[]).includes(mode)) throw new AppError('Unknown replication setting.');
  const wanted = mode === 'repnotify' && target !== undefined ? await linkTarget(db, user, slug, target) : undefined;
  await change(db, user, slug, async (q, bp) => {
    const list = (current: string, on: boolean) => parseNames(
      [...String(current).split(',').filter((n) => plain(n) !== plain(name)), ...(on ? [name] : [])].join(','));
    // The edit form also holds the replicated list, so a form opened earlier must not silently undo it.
    await q.run('UPDATE blueprints SET replicated=?, repnotify=?, revision=revision+1 WHERE id=?',
      list(bp.replicated, mode !== 'none'), list(bp.repnotify, mode === 'repnotify'), bp.id);
    const key = `notify:${name}`;
    const links = stored(bp.node_links);
    if (mode !== 'repnotify') {
      if (links[key]) await saveLink(q, bp, links, key, '');
    } else if (wanted !== undefined) await saveLink(q, bp, links, key, wanted);
  });
}

/** Keeps the default value of one variable the graph uses; an empty value removes it. */
export async function setDefault(db: Db, user: User, slug: string, variable: string, value: string) {
  const text = value.replace(/\r\n/g, '\n').trim();
  if (text.length > MAX_DEFAULT_LENGTH) throw new AppError(`A default value holds ${MAX_DEFAULT_LENGTH} characters at most.`);
  await change(db, user, slug, async (q, bp, content) => {
    // A map, so that a variable may be called anything, "__proto__" included.
    const defaults = new Map(Object.entries(stored(bp.variable_defaults)));
    if (!text) defaults.delete(variable);
    else if (summarize(content).variables.some((v) => v.name === variable)) defaults.set(variable, text);
    else throw new AppError('That variable is not in this blueprint.');
    if (defaults.size > MAX_DEFAULTS) throw new AppError('Too many default values.');
    await q.run('UPDATE blueprints SET variable_defaults=? WHERE id=?', JSON.stringify(Object.fromEntries(defaults)), bp.id);
  });
}
