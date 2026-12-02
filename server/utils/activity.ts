import db from '../db.ts';

export function recordActivity(actorId: number | null, action: string, detail: string) {
  const actor = actorId
    ? db.prepare('SELECT fullName FROM users WHERE id = ?').get(actorId) as { fullName: string } | undefined
    : undefined;
  db.prepare('INSERT INTO activity_logs (actorId, actorName, action, detail) VALUES (?, ?, ?, ?)').run(
    actorId,
    actor?.fullName || 'System',
    action,
    detail,
  );
}
