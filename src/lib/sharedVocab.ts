import type { StampMap, VocabStamps } from '../types.ts';

/**
 * Vocabulary progress shared with the SITE VOCAB app (same Firebase project, same Google account).
 * Cloud doc: users/{uid}/shared/vocab  { known: StampMap, fav: StampMap, updatedAt }
 * Each term is keyed by its lower-case English text; per key the newest stamp wins, so marking a word as
 * learned in one app shows up in the other, and un-marking travels too (v:false).
 */
export const vocabKey = (en: string) => en.trim().toLowerCase().replace(/\s+/g, ' ');

export const emptyStamps = (): VocabStamps => ({ known: {}, fav: {} });

/** stamps for words added/removed between two lists */
export function stampDiff(prev: string[], next: string[], at: string): StampMap {
  const a = new Set(prev.map(vocabKey));
  const b = new Set(next.map(vocabKey));
  const out: StampMap = {};
  for (const k of b) if (!a.has(k)) out[k] = { v: true, t: at };
  for (const k of a) if (!b.has(k)) out[k] = { v: false, t: at };
  return out;
}

/** merge remote stamps into local: newest per key wins. `changed` = local entries that came from remote */
export function mergeStamps(local: StampMap, remote: StampMap | undefined): { merged: StampMap; changed: string[] } {
  const merged: StampMap = { ...local };
  const changed: string[] = [];
  for (const [k, r] of Object.entries(remote ?? {})) {
    if (!r || typeof r.t !== 'string' || typeof r.v !== 'boolean') continue;
    const l = merged[k];
    if (!l || r.t > l.t) { merged[k] = { v: r.v, t: r.t }; if (!l || l.v !== r.v) changed.push(k); }
  }
  return { merged, changed };
}

/** apply stamps to a list of English terms; `display` maps key → the term as shown in this app */
export function applyStamps(list: string[], stamps: StampMap, keys: string[], display: (k: string) => string | undefined): string[] {
  const out = new Map(list.map((w) => [vocabKey(w), w]));
  for (const k of keys) {
    const s = stamps[k];
    if (!s) continue;
    if (s.v) { const d = display(k); if (d && !out.has(k)) out.set(k, d); }
    else out.delete(k);
  }
  return [...out.values()];
}

/** entries of `stamps` not yet pushed (pushed = key → stamp time already in the cloud) */
export function pendingStamps(stamps: StampMap, pushed: Record<string, string>): StampMap {
  const out: StampMap = {};
  for (const [k, s] of Object.entries(stamps)) if (pushed[k] !== s.t) out[k] = s;
  return out;
}
