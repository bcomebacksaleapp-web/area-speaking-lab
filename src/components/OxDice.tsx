import { useRef, useState } from 'react';

/** Rounded 3D die (same look as Oxford 3000 Dice). `pick` chooses the result up front; `onLand` gets it when the die stops. */
const FACE: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const ROT: Record<number, [number, number]> = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };

let ctx: AudioContext | null = null;
function tick() {
  try {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const a = ctx ?? (ctx = new A());
    if (a.state === 'suspended') void a.resume();
    for (let k = 0; k < 4; k++) {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + k * 0.16;
      o.type = 'triangle'; o.frequency.value = 380 + Math.random() * 260;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.1);
    }
  } catch { /* no audio */ }
  try { navigator.vibrate?.([30, 60, 30]); } catch { /* no vibration */ }
}

/** Auto-speak the rolled word — off by default (user asked: no sound unless pressed). Shared by both dice. */
const AUTO_KEY = 'area-dice-autospeak';
export const diceAutoSpeak = () => { try { return localStorage.getItem(AUTO_KEY) === '1'; } catch { return false; } };
export function DiceAutoToggle() {
  const [on, setOn] = useState(diceAutoSpeak);
  return (
    <label className="check xs" style={{ justifyContent: 'center' }}>
      <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); try { localStorage.setItem(AUTO_KEY, e.target.checked ? '1' : '0'); } catch { /* */ } }} /> 🔊 อ่านคำอัตโนมัติหลังทอย
    </label>
  );
}

export function OxDice<T>({ pick, onLand }: { pick: () => T | null; onLand: (v: T | null) => void }) {
  const [face, setFace] = useState(6);
  const [spin, setSpin] = useState(0);
  const [rolling, setRolling] = useState(false);
  const busy = useRef(false);

  const roll = () => {
    if (busy.current) return;
    busy.current = true;
    const v = pick();
    const f = 1 + Math.floor(Math.random() * 6);
    tick();
    setFace(f); setSpin((s) => s + 2); setRolling(false);
    requestAnimationFrame(() => setRolling(true));
    setTimeout(() => { busy.current = false; setRolling(false); onLand(v); }, 1000);
  };

  const [x, y] = ROT[face];
  return (
    <button type="button" className={`ox-die${rolling ? ' roll' : ''}`} onClick={roll} aria-label="ทอยลูกเต๋า สุ่ม 1 คำ">
      <span className="ox-cube" style={{ transform: `rotateX(${x - 20 + spin * 360}deg) rotateY(${y - 25 + spin * 360}deg)` }}>
        {[1, 2, 3, 4, 5, 6].map((n) => <span key={'c' + n} className={`ox-core c${n}`} />)}
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <span key={n} className={`ox-f f${n}`}>{Array.from({ length: 9 }, (_, k) => <i key={k} className={FACE[n].includes(k) ? 'on' : ''} />)}</span>
        ))}
      </span>
      <span className="ox-shadow" />
    </button>
  );
}
