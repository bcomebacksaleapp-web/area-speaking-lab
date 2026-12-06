import { localCoach, polish, findGrammar, mergeAi, checkPlan } from '../src/lib/coach.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { VOCAB } from '../src/data/vocab.ts';
import { emptyAnswers, emptyPlan } from '../src/types.ts';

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
const full = localCoach({ scenario: sc, answers: { ...emptyAnswers(), ...sc.sample }, mode: 'full', durationSec: 40 });
ok(full.total >= 85, `sample answer scores high (${full.total})`);
const empty = localCoach({ scenario: sc, answers: emptyAnswers(), mode: 'full', durationSec: 0 });
ok(empty.total === 0 && empty.missing.length === 4, 'empty answer = 0, 4 missing');
const weak = localCoach({ scenario: sc, answers: { ...emptyAnswers(), answer: 'yes', reason: 'we was good', action: 'we finished tomorrow' }, mode: 'full', durationSec: 10 });
ok(weak.total < full.total && weak.missing.includes('example'), `weak answer lower (${weak.total}) and flags missing example`);
ok(weak.grammar.length >= 1 && weak.suggested.length > 20, 'weak: grammar fix + suggested response');
const single = localCoach({ scenario: sc, answers: { ...emptyAnswers(), reason: 'Because we have enough workers.' }, mode: 'stage', stagePracticed: 'reason', durationSec: 6 });
ok(single.evaluated.length === 1 && single.total > 50, `single stage evaluated alone (${single.total})`);

// 3b. bare Yes counts as an answer; "yesterday" does not
import { stageDone } from '../src/lib/coach.ts';
ok(stageDone('answer', 'Yes') && stageDone('answer', 'no.') && !stageDone('answer', 'yesterday') && !stageDone('reason', 'Yes'), 'stageDone handles bare yes/no');

// 3c. SCQA + SCQR: every sample answer scores high and is complete
for (const fw of ['scqa', 'scqr'] as const) {
  const list = SCENARIOS.filter((x) => x.framework === fw);
  ok(list.length >= 12, `${fw} scenarios present (${list.length})`);
  const low = list.map((x) => ({ id: x.id, fb: localCoach({ scenario: x, answers: { ...emptyAnswers(), ...x.sample }, mode: 'full', durationSec: 40 }) })).filter((r) => r.fb.total < 85 || r.fb.missing.length || r.fb.grammar.length);
  ok(low.length === 0, `all ${fw} samples score >=85, no grammar flags (${low.map((r) => r.id + ':' + r.fb.total + ' ' + r.fb.grammar.map((g) => g.wrong).join('/') + ' ' + r.fb.notes.join(';')).join(' | ') || 'ok'})`);
}
const scqr = SCENARIOS.filter((x) => x.framework === 'scqr');
const sq = scqr[0];
const sqWeak = localCoach({ scenario: sq, answers: { ...emptyAnswers(), situation: 'we build slab', complication: 'rain', question: '', solution: 'we will adding worker' }, mode: 'full', durationSec: 8 });
ok(sqWeak.framework === 'scqr' && sqWeak.evaluated[0] === 'situation' && sqWeak.missing.includes('question') && sqWeak.total < 70, `weak SCQR flagged (${sqWeak.total}, missing ${sqWeak.missing})`);
ok(sqWeak.suggested.includes(sq.sample.question!), 'weak SCQR gets sample question in suggested answer');
ok(sqWeak.notes.some((n) => n.includes('R (Resolution)')), 'one-line resolution is flagged: needs ordered steps');
const oneLine = localCoach({ scenario: sq, answers: { ...emptyAnswers(), ...sq.sample, solution: 'We will add a night shift and report to you every morning.' }, mode: 'full', durationSec: 30 });
ok(oneLine.scores.structure < localCoach({ scenario: sq, answers: { ...emptyAnswers(), ...sq.sample }, mode: 'full', durationSec: 30 }).scores.structure, 'SCQR: multi-step plan scores higher structure than one-liner');
const qa = SCENARIOS.find((x) => x.framework === 'scqa')!;
const qaOne = localCoach({ scenario: qa, answers: { ...emptyAnswers(), ...qa.sample }, mode: 'full', durationSec: 30 });
ok(qaOne.framework === 'scqa' && qaOne.evaluated[3] === 'finalAnswer' && qaOne.missing.length === 0, 'SCQA: concise answer is accepted as the final step');
ok(new Set(SCENARIOS.map((x) => x.id)).size === SCENARIOS.length, 'scenario ids unique across all frameworks');

// 3d. think-then-speak: SCQR plan vs spoken AREA answer
const pm = SCENARIOS.find((x) => x.id === 'site-3')!;
const spoken = { ...emptyAnswers(), ...pm.sample };
const goodPlan = { situation: 'We are three days behind schedule', complication: 'heavy rain, could not pour concrete, lost four working days', question: 'How can we catch up?', solution: 'add a night shift\nwork on Sundays\nreport progress daily' };
const pc = checkPlan(goodPlan, spoken);
ok(pc.filled === 4 && pc.steps >= 3 && pc.coverage !== null && pc.coverage >= 0.5, `good English plan: filled ${pc.filled}, steps ${pc.steps}, coverage ${pc.coverage}`);
const thaiPlan = checkPlan({ situation: 'งานล่าช้า 3 วัน', complication: 'ฝนตกหนัก', question: 'จะเร่งงานอย่างไร', solution: 'เพิ่มกะกลางคืน' }, spoken);
ok(thaiPlan.coverage === null && thaiPlan.filled === 4 && thaiPlan.notes.some((n) => n.includes('ภาษาไทย')), 'Thai-only plan: coverage not faked, user told why');
const offPlan = checkPlan({ ...goodPlan, solution: 'order cement, hire painters, repaint building' }, { ...emptyAnswers(), answer: 'Yes we can.', reason: 'Because it is fine.', example: 'Nothing special today.', action: 'We will wait.' });
ok(offPlan.coverage !== null && offPlan.coverage < 0.5 && offPlan.notes.some((n) => n.includes('ยังไม่ได้พูด')), `speech ignoring the plan flagged (${offPlan.coverage})`);
const emptyP = checkPlan(emptyPlan(), spoken);
ok(emptyP.filled === 0 && emptyP.notes[0].includes('0/4'), 'empty plan flagged');
ok(checkPlan({ ...goodPlan, solution: 'add night shift' }, spoken).notes.some((n) => n.includes('หลายขั้น')), 'single-line resolution flagged');

const numPlan = checkPlan({ situation: '3 days behind schedule', complication: 'heavy rain stopped concrete', question: 'catch up how', solution: '1. night shift' + String.fromCharCode(10) + '2. Sunday work' }, { ...emptyAnswers(), answer: 'We are three days behind schedule.', reason: 'Heavy rain stopped the concrete work.', example: 'We will catch up.', action: 'A night shift and Sunday work.' });
ok(numPlan.coverage === 1 && !numPlan.missing.includes('1'), `list markers ignored, "3" matches "three" (coverage ${numPlan.coverage}, missing ${numPlan.missing})`);

// 4. AI merge falls back to local for bad fields
const m = mergeAi({ scores: { structure: 20, grammar: 'x' }, suggested: 'Hello.' }, full);
ok(m.source === 'ai' && m.scores.structure === 20 && m.scores.grammar === full.scores.grammar && m.suggested === 'Hello.', 'mergeAi validates fields');
try { mergeAi(null, full); ok(false, 'mergeAi rejects null'); } catch { ok(true, 'mergeAi rejects null'); }

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
(globalThis as any).process.exit(fails ? 1 : 0);
