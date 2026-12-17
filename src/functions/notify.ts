import type { Query } from '../libs/db.ts';

export type NotificationKind = 'published' | 'comment' | 'fork' | 'collaborator' | 'edited';

export async function notify(q: Query, userIds: number[], kind: NotificationKind, actorId: number, blueprintId: number) {
  for (const userId of new Set(userIds)) {
    if (userId === actorId) continue;
    await q.run('INSERT INTO notifications (user_id, actor_id, blueprint_id, kind, created_at) VALUES (?,?,?,?,?)',
      userId, actorId, blueprintId, kind, Date.now());
  }
}

/** The owner and everyone allowed to edit: who cares about activity on a blueprint. */
export async function team(q: Query, blueprintId: number) {
  const rows = await q.all<{ user_id: number }>(
    `SELECT user_id FROM blueprints WHERE id=? UNION SELECT user_id FROM collaborators WHERE blueprint_id=?`,
    blueprintId, blueprintId);
  return rows.map((r) => r.user_id);
}
