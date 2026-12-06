import { mergeRemote, pendingPush } from '../src/lib/merge.ts';
import { parseFirebaseConfig } from '../src/lib/syncConfig.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error('FAIL:', m); } else console.log('ok  :', m); };
const S = (id: string, date: string, updatedAt?: string): any => ({ id, date, updatedAt, score: 50, answers: {}, feedback: {} });

// newer wins, older ignored
let r = mergeRemote({ sessions: [S('a', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z')], deleted: {} }, { sessions: [S('a', '2026-01-01T00:00:00Z', '2026-01-05T00:00:00Z'), S('b', '2026-01-03T00:00:00Z')], deletes: [] });
ok(r.sessions.length === 2 && r.sessions.find((s) => s.id === 'a')!.updatedAt === '2026-01-05T00:00:00Z' && r.changed, 'newer remote edit wins, new remote session added');
r = mergeRemote({ sessions: [S('a', '2026-01-01T00:00:00Z', '2026-01-09T00:00:00Z')], deleted: {} }, { sessions: [S('a', '2026-01-01T00:00:00Z', '2026-01-05T00:00:00Z')], deletes: [] });
ok(!r.changed && r.sessions[0].updatedAt === '2026-01-09T00:00:00Z', 'older remote does not overwrite local');

// deletions
r = mergeRemote({ sessions: [S('a', '2026-01-01T00:00:00Z')], deleted: {} }, { sessions: [], deletes: [{ id: 'a', at: '2026-02-01T00:00:00Z' }] });
ok(r.sessions.length === 0 && r.deleted.a === '2026-02-01T00:00:00Z', 'remote deletion removes local session');
r = mergeRemote({ sessions: [S('a', '2026-01-01T00:00:00Z', '2026-03-01T00:00:00Z')], deleted: {} }, { sessions: [], deletes: [{ id: 'a', at: '2026-02-01T00:00:00Z' }] });
ok(r.sessions.length === 1, 'edit made after the remote deletion survives');
r = mergeRemote({ sessions: [], deleted: { a: '2026-04-01T00:00:00Z' } }, { sessions: [S('a', '2026-01-01T00:00:00Z', '2026-03-01T00:00:00Z')], deletes: [] });
ok(r.sessions.length === 0 && r.deleted.a === '2026-04-01T00:00:00Z', 'local deletion newer than remote session is not undone');
r = mergeRemote({ sessions: [], deleted: { a: '2026-01-01T00:00:00Z' } }, { sessions: [S('a', '2026-01-01T00:00:00Z', '2026-03-01T00:00:00Z')], deletes: [] });
ok(r.sessions.length === 1 && !r.deleted.a, 'remote edit newer than a local deletion brings it back');

// push planning
const local = { sessions: [S('a', '2026-01-01T00:00:00Z', 'u1'), S('b', '2026-01-02T00:00:00Z', 'u2')], deleted: { c: 'd1' } };
let p = pendingPush(local, { a: 'u1' });
ok(p.sessions.length === 1 && p.sessions[0].id === 'b' && p.deletes.length === 1, 'only unsynced sessions and tombstones are pushed');
p = pendingPush(local, { a: 'u1', b: 'u2', c: 'xd1' });
ok(p.sessions.length === 0 && p.deletes.length === 0, 'nothing pending when everything is synced (no echo loop)');

// config parsing
const good = parseFirebaseConfig(`const firebaseConfig = { apiKey: "AIzaXXX", authDomain: "demo.firebaseapp.com", projectId: "demo", storageBucket: "demo.appspot.com", messagingSenderId: "1", appId: "1:1:web:abc" };`);
ok(good.ok && good.cfg.projectId === 'demo', 'parses pasted firebaseConfig');
ok(!parseFirebaseConfig('{"type":"service_account","private_key":"-----BEGIN"}').ok, 'rejects service-account JSON');
ok(!parseFirebaseConfig('{ apiKey: "x" }').ok, 'rejects incomplete config');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
(globalThis as any).process.exit(fails ? 1 : 0);
