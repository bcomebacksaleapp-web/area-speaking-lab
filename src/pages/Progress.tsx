import { actions, useData } from '../lib/storage';
import { fmtDate, fmtDateTime, fmtTime, summary } from '../lib/stats';
import { BarChart, HBars, LineChart } from '../components/charts';
import { Card, Empty, LevelBadge, ListenButton } from '../components/ui';
import { FeedbackView } from '../components/FeedbackView';
import { PlanView } from '../components/PlanView';
import { STAGE_META, catName } from '../data/meta';
import { stagesOf } from '../types';
import type { Session } from '../types';
import { lastDays } from '../lib/stats';

export function Progress({ openId, onOpen }: { openId: string | null; onOpen: (id: string | null) => void }) {
  const { sessions } = useData();
  const open = sessions.find((s) => s.id === openId);
  if (open) return <Review s={open} onBack={() => onOpen(null)} />;

  const st = summary(sessions);
  const asc = [...sessions].reverse();
  const recent = asc.slice(-20);
  const avgCat = (k: 'structure' | 'grammar' | 'vocabulary' | 'clarity') => (sessions.length ? sessions.reduce((a, s) => a + s.feedback.scores[k], 0) / sessions.length : 0);
  const days = lastDays(sessions, 14);

  return (
    <div className="page">
      <h2 className="h2">ความก้าวหน้า</h2>
      {sessions.length === 0 ? (
        <Empty icon="📈" title="ยังไม่มีข้อมูล" hint="ฝึกพูดสักครั้ง แล้วกราฟความก้าวหน้าจะปรากฏที่นี่" />
      ) : (
        <>
          <Card>
            <h3 className="h3">คะแนนตามเวลา ({recent.length} ครั้งล่าสุด)</h3>
            <LineChart points={recent.map((s) => s.score)} labels={recent.map((_, i) => String(sessions.length - recent.length + i + 1))} />
            {asc.length >= 4 && <Trend asc={asc} />}
          </Card>
          <Card>
            <h3 className="h3">คะแนนเฉลี่ยแต่ละด้าน</h3>
            <HBars rows={[
              { label: 'โครงสร้าง', value: avgCat('structure'), max: 25, color: 'var(--a1)' },
              { label: 'ไวยากรณ์', value: avgCat('grammar'), max: 25, color: 'var(--r)' },
              { label: 'คำศัพท์', value: avgCat('vocabulary'), max: 25, color: 'var(--e)' },
              { label: 'ความชัดเจน', value: avgCat('clarity'), max: 25, color: 'var(--a2)' },
            ]} />
          </Card>
          <Card>
            <h3 className="h3">เวลาพูด 14 วันล่าสุด (นาที)</h3>
            <BarChart data={days.map((d) => ({ label: d.label, value: d.minutes }))} />
            <p className="muted xs">ทั้งหมด {st.n} ครั้ง · {st.minutes.toFixed(1)} นาที · ต่อเนื่อง {st.streak} วัน</p>
          </Card>
          <h3 className="h3 pad">ประวัติการฝึก</h3>
          <ul className="hist">
            {sessions.map((s) => (
              <li key={s.id} className="card">
                <button onClick={() => onOpen(s.id)}>
                  <span className="h-ico">{catName(s.category).icon}</span>
                  <span className="h-main"><b>{s.question}</b><small>{fmtDate(s.date)} · {fmtTime(s.durationSec)} · {modeLabel(s)} · <LevelBadge level={s.level} /></small></span>
                  <span className={`h-score ${s.score >= 80 ? 'hi' : s.score >= 55 ? 'mid' : 'lo'}`}>{s.score}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const fwLabel = (s: Session) => (s.framework ?? 'area').toUpperCase();
const modeLabel = (s: Session) => (s.mode === 'think' ? 'คิดก่อนพูด' : s.mode === 'full' ? `${fwLabel(s)} ครบ` : s.mode === 'timed' ? 'จับเวลา' : `ทีละส่วน ${s.stagePracticed ? STAGE_META[s.stagePracticed].letter : ''}`);

function Trend({ asc }: { asc: Session[] }) {
  const half = Math.floor(asc.length / 2);
  const avg = (a: Session[]) => a.reduce((x, s) => x + s.score, 0) / a.length;
  const diff = avg(asc.slice(half)) - avg(asc.slice(0, half));
  return <p className={`trend ${diff >= 0 ? 'up' : 'down'}`}>{diff >= 0 ? '📈' : '📉'} ครึ่งหลังเทียบครึ่งแรก: {diff >= 0 ? '+' : ''}{diff.toFixed(1)} คะแนน</p>;
}

function Review({ s, onBack }: { s: Session; onBack: () => void }) {
  return (
    <div className="page">
      <header className="p-head">
        <button className="btn ghost sm" onClick={onBack}>← กลับ</button>
        <b>ทบทวนการฝึก</b>
        <button className="btn ghost sm danger" onClick={() => { if (window.confirm('ลบประวัติการฝึกนี้? ไม่สามารถกู้คืนได้')) { actions.deleteSession(s.id); onBack(); } }}>🗑 ลบ</button>
      </header>
      <Card>
        <div className="muted xs">{fmtDateTime(s.date)} · {catName(s.category).th} · {modeLabel(s)} · เวลาพูด {fmtTime(s.durationSec)}</div>
        <div className="q-en">{s.question}</div>
        <LevelBadge level={s.level} />
      </Card>
      {s.plan && (
        <Card>
          <h3 className="h3">แผนของคุณ (SCQR)</h3>
          <PlanView plan={s.plan} />
        </Card>
      )}
      <Card>
        <h3 className="h3">คำตอบของคุณ</h3>
        {stagesOf(s.framework).filter((k) => s.mode !== 'stage' || k === s.stagePracticed).map((k) => (
          <p key={k} className="combined-row" style={{ borderColor: STAGE_META[k].color }}>
            <span className="tag" style={{ background: STAGE_META[k].color }}>{STAGE_META[k].letter}</span>
            {s.answers[k] || <i className="muted">(ไม่ได้ตอบ)</i>}
          </p>
        ))}
        <ListenButton text={s.transcript || s.question} label="ฟังคำตอบ (เสียงสังเคราะห์)" />
      </Card>
      <Card><FeedbackView fb={s.feedback} /></Card>
    </div>
  );
}
