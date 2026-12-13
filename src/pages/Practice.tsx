import { oxfordUrl } from '../lib/oxford.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Feedback, PlanKey, PracticeMode, Scenario, Session, Stage } from '../types';
import { PLAN_KEYS, emptyAnswers, emptyPlan, emptySecs, stagesOf } from '../types';
import { FRAMEWORKS, LEVELS, STAGE_META, catName } from '../data/meta';
import { actions, useData } from '../lib/storage';
import { caps, stopSpeaking, useRecorder } from '../lib/speech';
import { checkPlan, combine, evaluate, wordsOf } from '../lib/coach';
import { PlanView } from '../components/PlanView';
import { fmtTime } from '../lib/stats';
import { FeedbackView } from '../components/FeedbackView';
import { Card, LevelBadge, ListenButton } from '../components/ui';
import { thaiFor } from '../lib/coach';
import { usedWords } from '../lib/deepLink';
import { saveSessionClips } from '../lib/clips';

interface Props {
  scenario: Scenario;
  mode: PracticeMode;
  stage?: Stage;
  onExit: () => void;
  onNext: () => void; // another random question
  /** today's words from SITE VOCAB to try to use in the answer */
  focusWords?: string[];
}

/** which parts of the SCQR plan feed each AREA step */
const STAGE_PLAN: Partial<Record<Stage, PlanKey[]>> = {
  answer: ['question', 'solution'],
  reason: ['complication'],
  example: ['situation'],
  action: ['solution'],
};
const PLAN_PLACEHOLDER: Record<PlanKey, string> = {
  situation: 'เกิดอะไรขึ้น / บริบท เช่น งานล่าช้า 3 วัน (We are 3 days behind)',
  complication: 'ปัญหาคืออะไร เช่น ฝนตกหนัก เทคอนกรีตไม่ได้ (heavy rain)',
  question: 'ต้องตัดสินใจเรื่องอะไร เช่น จะเร่งงานให้ทันได้อย่างไร',
  solution: 'จะแก้อย่างไร ขึ้นบรรทัดใหม่ทีละขั้น\n1. เพิ่มกะกลางคืน (night shift)\n2. ทำงานวันอาทิตย์\n3. รายงานความคืบหน้ารายวัน',
};

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function Practice({ scenario: sc, mode, stage: onlyStage, onExit, onNext, focusWords }: Props) {
  const { settings } = useData();
  const fwName = FRAMEWORKS[sc.framework].name;
  const stageList: Stage[] = mode === 'stage' && onlyStage ? [onlyStage] : stagesOf(sc.framework);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState(emptyAnswers());
  const [secs, setSecs] = useState<Record<Stage, number>>(emptySecs);
  const [audio, setAudio] = useState<Partial<Record<Stage, string>>>({});
  const [blobs, setBlobs] = useState<Partial<Record<Stage, Blob>>>({}); // latest take per stage → saved for the LINE summary
  const [showSample, setShowSample] = useState(false);
  const [phase, setPhase] = useState<'plan' | 'speak' | 'evaluating' | 'result'>(mode === 'think' ? 'plan' : 'speak');
  const [plan, setPlan] = useState(emptyPlan);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [sessionId] = useState(uid);
  const [startedAt] = useState(() => new Date().toISOString());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [warn, setWarn] = useState('');

  const stage = stageList[idx];
  const meta = STAGE_META[stage];
  const level = LEVELS.find((l) => l.id === sc.level)!;
  const limit = mode === 'timed' ? level.seconds : undefined;

  const rec = useRecorder({ lang: settings.recognitionLang, recordAudio: settings.recordAudio, maxSeconds: limit });

  // stop speaking / recording / audio when leaving
  useEffect(() => () => { stopSpeaking(); audioRef.current?.pause(); }, []);
  useEffect(() => { // switching stage: stop previous audio playback, hide sample
    audioRef.current?.pause();
    setPlaying(false);
    setShowSample(false);
    setWarn('');
  }, [idx]);

  // today's words from SITE VOCAB: which ones the answer already uses
  const allText = Object.values(answers).join(' ') + ' ' + (rec.interim ?? '');
  const used = focusWords?.length ? usedWords(focusWords, allText) : [];
  const wordsCard = focusWords?.length ? (
    <Card className="focus-words">
      <div className="muted xs">🦺 ศัพท์วันนี้จาก SITE VOCAB — ลองใช้ในคำตอบ ({used.length}/{focusWords.length})</div>
      <div className="row wrap">
        {focusWords.map((w) => <span key={w} className={`chip ${used.includes(w) ? 'used' : ''}`}>{used.includes(w) ? '✓ ' : ''}{w} <small>{thaiFor(w) === 'ดูความหมายในคลังคำศัพท์' ? '' : thaiFor(w)}</small></span>)}
      </div>
    </Card>
  ) : null;

  const totalSecs = useMemo(() => stageList.reduce((a, s) => a + secs[s], 0), [secs, stageList]);

  const setText = (s: Stage, v: string) => setAnswers((a) => ({ ...a, [s]: v }));

  const startRec = () => {
    stopSpeaking();
    audioRef.current?.pause();
    const target = stage; // capture: late recognition results must go to the stage that was recording
    rec.start({
      onText: (chunk) => setAnswers((a) => ({ ...a, [target]: `${a[target]} ${chunk}`.trim() })),
      onDone: ({ seconds, audioUrl, blob }) => {
        setSecs((s) => ({ ...s, [target]: s[target] + seconds }));
        if (audioUrl) setAudio((a) => ({ ...a, [target]: audioUrl }));
        if (blob) setBlobs((b) => ({ ...b, [target]: blob }));
      },
    });
  };

  const clearStage = () => {
    if (rec.active) rec.stop();
    setText(stage, '');
    setSecs((s) => ({ ...s, [stage]: 0 }));
    setAudio((a) => ({ ...a, [stage]: undefined }));
    setBlobs((b) => ({ ...b, [stage]: undefined }));
    rec.setError(null);
  };

  const playAudio = () => {
    const url = audio[stage];
    if (!url) return;
    audioRef.current?.pause();
    const a = new Audio(url);
    audioRef.current = a;
    a.onended = () => setPlaying(false);
    a.onpause = () => setPlaying(false);
    setPlaying(true);
    a.play().catch(() => setPlaying(false));
  };

  const go = (n: number) => {
    if (rec.active) rec.stop();
    setIdx(Math.max(0, Math.min(stageList.length - 1, n)));
  };

  const finish = async () => {
    if (rec.active) rec.stop();
    const any = stageList.some((s) => wordsOf(answers[s]).length > 0);
    if (!any) { setWarn('ยังไม่มีคำตอบ — พูดหรือพิมพ์อย่างน้อยหนึ่งส่วนก่อน'); return; }
    setPhase('evaluating');
    // small delay so a just-finished recognition chunk can land in state
    await new Promise((r) => setTimeout(r, 350));
    const final = answersRef.current;
    const base = await evaluate({ scenario: sc, answers: final, mode, stagePracticed: onlyStage, durationSec: totalSecsRef.current }, settings);
    const fb: Feedback = mode === 'think' ? { ...base, plan: checkPlan(plan, final, stageList) } : base;
    const session: Session = {
      id: sessionId,
      framework: sc.framework,
      date: startedAt,
      scenarioId: sc.id,
      question: sc.question,
      level: sc.level,
      category: sc.category,
      mode,
      stagePracticed: mode === 'stage' ? onlyStage : undefined,
      answers: final,
      plan: mode === 'think' ? plan : undefined,
      transcript: combine(final, stageList),
      durationSec: Math.round(totalSecsRef.current),
      score: fb.total,
      feedback: fb,
    };
    actions.saveSession(session);
    void saveSessionClips(session, blobsRef.current, secsRef.current);
    setFeedback(fb);
    setPhase('result');
  };
  // refs so `finish` always reads the newest values after the delay
  const answersRef = useRef(answers); answersRef.current = answers;
  const totalSecsRef = useRef(totalSecs); totalSecsRef.current = totalSecs;
  const blobsRef = useRef(blobs); blobsRef.current = blobs;
  const secsRef = useRef(secs); secsRef.current = secs;

  const exit = () => {
    const dirty = (phase === 'speak' && stageList.some((s) => answers[s].trim())) || (phase === 'plan' && PLAN_KEYS.some((k) => plan[k].trim()));
    if (dirty && !window.confirm('ออกจากการฝึก? คำตอบที่ยังไม่ได้ประเมินจะหายไป')) return;
    if (rec.active) rec.stop();
    onExit();
  };

  // ------------------------------------------------------------- result screen
  if (phase === 'result' && feedback) {
    const full = combine(answers, stageList);
    return (
      <div className="page practice">
        <header className="p-head">
          <button className="btn ghost sm" onClick={onExit}>← กลับ</button>
          <b>ผลการฝึก</b>
          <span className="saved">✓ บันทึกแล้ว</span>
        </header>
        <Card>
          <div className="muted xs">คำถาม</div>
          <div className="q-en">{sc.question}</div>
        </Card>
        {wordsCard}
        {mode === 'think' && (
          <Card>
            <h3 className="h3">แผนของคุณ (SCQR)</h3>
            <PlanView plan={plan} />
          </Card>
        )}
        <Card>
          <h3 className="h3">คำตอบที่รวมเป็นหนึ่งเดียว</h3>
          {stageList.map((s) => (
            <p key={s} className="combined-row" style={{ borderColor: STAGE_META[s].color }}>
              <span className="tag" style={{ background: STAGE_META[s].color }}>{STAGE_META[s].letter}</span>
              {polishView(answers[s]) || <i className="muted">(ไม่ได้ตอบ)</i>}
            </p>
          ))}
          <div className="row">
            <ListenButton text={full || sc.question} label="ฟังคำตอบรวม" />
            <span className="muted xs">เวลาพูดรวม {fmtTime(totalSecs)} · {wordsOf(full).length} คำ</span>
          </div>
        </Card>
        <Card><FeedbackView fb={feedback} /></Card>
        <div className="actions-bar">
          <button className="btn" onClick={() => { setIdx(0); setPhase('speak'); }}>🔁 ลองอีกครั้ง</button>
          <button className="btn primary" onClick={onNext}>🎲 คำถามถัดไป</button>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------- planning screen (think-then-speak)
  if (phase === 'plan') {
    return (
      <div className="page practice">
        <header className="p-head">
          <button className="btn ghost sm" onClick={exit}>← ออก</button>
          <b>🧠 คิดก่อนพูด · ขั้น 1/2</b>
          <LevelBadge level={sc.level} />
        </header>
        <Card className="q-card">
          <div className="muted xs">{catName(sc.category).icon} {catName(sc.category).th} · {sc.topic}</div>
          <div className="q-en">{sc.question}</div>
          <div className="q-th">{sc.thai}</div>
          <div className="row wrap">
            <ListenButton text={sc.question} label="ฟังคำถาม" small /> <ListenButton text={sc.thai} lang="th-TH" label="ฟังคำแปลไทย" small />
            {sc.vocab.map((v) => <a key={v} className="chip" href={oxfordUrl(v)} target="_blank" rel="noopener noreferrer" title={`${thaiFor(v)} · เปิด Oxford`}>{v}</a>)}
          </div>
        </Card>
        <Card>
          <h3 className="h3">วางแผนความคิดด้วย SCQR</h3>
          <p className="muted xs">จดสั้นๆ เป็นภาษาไทยหรืออังกฤษก็ได้ แล้วค่อยพูดตอบเป็นภาษาอังกฤษด้วย AREA ในขั้นถัดไป (ถ้าจดคำสำคัญเป็นอังกฤษ — ศัพท์ ตัวเลข — ระบบจะเช็กให้ว่าพูดครอบคลุมแผนหรือไม่)</p>
          {PLAN_KEYS.map((k) => (
            <div key={k} className="plan-field" style={{ ['--c' as string]: STAGE_META[k].color }}>
              <label htmlFor={`plan-${k}`}><span className="tag" style={{ background: STAGE_META[k].color }}>{STAGE_META[k].letter}</span> {STAGE_META[k].en} · {STAGE_META[k].th}</label>
              <textarea
                id={`plan-${k}`}
                className="ans"
                rows={k === 'solution' ? 4 : 2}
                placeholder={PLAN_PLACEHOLDER[k]}
                value={plan[k]}
                onChange={(e) => setPlan((p) => ({ ...p, [k]: e.target.value }))}
                spellCheck={false}
              />
            </div>
          ))}
        </Card>
        <div className="actions-bar sticky">
          <button className="btn primary" onClick={() => setPhase('speak')}>ไปขั้นพูด (AREA) →</button>
        </div>
      </div>
    );
  }

  if (phase === 'evaluating') {
    return <div className="page center"><div className="spinner" /><p>กำลังประเมินคำตอบ…</p></div>;
  }

  // ------------------------------------------------------------- speaking screen
  const text = answers[stage];
  const remaining = limit ? Math.max(0, limit - rec.seconds) : null;
  const canTranscribe = caps.recognition;
  const noMic = !canTranscribe && !(caps.recorder && settings.recordAudio);

  return (
    <div className="page practice" style={{ ['--sc' as string]: meta.color }}>
      <header className="p-head">
        <button className="btn ghost sm" onClick={exit}>← ออก</button>
        <b>{mode === 'think' ? '🧠 คิดก่อนพูด · ขั้น 2/2' : mode === 'timed' ? '⏱ ท้าทายจับเวลา' : mode === 'stage' ? 'ฝึกทีละส่วน' : `${fwName} ครบทุกส่วน`}</b>
        <LevelBadge level={sc.level} />
      </header>

      <Card className="q-card">
        <div className="muted xs">{catName(sc.category).icon} {catName(sc.category).th} · {sc.topic}</div>
        <div className="q-en">{sc.question}</div>
        <div className="q-th">{sc.thai}</div>
        <div className="row wrap">
          <ListenButton text={sc.question} label="ฟังคำถาม" small /> <ListenButton text={sc.thai} lang="th-TH" label="ฟังคำแปลไทย" small />
          {sc.vocab.map((v) => <a key={v} className="chip" href={oxfordUrl(v)} target="_blank" rel="noopener noreferrer" title={`${thaiFor(v)} · เปิด Oxford`}>{v}</a>)}
        </div>
      </Card>
      {wordsCard}

      {stageList.length > 1 && (
        <nav className="stepper" aria-label={`ขั้นตอน ${fwName}`}>
          {stageList.map((s, i) => {
            const m = STAGE_META[s];
            const done = wordsOf(answers[s]).length > 0;
            return (
              <button key={s} className={`step ${i === idx ? 'on' : ''} ${done ? 'done' : ''}`} style={{ ['--c' as string]: m.color }} onClick={() => go(i)} aria-current={i === idx}>
                <span className="step-l">{done && i !== idx ? '✓' : m.letter}</span>
                <small>{m.en}</small>
              </button>
            );
          })}
        </nav>
      )}

      <Card className="stage-card">
        <div className="stage-h">
          <span className="stage-badge">{meta.letter}</span>
          <div>
            <b>{meta.en} · {meta.th}</b>
            <div className="muted xs">{meta.hint}</div>
          </div>
        </div>
        <div className="chips">
          {meta.starters.map((s) => (
            <button key={s} className="chip btnchip" onClick={() => setText(stage, text ? text : s.replace('…', ' '))}>{s}</button>
          ))}
        </div>
        {settings.showSamples && (
          <div>
            <button className="linkbtn" onClick={() => setShowSample((v) => !v)}>{showSample ? 'ซ่อนตัวอย่าง' : '💡 ดูประโยคตัวอย่าง'}</button>
            {showSample && (
              <div className="sample">
                <span>“{sc.sample[stage] ?? ''}”</span>
                <ListenButton text={sc.sample[stage] ?? ''} label="" small />
              </div>
            )}
          </div>
        )}
      </Card>

      {mode === 'think' && (STAGE_PLAN[stage] ?? []).length > 0 && (
        <Card className="plan-ref">
          <div className="row between">
            <span className="muted xs">💡 ดึงจากแผนของคุณ มาเรียบเรียงเป็นภาษาอังกฤษ</span>
            <button className="linkbtn" onClick={() => { if (rec.active) rec.stop(); setPhase('plan'); }}>✏️ แก้แผน</button>
          </div>
          {(STAGE_PLAN[stage] ?? []).map((k) => (
            <p key={k} className="combined-row" style={{ borderColor: STAGE_META[k].color }}>
              <span className="tag" style={{ background: STAGE_META[k].color }}>{STAGE_META[k].letter}</span>
              <span className="pre">{plan[k].trim() || <i className="muted">(ยังไม่ได้เขียน)</i>}</span>
            </p>
          ))}
        </Card>
      )}

      <Card className="mic-card">
        {!canTranscribe && (
          <div className="notice">
            ⚠️ เบราว์เซอร์นี้<b>ไม่รองรับการถอดเสียงเป็นข้อความ</b> (Web Speech API)
            {caps.recorder && settings.recordAudio ? ' — ยังบันทึกเสียงเพื่อฟังซ้ำได้ แต่ต้องพิมพ์ข้อความคำตอบเอง' : ' — พิมพ์คำตอบในช่องด้านล่าง (ปุ่มไมค์จะใช้จับเวลาเท่านั้น)'}. แนะนำ Safari บน iPhone หรือ Chrome/Edge บนคอมพิวเตอร์
          </div>
        )}
        {rec.error && <div className="notice err" role="alert">{rec.error}</div>}

        <div className="timer-row">
          <div className={`timer ${rec.active ? 'live' : ''}`}>{fmtTime(rec.active ? rec.seconds : secs[stage])}</div>
          {remaining !== null && <div className={`left ${remaining <= 5 && rec.active ? 'hot' : ''}`}>เหลือ {Math.ceil(remaining)} วิ</div>}
        </div>

        <button
          className={`mic ${rec.active ? 'rec' : ''}`}
          onClick={() => (rec.active ? rec.stop() : startRec())}
          aria-pressed={rec.active}
          aria-label={rec.active ? 'หยุดพูด' : 'เริ่มพูด'}
        >
          <span className="mic-pulse" />
          <span className="mic-ico">{rec.active ? '■' : noMic ? '⏱' : '🎤'}</span>
        </button>
        <div className="mic-label">
          {rec.active ? 'กำลังฟัง… แตะเพื่อหยุด' : noMic ? 'แตะเพื่อเริ่มจับเวลา' : 'แตะเพื่อเริ่มพูด'}
        </div>
        {rec.active && <div className="wave" aria-hidden><i /><i /><i /><i /><i /></div>}

        <label className="field-l" htmlFor="ans">ข้อความที่ได้ยิน / พิมพ์แก้ไขได้</label>
        <textarea
          id="ans"
          className="ans"
          rows={3}
          value={text}
          placeholder={canTranscribe ? 'ข้อความจากการพูดจะแสดงที่นี่ แก้ไขได้' : 'พิมพ์คำตอบภาษาอังกฤษที่นี่'}
          onChange={(e) => setText(stage, e.target.value)}
          autoCapitalize="sentences"
          spellCheck={false}
        />
        {rec.interim && <div className="interim">… {rec.interim}</div>}

        <div className="row wrap">
          <button className="btn" onClick={playAudio} disabled={!audio[stage] || rec.active}>{playing ? '⏸ กำลังเล่น' : '▶ ฟังเสียงที่บันทึก'}</button>
          <button className="btn" onClick={clearStage} disabled={!text && !audio[stage] && !secs[stage]}>🗑 ล้างและลองใหม่</button>
        </div>
        {!audio[stage] && !settings.recordAudio && canTranscribe && (
          <p className="muted xs">การเล่นเสียงซ้ำปิดอยู่ (เปิดได้ในตั้งค่า — บน iPhone อาจรบกวนการถอดเสียง)</p>
        )}
      </Card>

      {warn && <div className="notice err" role="alert">{warn}</div>}

      <div className="actions-bar sticky">
        {stageList.length > 1 && <button className="btn" onClick={() => go(idx - 1)} disabled={idx === 0}>← ก่อนหน้า</button>}
        {idx < stageList.length - 1 ? (
          <button className="btn primary" onClick={() => go(idx + 1)}>ถัดไป: {STAGE_META[stageList[idx + 1]].en} →</button>
        ) : (
          <button className="btn primary" onClick={finish}>✓ รวมคำตอบและประเมิน</button>
        )}
      </div>
    </div>
  );
}

// display helper: capitalise + final period without altering the stored answer
function polishView(t: string) {
  const s = t.trim();
  if (!s) return '';
  const c = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.!?]$/.test(c) ? c : c + '.';
}
