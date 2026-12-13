/**
 * Voice clips of speaking practice, kept on this device (IndexedDB) and uploaded to Firestore so the
 * daily LINE summary can bundle them into one audio message.
 * Cloud layout: users/{uid}/clips/{id}       {sessionId, stage, date, createdAt, mime, sec, parts, question}
 *               users/{uid}/clipParts/{id}_{n} {data: Bytes}   (≤ 700 KB each — Firestore docs max 1 MB)
 * Local copies older than KEEP_DAYS are removed; the GitHub Action removes old cloud copies.
 */
import type { Session, Stage } from '../types';

export interface Clip {
  id: string;
  sessionId: string;
  stage: Stage;
  /** practice day in Thai time, YYYY-MM-DD */
  date: string;
  createdAt: string;
  mime: string;
  sec: number;
  question: string;
  blob: Blob;
  uploaded?: boolean;
}

const DB = 'area-speaking-lab-clips';
const STORE = 'clips';
const KEEP_DAYS = 30;
export const PART_BYTES = 700 * 1024;

/** YYYY-MM-DD in Asia/Bangkok */
export const bkkDay = (iso: string | number = Date.now()) => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 10);

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('no-idb')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
const tx = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req ? (req as IDBRequest<T>).result : undefined);
    t.onerror = () => rej(t.error);
  });
};

export const allClips = async (): Promise<Clip[]> => ((await tx<Clip[]>('readonly', (s) => s.getAll())) ?? []);
export const putClip = (c: Clip) => tx('readwrite', (s) => s.put(c));
const delClip = (id: string) => tx('readwrite', (s) => s.delete(id));

let onSaved: (() => void) | null = null;
/** sync.ts registers this so new clips are uploaded right away */
export const setClipListener = (fn: (() => void) | null) => { onSaved = fn; };

/** Store the latest take of each stage of a finished session. Never throws (clips are a bonus). */
export async function saveSessionClips(session: Session, blobs: Partial<Record<Stage, Blob>>, secs: Partial<Record<Stage, number>>) {
  try {
    const stages = Object.keys(blobs) as Stage[];
    for (const [i, stage] of stages.entries()) {
      const blob = blobs[stage];
      if (!blob || !blob.size) continue;
      await putClip({
        id: `${session.id}_${stage}`,
        sessionId: session.id,
        stage,
        date: bkkDay(session.date),
        createdAt: new Date(new Date(session.date).getTime() + i).toISOString(),
        mime: blob.type || 'audio/mp4',
        sec: Math.round(secs[stage] ?? 0),
        question: session.question,
        blob,
      });
    }
    await pruneClips();
    onSaved?.();
  } catch { /* storage full / private mode */ }
}

export async function pruneClips() {
  const cut = bkkDay(Date.now() - KEEP_DAYS * 864e5);
  for (const c of await allClips()) if (c.date < cut) await delClip(c.id);
}

export const pendingClips = async () => (await allClips()).filter((c) => !c.uploaded).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const markUploaded = async (c: Clip) => putClip({ ...c, uploaded: true });

/** Split a blob into ≤ PART_BYTES pieces */
export async function splitBlob(blob: Blob): Promise<Uint8Array[]> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const out: Uint8Array[] = [];
  for (let i = 0; i < buf.length; i += PART_BYTES) out.push(buf.subarray(i, i + PART_BYTES));
  return out;
}
