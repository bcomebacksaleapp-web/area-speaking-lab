import { vocabKey, stampDiff, mergeStamps, applyStamps, pendingStamps } from '../src/lib/sharedVocab.ts';
import { parseDeepLink, usedWords } from '../src/lib/deepLink.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error('FAIL:', m); } else console.log('ok  :', m); };

ok(vocabKey('  Slump  Test ') === 'slump test', 'key is trimmed, lower-case, single-spaced');

const d = stampDiff(['Formwork', 'beam'], ['beam', 'Scaffolding'], 'T1');
ok(d.scaffolding?.v === true && d.formwork?.v === false && !d.beam, 'diff stamps additions and removals only');

let m = mergeStamps({ beam: { v: true, t: '2026-01-01' } }, { beam: { v: false, t: '2026-02-01' }, slab: { v: true, t: '2026-01-05' } });
ok(m.merged.beam.v === false && m.merged.slab.v === true && m.changed.sort().join() === 'beam,slab', 'newer remote wins, new key added');
m = mergeStamps({ beam: { v: true, t: '2026-03-01' } }, { beam: { v: false, t: '2026-02-01' } });
ok(m.merged.beam.v === true && m.changed.length === 0, 'older remote does not undo a newer local change');
m = mergeStamps({}, { bad: { v: 'x', t: 1 } as any });
ok(!m.merged.bad, 'malformed remote entries are ignored');

const display = (k: string) => ({ slab: 'slab', scaffolding: 'scaffolding' } as Record<string, string>)[k];
const list = applyStamps(['beam', 'Formwork'], { formwork: { v: false, t: 'x' }, slab: { v: true, t: 'x' }, ghost: { v: true, t: 'x' } }, ['formwork', 'slab', 'ghost'], display);
ok(list.join() === 'beam,slab', 'apply adds known terms, removes un-marked ones, skips terms this app does not have');

const p = pendingStamps({ a: { v: true, t: '1' }, b: { v: false, t: '2' } }, { a: '1' });
ok(Object.keys(p).join() === 'b', 'only stamps not yet in the cloud are pushed');

// deep link from SITE VOCAB
const dl = parseDeepLink('#practice=scqr-3&words=formwork,slump%20test');
ok(dl?.scenario === 'scqr-3' && dl.words.join('|') === 'formwork|slump test', 'deep link: scenario id and words parsed');
ok(parseDeepLink('#settings') === null && parseDeepLink('#practice=<script>') === null, 'deep link: unrelated or unsafe hash ignored');
ok(usedWords(['formwork', 'slump test', 'excavation', 'pile'], 'We checked the Formwork. The slump test passed and we are excavating.').join('|') === 'formwork|slump test|excavation', 'used words: whole terms and word stems found, missing ones not');
console.log(fails ? `\n${fails} FAILED` : '\nall shared-vocab tests passed');
(globalThis as any).process.exit(fails ? 1 : 0);
