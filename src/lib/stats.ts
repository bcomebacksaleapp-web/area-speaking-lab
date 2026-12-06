import type { Session, Stage } from '../types';
import { stagesOf } from '../types';
import { stageDone } from './coach';

export const dayKey = (d: Date | string) => {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export function streak(sessions: Session[], today = new Date()): number {
  const days = new Set(sessions.map((s) => dayKey(s.date)));
  const d = new Date(today);
  // a streak is still alive if you practiced yesterday but not yet today
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function completion(s: Session): number {
  const stages: Stage[] = s.mode === 'stage' && s.stagePracticed ? [s.stagePracticed] : stagesOf(s.framework);
  const done = stages.filter((st) => stageDone(st, s.answers[st])).length;
  return done / stages.length;
}

export function summary(sessions: Session[]) {
  const n = sessions.length;
  const minutes = sessions.reduce((a, s) => a + s.durationSec, 0) / 60;
  const avg = n ? sessions.reduce((a, s) => a + s.score, 0) / n : 0;
  const comp = n ? (sessions.reduce((a, s) => a + completion(s), 0) / n) * 100 : 0;
  return { n, minutes, avg, comp, streak: streak(sessions) };
}

export function lastDays(sessions: Session[], count: number, today = new Date()) {
  const out: { key: string; label: string; minutes: number; count: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    const ss = sessions.filter((s) => dayKey(s.date) === key);
    out.push({ key, label: String(d.getDate()), minutes: ss.reduce((a, s) => a + s.durationSec, 0) / 60, count: ss.length });
  }
  return out;
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
