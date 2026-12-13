import { useEffect, useState } from 'react';
import { archiveNow, archiveSupported, folderReady, pickFolder, savedFolder } from '../lib/archive';
import { useSyncStatus } from '../lib/sync';
import { Card } from './ui';

/** Settings card: keep every speaking clip on this PC (the cloud copy is removed after 30 days). */
export function VoiceArchive() {
  const sync = useSyncStatus();
  const [folder, setFolder] = useState<string>('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { savedFolder().then((d) => d && setFolder(d.name)); }, []);

  const run = async (ask: boolean) => {
    setBusy(true); setMsg('');
    try {
      const dir = await folderReady(ask);
      if (!dir) { setMsg('กดปุ่มเพื่ออนุญาตให้บันทึกลงโฟลเดอร์'); return; }
      const n = await archiveNow(dir, (d, t) => setMsg(`กำลังบันทึก ${d}/${t}…`));
      setMsg(n ? `✅ บันทึกเสียงใหม่ ${n} คลิปลงโฟลเดอร์ "${dir.name}" แล้ว` : '✅ ไม่มีคลิปใหม่ — ในโฟลเดอร์ครบแล้ว');
    } catch (e) { setMsg('❌ ' + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };
  // auto: when this PC already has permission for the folder, save new clips quietly after sign-in
  useEffect(() => { if (folder && sync.state === 'ok') folderReady(false).then((d) => d && run(false)); /* eslint-disable-next-line */ }, [folder, sync.state === 'ok']);

  return (
    <Card>
      <h3 className="h3">🎙️ เก็บเสียงฝึกพูดไว้ในคอม</h3>
      <p className="muted xs">คลิปเสียงบน cloud (ที่ส่งเข้า LINE) จะถูกลบเมื่อครบ 30 วัน — เลือกโฟลเดอร์ในคอมไว้ แล้วแอปจะบันทึกทุกคลิปเก็บไว้ถาวร แยกโฟลเดอร์ตามวัน (คลิปที่ยังไม่ได้บันทึกลงคอมจะเก็บบน cloud ไว้นานสุด 180 วัน)</p>
      {!archiveSupported() ? (
        <p className="muted xs">ใช้ได้บน <b>Chrome หรือ Edge ในคอมพิวเตอร์</b> — เปิด AREA ในคอมแล้วล็อกอินซิงก์บัญชีเดียวกัน</p>
      ) : sync.state === 'off' || sync.state === 'out' ? (
        <p className="muted xs">ล็อกอินซิงก์ด้านบนก่อน</p>
      ) : (
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button className="btn" disabled={busy} onClick={async () => { try { setFolder(await pickFolder()); } catch { /* cancelled */ } }}>📁 {folder ? `โฟลเดอร์: ${folder} (เปลี่ยน)` : 'เลือกโฟลเดอร์'}</button>
          {folder && <button className="btn primary" disabled={busy} onClick={() => run(true)}>⬇ บันทึกเสียงลงคอมตอนนี้</button>}
        </div>
      )}
      {msg && <p className="muted xs" style={{ marginTop: 8 }}>{msg}</p>}
    </Card>
  );
}
