import { lookupWord } from './lookup.ts';
import { oxfordUrl } from '../src/lib/oxford.ts';
import { localCoach, stageDone } from '../src/lib/coach.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { STAGE_META, LEVELS } from '../src/data/meta.ts';
import { dayKey, streak } from '../src/lib/stats.ts';
import { emptyAnswers, stagesOf } from '../src/types.ts';
import type { Feedback, Level, Scenario, Session, Stage } from '../src/types.ts';

const APP_URL = 'https://bcomebacksaleapp-web.github.io/area-speaking-lab/';
const STAGES = stagesOf('area');
const POOL = SCENARIOS.filter((s) => s.framework === 'area');

interface Prefs { level: Level | 0 }
const store = {
  async get<T>(k: string, d: T): Promise<T> {
    try { const r = await chrome.storage.local.get(k); return (r[k] as T) ?? d; } catch { return d; }
  },
  async set(k: string, v: unknown) { try { await chrome.storage.local.set({ [k]: v }); } catch { /* ignore */ } },
};

let sessions: Session[] = [];
let prefs: Prefs = { level: 0 };
let scenario: Scenario;
let answers = emptyAnswers();
let micSecs = 0;
let feedback: Feedback | null = null;

const app = document.getElementById('app')!;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', attrs: Record<string, string> = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
const add = (p: HTMLElement, ...c: (HTMLElement | null)[]) => { c.forEach((x) => x && p.appendChild(x)); return p; };

function pick(avoid?: string) {
  const list = POOL.filter((s) => (!prefs.level || s.level === prefs.level) && s.id !== avoid);
  const src = list.length ? list : POOL;
  scenario = src[Math.floor(Math.random() * src.length)];
  answers = emptyAnswers();
  micSecs = 0;
  feedback = null;
}

function speakQuestion() {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(scenario.question);
  u.lang = 'en-US'; u.rate = 0.9;
  speechSynthesis.speak(u);
}

/* ---------- dictation ---------- */
type SR = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null; start(): void; stop(): void };
let rec: SR | null = null;
let recStage: Stage | null = null;
let notice = '';

function stopRec() { try { rec?.stop(); } catch { /* ignore */ } }

function dictate(stage: Stage, ta: HTMLTextAreaElement, btn: HTMLButtonElement) {
  if (rec) { const same = recStage === stage; stopRec(); if (same) return; }
  const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!Ctor) { notice = 'เบราว์เซอร์นี้ไม่รองรับการพูดเป็นข้อความ — พิมพ์คำตอบแทนได้'; render(); return; }
  const r: SR = new Ctor();
  r.lang = 'en-US'; r.continuous = false; r.interimResults = true;
  const base = ta.value.trim();
  const t0 = Date.now();
  r.onresult = (e: any) => {
    let txt = '';
    for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
    ta.value = (base ? base + ' ' : '') + txt.trim();
    answers[stage] = ta.value;
  };
  r.onerror = (e: any) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') notice = 'PERMISSION';
    else if (e.error === 'no-speech') notice = 'ไม่ได้ยินเสียง — ลองพูดใกล้ไมค์ขึ้นแล้วกด 🎤 อีกครั้ง';
    else if (e.error === 'network') notice = 'การรู้จำเสียงต้องใช้อินเทอร์เน็ต — เช็กการเชื่อมต่อ หรือพิมพ์แทน';
    else if (e.error !== 'aborted') notice = `ไมค์ผิดพลาด (${e.error}) — พิมพ์คำตอบแทนได้`;
  };
  r.onend = () => {
    micSecs += Math.round((Date.now() - t0) / 1000);
    rec = null; recStage = null;
    btn.classList.remove('rec');
    if (notice) render();
  };
  try { notice = ''; r.start(); rec = r; recStage = stage; btn.classList.add('rec'); }
  catch { notice = 'เปิดไมค์ไม่สำเร็จ — พิมพ์คำตอบแทนได้'; render(); }
}

/* ---------- views ---------- */
function header(): HTMLElement {
  const today = dayKey(new Date());
  const n = sessions.filter((s) => dayKey(s.date) === today).length;
  const top = h('div', 'top');
  add(top, h('span', 'brand', 'AREA Lab'));
  const chips = h('div', 'chips');
  chips.appendChild(h('span', '', `🔥 ${streak(sessions)} วัน`));
  chips.appendChild(h('span', '', `วันนี้ ${n}`));
  const sel = h('select', '', '', { 'aria-label': 'ระดับ' });
  const all = h('option', '', 'ทุกระดับ', { value: '0' });
  sel.appendChild(all);
  LEVELS.forEach((l) => sel.appendChild(h('option', '', l.th, { value: String(l.id) })));
  sel.value = String(prefs.level);
  sel.onchange = async () => { prefs.level = Number(sel.value) as Prefs['level']; await store.set('prefs', prefs); pick(); render(); };
  chips.appendChild(sel);
  top.appendChild(chips);
  return top;
}

function noticeEl(): HTMLElement | null {
  if (!notice) return null;
  if (notice === 'PERMISSION') {
    const d = h('div', 'notice err');
    d.appendChild(document.createTextNode('ยังไม่ได้อนุญาตไมโครโฟนให้ส่วนขยายนี้ — '));
    const a = h('a', '', 'กดที่นี่เพื่ออนุญาต', { href: chrome.runtime.getURL('permission.html'), target: '_blank' });
    d.appendChild(a);
    return d;
  }
  return h('div', 'notice', notice);
}

let wordBox: HTMLElement | null = null;
async function showWord(w: string, card: HTMLElement) {
  wordBox?.remove();
  const box = h('div', 'wordbox'); wordBox = box; card.appendChild(box);
  box.appendChild(h('div', 'hint', `กำลังดึง “${w}” จากเว็บ…`));
  try {
    const r = await lookupWord(w);
    if (wordBox !== box) return;
    box.replaceChildren();
    const head = h('div', 'row between');
    head.appendChild(h('b', '', r.word + (r.ipa ? `  ${r.ipa}` : '') + (r.thai ? `  · ${r.thai}` : '')));
    if (r.audio) { const a = h('button', 'ghost', '🔊'); a.onclick = () => new Audio(r.audio).play(); head.appendChild(a); }
    box.appendChild(head);
    r.defs.forEach((d) => box.appendChild(h('div', '', `${d.pos}: ${d.text}`)));
    if (r.examples.length) { box.appendChild(h('div', 'hint', 'ตัวอย่างประโยค')); r.examples.forEach((x) => box.appendChild(h('div', '', `• ${x}`))); }
    if (r.related.length) box.appendChild(h('div', 'hint', `คำใกล้เคียง: ${r.related.join(', ')}`));
    if (!r.from.length) box.appendChild(h('div', 'hint', 'เว็บต้นทางไม่มีข้อมูลคำนี้ หรือยังไม่ได้ต่ออินเทอร์เน็ต'));
    box.appendChild(h('div', 'hint', r.from.length ? `แหล่ง: ${r.from.join(' · ')}` : ''));
    box.appendChild(h('a', '', 'ดูต่อใน Oxford Learner’s ↗', { href: oxfordUrl(w), target: '_blank' }));
  } catch { box.replaceChildren(h('div', 'hint', 'ดึงข้อมูลไม่สำเร็จ')); }
}

function questionCard(): HTMLElement {
  const c = h('div', 'card');
  const row = h('div', 'row between');
  add(row, h('div', 'q', scenario.question));
  const side = h('div', 'row');
  const ls = h('button', 'ghost', '🔊', { title: 'ฟังคำถาม' }); ls.onclick = speakQuestion;
  const nx = h('button', 'ghost', '🔀', { title: 'สุ่มคำถามใหม่' }); nx.onclick = () => { stopRec(); pick(scenario.id); notice = ''; render(); };
  add(side, ls, nx); row.appendChild(side);
  c.appendChild(row);
  c.appendChild(h('div', 'th', scenario.thai));
  const tags = h('div', 'tags');
  scenario.vocab.slice(0, 5).forEach((w) => { const b = h('button', 'tag', w, { title: 'ดูความหมาย/ตัวอย่างจากเว็บ' }); b.onclick = () => showWord(w, c); tags.appendChild(b); });
  c.appendChild(tags);
  return c;
}

function stageRow(st: Stage): HTMLElement {
  const m = STAGE_META[st];
  const row = h('div', 'stage');
  const b = h('div', 'badge', m.letter); b.style.background = m.color; b.title = `${m.en} — ${m.th}`;
  const ta = h('textarea', '', '', { rows: '2', placeholder: `${m.en}: ${m.starters[0]}`, 'aria-label': m.en });
  ta.value = answers[st];
  ta.oninput = () => { answers[st] = ta.value; };
  const mic = h('button', 'mic', '🎤', { title: 'พูดเพื่อพิมพ์ (อังกฤษ)' });
  mic.onclick = () => dictate(st, ta, mic);
  if (rec && recStage === st) mic.classList.add('rec');
  add(row, b, ta, mic);
  return row;
}

function practiceView() {
  add(app, header(), noticeEl(), questionCard());
  const card = h('div', 'card');
  card.style.display = 'grid'; card.style.gap = '6px';
  STAGES.forEach((s) => card.appendChild(stageRow(s)));
  app.appendChild(card);
  const go = h('button', 'primary', 'ประเมินคำตอบ');
  go.onclick = () => {
    stopRec();
    const filled = STAGES.filter((s) => stageDone(s, answers[s]));
    if (!filled.length) { notice = 'พิมพ์หรือพูดอย่างน้อย 1 ช่องก่อนประเมิน'; render(); return; }
    notice = '';
    feedback = localCoach({ scenario, answers, mode: 'full', durationSec: micSecs });
    save(feedback);
    render();
  };
  app.appendChild(go);
  app.appendChild(footer());
}

async function save(fb: Feedback) {
  const now = new Date().toISOString();
  const s: Session = {
    id: `ext-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date: now, updatedAt: now, scenarioId: scenario.id, question: scenario.question, level: scenario.level,
    category: scenario.category, framework: 'area', mode: 'full', answers: { ...answers },
    transcript: STAGES.map((k) => answers[k].trim()).filter(Boolean).join(' '),
    durationSec: micSecs, score: fb.total, feedback: fb,
  };
  sessions = [s, ...sessions].slice(0, 300);
  await store.set('sessions', sessions);
}

function resultView(fb: Feedback) {
  add(app, header());
  const c = h('div', 'card row');
  const ring = h('div', 'ring'); ring.style.background = `conic-gradient(var(--e) ${fb.total * 3.6}deg, var(--line) 0)`;
  ring.appendChild(h('b', '', String(fb.total)));
  const bars = h('div', 'bars');
  const names: [keyof Feedback['scores'], string, string][] = [['structure', 'โครงสร้าง', 'var(--a1)'], ['grammar', 'ไวยากรณ์', 'var(--r)'], ['vocabulary', 'คำศัพท์', 'var(--e)'], ['clarity', 'ความชัดเจน', 'var(--a2)']];
  names.forEach(([k, label, col]) => {
    const r = h('div', 'bar');
    const t = h('div', 'track'); const f = h('div', 'fill'); f.style.width = `${(fb.scores[k] / 25) * 100}%`; f.style.background = col; t.appendChild(f);
    add(r, h('span', '', label), t, h('span', '', `${fb.scores[k]}/25`));
    bars.appendChild(r);
  });
  add(c, ring, bars); app.appendChild(c);

  if (fb.notes.length) {
    const n = h('div', 'card'); n.appendChild(h('b', '', 'ข้อสังเกต'));
    const ul = h('ul'); fb.notes.slice(0, 3).forEach((x) => ul.appendChild(h('li', '', x))); n.appendChild(ul); app.appendChild(n);
  }
  if (fb.grammar.length) {
    const g = h('div', 'card'); g.appendChild(h('b', '', 'แก้ไวยากรณ์'));
    const ul = h('ul');
    fb.grammar.slice(0, 3).forEach((x) => {
      const li = h('li'); li.appendChild(h('s', '', x.wrong)); li.appendChild(document.createTextNode(' → ')); li.appendChild(h('span', 'ok', x.right));
      li.appendChild(h('div', 'hint', x.thai)); ul.appendChild(li);
    });
    g.appendChild(ul); app.appendChild(g);
  }
  const sg = h('div', 'card model');
  const sh = h('div', 'row between'); sh.appendChild(h('b', '', 'ตัวอย่างคำตอบ'));
  const ls = h('button', 'ghost', '🔊'); ls.onclick = () => { if ('speechSynthesis' in window) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(fb.suggested); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.speak(u); } };
  sh.appendChild(ls); sg.appendChild(sh); sg.appendChild(h('div', '', fb.suggested)); app.appendChild(sg);

  const row = h('div', 'row');
  const nx = h('button', 'primary', 'ข้อถัดไป'); nx.style.flex = '1'; nx.onclick = () => { pick(scenario.id); render(); };
  const ed = h('button', '', 'แก้ไขคำตอบ'); ed.onclick = () => { feedback = null; render(); };
  add(row, nx, ed); app.appendChild(row);
  app.appendChild(footer());
}

function download(name: string, text: string) {
  const a = h('a', '', '', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportJson() {
  return JSON.stringify({ version: 1, sessions, favorites: [], settings: { aiEndpoint: '', useAi: false, recognitionLang: 'en-US', speechRate: 0.9, showSamples: true, recordAudio: false }, exportedAt: new Date().toISOString() }, null, 2);
}

let showHist = false;
function footer(): HTMLElement {
  const f = h('div');
  const bar = h('div', 'foot');
  const left = h('span', '', `ฝึกแล้ว ${sessions.length} ครั้ง`);
  const right = h('span', 'row');
  const hb = h('button', 'ghost', showHist ? 'ซ่อนประวัติ' : 'ประวัติ'); hb.onclick = () => { showHist = !showHist; render(); };
  const ex = h('button', 'ghost', 'ส่งออก JSON'); ex.disabled = !sessions.length;
  ex.onclick = () => download(`area-lab-extension-${dayKey(new Date())}.json`, exportJson());
  const web = h('a', '', 'เปิดแอปเต็ม', { href: APP_URL, target: '_blank' });
  add(right, hb, ex, web); add(bar, left, right); f.appendChild(bar);
  if (showHist) {
    const ul = h('ul', 'hist');
    if (!sessions.length) ul.appendChild(h('li', 'hint', 'ยังไม่มีประวัติ'));
    sessions.slice(0, 8).forEach((s) => { const li = h('li'); add(li, h('span', '', s.question), h('b', '', String(s.score))); ul.appendChild(li); });
    f.appendChild(ul);
    f.appendChild(h('div', 'hint', 'ข้อมูลในส่วนขยายแยกจากแอปเว็บ — ส่งออก JSON แล้วนำเข้าที่ ตั้งค่า › นำเข้าในแอป'));
  }
  return f;
}

function render() {
  app.replaceChildren();
  if (feedback) resultView(feedback); else practiceView();
}

(async () => {
  sessions = await store.get<Session[]>('sessions', []);
  prefs = await store.get<Prefs>('prefs', { level: 0 });
  pick();
  render();
})();
