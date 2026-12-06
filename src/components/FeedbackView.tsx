import { oxfordUrl } from '../lib/oxford.ts';
import type { Feedback } from '../types';
import { STAGE_META } from '../data/meta';
import { HBars } from './charts';
import { ListenButton, ScoreRing } from './ui';

const label = (s: keyof typeof STAGE_META) => `${STAGE_META[s].letter} · ${STAGE_META[s].en}`;

export function FeedbackView({ fb }: { fb: Feedback }) {
  const partial = fb.evaluated.length < 4;
  // feedback saved before SCQA existed has no framework field: S/C/Q/solution sessions were SCQR
  const fwName = (fb.framework ?? (fb.evaluated.some((s) => s === 'situation' || s === 'solution') ? 'scqr' : 'area')).toUpperCase();
  return (
    <div className="fb">
      <div className="fb-top">
        <ScoreRing value={fb.total} />
        <div className="fb-scores">
          <HBars
            rows={[
              { label: `โครงสร้าง ${fwName}`, value: fb.scores.structure, max: 25, color: 'var(--a1)' },
              { label: 'ไวยากรณ์', value: fb.scores.grammar, max: 25, color: 'var(--r)' },
              { label: 'คำศัพท์', value: fb.scores.vocabulary, max: 25, color: 'var(--e)' },
              { label: 'ความชัดเจน', value: fb.scores.clarity, max: 25, color: 'var(--a2)' },
            ]}
          />
          <p className="muted xs">
            {fb.source === 'ai' ? '✨ ประเมินโดย AI (ผ่านเซิร์ฟเวอร์ของคุณ)' : '🧮 ประเมินด้วยกฎในเครื่อง (ไม่ใช่ AI) — เป็นแนวทางเบื้องต้น'}
            {partial && ' · ฝึกทีละส่วน: ประเมินเฉพาะส่วนที่ฝึก'}
          </p>
        </div>
      </div>

      {fb.plan && (
        <section className="fb-sec plan">
          <h4>ตรวจแผน SCQR ↔ คำพูด{fb.plan.coverage !== null ? ` · ครอบคลุม ${Math.round(fb.plan.coverage * 100)}%` : ''}</h4>
          <ul>{fb.plan.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      )}

      {fb.missing.length > 0 && (
        <section className="fb-sec warn">
          <h4>ส่วน {fwName} ที่ยังขาด</h4>
          <div className="chips">{fb.missing.map((m) => <span key={m} className="chip miss">{label(m)}</span>)}</div>
        </section>
      )}

      {fb.notes.length > 0 && (
        <section className="fb-sec">
          <h4>ข้อสังเกต</h4>
          <ul>{fb.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      )}

      {fb.grammar.length > 0 && (
        <section className="fb-sec">
          <h4>แก้ไวยากรณ์ ({fb.grammar.length})</h4>
          {fb.grammar.map((g, i) => (
            <div key={i} className="fix">
              <div><s>{g.wrong}</s> <span className="arrow">→</span> <b>{g.right}</b></div>
              <p className="muted xs">{g.thai}</p>
            </div>
          ))}
        </section>
      )}

      {fb.betterSentences.length > 0 && (
        <section className="fb-sec">
          <h4>ประโยคที่ดีขึ้น</h4>
          {fb.betterSentences.map((b, i) => (
            <div key={i} className="better">
              <div className="muted xs">คุณพูด: “{b.original}”</div>
              <div className="good">“{b.better}” <ListenButton text={b.better} label="" small /></div>
              <p className="muted xs">{b.thai}</p>
            </div>
          ))}
        </section>
      )}

      {fb.vocabulary.length > 0 && (
        <section className="fb-sec">
          <h4>คำศัพท์แนะนำ</h4>
          <div className="chips">
            {fb.vocabulary.map((v) => <a key={v.word} className="chip" href={oxfordUrl(v.word)} target="_blank" rel="noopener noreferrer" title="เปิด Oxford"><b>{v.word}</b> · {v.thai}</a>)}
          </div>
        </section>
      )}

      <section className="fb-sec model">
        <h4>คำตอบตัวอย่างที่สมบูรณ์</h4>
        <p className="en-text">{fb.suggested}</p>
        <ListenButton text={fb.suggested} label="ฟังคำตอบตัวอย่าง" />
      </section>
    </div>
  );
}
