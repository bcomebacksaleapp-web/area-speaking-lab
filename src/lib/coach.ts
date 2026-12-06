import type { Feedback, GrammarFix, Plan, PlanCheck, PracticeMode, Scenario, Settings, Stage } from '../types.ts';
import { PLAN_KEYS, stagesOf } from '../types.ts';
import { VOCAB } from '../data/vocab.ts';

export interface EvalInput {
  scenario: Scenario;
  answers: Record<Stage, string>;
  mode: PracticeMode;
  stagePracticed?: Stage;
  durationSec: number;
}

const WEIGHT: Record<Stage, number> = { answer: 6, reason: 6, example: 6, action: 7, situation: 6, complication: 7, question: 5, finalAnswer: 7, solution: 7 };
const STAGE_TH: Record<Stage, string> = {
  answer: 'A (Answer)',
  reason: 'R (Reason)',
  example: 'E (Example)',
  action: 'A (Action)',
  situation: 'S (Situation)',
  complication: 'C (Complication)',
  question: 'Q (Question)',
  finalAnswer: 'A (Answer)',
  solution: 'R (Resolution)',
};

export const wordsOf = (t: string) => t.toLowerCase().match(/[a-z0-9']+/g) ?? [];
/** A stage counts as answered with 2+ words; a bare "Yes"/"No" is a valid (if short) Answer. */
export const stageDone = (s: Stage, t: string) => wordsOf(t).length >= 2 || (s === 'answer' && /^\s*(yes|no|sure)\b/i.test(t));

// ---------------------------------------------------------------- grammar rules
interface Rule {
  re: RegExp;
  rep: (m: RegExpMatchArray) => string;
  thai: string;
}
const PLURAL_BASE: Record<string, string> = {
  informations: 'information', equipments: 'equipment', advices: 'advice', furnitures: 'furniture', feedbacks: 'feedback',
};
const BASE_VERB: Record<string, string> = {
  went: 'go', came: 'come', finished: 'finish', started: 'start', made: 'make', got: 'get', had: 'have', took: 'take', saw: 'see', did: 'do', completed: 'complete',
};
const TO_BASE: Record<string, string> = {
  finished: 'finish', started: 'start', completed: 'complete', done: 'do', finishing: 'finish', starting: 'start',
};
const S_FORM: Record<string, string> = {
  finish: 'finishes', start: 'starts', need: 'needs', work: 'works', arrive: 'arrives', require: 'requires', include: 'includes', take: 'takes', want: 'wants', cost: 'costs',
};

export const RULES: Rule[] = [
  { re: /\b(we|they|you) was\b/gi, rep: (m) => `${m[1]} were`, thai: 'ประธาน we / they / you ใช้ "were" ไม่ใช่ "was"' },
  { re: /\b(we|they) (is|has)\b/gi, rep: (m) => `${m[1]} ${m[2].toLowerCase() === 'is' ? 'are' : 'have'}`, thai: 'we / they ใช้ "are" และ "have" (ไม่ใช่ is / has)' },
  { re: /\b(he|she|it) have\b/gi, rep: (m) => `${m[1]} has`, thai: 'ประธาน he / she / it ใช้ "has" ไม่ใช่ "have"' },
  { re: /\bI has\b/g, rep: () => 'I have', thai: 'ประธาน I ใช้ "have" ไม่ใช่ "has"' },
  { re: /\b(he|she|it) don't\b/gi, rep: (m) => `${m[1]} doesn't`, thai: 'ประธาน he / she / it ใช้ "doesn\'t"' },
  {
    re: /\bdid(?:n't| not) (went|came|finished|started|made|got|had|took|saw|did|completed)\b/gi,
    rep: (m) => `didn't ${BASE_VERB[m[1].toLowerCase()]}`,
    thai: 'หลัง didn\'t ต้องใช้กริยาช่องที่ 1 (ไม่ต้องเติม -ed หรือใช้ช่อง 2)',
  },
  { re: /\bmore (better|bigger|faster|easier|cheaper|stronger)\b/gi, rep: (m) => m[1], thai: 'คำเปรียบเทียบ (better, faster…) ไม่ต้องใส่ "more" ซ้ำ' },
  { re: /\bcan able to\b/gi, rep: () => 'can', thai: 'ใช้ "can" หรือ "be able to" อย่างใดอย่างหนึ่ง ไม่ใช้ร่วมกัน' },
  { re: /\bdiscuss about\b/gi, rep: () => 'discuss', thai: '"discuss" ไม่ต้องมี "about" ตามหลัง' },
  { re: /\b(informations|equipments|advices|furnitures|feedbacks)\b/gi, rep: (m) => PLURAL_BASE[m[1].toLowerCase()], thai: 'คำนี้เป็นนามนับไม่ได้ จึงไม่เติม -s' },
  { re: /\bdepend of\b/gi, rep: () => 'depend on', thai: 'ใช้ "depend on" ไม่ใช่ "depend of"' },
  { re: /\bin the other hand\b/gi, rep: () => 'on the other hand', thai: 'สำนวนที่ถูกคือ "on the other hand"' },
  { re: /\bI am agree\b/gi, rep: () => 'I agree', thai: '"agree" เป็นกริยาอยู่แล้ว ไม่ต้องมี "am"' },
  { re: /\b(will|can|should|must|could|would) to\b/gi, rep: (m) => m[1], thai: 'หลัง will / can / should / must ไม่ต้องมี "to"' },
  {
    re: /\bwill (finished|started|completed|done|finishing|starting)\b/gi,
    rep: (m) => `will ${TO_BASE[m[1].toLowerCase()]}`,
    thai: 'หลัง will ต้องใช้กริยาช่องที่ 1 เช่น "will finish"',
  },
  { re: /\bbecause of (we|they|I|he|she)\b/gi, rep: (m) => `because ${m[1]}`, thai: 'หลัง "because of" ใช้คำนาม ถ้าตามด้วยประโยคให้ใช้ "because"' },
  { re: /\b(?:much|a lot of) (workers|people|trucks|materials|engineers)\b/gi, rep: (m) => `many ${m[1]}`, thai: 'นามนับได้พหูพจน์ใช้ "many"' },
  { re: /\bmany (concrete|equipment|information|water|work)\b/gi, rep: (m) => `much ${m[1]}`, thai: 'นามนับไม่ได้ใช้ "much" ไม่ใช่ "many"' },
  { re: /\bthere is (\d+|many|several|two|three|four|five|six|seven|eight|nine|ten|twenty) /gi, rep: (m) => `there are ${m[1]} `, thai: 'จำนวนมากกว่าหนึ่งใช้ "there are"' },
  {
    re: /\b(he|she|it) (finish|start|need|work|arrive|require|include|take|want|cost)\b/gi,
    rep: (m) => `${m[1]} ${S_FORM[m[2].toLowerCase()]}`,
    thai: 'ประธาน he / she / it ในปัจจุบันกาลต้องเติม -s/-es ที่กริยา',
  },
  {
    re: /\b(\d+|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty) (worker|truck|day|week|bag|floor|engineer|carpenter|supplier)\b/gi,
    rep: (m) => `${m[1]} ${m[2]}s`,
    thai: 'ตัวเลขมากกว่า 1 ต้องใช้นามพหูพจน์ (เติม -s)',
  },
  { re: /\b(?:is|are) finish\b/gi, rep: () => 'is finished', thai: 'ใช้ "finished" (ช่องที่ 3) เมื่อหมายถึงงานเสร็จแล้ว' },
  {
    re: /\ba (engineer|order|inspection|update|issue|urgent|hour|approval|additional|extra|old)\b/gi,
    rep: (m) => `an ${m[1]}`,
    thai: 'คำที่ขึ้นต้นด้วยเสียงสระใช้ "an" ไม่ใช่ "a"',
  },
  { re: /(?:^|(?<=[\s(]))i(?=[\s',.!?]|$)/g, rep: () => 'I', thai: 'สรรพนาม "I" ต้องเขียนเป็นตัวพิมพ์ใหญ่เสมอ' },
];

function matchCase(orig: string, rep: string) {
  return /^[A-Z]/.test(orig) ? rep.charAt(0).toUpperCase() + rep.slice(1) : rep;
}

export function findGrammar(text: string): GrammarFix[] {
  const out: GrammarFix[] = [];
  const seen = new Set<string>();
  for (const r of RULES) {
    for (const m of text.matchAll(new RegExp(r.re.source, r.re.flags))) {
      const right = matchCase(m[0], r.rep(m as RegExpMatchArray));
      const k = `${m[0].toLowerCase()}>${right.toLowerCase()}`;
      if (m[0] === right || seen.has(k)) continue;
      seen.add(k);
      out.push({ wrong: m[0].trim(), right: right.trim(), thai: r.thai });
    }
  }
  return out;
}

const FILLERS = /\b(um+|uh+|erm|er|hmm+|you know|i mean|like)\b/gi;

/** Fix grammar rules, remove filler words, capitalize sentences, add final period. */
export function polish(text: string): string {
  let t = text.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  t = t.replace(/\b(um+|uh+|erm|hmm+|you know)\b[,]?\s*/gi, '');
  for (const r of RULES) t = t.replace(new RegExp(r.re.source, r.re.flags), (...a) => {
    const m = a.slice(0, -2) as unknown as RegExpMatchArray;
    return matchCase(String(a[0]), r.rep(m));
  });
  t = t.replace(/\s+([,.!?])/g, '$1').trim();
  t = t.replace(/(^|[.!?]\s+)([a-z])/g, (_m, p, c) => p + c.toUpperCase());
  if (t && !/[.!?]$/.test(t)) t += '.';
  return t;
}

// ---------------------------------------------------------------- stage markers
const MARKERS: Record<Stage, (t: string) => boolean> = {
  answer: (t) => {
    const first = t.trim().split(/[.!?]/)[0];
    return wordsOf(first).length <= 16 && !/^\s*(because|since)\b/i.test(first);
  },
  reason: (t) => /\b(because|since|due to|the reason|so that|that is why|this is why|which is why|therefore|as the|as we|so we|so the|depends on|this is)\b/i.test(t),
  example: (t) => /\b(for example|for instance|such as|currently|today|yesterday|this (morning|week|month)|last (week|month|year)|there (are|is))\b|\d/i.test(t),
  action: (t) => /\b(will|going to|next step|plan to|need to|should|must|shall|'ll|then|tomorrow|next (week|monday|month))\b/i.test(t),
  // SCQR
  situation: (t) => wordsOf(t).length >= 6,
  complication: (t) => /\b(but|however|unfortunately|although|problem|issue|delay\w*|shortage|late|behind|cannot|can't|risk\w*|danger\w*|difficult|not enough|short of|out of stock|rejected|increase\w*|lower|poor|fail\w*|wrong|damage\w*)\b/i.test(t),
  question: (t) => /\?|\b(how|what|which|who|whether|should|can we|could we|the question)\b/i.test(t),
  finalAnswer: (t) => wordsOf(t).length <= 45 && /\b(yes|no|can|cannot|will|recommend|propose|should|must|decided|decide|by adding|if we)\b/i.test(t),
  // Resolution = an action plan with an order of steps, not a one-line answer
  solution: (t) =>
    /\b(will|recommend|propose|should|plan to|need to|decided|decide|next step|must)\b/i.test(t) &&
    /\b(first|second|third|then|next|after that|finally|step|also)\b/i.test(t),
};
const MIN_WORDS: Record<Stage, number> = { answer: 3, reason: 5, example: 5, action: 5, situation: 6, complication: 6, question: 4, finalAnswer: 6, solution: 12 };

const BASIC = new Set(['good', 'very', 'thing', 'things', 'stuff', 'nice', 'bad', 'big']);
const UPGRADES: { re: RegExp; better: string; thai: string }[] = [
  { re: /\bvery good\b/i, better: 'excellent', thai: '"very good" แทนด้วยคำที่ทรงพลังกว่า เช่น "excellent"' },
  { re: /\bvery bad\b/i, better: 'serious / poor', thai: '"very bad" ใช้ "serious" (ปัญหา) หรือ "poor" (คุณภาพ) จะดูเป็นมืออาชีพกว่า' },
  { re: /\bvery big\b/i, better: 'significant / major', thai: '"very big" ใช้ "significant" หรือ "major" ในงานโครงการ' },
  { re: /\ba lot of problem(s)?\b/i, better: 'several issues', thai: 'ในงานวิศวกรรมนิยมใช้ "issues" แทน "problems" และ "several" แทน "a lot of"' },
  { re: /\bfinish the work\b/i, better: 'complete the work', thai: '"complete" ฟังเป็นทางการและเหมาะกับรายงานงานก่อสร้างมากกว่า' },
];

const termOf = (en: string) => en.replace(/\s*\(.*\)/, '').toLowerCase();
const hasTerm = (text: string, term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text);
export const thaiFor = (word: string) => VOCAB.find((v) => termOf(v.en) === word.toLowerCase())?.th ?? 'ดูความหมายในคลังคำศัพท์';


// ---------------------------------------------------------------- local evaluation
export function localCoach(inp: EvalInput): Feedback {
  const { scenario: sc, answers, mode, stagePracticed } = inp;
  const fwName = sc.framework.toUpperCase();
  const evaluated: Stage[] = mode === 'stage' && stagePracticed ? [stagePracticed] : stagesOf(sc.framework);
  const text = evaluated.map((s) => answers[s].trim()).filter(Boolean).join(' ');
  const words = wordsOf(text);
  const total = words.length;
  const notes: string[] = [];

  // ---- structure (25)
  const present = (s: Stage) => stageDone(s, answers[s]);
  const missing = evaluated.filter((s) => !present(s));
  const wsum = evaluated.reduce((a, s) => a + WEIGHT[s], 0);
  let structure = 0;
  const weakMarker: Stage[] = [];
  for (const s of evaluated) {
    if (!present(s)) continue;
    const t = answers[s];
    const hasMarker = MARKERS[s](t);
    if (!hasMarker) weakMarker.push(s);
    const longEnough = wordsOf(t).length >= MIN_WORDS[s];
    structure += WEIGHT[s] * (0.4 + (hasMarker ? 0.4 : 0) + (longEnough ? 0.2 : 0));
  }
  structure = (structure / wsum) * 25;

  for (const s of missing) notes.push(`ยังไม่มีส่วน ${STAGE_TH[s]} — ${hint(s)}`);
  for (const s of weakMarker) notes.push(`ส่วน ${STAGE_TH[s]} ยังไม่ชัดเจน — ${hint(s)}`);

  // ---- grammar (25)
  const fixes = evaluated.flatMap((s) => findGrammar(answers[s]));
  let grammar = total === 0 ? 0 : Math.max(0, 25 - fixes.length * 4);
  if (total > 0 && total < 5) grammar = Math.min(grammar, 15);
  if (fixes.length === 0 && total >= 5) notes.push('ไวยากรณ์: ไม่พบข้อผิดพลาดที่ระบบตรวจจับได้ — เยี่ยมมาก (ระบบในเครื่องตรวจได้เฉพาะรูปแบบที่พบบ่อย)');

  // ---- vocabulary (25)
  const terms = new Set<string>();
  for (const v of VOCAB) if (hasTerm(text, termOf(v.en))) terms.add(termOf(v.en));
  for (const v of sc.vocab) if (hasTerm(text, v)) terms.add(v.toLowerCase());
  const uniq = new Set(words).size;
  const basicCount = words.filter((w) => BASIC.has(w)).length;
  let vocabulary = 0;
  if (total >= 3) {
    vocabulary = 5 + Math.min(terms.size, 6) * 2.5 + (total >= 10 ? (uniq / total) * 4 : 2) - Math.max(0, basicCount - 2) * 1.5;
    vocabulary = Math.max(0, Math.min(25, vocabulary));
  }
  const unusedVocab = sc.vocab.filter((v) => !hasTerm(text, v));
  if (terms.size === 0 && total >= 3) notes.push('คำศัพท์: ยังไม่ได้ใช้ศัพท์เฉพาะงานก่อสร้าง ลองเพิ่มคำจากรายการ "คำศัพท์แนะนำ"');

  // ---- clarity (25)
  let clarity = 0;
  const idealMin = mode === 'stage' ? 5 : 25;
  const idealMax = mode === 'stage' ? 35 : 130;
  if (total > 0) {
    clarity = 25;
    if (total < idealMin) clarity -= ((idealMin - total) / idealMin) * 12;
    if (total > idealMax) clarity -= 4;
    const fill = (text.match(FILLERS) ?? []).filter((f) => f.toLowerCase() !== 'like' || /\blike\b(?! (to|that|this|the))/i.test(text)).length;
    if (fill) {
      clarity -= Math.min(6, fill * 1.5);
      notes.push(`ความชัดเจน: พบคำเสริม (filler) ${fill} จุด เช่น um / uh / you know — ลองหยุดสั้นๆ แทน`);
    }
    const repeats = (text.toLowerCase().match(/\b(\w+) \1\b/g) ?? []).length;
    if (repeats) clarity -= Math.min(4, repeats * 1.5);
    const longest = Math.max(...evaluated.map((s) => wordsOf(answers[s]).length));
    if (longest > 40) {
      clarity -= 4;
      notes.push('ความชัดเจน: บางส่วนยาวเกินไป ลองแบ่งเป็นประโยคสั้นๆ ประโยคละหนึ่งความคิด');
    }
    if (inp.durationSec >= 8) {
      const wpm = (total / inp.durationSec) * 60;
      if (wpm > 190) {
        clarity -= 3;
        notes.push('ความชัดเจน: พูดเร็วไปเล็กน้อย ลองช้าลงให้ผู้ฟังตามทัน');
      }
    }
    if (total < idealMin) notes.push(`ความชัดเจน: คำตอบสั้นไป (${total} คำ) ลองขยายความให้ครบมากขึ้น`);
  }

  const scores = {
    structure: Math.round(structure),
    grammar: Math.round(grammar),
    vocabulary: Math.round(vocabulary),
    clarity: Math.round(Math.max(0, clarity)),
  };

  // ---- better sentences
  const better: Feedback['betterSentences'] = [];
  for (const s of evaluated) {
    const orig = answers[s].trim();
    if (!present(s)) continue;
    const p = polish(orig);
    if (!MARKERS[s](orig)) {
      better.push({ original: orig, better: sc.sample[s] ?? '', thai: `ตัวอย่างประโยคส่วน ${STAGE_TH[s]} ที่ชัดเจนขึ้น` });
    } else if (p && p.toLowerCase().replace(/[.,]/g, '') !== orig.toLowerCase().replace(/[.,]/g, '')) {
      better.push({ original: orig, better: p, thai: 'แก้ไวยากรณ์และเรียบเรียงให้เป็นธรรมชาติ' });
    }
    for (const u of UPGRADES) if (u.re.test(orig)) better.push({ original: orig.match(u.re)![0], better: u.better, thai: u.thai });
  }

  // ---- suggested complete response
  const suggested = evaluated
    .map((s) => (present(s) && MARKERS[s](answers[s]) ? polish(answers[s]) : sc.sample[s] ?? ''))
    .join(' ');

  if (scores.structure >= 22 && missing.length === 0) notes.unshift(`โครงสร้าง ${fwName} ครบทั้งสี่ส่วน — ทำได้ดีมาก`);

  return {
    source: 'local',
    framework: sc.framework,
    total: scores.structure + scores.grammar + scores.vocabulary + scores.clarity,
    scores,
    evaluated,
    missing,
    grammar: fixes,
    betterSentences: better,
    vocabulary: unusedVocab.slice(0, 5).map((w) => ({ word: w, thai: thaiFor(w) })),
    notes,
    suggested,
  };
}

function hint(s: Stage): string {
  return {
    answer: 'ตอบคำถามตรงๆ ในประโยคแรก เช่น "Yes, we can…"',
    reason: 'ใช้ "Because…" เพื่ออธิบายเหตุผล',
    example: 'ยกตัวอย่างหรือตัวเลข เช่น "For example, we have 20 workers…"',
    action: 'บอกขั้นตอนต่อไป เช่น "We will… tomorrow."',
    situation: 'เล่าบริบทปัจจุบันให้ชัด เช่น "Currently we are building the second floor slab."',
    complication: 'บอกปัญหาหรือสิ่งที่เปลี่ยนไป เช่น "However, heavy rain stopped the work."',
    question: 'ตั้งคำถามหลัก เช่น "So how can we catch up?"',
    finalAnswer: 'ตอบสั้นๆ ตรงคำถาม เช่น "I recommend adding a night shift."',
    solution: 'เสนอแผนเป็นลำดับขั้น เช่น "First, we will… Then, we will… Finally, we will…"',
  }[s];
}

export function combine(answers: Record<Stage, string>, stages: Stage[] = stagesOf('area')): string {
  return stages.map((s) => polish(answers[s])).filter(Boolean).join(' ');
}

// ---------------------------------------------------------------- optional AI backend
/**
 * The frontend never holds an API key. `endpoint` is your own backend/proxy (which keeps the key).
 * Request:  POST { question, level, mode, answers, evaluated, durationSec, language: 'th' }
 * Response: JSON shaped like Feedback (see README). Missing fields fall back to local values.
 */
export async function evaluate(inp: EvalInput, settings: Settings): Promise<Feedback> {
  const local = localCoach(inp);
  if (!settings.useAi || !settings.aiEndpoint) return local;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25000);
    const res = await fetch(settings.aiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: inp.scenario.question,
        level: inp.scenario.level,
        mode: inp.mode,
        answers: inp.answers,
        evaluated: local.evaluated,
        durationSec: inp.durationSec,
        language: 'th',
      }),
      signal: ctl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return mergeAi(await res.json(), local);
  } catch (e) {
    const why = e instanceof Error ? e.message : 'unknown';
    return { ...local, notes: [`เชื่อมต่อ AI ไม่สำเร็จ (${why}) — ใช้การประเมินในเครื่องแทน`, ...local.notes] };
  }
}

const num = (v: unknown, max: number, fb: number) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : fb);
const arr = <T,>(v: unknown, fb: T[], ok: (x: unknown) => boolean): T[] => (Array.isArray(v) && v.every(ok) ? (v as T[]) : fb);

export function mergeAi(raw: unknown, local: Feedback): Feedback {
  if (!raw || typeof raw !== 'object') throw new Error('invalid response');
  const r = raw as Record<string, any>;
  const sc = r.scores ?? {};
  const scores = {
    structure: num(sc.structure, 25, local.scores.structure),
    grammar: num(sc.grammar, 25, local.scores.grammar),
    vocabulary: num(sc.vocabulary, 25, local.scores.vocabulary),
    clarity: num(sc.clarity, 25, local.scores.clarity),
  };
  const isStr = (x: unknown) => typeof x === 'string';
  const obj = (keys: string[]) => (x: unknown) => !!x && typeof x === 'object' && keys.every((k) => isStr((x as any)[k]));
  return {
    ...local,
    source: 'ai',
    scores,
    total: scores.structure + scores.grammar + scores.vocabulary + scores.clarity,
    grammar: arr(r.grammar, local.grammar, obj(['wrong', 'right', 'thai'])),
    betterSentences: arr(r.betterSentences, local.betterSentences, obj(['original', 'better', 'thai'])),
    vocabulary: arr(r.vocabulary, local.vocabulary, obj(['word', 'thai'])),
    notes: arr(r.notes, local.notes, isStr),
    suggested: isStr(r.suggested) && r.suggested.trim() ? r.suggested : local.suggested,
  };
}

// ---------------------------------------------------------------- think-then-speak: SCQR plan vs AREA speech
const PLAN_TH: Record<(typeof PLAN_KEYS)[number], string> = { situation: 'S (Situation)', complication: 'C (Complication)', question: 'Q (Question)', solution: 'R (Resolution)' };
const STOP = new Set(['that', 'this', 'with', 'have', 'will', 'from', 'they', 'there', 'their', 'been', 'were', 'what', 'when', 'which', 'would', 'could', 'should', 'about', 'into', 'than', 'then', 'also', 'your', 'them', 'some', 'more', 'very', 'just', 'only', 'because', 'however', 'first', 'finally', 'next']);
const stem = (w: string) => w.slice(0, 5);
const NUM_WORD: Record<string, string> = { '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten', '15': 'fifteen', '20': 'twenty', '30': 'thirty' };

/**
 * Compares the SCQR plan with what was actually said. Coverage is only measured on English words/numbers in the
 * plan (a Thai plan cannot be matched against English speech), and is guidance, not part of the 100-point score.
 */
export function checkPlan(plan: Plan, answers: Record<Stage, string>, stages: Stage[] = stagesOf('area')): PlanCheck {
  const filledKeys = PLAN_KEYS.filter((k) => plan[k].trim().length >= 4);
  const filled = filledKeys.length;
  const lines = plan.solution.split(/\n|(?:^|\s)\d+[.)]\s/).map((x) => x.trim()).filter((x) => x.length >= 3);
  const seq = (plan.solution.match(/\b(first|second|third|then|next|finally|after that)\b/gi) ?? []).length;
  const steps = Math.max(lines.length, seq);

  const planWords = Array.from(new Set(PLAN_KEYS.flatMap((k) => wordsOf(plan[k].replace(/^\s*\d+[.)]\s*/gm, ''))).filter((w) => /^\d+$/.test(w) || (w.length >= 4 && !STOP.has(w)))));
  const spoken = new Set(wordsOf(stages.map((s) => answers[s]).join(' ')).map(stem));
  const spokenNums = new Set(wordsOf(stages.map((s) => answers[s]).join(' ')));
  const hit = (w: string) => (/^\d+$/.test(w) ? spokenNums.has(w) || (NUM_WORD[w] !== undefined && spokenNums.has(NUM_WORD[w])) : spoken.has(stem(w)));
  const coverage = planWords.length >= 4 ? planWords.filter(hit).length / planWords.length : null;
  const missing = planWords.filter((w) => !hit(w)).slice(0, 6);

  const notes: string[] = [];
  if (filled < 4) notes.push(`แผนยังไม่ครบ (${filled}/4) — ยังไม่ได้เขียน: ${PLAN_KEYS.filter((k) => !filledKeys.includes(k)).map((k) => PLAN_TH[k]).join(', ')}`);
  if (plan.solution.trim() && steps < 2) notes.push('Resolution ควรเป็นแผนหลายขั้น — ขึ้นบรรทัดใหม่ทีละข้อ หรือใช้ First / Then / Finally');
  if (coverage !== null) {
    const pct = Math.round(coverage * 100);
    notes.push(coverage < 0.5
      ? `คำพูดครอบคลุมแผนของคุณเพียง ${pct}% — ประเด็นที่ยังไม่ได้พูด: ${missing.join(', ')}`
      : `คำพูดครอบคลุมแผนของคุณ ${pct}% — พูดตามที่คิดไว้ได้ดี${missing.length ? ` (ยังไม่ได้พูด: ${missing.join(', ')})` : ''}`);
  } else if (filled > 0) {
    notes.push('แผนที่เขียนเป็นภาษาไทย ระบบเทียบกับคำพูดอังกฤษอัตโนมัติไม่ได้ — ลองเขียนคำสำคัญเป็นภาษาอังกฤษ (ตัวเลข ชื่องาน ศัพท์) เพื่อให้ตรวจความครอบคลุมได้');
  }
  if (filled === 4 && steps >= 2) notes.unshift('วางแผน SCQR ครบทั้งสี่ส่วนและมี Resolution หลายขั้น — ดีมาก');
  return { filled, steps, coverage, missing, notes };
}
