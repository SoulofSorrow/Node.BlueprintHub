import type { Db, Row } from '../libs/db.ts';
import { AppError, notFound } from '../libs/errors.ts';
import { VISIBILITIES } from './constants.ts';

function check(name: string, visibility: string) {
  const clean = name.trim();
  if (!clean || clean.length > 60) throw new AppError('Name must be 1 to 60 characters.');
  if (!(VISIBILITIES as readonly string[]).includes(visibility)) throw new AppError('Invalid visibility.');
  return clean;
}

export async function listWorkspaces(db: Db, userId: number): Promise<Row[]> {
  const workspaces = await db.all('SELECT * FROM workspaces WHERE user_id = ? ORDER BY id', userId);
  const projects = await db.all(
    `SELECT p.*, (SELECT COUNT(*) FROM blueprints b WHERE b.project_id = p.id AND b.deleted_at IS NULL) AS count
     FROM projects p JOIN workspaces w ON w.id = p.workspace_id WHERE w.user_id = ? ORDER BY p.id`, userId);
  return workspaces.map((w) => ({ ...w, projects: projects.filter((p) => p.workspace_id === w.id) }));
}

export async function createWorkspace(db: Db, userId: number, name: string, visibility: string) {
  const clean = check(name, visibility);
  return db.tx(async (q) => {
    const ws = await q.run('INSERT INTO workspaces (user_id, name, visibility, created_at) VALUES (?,?,?,?)',
      userId, clean, visibility, Date.now());
    await q.run('INSERT INTO projects (workspace_id, name, created_at) VALUES (?,?,?)', ws.id, 'General', Date.now());
    return ws.id;
  });
}

export async function updateWorkspace(db: Db, userId: number, id: number, name: string, visibility: string) {
  const clean = check(name, visibility);
  const r = await db.run('UPDATE workspaces SET name=?, visibility=? WHERE id=? AND user_id=?', clean, visibility, id, userId);
  if (!r.changes) throw notFound();
}

export async function createProject(db: Db, userId: number, workspaceId: number, name: string, visibility: string) {
  const clean = check(name, visibility);
  if (!await db.get('SELECT 1 FROM workspaces WHERE id=? AND user_id=?', workspaceId, userId)) throw notFound();
  return (await db.run('INSERT INTO projects (workspace_id, name, visibility, created_at) VALUES (?,?,?,?)',
    workspaceId, clean, visibility, Date.now())).id;
}

export async function updateProject(db: Db, userId: number, id: number, name: string, visibility: string) {
  const clean = check(name, visibility);
  const r = await db.run(
    'UPDATE projects SET name=?, visibility=? WHERE id=? AND workspace_id IN (SELECT id FROM workspaces WHERE user_id=?)',
    clean, visibility, id, userId);
  if (!r.changes) throw notFound();
}

const NOT_EMPTY = 'Move or delete its blueprints first (deleted ones are purged after 30 days).';

/** Only empty projects and workspaces can be removed, so deleting one never destroys blueprints. */
export async function deleteProject(db: Db, userId: number, id: number) {
  await db.tx(async (q) => {
    if (!await q.get('SELECT 1 FROM projects p JOIN workspaces w ON w.id=p.workspace_id WHERE p.id=? AND w.user_id=?', id, userId)) {
      throw notFound();
    }
    if (await q.get('SELECT 1 FROM blueprints WHERE project_id=?', id)) throw new AppError(NOT_EMPTY, 409);
    await q.run('DELETE FROM projects WHERE id=?', id);
  });
}

export async function deleteWorkspace(db: Db, userId: number, id: number) {
  await db.tx(async (q) => {
    if (!await q.get('SELECT 1 FROM workspaces WHERE id=? AND user_id=?', id, userId)) throw notFound();
    if (await q.get('SELECT 1 FROM blueprints b JOIN projects p ON p.id=b.project_id WHERE p.workspace_id=?', id)) {
      throw new AppError(NOT_EMPTY, 409);
    }
    await q.run('DELETE FROM workspaces WHERE id=?', id);
  });
}
