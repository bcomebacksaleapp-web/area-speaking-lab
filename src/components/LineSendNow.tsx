import { useState } from 'react';
import { pushAllNow } from '../lib/sync';
import { Card } from './ui';

/** Settings card: trigger the "Vocab - LINE daily summary" GitHub workflow right now (needs a GitHub token kept on this device only). */
const REPO = 'bcomebacksaleapp-web/area-speaking-lab';
const WF = 'vocab-line-summary.yml';
const KEY = 'area-speaking-lab/gh-dispatch-token';
const ACTIONS_URL = `https://github.com/${REPO}/actions/workflows/${WF}`;
const NEW_TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new';
const read = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

export function LineSendNow() {
  const [token, setToken] = useState(read);
  const [draft, setDraft] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (mode: 'auto' | 'test' | 'demo') => {
    setBusy(true); setMsg('กำลังส่งคำสั่ง…');
    try {
      await pushAllNow(); // ส่งคลิปเสียง/ข้อมูลล่าสุดของ AREA ขึ้น cloud ก่อน
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WF}/dispatches`, {
        method: 'POST',
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
        body: JSON.stringify({ ref: 'main', inputs: { mode } }),
      });
      if (r.status === 204) setMsg('✅ สั่งแล้ว — ข้อความจะเข้า LINE ในราว 1 นาที');
      else if (r.status === 401 || r.status === 403 || r.status === 404) setMsg('❌ token ใช้ไม่ได้หรือหมดอายุ — สร้างใหม่แล้วบันทึกอีกครั้ง');
      else setMsg(`❌ GitHub ตอบกลับ ${r.status}`);
    } catch (e) { setMsg('❌ ' + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };
  const save = () => { const t = draft.trim(); try { localStorage.setItem(KEY, t); } catch { /* storage off */ } setToken(t); setDraft(''); setMsg(t ? 'บันทึก token ในเครื่องนี้แล้ว' : ''); };
  const forget = () => { try { localStorage.removeItem(KEY); } catch { /* */ } setToken(''); setMsg('ลบ token ออกจากเครื่องนี้แล้ว'); };

  return (
    <Card>
      <h3 className="h3">📨 ส่งสรุป LINE ตอนนี้</h3>
      <p className="muted xs">ไม่ต้องรอรอบ 21:17 — กดแล้วระบบสรุปและส่งเข้า LINE ทันที (ถ้ายังไม่ได้ใส่ userId ของ Namfon จะส่งเข้า LINE ของคุณ)</p>
      {token ? (
        <>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <button className="btn primary" disabled={busy} onClick={() => send('auto')}>📨 ส่งสรุปวันนี้</button>
            <button className="btn" disabled={busy} onClick={() => send('test')}>🧪 ส่งให้ตัวเองดูก่อน</button>
            <button className="btn" disabled={busy} onClick={() => send('demo')}>🎬 ตัวอย่าง</button>
          </div>
          <p className="muted xs" style={{ marginTop: 8 }}>
            <button className="btn" style={{ padding: '2px 10px' }} onClick={forget}>ลบ token</button>
          </p>
        </>
      ) : (
        <>
          <p className="muted xs">ตั้งค่าครั้งเดียว: สร้าง <b>Fine-grained token</b> ที่ <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer">GitHub › Settings › Tokens</a> → Repository access: <b>Only select repositories › area-speaking-lab</b> → Permissions: <b>Actions = Read and write</b> → Generate แล้ววางด้านล่าง (เก็บเฉพาะในเครื่องนี้ ไม่ซิงก์)</p>
          <div className="row" style={{ gap: 8 }}>
            <input className="search" type="password" autoComplete="off" placeholder="github_pat_…" value={draft} onChange={(e) => setDraft(e.target.value)} style={{ flex: 1 }} />
            <button className="btn primary" disabled={!draft.trim()} onClick={save}>บันทึก</button>
          </div>
          <p className="muted xs" style={{ marginTop: 8 }}>หรือกดส่งเองที่ <a href={ACTIONS_URL} target="_blank" rel="noreferrer">GitHub Actions</a> › Run workflow › auto</p>
        </>
      )}
      {msg && <p className="muted xs" style={{ marginTop: 8 }}>{msg}</p>}
    </Card>
  );
}
