import { useSyncExternalStore } from 'react';
import type { AppData, Session, Settings } from '../types';
import { mergeRemote } from './merge';

const KEY = 'area-speaking-lab/v1';

export const defaultSettings: Settings = {
  aiEndpoint: '',
  useAi: false,
  recognitionLang: 'en-US',
  speechRate: 0.9,
  showSamples: true,
  thaiStyle: 'normal',
  thaiVoice: '',
  enVoice: '',
  recordAudio: !/iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
};

const blank = (): AppData => ({ version: 1, sessions: [], favorites: [], settings: { ...defaultSettings } });

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    return normalize(JSON.parse(raw)) ?? blank();
  } catch {
    return blank();
  }
}

/** Validate/repair imported or stored data. Returns null if it is not usable. */
export function normalize(x: unknown): AppData | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Partial<AppData>;
  if (!Array.isArray(o.sessions)) return null;
  const sessions = o.sessions.filter(
    (s): s is Session => !!s && typeof s.id === 'string' && typeof s.date === 'string' && typeof s.score === 'number' && !!s.answers && !!s.feedback,
  );
  return {
    version: 1,
    sessions,
    favorites: Array.isArray(o.favorites) ? o.favorites.filter((f) => typeof f === 'string') : [],
    favoritesAt: typeof o.favoritesAt === 'string' ? o.favoritesAt : undefined,
    deleted: o.deleted && typeof o.deleted === 'object' ? (o.deleted as Record<string, string>) : {},
    settings: { ...defaultSettings, ...(o.settings ?? {}) },
  };
}

let state: AppData = load();
const listeners = new Set<() => void>();

function commit(next: AppData) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep in-memory state */
  }
  listeners.forEach((l) => l());
}

export const useData = (): AppData =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );

/** for the cloud sync module */
export const getState = () => state;
export const subscribeStore = (cb: () => void) => {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
};
const now = () => new Date().toISOString();

export const actions = {
  saveSession(s: Session) {
    const rest = state.sessions.filter((x) => x.id !== s.id);
    const deleted = { ...state.deleted };
    delete deleted[s.id]; // re-saving a session (retry) undoes an earlier deletion of the same id
    commit({ ...state, sessions: [{ ...s, updatedAt: now() }, ...rest], deleted });
  },
  deleteSession(id: string) {
    commit({ ...state, sessions: state.sessions.filter((s) => s.id !== id), deleted: { ...state.deleted, [id]: now() } });
  },
  toggleFavorite(word: string) {
    const has = state.favorites.includes(word);
    commit({ ...state, favorites: has ? state.favorites.filter((w) => w !== word) : [...state.favorites, word], favoritesAt: now() });
  },
  /** apply data that came from the cloud (does not touch updatedAt, so it is not pushed back) */
  applyRemote(sessions: Session[], deletes: { id: string; at: string }[], fav?: { list: string[]; at: string }) {
    const m = mergeRemote({ sessions: state.sessions, deleted: state.deleted ?? {} }, { sessions, deletes });
    const favNewer = fav && (state.favoritesAt ?? '') < fav.at;
    if (!m.changed && !favNewer) return;
    commit({ ...state, sessions: m.sessions, deleted: m.deleted, ...(favNewer ? { favorites: fav!.list, favoritesAt: fav!.at } : {}) });
  },
  setSettings(p: Partial<Settings>) {
    commit({ ...state, settings: { ...state.settings, ...p } });
  },
  exportJson(): string {
    return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
  },
  /** merge: add sessions whose id is new; replace: overwrite everything. */
  importJson(text: string, mode: 'merge' | 'replace'): { ok: boolean; added: number; error?: string } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, added: 0, error: 'ไฟล์ไม่ใช่ JSON ที่ถูกต้อง' };
    }
    const data = normalize(parsed);
    if (!data) return { ok: false, added: 0, error: 'โครงสร้างข้อมูลไม่ถูกต้อง (ไม่พบรายการ sessions)' };
    if (mode === 'replace') {
      const t = now();
      commit({ ...data, sessions: data.sessions.map((s) => ({ ...s, updatedAt: t })), favoritesAt: t, deleted: {} });
      return { ok: true, added: data.sessions.length };
    }
    const ids = new Set(state.sessions.map((s) => s.id));
    const fresh = data.sessions.filter((s) => !ids.has(s.id)).map((s) => ({ ...s, updatedAt: now() }));
    const deleted = { ...state.deleted };
    fresh.forEach((s) => delete deleted[s.id]); // importing a backup restores sessions deleted earlier
    commit({
      ...state,
      sessions: [...state.sessions, ...fresh].sort((a, b) => b.date.localeCompare(a.date)),
      favorites: Array.from(new Set([...state.favorites, ...data.favorites])),
      favoritesAt: now(),
      deleted,
    });
    return { ok: true, added: fresh.length };
  },
  reset() {
    commit(blank());
  },
};
