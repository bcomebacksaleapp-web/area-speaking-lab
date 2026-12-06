import type { Session } from '../types.ts';

export type Tombstones = Record<string, string>; // session id -> ISO time it was deleted

export const stamp = (s: Session) => s.updatedAt ?? s.date;

/**
 * Merge sessions and deletions that arrived from the cloud into the local copy.
 * Newest timestamp wins per session; a deletion only wins over an edit that happened before it.
 */
export function mergeRemote(
  local: { sessions: Session[]; deleted: Tombstones },
  remote: { sessions: Session[]; deletes: { id: string; at: string }[] },
): { sessions: Session[]; deleted: Tombstones; changed: boolean } {
  const byId = new Map(local.sessions.map((s) => [s.id, s]));
  const deleted: Tombstones = { ...local.deleted };
  let changed = false;

  for (const r of remote.sessions) {
    const tomb = deleted[r.id];
    if (tomb && tomb >= stamp(r)) continue; // deleted here after that edit: the tombstone is pushed instead
    const l = byId.get(r.id);
    if (!l || stamp(l) < stamp(r)) {
      byId.set(r.id, r);
      delete deleted[r.id];
      changed = true;
    }
  }
  for (const d of remote.deletes) {
    const l = byId.get(d.id);
    if (l && stamp(l) <= d.at) {
      byId.delete(d.id);
      changed = true;
    }
    if (!l || stamp(l) <= d.at) {
      if (deleted[d.id] !== d.at) { deleted[d.id] = d.at; changed = true; }
    }
  }
  const sessions = Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
  return { sessions, deleted, changed };
}

/** What still has to be sent: sessions/tombstones whose timestamp differs from the last one we know the cloud has. */
export function pendingPush(
  local: { sessions: Session[]; deleted: Tombstones },
  pushed: Record<string, string>,
): { sessions: Session[]; deletes: { id: string; at: string }[] } {
  return {
    sessions: local.sessions.filter((s) => pushed[s.id] !== stamp(s)),
    deletes: Object.entries(local.deleted)
      .filter(([id, at]) => pushed[id] !== `x${at}`)
      .map(([id, at]) => ({ id, at })),
  };
}
