import { useMemo, useState } from 'react';
import { CATEGORIES, FRAMEWORKS, LEVELS, STAGE_META } from '../data/meta';
import { SCENARIOS } from '../data/scenarios';
import type { CategoryId, Framework, Level, PracticeMode, Scenario, Stage } from '../types';
import { stagesOf } from '../types';
import { Card, FrameworkSwitch, LevelBadge } from '../components/ui';

export interface Config { framework: Framework; mode: PracticeMode; stage: Stage; level: Level | 0; cat: CategoryId | 'all' }
interface Props {
  config: Config;
  setConfig: (c: Config) => void;
  onStart: (sc: Scenario) => void;
  onRandom: () => void;
}

export function filterScenarios(c: Config): Scenario[] {
  return SCENARIOS.filter((s) => s.framework === c.framework && (c.level === 0 || s.level === c.level) && (c.cat === 'all' || s.category === c.cat));
}

export function Library({ config, setConfig, onStart, onRandom }: Props) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return filterScenarios(config).filter((s) => !t || `${s.question} ${s.thai} ${s.topic}`.toLowerCase().includes(t));
  }, [config, q]);
  const set = (p: Partial<Config>) => setConfig({ ...config, ...p });

  return (
    <div className="page">
      <h2 className="h2">Construction English</h2>
      <p className="muted">เลือกรูปแบบการฝึก แล้วเลือกสถานการณ์งานก่อสร้าง</p>

      <Card>
        <FrameworkSwitch value={config.framework} onChange={(f) => set({ framework: f, stage: stagesOf(f)[0], mode: f !== 'area' && config.mode === 'think' ? 'full' : config.mode })} />
        <div className="seg mt" role="tablist" aria-label="รูปแบบการฝึก">
          {([['full', `${FRAMEWORKS[config.framework].name} ครบ`], ['stage', 'ทีละส่วน'], ['timed', '⏱ จับเวลา'], ...(config.framework === 'area' ? [['think', '🧠 คิดก่อนพูด']] : [])] as [PracticeMode, string][]).map(([m, label]) => (
            <button key={m} role="tab" aria-selected={config.mode === m} className={config.mode === m ? 'on' : ''} onClick={() => set({ mode: m })}>{label}</button>
          ))}
        </div>
        {config.mode === 'stage' && (
          <div className="stage-pick">
            {stagesOf(config.framework).map((s) => (
              <button key={s} className={config.stage === s ? 'on' : ''} style={{ ['--c' as string]: STAGE_META[s].color }} onClick={() => set({ stage: s })}>
                <b>{STAGE_META[s].letter}</b><small>{STAGE_META[s].en}</small>
              </button>
            ))}
          </div>
        )}
        {config.mode === 'think' && <p className="muted xs">ขั้น 1: วางแผนด้วย SCQR (จดไทยหรืออังกฤษได้) → ขั้น 2: พูดตอบเป็นอังกฤษด้วย AREA แล้วระบบเช็กว่าพูดครอบคลุมแผนหรือไม่</p>}
        {config.mode === 'timed' && <p className="muted xs">เวลาต่อส่วน: Lv.1 = 20 วิ · Lv.2 = 30 วิ · Lv.3 = 45 วิ · Lv.4 = 60 วิ</p>}

        <div className="filters">
          <select aria-label="ระดับ" value={config.level} onChange={(e) => set({ level: Number(e.target.value) as Level | 0 })}>
            <option value={0}>ทุกระดับ</option>
            {LEVELS.map((l) => <option key={l.id} value={l.id}>Lv.{l.id} {l.th} — {l.desc}</option>)}
          </select>
          <select aria-label="หมวดหมู่" value={config.cat} onChange={(e) => set({ cat: e.target.value as CategoryId | 'all' })}>
            <option value="all">ทุกหมวด</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.th}</option>)}
          </select>
        </div>
        <input className="search" type="search" placeholder="ค้นหาคำถาม / หัวข้อ" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary block" onClick={onRandom} disabled={list.length === 0}>🎲 สุ่มคำถาม ({list.length} ข้อ)</button>
      </Card>

      {CATEGORIES.filter((c) => list.some((s) => s.category === c.id)).map((c) => (
        <section key={c.id}>
          <h3 className="cat-h">{c.icon} {c.th} <small>{c.en}</small></h3>
          {list.filter((s) => s.category === c.id).map((s) => (
            <Card key={s.id} className="sc" onClick={() => onStart(s)}>
              <div className="row between"><span className="muted xs">{s.topic}</span><LevelBadge level={s.level} /></div>
              <div className="q-en sm">{s.question}</div>
              <div className="q-th">{s.thai}</div>
              <div className="chips">{s.vocab.map((v) => <span key={v} className="chip">{v}</span>)}</div>
            </Card>
          ))}
        </section>
      ))}
      {list.length === 0 && <p className="muted center-t">ไม่พบสถานการณ์ที่ตรงกับตัวกรอง</p>}
    </div>
  );
}
