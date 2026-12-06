import { useSyncExternalStore } from 'react';
import type { FirebaseOptions } from 'firebase/app';
import type { Session } from '../types';
import { firebaseConfig } from '../firebaseConfig';
import { getState, actions, subscribeStore } from './storage';
import { pendingPush } from './merge';
export { parseFirebaseConfig } from './syncConfig';

/**
 * Optional Firestore sync (free Spark plan). Sessions + favorites are shared between devices signed in with the same
 * Google account; settings stay per device. Firebase is loaded lazily, so it costs nothing when sync is off.
 * Cloud layout: users/{uid}/sessions/{id}  (session, or {deleted:true, updatedAt})
 *               users/{uid}/meta/favorites {list, updatedAt}
 */
const CFG_KEY = 'area-speaking-lab/firebase-config';
const SYNC_KEY = 'area-speaking-lab/sync';

export function storedConfig(): FirebaseOptions | null {
  try { return JSON.parse(localStorage.getItem(CFG_KEY) ?? 'null'); } catch { return null; }
}
export const saveConfig = (cfg: FirebaseOptions | null) => {
  if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); else localStorage.removeItem(CFG_KEY);
};
const activeConfig = (): FirebaseOptions | null => firebaseConfig ?? storedConfig();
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

const readPushed = (): { pushed: Record<string, string>; fav?: string } => {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY) ?? '{}').pushed ? JSON.parse(localStorage.getItem(SYNC_KEY)!) : { pushed: {} }; } catch { return { pushed: {} }; }
};
const writePushed = (v: { pushed: Record<string, string>; fav?: string }) => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(v)); } catch { /* ignore */ } };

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
    const rec = force ? { pushed: {}, fav: undefined } : readPushed();
    const todo = pendingPush({ sessions: st.sessions, deleted: st.deleted ?? {} }, rec.pushed);
    const favDue = st.favoritesAt && rec.fav !== st.favoritesAt;
    setStatus({ state: 'busy', pending: todo.sessions.length + todo.deletes.length + (favDue ? 1 : 0) });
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
    writePushed(rec);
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

  const unsubStore = subscribeStore(schedule);
  detach = () => { unsubSessions(); unsubFav(); unsubStore(); detach = null; };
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
