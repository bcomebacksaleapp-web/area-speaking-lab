import { localCoach, polish, findGrammar, mergeAi } from '../src/lib/coach.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { VOCAB } from '../src/data/vocab.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error('FAIL:', m); } else console.log('ok  :', m); };

// 1. every scenario vocab term exists in the vocabulary bank
const bank = new Set(VOCAB.map((v) => v.en.replace(/\s*\(.*\)/, '').toLowerCase()));
const missing = SCENARIOS.flatMap((s) => s.vocab.filter((v) => !bank.has(v.toLowerCase())));
ok(missing.length === 0, `scenario vocab in bank (missing: ${missing.join(', ') || 'none'})`);
ok(new Set(SCENARIOS.map((s) => s.id)).size === SCENARIOS.length, 'scenario ids unique');

// 2. grammar
ok(findGrammar('We was late. He have a plan.').length === 2, 'detects we was / he have');
ok(polish('i think we was late') === 'I think we were late.', 'polish fixes i / was');
ok(polish('um we will start tomorrow') === 'We will start tomorrow.', 'polish removes filler');
ok(findGrammar('We have 20 workers on site today.').length === 0, 'no false positive on plural');
ok(findGrammar('There are 12 carpenters and a new engineer.').length === 0, 'no false positive: there are / a new engineer');

// 3. sample answers should score high; empty should score 0; weak scores lower
const sc = SCENARIOS.find((s) => s.id === 'pm-1')!;
const full = localCoach({ scenario: sc, answers: sc.sample, mode: 'full', durationSec: 40 });
ok(full.total >= 85, `sample answer scores high (${full.total})`);
const empty = localCoach({ scenario: sc, answers: { answer: '', reason: '', example: '', action: '' }, mode: 'full', durationSec: 0 });
ok(empty.total === 0 && empty.missing.length === 4, 'empty answer = 0, 4 missing');
const weak = localCoach({ scenario: sc, answers: { answer: 'yes', reason: 'we was good', example: '', action: 'we finished tomorrow' }, mode: 'full', durationSec: 10 });
ok(weak.total < full.total && weak.missing.includes('example'), `weak answer lower (${weak.total}) and flags missing example`);
ok(weak.grammar.length >= 1 && weak.suggested.length > 20, 'weak: grammar fix + suggested response');
const single = localCoach({ scenario: sc, answers: { ...empty.missing.length ? { answer: '', reason: 'Because we have enough workers.', example: '', action: '' } : sc.sample }, mode: 'stage', stagePracticed: 'reason', durationSec: 6 });
ok(single.evaluated.length === 1 && single.total > 50, `single stage evaluated alone (${single.total})`);

// 3b. bare Yes counts as an answer; "yesterday" does not
import { stageDone } from '../src/lib/coach.ts';
ok(stageDone('answer', 'Yes') && stageDone('answer', 'no.') && !stageDone('answer', 'yesterday') && !stageDone('reason', 'Yes'), 'stageDone handles bare yes/no');

// 4. AI merge falls back to local for bad fields
const m = mergeAi({ scores: { structure: 20, grammar: 'x' }, suggested: 'Hello.' }, full);
ok(m.source === 'ai' && m.scores.structure === 20 && m.scores.grammar === full.scores.grammar && m.suggested === 'Hello.', 'mergeAi validates fields');
try { mergeAi(null, full); ok(false, 'mergeAi rejects null'); } catch { ok(true, 'mergeAi rejects null'); }

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
(globalThis as any).process.exit(fails ? 1 : 0);
