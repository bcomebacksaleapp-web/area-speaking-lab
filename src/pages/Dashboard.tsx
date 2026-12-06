import { useData } from '../lib/storage';
import { fmtDateTime, lastDays, summary } from '../lib/stats';
import { BarChart, LineChart } from '../components/charts';
import { Card, Empty, FrameworkSwitch, LevelBadge } from '../components/ui';
import { FRAMEWORKS, STAGE_META, catName } from '../data/meta';
import type { Framework, PracticeMode } from '../types';
import { stagesOf } from '../types';

interface Props {
  framework: Framework;
  onFramework: (f: Framework) => void;
  onStart: (mode: PracticeMode | 'random') => void;
  onReview: (id: string) => void;
  onGoLibrary: () => void;
  onGoProgress: () => void;
}

export function Dashboard({ framework, onFramework, onStart, onReview, onGoLibrary, onGoProgress }: Props) {
  const { sessions } = useData();
  const st = summary(sessions);
  const trend = [...sessions].reverse().slice(-10);
  const days = lastDays(sessions, 7);

  return (
    <div className="page">
      <header className="hero">
        <div>
          <h1>AREA Speaking Lab</h1>
          <p>ฝึกพูดอังกฤษงานก่อสร้าง ด้วย {stagesOf(framework).map((s, i) => (<span key={s}>{i > 0 && ' · '}<b style={{ color: STAGE_META[s].color }}>{STAGE_META[s].letter}</b>{STAGE_META[s].en.slice(1)}</span>))}</p>
        </div>
      </header>

      <FrameworkSwitch value={framework} onChange={onFramework} />

      <div className="cta">
        <button className="btn primary big" onClick={() => onStart('random')}>🎲 สุ่มคำถาม · ฝึก {FRAMEWORKS[framework].name} ครบ</button>
        <div className="cta-row">
          <button className="btn" onClick={() => onStart('timed')}>⏱ ท้าทายจับเวลา</button>
          <button className="btn" onClick={() => onStart('stage')}>🎯 ฝึกทีละส่วน</button>
          <button className="btn" onClick={() => onStart('think')}>🧠 คิดก่อนพูด</button>
          <button className="btn" onClick={onGoLibrary}>🏗️ เลือกสถานการณ์</button>
        </div>
      </div>

      <section className="stats" aria-label="สรุปผล">
        <Stat icon="🗣️" label="ครั้งที่ฝึก" value={String(st.n)} unit="ครั้ง" />
        <Stat icon="⏲️" label="เวลาพูดรวม" value={st.minutes < 10 ? st.minutes.toFixed(1) : String(Math.round(st.minutes))} unit="นาที" />
        <Stat icon="🔥" label="ฝึกต่อเนื่อง" value={String(st.streak)} unit="วัน" />
        <Stat icon="⭐" label="คะแนนเฉลี่ย" value={st.n ? String(Math.round(st.avg)) : '–'} unit="/100" />
        <Stat icon="✅" label="โครงสร้างครบ" value={st.n ? String(Math.round(st.comp)) : '–'} unit="%" wide />
      </section>

      <div className="grid2">
        <Card>
          <h3 className="h3">คะแนนล่าสุด</h3>
          {trend.length ? <LineChart points={trend.map((s) => s.score)} labels={trend.map((_, i) => String(i + 1 + sessions.length - trend.length))} /> : <div className="chart-empty">ฝึกครั้งแรกเพื่อดูกราฟ</div>}
        </Card>
        <Card>
          <h3 className="h3">เวลาพูด 7 วันล่าสุด (นาที)</h3>
          <BarChart data={days.map((d) => ({ label: d.label, value: d.minutes }))} />
        </Card>
      </div>

      <Card>
        <div className="row between">
          <h3 className="h3">ประวัติล่าสุด</h3>
          {sessions.length > 0 && <button className="linkbtn" onClick={onGoProgress}>ดูทั้งหมด</button>}
        </div>
        {sessions.length === 0 ? (
          <Empty icon="🎤" title="ยังไม่มีประวัติการฝึก" hint="กด “สุ่มคำถาม” เพื่อเริ่มฝึกครั้งแรก" />
        ) : (
          <ul className="hist">
            {sessions.slice(0, 5).map((s) => (
              <li key={s.id}>
                <button onClick={() => onReview(s.id)}>
                  <span className="h-ico">{catName(s.category).icon}</span>
                  <span className="h-main">
                    <b>{s.question}</b>
                    <small>{fmtDateTime(s.date)} · <LevelBadge level={s.level} /></small>
                  </span>
                  <span className={`h-score ${s.score >= 80 ? 'hi' : s.score >= 55 ? 'mid' : 'lo'}`}>{s.score}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Stat({ icon, label, value, unit, wide }: { icon: string; label: string; value: string; unit: string; wide?: boolean }) {
  return (
    <div className={`stat ${wide ? 'wide' : ''}`}>
      <span className="stat-i">{icon}</span>
      <div><div className="stat-v">{value}<small>{unit}</small></div><div className="stat-l">{label}</div></div>
    </div>
  );
}
