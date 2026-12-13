import { ttsKey } from './ttsKey.ts';
import { useCallback, useEffect, useRef, useState } from 'react';

/* eslint-disable @typescript-eslint/no-explicit-any */
const w = window as any;
const NativeSR: any = w.SpeechRecognition || w.webkitSpeechRecognition;
/** `window.__AREA_SR_MOCK__` lets automated tests inject a fake recognizer. */
const getSR = (): any => w.__AREA_SR_MOCK__ || NativeSR;

export const caps = {
  get recognition() { return !!getSR(); },
  recorder: typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  tts: 'speechSynthesis' in window,
  secure: window.isSecureContext,
  standalone: (navigator as any).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches,
};

export function micErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
    case 'NotAllowedError':
    case 'SecurityError':
      return 'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน — กรุณาอนุญาตในเบราว์เซอร์ (iPhone: ตั้งค่า › Safari › ไมโครโฟน หรือแตะ "aA" ที่แถบที่อยู่ › การตั้งค่าเว็บไซต์) แล้วลองใหม่ หรือพิมพ์คำตอบแทนได้';
    case 'audio-capture':
    case 'NotFoundError':
      return 'ไม่พบไมโครโฟนในอุปกรณ์นี้ — ตรวจสอบการเชื่อมต่อ หรือพิมพ์คำตอบแทนได้';
    case 'NotReadableError':
      return 'ไมโครโฟนถูกใช้งานโดยแอปอื่นอยู่ — ปิดแอปนั้นแล้วลองใหม่';
    case 'network':
      return 'การถอดเสียงต้องใช้อินเทอร์เน็ต (บริการของเบราว์เซอร์) — ตรวจสอบการเชื่อมต่อแล้วลองใหม่';
    case 'insecure':
      return 'ไมโครโฟนใช้ได้เฉพาะหน้าเว็บ HTTPS หรือ localhost เท่านั้น';
    case 'language-not-supported':
      return 'เบราว์เซอร์ไม่รองรับภาษานี้สำหรับการถอดเสียง';
    default:
      return `ไม่สามารถเริ่มการบันทึกเสียงได้ (${code})`;
  }
}

export interface RecDone {
  seconds: number;
  audioUrl?: string;
  /** the recorded take (kept so it can be saved / sent to LINE) */
  blob?: Blob;
}
export interface StartOpts {
  onText: (finalChunk: string) => void;
  onDone: (r: RecDone) => void;
}

/** Records the microphone, transcribes with the Web Speech API when available, and times the take. */
export function useRecorder(cfg: { lang: string; recordAudio: boolean; maxSeconds?: number }) {
  const [active, setActive] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recRef = useRef<any>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wantRef = useRef(false);
  const startedAt = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const optsRef = useRef<StartOpts | null>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  const chunks = useRef<Blob[]>([]);

  const cleanup = useCallback(() => {
    wantRef.current = false;
    window.clearInterval(timer.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { recRef.current?.abort?.(); } catch { /* ignore */ }
    recRef.current = null;
    setInterim('');
    setActive(false);
  }, []);

  const stop = useCallback(() => {
    if (!wantRef.current) { cleanup(); return; }
    wantRef.current = false;
    window.clearInterval(timer.current);
    const secs = (Date.now() - startedAt.current) / 1000;
    setSeconds(secs);
    const opts = optsRef.current;
    const finish = (audioUrl?: string, blob?: Blob) => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setActive(false);
      setInterim('');
      opts?.onDone({ seconds: secs, audioUrl, blob });
    };
    try { recRef.current?.stop?.(); } catch { /* ignore */ }
    const mr = mediaRef.current;
    mediaRef.current = null;
    if (mr && mr.state !== 'inactive') {
      mr.onstop = () => {
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/mp4' });
        finish(blob.size ? URL.createObjectURL(blob) : undefined, blob.size ? blob : undefined);
      };
      try { mr.stop(); } catch { finish(); }
    } else finish();
  }, [cleanup]);

  const start = useCallback(async (opts: StartOpts) => {
    if (wantRef.current) return;
    setError(null);
    if (!window.isSecureContext) { setError(micErrorMessage('insecure')); return; }
    optsRef.current = opts;
    wantRef.current = true;
    chunks.current = [];
    let started = false;

    // 1) speech recognition (transcript)
    if (caps.recognition) {
      try {
        const rec = new (getSR())();
        rec.lang = cfgRef.current.lang;
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.onresult = (e: any) => {
          let live = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) optsRef.current?.onText(String(r[0].transcript).trim());
            else live += r[0].transcript;
          }
          setInterim(live);
        };
        rec.onerror = (e: any) => {
          if (e.error === 'no-speech' || e.error === 'aborted') return;
          setError(micErrorMessage(e.error));
          // fatal: nothing was recorded, so reset without reporting a take
          if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) cleanup();
        };
        rec.onend = () => {
          // browsers end recognition on silence; restart while the user is still recording
          if (wantRef.current) {
            try { rec.start(); } catch { /* already started */ }
          }
        };
        rec.start();
        recRef.current = rec;
        started = true;
      } catch (e: any) {
        setError(micErrorMessage(e?.name || 'unknown'));
      }
    }

    // 2) audio recording for replay (optional, may conflict with recognition on iOS)
    if (caps.recorder && cfgRef.current.recordAudio) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!wantRef.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (ev) => ev.data.size && chunks.current.push(ev.data);
        mr.start();
        mediaRef.current = mr;
        started = true;
      } catch (e: any) {
        const denied = ['NotAllowedError', 'SecurityError', 'NotFoundError'].includes(e?.name);
        if (!started || denied) { setError(micErrorMessage(e?.name || 'unknown')); cleanup(); return; }
        setError(micErrorMessage(e?.name || 'unknown') + ' (ยังถอดเสียงได้ แต่จะไม่มีเสียงให้เล่นซ้ำ)');
      }
    } else mediaRef.current = null;
    if (!wantRef.current) { cleanup(); return; } // an error handler already ended this take

    // 3) timer (works even when nothing else is supported: user types the answer)
    startedAt.current = Date.now();
    setSeconds(0);
    setActive(true);
    timer.current = window.setInterval(() => {
      const s = (Date.now() - startedAt.current) / 1000;
      setSeconds(s);
      const max = cfgRef.current.maxSeconds;
      if (max && s >= max) stop();
    }, 200);
  }, [cleanup, stop]);

  useEffect(() => () => {
    wantRef.current = false;
    window.clearInterval(timer.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    try { recRef.current?.abort?.(); } catch { /* ignore */ }
  }, []);

  return { active, seconds, interim, error, setError, start, stop };
}

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const MALE_TH = /niwat|male|ชาย|pattara|somchai|chai/i;
const FEMALE_TH = /kanya|premwadee|narisa|female|หญิง/i;
/** Thai voice for text-to-speech; prefers a male one (e.g. Microsoft Niwat on Windows/Edge). iOS ships only a female Thai voice. */
export const THAI_STYLES: Record<string, { th: string; pitch: number; rate: number }> = {
  normal: { th: 'ปกติ', pitch: 1, rate: 1 },
  playful: { th: 'ขี้เล่น', pitch: 1.35, rate: 1.12 },
  excited: { th: 'ตื่นเต้น กระตือรือร้น', pitch: 1.2, rate: 1.25 },
  calm: { th: 'สบายๆ นุ่มนวล', pitch: 0.9, rate: 0.85 },
  serious: { th: 'จริงจัง ทุ้มนิ่ง', pitch: 0.65, rate: 0.9 },
  deep: { th: 'ทุ้มต่ำ (เลียนเสียงผู้ชาย — เสียงสังเคราะห์ อาจฟังแปลก)', pitch: 0.4, rate: 0.95 },
};
export const thaiVoices = () => (caps.tts ? window.speechSynthesis.getVoices().filter((x) => x.lang.replace('_', '-').toLowerCase().startsWith('th')) : []);

/** English voices on this device (iOS offers several: Samantha, Daniel, Aaron...). */
export const englishVoices = () => (caps.tts ? window.speechSynthesis.getVoices().filter((x) => x.lang.toLowerCase().startsWith('en')) : []);

export function pickThaiVoice(preferred = ''): { voice?: SpeechSynthesisVoice; male: boolean } {
  if (!caps.tts) return { male: false };
  const th = thaiVoices();
  const chosen = preferred && th.find((x) => x.voiceURI === preferred || x.name === preferred);
  if (chosen) return { voice: chosen, male: MALE_TH.test(chosen.name) && !FEMALE_TH.test(chosen.name) };
  const male = th.find((x) => MALE_TH.test(x.name) && !FEMALE_TH.test(x.name));
  if (male) return { voice: male, male: true };
  return { voice: th[0], male: false };
}

/** Text-to-speech helper */
export function speak(text: string, rate = 0.9, lang = 'en-US', onEnd?: () => void, thai?: { style?: string; voice?: string; en?: string }) {
  if (!caps.tts) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  if (lang.startsWith('th')) { const st = THAI_STYLES[thai?.style ?? 'normal'] ?? THAI_STYLES.normal; u.pitch = st.pitch; u.rate = rate * st.rate; }
  const v = lang.startsWith('th') ? (isIOS && !thai?.voice ? undefined : pickThaiVoice(thai?.voice).voice) : (thai?.en && synth.getVoices().find((x) => x.voiceURI === thai.en && x.lang.toLowerCase().startsWith('en'))) || synth.getVoices().find((x) => x.lang.replace('_', '-').startsWith(lang) ) || synth.getVoices().find((x) => x.lang.startsWith('en'));
  if (v) u.voice = v;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  synth.speak(u);
  return true;
}
let clipAudio: HTMLAudioElement | null = null;
export function stopSpeaking() {
  if (clipAudio) { clipAudio.pause(); clipAudio = null; }
  return caps.tts && window.speechSynthesis.cancel();
}

export const CLIP_PREFIX = 'clip:';
export interface ClipVoice { id: string; name: string }
const clipIndexes: Record<string, Promise<{ voices: ClipVoice[]; keys: Set<string> } | null>> = {};
/** Pre-generated voice clips shipped with the app (public/tts = Thai, public/tts_en = English). null when not available. */
export function loadClipIndex(dir: 'tts' | 'tts_en' = 'tts') {
  clipIndexes[dir] ??= fetch(`./${dir}/index.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j ? { voices: j.voices as ClipVoice[], keys: new Set<string>(j.keys) } : null))
    .catch(() => null);
  return clipIndexes[dir];
}

/** Plays the pre-generated clip for this exact text. Resolves false when there is none (caller falls back to the system voice). */
/** Tone styles for clips are applied at playback: speed, and pitch moves with speed when keepPitch is false. */
export const CLIP_STYLES: Record<string, { rate: number; keepPitch: boolean }> = {
  normal: { rate: 1, keepPitch: true },
  playful: { rate: 1.1, keepPitch: false },
  excited: { rate: 1.2, keepPitch: false },
  calm: { rate: 0.9, keepPitch: true },
  serious: { rate: 0.92, keepPitch: false },
  deep: { rate: 0.85, keepPitch: false },
};

export async function playClip(dir: 'tts' | 'tts_en', text: string, voiceId: string, onEnd?: () => void, style = 'normal'): Promise<boolean> {
  const idx = await loadClipIndex(dir);
  const key = ttsKey(text);
  if (!idx || !idx.keys.has(key) || !idx.voices.some((v) => v.id === voiceId)) return false;
  try {
    // fetch -> blob: iOS Safari cannot stream audio that a service worker answers from cache (Range requests)
    const res = await fetch(`./${dir}/${voiceId}/${key}.mp3`);
    if (!res.ok) return false;
    const url = URL.createObjectURL(await res.blob());
    stopSpeaking();
    const a = new Audio(url);
    const cs = CLIP_STYLES[style] ?? CLIP_STYLES.normal;
    a.playbackRate = cs.rate;
    a.preservesPitch = cs.keepPitch;
    clipAudio = a;
    const done = () => { URL.revokeObjectURL(url); if (clipAudio === a) clipAudio = null; onEnd?.(); };
    a.onended = done; a.onerror = done;
    await a.play();
    return true;
  } catch { return false; }
}
export const playThaiClip = (text: string, voiceId: string, onEnd?: () => void, style?: string) => playClip('tts', text, voiceId, onEnd, style);
