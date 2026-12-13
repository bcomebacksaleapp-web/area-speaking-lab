import { useSyncExternalStore } from 'react';
import type { FirebaseOptions } from 'firebase/app';
import type { Session } from '../types';
import { firebaseConfig } from '../firebaseConfig';
import { getState, actions, subscribeStore } from './storage';
import { pendingPush } from './merge';
import { pendingStamps } from './sharedVocab';
import type { StampMap } from '../types';
import { pendingClips, markUploaded, splitBlob, setClipListener } from './clips';
export { parseFirebaseConfig } from './syncConfig';

/**
 * Optional Firestore sync (free Spark plan). Sessions + favorites are shared between devices signed in with the same
 * Google account; settings stay per device. Firebase is loaded lazily, so it costs nothing when sync is off.
 * Cloud layout: users/{uid}/sessions/{id}  (session, or {deleted:true, updatedAt})
 *               users/{uid}/meta/favorites {list, updatedAt}
 *               users/{uid}/shared/vocab   {known, fav: {term: {v, t}}} — shared with the SITE VOCAB app (merge per term)
 *               users/{uid}/clips/{id} + clipParts/{id}_{n} — voice clips for the daily LINE summary (see clips.ts)
 */
const CFG_KEY = 'area-speaking-lab/firebase-config';
const SYNC_KEY = 'area-speaking-lab/sync';
const OFF_KEY = 'area-speaking-lab/sync-off'; // per-device opt-out; needed because a built-in config can't be "deleted"


export function storedConfig(): FirebaseOptions | null {
  try { return JSON.parse(localStorage.getItem(CFG_KEY) ?? 'null'); } catch { return null; }
}
export const saveConfig = (cfg: FirebaseOptions | null) => {
  if (cfg) { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); localStorage.removeItem(OFF_KEY); } else localStorage.removeItem(CFG_KEY);
};
export const hasBuiltInConfig = () => !!firebaseConfig;
export const syncOffHere = () => { try { return localStorage.getItem(OFF_KEY) === '1'; } catch { return false; } };
/** Turn sync off/on for this device only (data stays on the device and in the cloud). */
export const setSyncOffHere = (off: boolean) => {
  try { if (off) { localStorage.setItem(OFF_KEY, '1'); localStorage.removeItem(CFG_KEY); } else localStorage.removeItem(OFF_KEY); } catch { /* storage off */ }
};
const activeConfig = (): FirebaseOptions | null => (syncOffHere() ? null : firebaseConfig ?? storedConfig());
export const syncConfigured = () => !!activeConfig();

export interface SyncStatus {
  state: 'off' | 'out' | 'busy' | 'ok' | 'error';
  email?: string;
  message?: string;
  lastOk?: string;
  pending: number;
}
let status: SyncStatus = { state: syncConfigured() ? 'out' : 'off', pending: 0 };
const listeners = new Set<() => void>();
const setStatus = (p: Partial<SyncStatus>) => { status = { ...status, ...p }; listeners.forEach((l) => l()); };
export const useSyncStatus = (): SyncStatus =>
  useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => status);

export function explainError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const msg = e instanceof Error ? e.message : String(e);
  const hint =
    code === 'permission-denied' ? 'ไม่มีสิทธิ์ — ตรวจ Security Rules (อีเมลต้องตรงกับบัญชีที่ล็อกอิน) และกด Publish แล้วรอ 1 นาที'
    : code === 'auth/unauthorized-domain' ? 'ยังไม่ได้เพิ่มโดเมนเว็บนี้ใน Authentication › Settings › Authorized domains'
    : code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' ? 'ปิดหน้าต่างล็อกอินก่อนเสร็จ'
    : code === 'auth/popup-blocked' ? 'เบราว์เซอร์บล็อกหน้าต่างล็อกอิน'
    : code === 'unavailable' || code === 'auth/network-request-failed' || msg === 'timeout' ? 'เชื่อมต่อไม่ได้/ช้าเกินไป — ตรวจอินเทอร์เน็ตแล้วลองใหม่'
    : code === 'not-found' || code === 'failed-precondition' ? 'ยังไม่ได้สร้างฐานข้อมูล Firestore แบบ (default) หรือยังไม่เปิดใช้งาน'
    : 'เกิดข้อผิดพลาด';
  return `${hint} [${code || 'error'}] ${msg}`;
}

const withTimeout = <T,>(p: Promise<T>, ms = 60000) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

interface Sdk {
  auth: import('firebase/auth').Auth;
  db: import('firebase/firestore').Firestore;
  a: typeof import('firebase/auth');
  f: typeof import('firebase/firestore');
}
let sdk: Promise<Sdk> | null = null;
function loadSdk(): Promise<Sdk> {
  if (sdk) return sdk;
  sdk = (async () => {
    const cfg = activeConfig();
    if (!cfg) throw new Error('no-config');
    const [{ initializeApp }, a, f] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
    const app = initializeApp(cfg);
    // long-polling auto-detect helps on iOS / strict networks
    const db = f.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    return { auth: a.getAuth(app), db, a, f };
  })();
  sdk.catch(() => { sdk = null; });
  return sdk;
}

type Pushed = { pushed: Record<string, string>; fav?: string; sv?: { known: Record<string, string>; fav: Record<string, string> } };
const readPushed = (): Pushed => {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY) ?? '{}').pushed ? JSON.parse(localStorage.getItem(SYNC_KEY)!) : { pushed: {} }; } catch { return { pushed: {} }; }
};
const writePushed = (v: Pushed) => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(v)); } catch { /* ignore */ } };

let detach: (() => void) | null = null;
let pushing = false;
let again = false;
let timer: number | undefined;

const clean = <T,>(x: T): T => JSON.parse(JSON.stringify(x)); // Firestore rejects undefined

async function push(force = false) {
  if (pushing) { again = true; return; }
  const { auth, db, f } = await loadSdk();
  const user = auth.currentUser;
  if (!user) return;
  pushing = true;
  try {
    const st = getState();
    const rec: Pushed = force ? { pushed: {}, fav: undefined } : readPushed();
    const sv = rec.sv ?? { known: {}, fav: {} };
    const stamps = st.vocabStamps ?? { known: {}, fav: {} };
    const pk = pendingStamps(stamps.known, sv.known);
    const pf = pendingStamps(stamps.fav, sv.fav);
    const svDue = Object.keys(pk).length + Object.keys(pf).length > 0;
    const todo = pendingPush({ sessions: st.sessions, deleted: st.deleted ?? {} }, rec.pushed);
    const favDue = st.favoritesAt && rec.fav !== st.favoritesAt;
    setStatus({ state: 'busy', pending: todo.sessions.length + todo.deletes.length + (favDue ? 1 : 0) + (svDue ? 1 : 0) });
    const col = (id: string) => f.doc(db, 'users', user.uid, 'sessions', id);
    let failed = 0;
    let firstErr: unknown;
    for (const s of todo.sessions) {
      try {
        await withTimeout(f.setDoc(col(s.id), clean({ ...s, updatedAt: s.updatedAt ?? s.date })));
        rec.pushed[s.id] = s.updatedAt ?? s.date;
      } catch (e) { failed++; firstErr ??= e; }
    }
    for (const d of todo.deletes) {
      try {
        await withTimeout(f.setDoc(col(d.id), { deleted: true, updatedAt: d.at }));
        rec.pushed[d.id] = `x${d.at}`;
      } catch (e) { failed++; firstErr ??= e; }
    }
    if (favDue) {
      try {
        await withTimeout(f.setDoc(f.doc(db, 'users', user.uid, 'meta', 'favorites'), { list: st.favorites, updatedAt: st.favoritesAt }));
        rec.fav = st.favoritesAt;
      } catch (e) { failed++; firstErr ??= e; }
    }
    if (svDue) {
      try {
        // merge:true merges the per-term maps, so another app/device writing other terms at the same time is kept
        await withTimeout(f.setDoc(f.doc(db, 'users', user.uid, 'shared', 'vocab'), clean({ known: pk, fav: pf, updatedAt: new Date().toISOString(), by: 'area' }), { merge: true }));
        for (const [k, s] of Object.entries(pk)) sv.known[k] = s.t;
        for (const [k, s] of Object.entries(pf)) sv.fav[k] = s.t;
      } catch (e) { failed++; firstErr ??= e; }
    }
    rec.sv = sv;
    writePushed(rec);
    // voice clips (best effort; a failure here is reported but never blocks the rest)
    try {
      for (const c of await pendingClips()) {
        const parts = await splitBlob(c.blob);
        for (const [n, p] of parts.entries()) {
          await withTimeout(f.setDoc(f.doc(db, 'users', user.uid, 'clipParts', `${c.id}_${n}`), { data: f.Bytes.fromUint8Array(p), clip: c.id, n }));
        }
        await withTimeout(f.setDoc(f.doc(db, 'users', user.uid, 'clips', c.id), {
          sessionId: c.sessionId, stage: c.stage, date: c.date, createdAt: c.createdAt, mime: c.mime, sec: c.sec,
          parts: parts.length, bytes: c.blob.size, question: c.question,
        }));
        await markUploaded(c);
      }
    } catch (e) { failed++; firstErr ??= e; }
    if (failed) setStatus({ state: 'error', message: `ส่งไม่สำเร็จ ${failed} รายการ: ${explainError(firstErr)}`, pending: failed });
    else setStatus({ state: 'ok', message: undefined, lastOk: new Date().toISOString(), pending: 0 });
  } finally {
    pushing = false;
    if (again) { again = false; schedule(); }
  }
}
const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { push().catch((e) => setStatus({ state: 'error', message: explainError(e) })); }, 1500); };

async function attach(user: import('firebase/auth').User) {
  const { db, f } = await loadSdk();
  detach?.();
  setStatus({ state: 'busy', email: user.email ?? undefined, message: undefined });
  const fail = (e: unknown) => setStatus({ state: 'error', message: explainError(e) });

  const unsubSessions = f.onSnapshot(f.collection(db, 'users', user.uid, 'sessions'), (snap) => {
    const sessions: Session[] = [];
    const deletes: { id: string; at: string }[] = [];
    const rec = readPushed();
    snap.docChanges().forEach((ch) => {
      if (ch.type === 'removed') return;
      const d = ch.doc.data() as Partial<Session> & { deleted?: boolean };
      const at = d.updatedAt ?? '';
      if (d.deleted) { deletes.push({ id: ch.doc.id, at }); rec.pushed[ch.doc.id] = `x${at}`; }
      else { sessions.push({ ...(d as Session), id: ch.doc.id }); rec.pushed[ch.doc.id] = at; }
    });
    if (sessions.length || deletes.length) { writePushed(rec); actions.applyRemote(sessions, deletes); }
    schedule(); // anything newer on this device still has to go up
  }, fail);

  const unsubFav = f.onSnapshot(f.doc(db, 'users', user.uid, 'meta', 'favorites'), (d) => {
    const v = d.data() as { list?: string[]; updatedAt?: string } | undefined;
    if (v?.list && v.updatedAt) {
      const rec = readPushed(); rec.fav = v.updatedAt; writePushed(rec);
      actions.applyRemote([], [], { list: v.list, at: v.updatedAt });
    }
  }, fail);

  const unsubShared = f.onSnapshot(f.doc(db, 'users', user.uid, 'shared', 'vocab'), (d) => {
    const v = d.data() as { known?: StampMap; fav?: StampMap } | undefined;
    if (!v) return;
    const rec = readPushed();
    const sv = rec.sv ?? { known: {}, fav: {} };
    for (const [k, s] of Object.entries(v.known ?? {})) if (s && typeof s.t === 'string') sv.known[k] = s.t;
    for (const [k, s] of Object.entries(v.fav ?? {})) if (s && typeof s.t === 'string') sv.fav[k] = s.t;
    rec.sv = sv; writePushed(rec);
    actions.applySharedVocab({ known: v.known, fav: v.fav });
  }, fail);

  const unsubStore = subscribeStore(schedule);
  setClipListener(schedule);
  detach = () => { unsubSessions(); unsubFav(); unsubShared(); unsubStore(); setClipListener(null); detach = null; };
  schedule();
}

/** call once at startup */
export async function initSync() {
  if (!syncConfigured()) return;
  try {
    const { auth, a } = await loadSdk();
    a.onAuthStateChanged(auth, (u) => {
      if (u) attach(u).catch((e) => setStatus({ state: 'error', message: explainError(e) }));
      else { detach?.(); setStatus({ state: 'out', email: undefined, message: undefined }); }
    }, (e) => setStatus({ state: 'error', message: explainError(e) }));
    a.getRedirectResult(auth).catch((e) => setStatus({ state: 'error', message: explainError(e) }));
  } catch (e) { setStatus({ state: 'error', message: explainError(e) }); }
}

export async function signIn() {
  const { auth, a } = await loadSdk();
  const provider = new a.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try { await a.signInWithPopup(auth, provider); }
  catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await a.signInWithRedirect(auth, provider);
    else { setStatus({ state: 'error', message: explainError(e) }); }
  }
}
export async function signOutNow() { const { auth, a } = await loadSdk(); await a.signOut(auth); }
export const pushAllNow = () => push(true).catch((e) => setStatus({ state: 'error', message: explainError(e) }));

/* ---- voice-clip archive (PC folder) ---- */
export interface CloudClip { id: string; date: string; createdAt: string; mime: string; stage: string; parts: number; question?: string }
/** clips on the cloud that have not been saved to a PC folder yet (oldest first) */
export async function cloudClipsToArchive(): Promise<CloudClip[]> {
  const { auth, db, f } = await loadSdk();
  const user = auth.currentUser;
  if (!user) throw new Error('ยังไม่ได้ล็อกอินซิงก์');
  const snap = await withTimeout(f.getDocs(f.collection(db, 'users', user.uid, 'clips')));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<CloudClip, 'id'> & { archived?: boolean }) }))
    .filter((c) => !(c as { archived?: boolean }).archived)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export async function cloudClipBlob(c: CloudClip): Promise<Blob> {
  const { auth, db, f } = await loadSdk();
  const uid = auth.currentUser!.uid;
  const parts: BlobPart[] = [];
  for (let n = 0; n < c.parts; n++) {
    const d = await withTimeout(f.getDoc(f.doc(db, 'users', uid, 'clipParts', `${c.id}_${n}`)));
    const b = d.data()?.data as import('firebase/firestore').Bytes | undefined;
    if (!b) throw new Error(`คลิป ${c.id} ไม่ครบ`);
    parts.push(b.toUint8Array() as BlobPart);
  }
  return new Blob(parts, { type: c.mime || 'audio/mp4' });
}
export async function markClipArchived(id: string) {
  const { auth, db, f } = await loadSdk();
  await withTimeout(f.setDoc(f.doc(db, 'users', auth.currentUser!.uid, 'clips', id), { archived: true, archivedAt: new Date().toISOString() }, { merge: true }));
}
