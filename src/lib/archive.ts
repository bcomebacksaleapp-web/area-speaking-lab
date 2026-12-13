/**
 * Save voice clips from the cloud into a folder on this PC (Chrome/Edge: File System Access API).
 * Files: <folder>/YYYY-MM-DD/HH-MM_<stage>.<ext>. A clip is marked `archived` in Firestore once written,
 * so the daily GitHub Action may delete the cloud copy after 30 days. Un-archived clips stay on the cloud for 180 days.
 */
import { cloudClipBlob, cloudClipsToArchive, markClipArchived, type CloudClip } from './sync';

type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
};
export const archiveSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

const DB = 'area-speaking-lab-archive';
const idb = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function kv<T>(key: string, val?: T): Promise<T | undefined> {
  const d = await idb();
  return new Promise((res, rej) => {
    const t = d.transaction('kv', val === undefined ? 'readonly' : 'readwrite');
    const s = t.objectStore('kv');
    const r = val === undefined ? s.get(key) : s.put(val, key);
    t.oncomplete = () => res(val === undefined ? (r.result as T) : val);
    t.onerror = () => rej(t.error);
  });
}

export const savedFolder = () => kv<DirHandle>('dir').catch(() => undefined);
export async function pickFolder(): Promise<string> {
  const dir = (await (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker({ id: 'area-voice', mode: 'readwrite' }));
  await kv('dir', dir);
  return dir.name;
}
/** true when the folder can be written without asking (needs a click otherwise) */
export async function folderReady(ask: boolean): Promise<DirHandle | null> {
  const dir = await savedFolder();
  if (!dir) return null;
  const q = (await dir.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
  if (q === 'granted') return dir;
  if (!ask) return null;
  return (await dir.requestPermission?.({ mode: 'readwrite' })) === 'granted' ? dir : null;
}

const ext = (mime: string) => (/webm/.test(mime) ? 'webm' : /ogg/.test(mime) ? 'ogg' : /mpeg|mp3/.test(mime) ? 'mp3' : 'm4a');
const fileName = (c: CloudClip) => {
  const t = new Date(new Date(c.createdAt).getTime() + 7 * 3600e3).toISOString().slice(11, 16).replace(':', '-');
  return `${t}_${c.stage}_${c.id.slice(-6)}.${ext(c.mime)}`;
};

/** write every not-yet-archived cloud clip into the folder; returns how many were saved */
export async function archiveNow(dir: DirHandle, onProgress?: (done: number, total: number) => void): Promise<number> {
  const todo = await cloudClipsToArchive();
  let done = 0;
  for (const c of todo) {
    const blob = await cloudClipBlob(c);
    const day = await dir.getDirectoryHandle(c.date, { create: true });
    const fh = await day.getFileHandle(fileName(c), { create: true });
    const w = await fh.createWritable();
    await w.write(blob);
    await w.close();
    await markClipArchived(c.id);
    onProgress?.(++done, todo.length);
  }
  return done;
}
