import { useEffect, useRef, useState } from 'react';
import { SCENARIOS } from '../data/scenarios';
import { actions, useData } from '../lib/storage';
import { caps, micErrorMessage, pickThaiVoice, speak, thaiVoices, englishVoices, THAI_STYLES, loadClipIndex, playThaiClip, playClip, CLIP_PREFIX, type ClipVoice } from '../lib/speech';
import { Card } from '../components/ui';
import { VoiceArchive } from '../components/VoiceArchive';
import { LineSendNow } from '../components/LineSendNow';
import { applyUpdate, checkForUpdate } from '../lib/update';
import { hasBuiltInConfig, parseFirebaseConfig, pushAllNow, saveConfig, setSyncOffHere, signIn, signOutNow, syncConfigured, syncOffHere, useSyncStatus } from '../lib/sync';
import { fmtDateTime } from '../lib/stats';

export function Settings() {
  const { settings, sessions, favorites } = useData();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [mic, setMic] = useState('');
  const [thaiVoice, setThaiVoice] = useState('');
  const [clips, setClips] = useState<ClipVoice[]>([]);
  const [enClips, setEnClips] = useState<ClipVoice[]>([]);
  useEffect(() => { loadClipIndex().then((i) => i && setClips(i.voices)); loadClipIndex('tts_en').then((i) => i && setEnClips(i.voices)); }, []);
  const [aiTest, setAiTest] = useState('');
  const [ver, setVer] = useState('');
  const sync = useSyncStatus();
  const [cfgText, setCfgText] = useState('');
  const [cfgMsg, setCfgMsg] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = () => {
    const blob = new Blob([actions.exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `area-lab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setMsg({ ok: true, text: `ส่งออก ${sessions.length} เซสชันแล้ว` });
  };
  const doCopy = async () => {
    try { await navigator.clipboard.writeText(actions.exportJson()); setMsg({ ok: true, text: 'คัดลอก JSON แล้ว' }); }
    catch { setMsg({ ok: false, text: 'คัดลอกไม่สำเร็จ — ใช้ปุ่มดาวน์โหลดแทน' }); }
  };
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    if (importMode === 'replace' && !window.confirm('แทนที่ข้อมูลปัจจุบันทั้งหมดด้วยไฟล์นี้?')) return;
    const r = actions.importJson(await f.text(), importMode);
    setMsg(r.ok ? { ok: true, text: `นำเข้าสำเร็จ (${importMode === 'merge' ? `เพิ่มใหม่ ${r.added}` : `${r.added}`} เซสชัน)` } : { ok: false, text: r.error ?? 'นำเข้าไม่สำเร็จ' });
    if (fileRef.current) fileRef.current.value = '';
  };

  const testMic = async () => {
    setMic('กำลังขอสิทธิ์…');
    if (!window.isSecureContext) { setMic('❌ ' + micErrorMessage('insecure')); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setMic('❌ เบราว์เซอร์นี้ไม่รองรับการเข้าถึงไมโครโฟน'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      setMic('✅ ไมโครโฟนพร้อมใช้งาน');
    } catch (e) { setMic('❌ ' + micErrorMessage((e as Error).name)); }
  };

  const testAi = async () => {
    setAiTest('กำลังทดสอบ…');
    try {
      const r = await fetch(settings.aiEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: 'ping', level: 1, mode: 'stage', answers: { answer: 'Yes, we can.', reason: '', example: '', action: '' }, evaluated: ['answer'], durationSec: 3, language: 'th' }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      setAiTest(j && typeof j === 'object' ? '✅ เชื่อมต่อได้ และตอบกลับเป็น JSON' : '⚠️ ตอบกลับไม่ใช่ JSON ที่ใช้ได้');
    } catch (e) { setAiTest(`❌ ${(e as Error).message} (ตรวจ URL และ CORS ของเซิร์ฟเวอร์)`); }
  };

  const yn = (b: boolean) => (b ? '✅ รองรับ' : '❌ ไม่รองรับ');
  return (
    <div className="page">
      <h2 className="h2">ตั้งค่า</h2>

      <Card>
        <h3 className="h3">การพูดและเสียง</h3>
        <label className="field"><span>ภาษาที่ใช้ถอดเสียง</span>
          <select value={settings.recognitionLang} onChange={(e) => actions.setSettings({ recognitionLang: e.target.value as 'en-US' | 'en-GB' })}>
            <option value="en-US">English (US)</option><option value="en-GB">English (UK)</option>
          </select>
        </label>
        <label className="field"><span>ความเร็วเสียงอ่าน: {settings.speechRate.toFixed(2)}x</span>
          <input type="range" min="0.6" max="1.2" step="0.05" value={settings.speechRate} onChange={(e) => actions.setSettings({ speechRate: Number(e.target.value) })} />
        </label>
        <label className="check"><input type="checkbox" checked={settings.recordAudio} onChange={(e) => actions.setSettings({ recordAudio: e.target.checked })} /> บันทึกเสียงเพื่อเล่นซ้ำ + ส่งคลิปฝึกพูดในสรุป LINE ท้ายวัน (บน iPhone อาจรบกวนการถอดเสียง — ปิดไว้เป็นค่าเริ่มต้น)</label>
        <label className="check"><input type="checkbox" checked={settings.showSamples} onChange={(e) => actions.setSettings({ showSamples: e.target.checked })} /> แสดงปุ่มประโยคตัวอย่างระหว่างฝึก</label>
        <label className="field"><span>เสียงอังกฤษ</span>
          <select value={settings.enVoice} onChange={(e) => actions.setSettings({ enVoice: e.target.value })}>
            <option value="">อัตโนมัติ (เสียงเริ่มต้นของเครื่อง)</option>
            {enClips.map((c) => <option key={c.id} value={CLIP_PREFIX + c.id}>🎙 {c.name} (ไฟล์เสียงในแอป ใช้ได้บน iPhone)</option>)}
            {englishVoices().map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang.replace('_', '-')}{v.localService ? '' : ' (ออนไลน์)'}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => { if (settings.enVoice.startsWith(CLIP_PREFIX)) { playClip('tts_en', SCENARIOS[0].question, settings.enVoice.slice(CLIP_PREFIX.length), undefined, settings.thaiStyle); return; } speak('Good morning. Is the site safe today? We will pour the concrete at ten.', settings.speechRate, 'en-US', undefined, { en: settings.enVoice }); }}>🔊 ทดสอบเสียงอังกฤษ</button>
        <label className="field"><span>สไตล์น้ำเสียง (ใช้กับเสียงไทยและอังกฤษ ปรับความเร็ว/ระดับเสียงตอนเล่น)</span>
          <select value={settings.thaiStyle} onChange={(e) => actions.setSettings({ thaiStyle: e.target.value as typeof settings.thaiStyle })}>
            {Object.entries(THAI_STYLES).map(([k, v]) => <option key={k} value={k}>{v.th}</option>)}
          </select>
        </label>
        <label className="field"><span>เสียงไทย</span>
          <select value={settings.thaiVoice} onChange={(e) => actions.setSettings({ thaiVoice: e.target.value })}>
            <option value="">อัตโนมัติ (เสียงของเครื่อง)</option>
            {clips.map((c) => <option key={c.id} value={CLIP_PREFIX + c.id}>🎙 {c.name} (ไฟล์เสียงในแอป ใช้ได้บน iPhone)</option>)}
            {thaiVoices().map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}{v.localService ? '' : ' (ออนไลน์)'}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => { if (settings.thaiVoice.startsWith(CLIP_PREFIX)) { playThaiClip(SCENARIOS[0].thai, settings.thaiVoice.slice(CLIP_PREFIX.length), undefined, settings.thaiStyle).then((ok) => setThaiVoice(ok ? `เล่นไฟล์เสียง: ${SCENARIOS[0].thai}` : 'ไม่พบไฟล์เสียงนี้ — ใช้เสียงของเครื่องแทน')); return; } const t = pickThaiVoice(settings.thaiVoice); setThaiVoice(!t.voice ? 'เครื่องนี้ไม่มีเสียงภาษาไทย — ติดตั้งภาษาไทยในระบบ (Windows: การตั้งค่า › เวลาและภาษา › เสียงพูด)' : t.male ? `ใช้เสียงผู้ชาย: ${t.voice.name}` : `ไม่พบเสียงผู้ชายไทยในเครื่องนี้ จึงใช้เสียง ${t.voice.name} แทน (iPhone มีเสียงไทยผู้หญิงเท่านั้น; Edge บน Windows มี “Niwat” เป็นเสียงผู้ชาย)`); speak('สวัสดีครับ วันนี้เรามาฝึกพูดภาษาอังกฤษกัน', 1, 'th-TH', undefined, { style: settings.thaiStyle, voice: settings.thaiVoice }); }}>🔊 ทดสอบเสียงไทย</button>
        {thaiVoice && <p className="xs">{thaiVoice}</p>}
        <button className="btn" onClick={testMic}>🎤 ทดสอบไมโครโฟน</button>
        {mic && <p className="xs">{mic}</p>}
        <ul className="caps">
          <li>ถอดเสียง (Speech Recognition): {yn(caps.recognition)}</li>
          <li>บันทึกเสียง (MediaRecorder): {yn(caps.recorder)}</li>
          <li>เสียงอ่าน (Speech Synthesis): {yn(caps.tts)}</li>
          <li>HTTPS / localhost: {yn(caps.secure)}</li>
          <li>ติดตั้งเป็นแอป: {caps.standalone ? '✅ เปิดจากไอคอนหน้าจอโฮม' : 'ยังไม่ได้ติดตั้ง'}</li>
        </ul>
      </Card>

      <Card>
        <h3 className="h3">AI Coach (ไม่บังคับ)</h3>
        <p className="muted xs">ปกติแอปประเมินด้วยกฎในเครื่อง (ฟรี ไม่ต้องต่ออินเทอร์เน็ต) หากมีเซิร์ฟเวอร์ของคุณเองที่เรียก AI ให้ใส่ URL ที่นี่ — <b>ห้ามใส่ API key ในแอป</b> ให้เก็บคีย์ไว้ที่เซิร์ฟเวอร์เท่านั้น (ดูรูปแบบ request/response ใน README)</p>
        <label className="field"><span>Endpoint URL (HTTPS)</span>
          <input type="url" inputMode="url" placeholder="https://your-server.example.com/api/coach" value={settings.aiEndpoint} onChange={(e) => actions.setSettings({ aiEndpoint: e.target.value.trim() })} />
        </label>
        <label className="check"><input type="checkbox" checked={settings.useAi} disabled={!settings.aiEndpoint} onChange={(e) => actions.setSettings({ useAi: e.target.checked })} /> ใช้ AI ประเมินเมื่อพร้อม (ล้มเหลวแล้วสลับเป็นกฎในเครื่องอัตโนมัติ)</label>
        <button className="btn" disabled={!settings.aiEndpoint} onClick={testAi}>ทดสอบการเชื่อมต่อ</button>
        {aiTest && <p className="xs">{aiTest}</p>}
        <p className="muted xs">⚠️ เมื่อเปิดใช้ คำตอบที่คุณพูดจะถูกส่งไปยังเซิร์ฟเวอร์ที่คุณระบุ</p>
      </Card>

      <Card>
        <h3 className="h3">สำรองและกู้คืนข้อมูล</h3>
        <p className="muted xs">ข้อมูลเก็บในเครื่องนี้เท่านั้น ({sessions.length} เซสชัน, {favorites.length} คำโปรด) — Safari กับแอปที่ติดตั้งบนหน้าจอโฮม<b>ไม่ใช้ข้อมูลร่วมกัน</b> ควรสำรองเป็นระยะ ไฟล์สำรองไม่รวมไฟล์เสียง</p>
        <div className="row wrap">
          <button className="btn primary" onClick={doExport}>⬇ ดาวน์โหลด JSON</button>
          <button className="btn" onClick={doCopy}>📋 คัดลอก JSON</button>
        </div>
        <div className="seg sm">
          <button className={importMode === 'merge' ? 'on' : ''} onClick={() => setImportMode('merge')}>นำเข้าแบบรวม</button>
          <button className={importMode === 'replace' ? 'on' : ''} onClick={() => setImportMode('replace')}>นำเข้าแบบแทนที่</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={(e) => doImport(e.target.files?.[0])} />
        {msg && <p className={`xs ${msg.ok ? 'okm' : 'errm'}`} role="status">{msg.text}</p>}
        <hr />
        <button className="btn danger" onClick={() => { if (window.confirm('ลบข้อมูลทั้งหมด (ประวัติ คำโปรด การตั้งค่า)? ไม่สามารถกู้คืนได้ — แนะนำให้สำรองก่อน')) { actions.reset(); setMsg({ ok: true, text: 'ลบข้อมูลทั้งหมดแล้ว' }); } }}>ลบข้อมูลทั้งหมด</button>
      </Card>
      <Card>
        <h3 className="h3">ซิงก์ข้อมูลหลายเครื่อง (ไม่บังคับ)</h3>
        <p className="muted xs">ใช้บัญชี Google เดียวกันเพื่อให้ประวัติการฝึกและคำโปรดตรงกันระหว่างคอมและ iPhone (ใช้ Firebase Firestore แผนฟรี) การตั้งค่าเสียงและ AI ไม่ซิงก์ — แต่ละเครื่องตั้งเอง · คลิปเสียงฝึกพูดซิงก์เมื่อเปิด "บันทึกเสียง" (ใช้ส่งสรุป LINE และเก็บลงคอม)</p>
        {!syncConfigured() && syncOffHere() && hasBuiltInConfig() ? (
          <>
            <p className="xs" role="status">⏸ ปิดการซิงก์บนเครื่องนี้อยู่ — ข้อมูลในเครื่องและบน cloud ยังอยู่ครบ</p>
            <button className="btn primary" onClick={() => { setSyncOffHere(false); window.location.reload(); }}>เปิดการซิงก์อีกครั้ง</button>
          </>
        ) : !syncConfigured() ? (
          <>
            <details>
              <summary className="linkbtn">วิธีตั้งค่า Firebase (ทำครั้งเดียว)</summary>
              <ol className="steps xs">
                <li>สร้างโปรเจกต์ที่ console.firebase.google.com → เพิ่มแอปเว็บ <code>&lt;/&gt;</code></li>
                <li>Firestore Database → สร้างฐานข้อมูลชื่อ <code>(default)</code> โหมด Production</li>
                <li>Authentication → Sign-in method → เปิด Google; Settings → Authorized domains → เพิ่ม <code>bcomebacksaleapp-web.github.io</code></li>
                <li>Firestore → Rules → วางโค้ดด้านล่าง (แก้อีเมลเป็นของคุณ) แล้วกด Publish</li>
                <li>Project settings → Your apps → คัดลอก <b>firebaseConfig</b> มาวางในช่องด้านล่าง (ห้ามใช้ไฟล์ Service account)</li>
              </ol>
              <pre className="code">{`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null
        && request.auth.token.email == "YOU@gmail.com";
    }
  }
}`}</pre>
            </details>
            <label className="field"><span>วาง firebaseConfig</span>
              <textarea className="ans" rows={4} value={cfgText} onChange={(e) => setCfgText(e.target.value)} placeholder={'{ apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }'} spellCheck={false} />
            </label>
            <button className="btn primary" onClick={() => {
              const r = parseFirebaseConfig(cfgText);
              if (!r.ok) { setCfgMsg(r.error); return; }
              saveConfig(r.cfg);
              window.location.reload();
            }}>บันทึกและเปิดใช้ซิงก์</button>
            {cfgMsg && <p className="xs errm" role="alert">{cfgMsg}</p>}
            <p className="muted xs">ค่านี้เก็บในเครื่องนี้ ต้องวางบนทุกเครื่องที่ต้องการซิงก์</p>
          </>
        ) : (
          <>
            <p className="xs" role="status">
              {sync.state === 'out' && '🔒 ยังไม่ได้ล็อกอิน'}
              {sync.state === 'busy' && `⏳ กำลังซิงก์… (${sync.email ?? ''}${sync.pending ? ` · รอส่ง ${sync.pending}` : ''})`}
              {sync.state === 'ok' && `✅ ซิงก์แล้ว · ${sync.email ?? ''}${sync.lastOk ? ` · ล่าสุด ${fmtDateTime(sync.lastOk)}` : ''}`}
              {sync.state === 'error' && `❌ ${sync.message ?? 'ซิงก์ไม่สำเร็จ'}`}
            </p>
            {sync.state === 'error' && sync.email && <p className="muted xs">บัญชี: {sync.email}</p>}
            <div className="row wrap">
              {sync.email ? (
                <>
                  <button className="btn" onClick={pushAllNow}>⬆ ส่งทั้งหมดตอนนี้</button>
                  <button className="btn" onClick={() => signOutNow()}>ออกจากระบบ</button>
                </>
              ) : (
                <button className="btn primary" onClick={() => signIn()}>เข้าสู่ระบบด้วย Google</button>
              )}
            </div>
            <button className="linkbtn" onClick={async () => { if (window.confirm('ปิดการซิงก์บนเครื่องนี้? ข้อมูลในเครื่องและบน cloud ยังอยู่')) { try { if (sync.email) await signOutNow(); } catch { /* ignore */ } setSyncOffHere(true); window.location.reload(); } }}>ปิดการซิงก์บนเครื่องนี้</button>
          </>
        )}
      </Card>

      <LineSendNow />

      <VoiceArchive />

      <Card>
        <h3 className="h3">เวอร์ชันแอป</h3>
        <p className="xs">เวอร์ชัน {__APP_VERSION__}</p>
        <button className="btn" onClick={async () => {
          setVer('กำลังตรวจสอบ…');
          const r = await checkForUpdate();
          setVer(r === 'available' ? '🆕 มีเวอร์ชันใหม่ — กดปุ่มอัปเดตด้านล่าง' : r === 'latest' ? '✅ คุณใช้เวอร์ชันล่าสุดแล้ว' : 'ℹ️ ใช้ได้เมื่อเปิดแอปผ่านเว็บที่ติดตั้งแล้ว (HTTPS) เท่านั้น');
        }}>ตรวจหาเวอร์ชันใหม่</button>
        {ver && <p className="xs" role="status">{ver}</p>}
        {ver.startsWith('🆕') && <button className="btn primary block" onClick={applyUpdate}>อัปเดตตอนนี้</button>}
      </Card>
    </div>
  );
}
