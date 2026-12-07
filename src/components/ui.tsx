import { useState, type ReactNode } from 'react';
import { CLIP_PREFIX, caps, playClip, playThaiClip, speak, stopSpeaking } from '../lib/speech';
import { LEVELS } from '../data/meta';
import type { Framework, Level } from '../types';
import { FRAMEWORKS } from '../data/meta';
import { useData } from '../lib/storage';

export const Card = ({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) =>
  onClick ? (
    <button type="button" className={`card tap ${className}`} onClick={onClick}>{children}</button>
  ) : (
    <div className={`card ${className}`}>{children}</div>
  );

export const LevelBadge = ({ level }: { level: Level }) => {
  const l = LEVELS.find((x) => x.id === level)!;
  return <span className={`badge lv${level}`}>Lv.{level} {l.th}</span>;
};

/** Listen button using speech synthesis. Hidden-safe: shows a disabled state if TTS is unsupported. */
export function ListenButton({ text, label = 'ฟัง', small, lang = 'en-US' }: { text: string; label?: string; small?: boolean; lang?: 'en-US' | 'th-TH' }) {
  const { settings } = useData();
  const [on, setOn] = useState(false);
  if (!caps.tts) return <button className="btn ghost sm" disabled title="เบราว์เซอร์นี้ไม่รองรับเสียงอ่าน">🔇 ไม่รองรับเสียง</button>;
  return (
    <button
      type="button"
      className={`btn ghost ${small ? 'sm' : ''}`}
      aria-label={`ฟังเสียงอ่าน: ${text}`}
      onClick={() => {
        if (on) { stopSpeaking(); setOn(false); return; }
        setOn(true);
        const sys = () => speak(text, lang === 'th-TH' ? 1 : settings.speechRate, lang, () => setOn(false), { style: settings.thaiStyle, voice: settings.thaiVoice.startsWith(CLIP_PREFIX) ? '' : settings.thaiVoice, en: settings.enVoice.startsWith(CLIP_PREFIX) ? '' : settings.enVoice });
        if (lang !== 'th-TH' && settings.enVoice.startsWith(CLIP_PREFIX)) {
          playClip('tts_en', text, settings.enVoice.slice(CLIP_PREFIX.length), () => setOn(false), settings.thaiStyle).then((ok) => { if (!ok) sys(); });
        } else if (lang === 'th-TH' && settings.thaiVoice.startsWith(CLIP_PREFIX)) {
          playThaiClip(text, settings.thaiVoice.slice(CLIP_PREFIX.length), () => setOn(false), settings.thaiStyle).then((ok) => { if (!ok) sys(); });
        } else sys();
      }}
    >
      {on ? '⏹ หยุด' : `🔊 ${label}`}
    </button>
  );
}

export function ScoreRing({ value, max = 100, size = 120, label }: { value: number; max?: number; size?: number; label?: string }) {
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  const color = pct >= 0.8 ? 'var(--e)' : pct >= 0.55 ? 'var(--r)' : 'var(--bad)';
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`คะแนน ${value} จาก ${max}`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="9" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-t"><b>{Math.round(value)}</b><small>{label ?? `/${max}`}</small></div>
    </div>
  );
}

export const Empty = ({ icon, title, hint, children }: { icon: string; title: string; hint?: string; children?: ReactNode }) => (
  <div className="empty"><div className="empty-i">{icon}</div><b>{title}</b>{hint && <p>{hint}</p>}{children}</div>
);

export function FrameworkSwitch({ value, onChange }: { value: Framework; onChange: (f: Framework) => void }) {
  return (
    <div className="fw">
      <div className="seg" role="tablist" aria-label="เลือกโครงสร้างการพูด">
        {(['area', 'scqa', 'scqr'] as Framework[]).map((f) => (
          <button key={f} role="tab" aria-selected={value === f} className={value === f ? 'on' : ''} onClick={() => onChange(f)}>
            <b>{FRAMEWORKS[f].name}</b><small>{FRAMEWORKS[f].words.map((w) => w[0]).join('·')}</small>
          </button>
        ))}
      </div>
      <p className="muted xs">{FRAMEWORKS[value].words.join(' → ')} — {FRAMEWORKS[value].desc}</p>
    </div>
  );
}
