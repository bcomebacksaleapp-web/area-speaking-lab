import { useEffect, useState } from 'react';
import { parseDeepLink } from './lib/deepLink';
import { Dashboard } from './pages/Dashboard';
import { Library, filterScenarios, type Config } from './pages/Library';
import { Practice } from './pages/Practice';
import { Vocab } from './pages/Vocab';
import { Progress } from './pages/Progress';
import { Settings } from './pages/Settings';
import { SCENARIOS } from './data/scenarios';
import { UpdateBanner } from './components/UpdateBanner';
import type { PracticeMode, Scenario, Stage } from './types';
import { stagesOf } from './types';

type Tab = 'home' | 'library' | 'vocab' | 'progress' | 'settings';
const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'home', icon: '🏠', label: 'หน้าหลัก' },
  { id: 'library', icon: '🏗️', label: 'สถานการณ์' },
  { id: 'vocab', icon: '📖', label: 'คำศัพท์' },
  { id: 'progress', icon: '📈', label: 'ความก้าวหน้า' },
  { id: 'settings', icon: '⚙️', label: 'ตั้งค่า' },
];

interface Run { scenario: Scenario; mode: PracticeMode; stage: Stage; key: number; words?: string[] }
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [config, setConfig] = useState<Config>({ framework: 'area', mode: 'full', stage: 'answer', level: 0, cat: 'all' });
  const [run, setRun] = useState<Run | null>(null);
  const [review, setReview] = useState<string | null>(null);

  const begin = (scenario: Scenario, mode = config.mode, stage = config.stage, words?: string[]) => {
    setRun({ scenario, mode, stage, key: Date.now(), words });
  };
  // opened from SITE VOCAB ("ฝึกพูดด้วยศัพท์วันนี้"): start that scenario with today's words
  useEffect(() => {
    const open = () => {
      // LINE rich menu: #tab=progress | #tab=vocab&book=ox
      const tp = new URLSearchParams(location.hash.replace(/^#/, ''));
      const t = tp.get('tab') as Tab | null;
      if (t && ['home', 'library', 'vocab', 'progress', 'settings'].includes(t)) {
        const b = tp.get('book');
        if (b === 'ox' || b === 'site') { try { localStorage.setItem('area-vocab-book', b); } catch { /* storage off */ } }
        history.replaceState(null, '', location.pathname + location.search);
        setTab(t);
        return;
      }
      const dl = parseDeepLink(location.hash);
      if (!dl) return;
      history.replaceState(null, '', location.pathname + location.search);
      const sc = SCENARIOS.find((s) => s.id === dl.scenario);
      if (sc) { setConfig((c) => ({ ...c, framework: sc.framework, mode: 'full' })); begin(sc, 'full', config.stage, dl.words); }
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const randomScenario = (c: Config, avoid?: string) => {
    const pool = filterScenarios(c).filter((s) => s.id !== avoid);
    return pick(pool.length ? pool : SCENARIOS.filter((s) => s.framework === c.framework));
  };
  const fromDashboard = (m: PracticeMode | 'random') => {
    const mode: PracticeMode = m === 'random' ? 'full' : m;
    const c = { ...config, framework: mode === 'think' ? ('area' as const) : config.framework, mode, stage: mode === 'stage' ? pick(stagesOf(config.framework)) : config.stage };
    setConfig(c);
    begin(randomScenario(c), mode, c.stage);
  };

  if (run) {
    return (
      <Practice
        key={run.key}
        scenario={run.scenario}
        mode={run.mode}
        stage={run.mode === 'stage' ? run.stage : undefined}
        focusWords={run.words}
        onExit={() => setRun(null)}
        onNext={() => begin(randomScenario(config, run.scenario.id), run.mode, run.stage)}
      />
    );
  }

  const go = (t: Tab) => { setTab(t); if (t !== 'progress') setReview(null); window.scrollTo(0, 0); };
  return (
    <div className="shell">
      <UpdateBanner />
      <nav className="nav" aria-label="เมนูหลัก">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <span>{t.icon}</span><small>{t.label}</small>
          </button>
        ))}
      </nav>
      <main className="main">
        {tab === 'home' && <Dashboard framework={config.framework} onFramework={(f) => setConfig({ ...config, framework: f, stage: stagesOf(f)[0] })} onStart={fromDashboard} onReview={(id) => { setReview(id); go('progress'); setReview(id); }} onGoLibrary={() => go('library')} onGoProgress={() => go('progress')} />}
        {tab === 'library' && <Library config={config} setConfig={setConfig} onStart={(s) => begin(s)} onRandom={() => begin(randomScenario(config))} />}
        {tab === 'vocab' && <Vocab />}
        {tab === 'progress' && <Progress openId={review} onOpen={setReview} />}
        {tab === 'settings' && <Settings />}
      </main>
    </div>
  );
}
