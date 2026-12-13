import { useState } from 'react';

/**
 * Memorisation plan for the Oxford 3000 tab, aimed at someone who has passed the English part of the
 * OCSC (ก.พ.) ภาค ก exam: that paper is 25 questions (conversation, vocabulary, grammar, reading), roughly
 * A2–B1 territory, so A1 is reviewed quickly and new learning starts at A2.
 */
type Lv = 'A1' | 'A2' | 'B1' | 'B2';
const PACES = [
  { id: 5, th: 'เบา', note: '~10 นาที/วัน' },
  { id: 10, th: 'แนะนำ', note: '~20 นาที/วัน' },
  { id: 15, th: 'เข้ม', note: '~30 นาที/วัน' },
];
/** easier level = more words a day (A1 is mostly review for someone who passed ก.พ.) */
const MULT: Record<Lv, number> = { A1: 3, A2: 1.5, B1: 1, B2: 0.8 };

export function OxPlan({ total, done }: { total: Record<Lv, number>; done: Record<Lv, number> }) {
  const [open, setOpen] = useState(() => localStorage.getItem('area-ox-plan') !== 'closed');
  const [pace, setPace] = useState(() => Number(localStorage.getItem('area-ox-pace')) || 10);
  const toggle = () => { setOpen(!open); try { localStorage.setItem('area-ox-plan', open ? 'closed' : 'open'); } catch { /* storage off */ } };
  const pick = (p: number) => { setPace(p); try { localStorage.setItem('area-ox-pace', String(p)); } catch { /* storage off */ } };

  const left = (l: Lv) => Math.max(0, total[l] - done[l]);
  const q = (l: Lv) => Math.max(1, Math.round(pace * MULT[l]));
  const days = (l: Lv) => Math.ceil(left(l) / q(l));
  const stages: { lv: Lv; title: string; how: string; d: number }[] = [
    { lv: 'A1', title: 'ง่าย · ทบทวนเร็ว', how: 'ส่วนใหญ่รู้แล้ว ติ๊ก ✓ คำที่รู้ คำที่ลังเลกด ⭐ ไว้ทวน', d: days('A1') },
    { lv: 'A2', title: 'จำจริงจัง', how: 'ระดับที่ข้อสอบ ก.พ. ใช้บ่อย', d: days('A2') },
    { lv: 'B1', title: 'ขยับขึ้น', how: 'ใช้ในอีเมล/ประชุมงานได้', d: days('B1') },
    { lv: 'B2', title: 'ยาก · ปิดท้าย', how: 'คำทางการ/รายงาน ช้าลงแต่ทวนบ่อยขึ้น', d: days('B2') },
  ];
  const allDays = stages.reduce((s, x) => s + x.d, 0);
  const cur = stages.find((x) => x.d > 0) ?? stages[3];
  const cq = q(cur.lv);
  const end = new Date(Date.now() + allDays * 864e5);
  const fmt = (d: number) => (d >= 30 ? `${(d / 30).toFixed(1)} เดือน` : d >= 7 ? `${Math.round(d / 7)} สัปดาห์` : `${d} วัน`);

  return (
    <div className="card ox-plan">
      <button className="ox-plan-h" onClick={toggle} aria-expanded={open}>
        <b>🎯 แผนจำ Oxford 3000</b><span>{open ? '▴' : '▾'}</span><span className="muted ox-sub">สำหรับคนสอบผ่านภาษาอังกฤษ ก.พ. ภาค ก</span>
      </button>
      {open && <>
        <p className="muted ox-plan-p">ระดับง่ายจำได้วันละมากกว่า ระดับยากลดลง (A1 ×3 · A2 ×1.5 · B1 ×1 · B2 ×0.8) · อังกฤษ ก.พ. ภาค ก มี 25 ข้อ (สนทนา คำศัพท์ ไวยากรณ์ การอ่าน) อยู่ราว A2–B1 คนที่สอบผ่านจึงน่าจะรู้ A1 เกือบหมดแล้ว → <b>ทบทวน A1 เร็วๆ แล้วเริ่มจำจริงที่ A2</b></p>
        <div className="pills ox-pace" role="radiogroup" aria-label="จำนวนคำต่อวัน">
          {PACES.map((p) => <button key={p.id} role="radio" aria-checked={pace === p.id} className={pace === p.id ? 'on' : ''} onClick={() => pick(p.id)}>{p.th} <small>{p.note}</small></button>)}
        </div>
        <p className="muted ox-plan-p">ตอนนี้อยู่ช่วง <b>{cur.lv}</b> · โควตา:</p>
        <div className="ox-rate"><div><b>{cq}</b><span>คำ/วัน</span></div><div><b>{cq * 7}</b><span>คำ/สัปดาห์</span></div><div><b>{cq * 30}</b><span>คำ/เดือน</span></div><div><b className="ox-sm">{fmt(allDays)}</b><span>ครบทั้งหมด</span></div></div>
        <ol className="ox-stages">
          {stages.map((s) => {
            const pct = total[s.lv] ? Math.round((done[s.lv] / total[s.lv]) * 100) : 0;
            return (
              <li key={s.lv}>
                <div className="row between"><b>{s.lv} · {s.title}</b><span className="muted">{done[s.lv]}/{total[s.lv]} · เหลือ {s.d ? fmt(s.d) : 'ครบแล้ว ✓'}</span></div>
                <div className="ox-bar"><i style={{ width: `${pct}%` }} /></div>
                <div className="muted ox-how"><b>{q(s.lv)}/วัน · {q(s.lv) * 7}/สัปดาห์ · {q(s.lv) * 30}/เดือน</b> — {s.how}</div>
              </li>
            );
          })}
        </ol>
        <p className="muted ox-plan-p">ถ้าทำตามแผนนี้ทุกวัน จะครบประมาณ <b>{end.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}</b> (คิดจากคำที่ยังไม่ติ๊ก ✓)</p>
        <h4 className="ox-h4">ทริคจำให้ติด</h4>
        <ul className="ox-tips">
          <li><b>ทอยลูกเต๋าแทนการไล่ตามตัวอักษร</b> — เลือกตัวกรองระดับที่กำลังจำ (เช่น A2) แล้วทอยให้ครบโควตาวันนี้</li>
          <li><b>ทวน 1-3-7-14</b> — คำใหม่วันนี้ ทวนอีกครั้งพรุ่งนี้, วันที่ 3, วันที่ 7, วันที่ 14 ใช้ ⭐ โปรด เป็นกองที่ต้องทวน</li>
          <li><b>ติ๊ก ✓ เมื่อจำได้ 3 วันแยกกัน</b> — แค่จำได้วันเดียวยังไม่นับ</li>
          <li><b>พูดออกเสียงทั้ง 3 ประโยค</b> — ทำประจำ / ทำแล้ว / กำลังทำ จำ tense ไปพร้อมกัน แล้วกด 🔊 ฟังเทียบ</li>
          <li><b>แต่งประโยคหน้างาน 1 ประโยค</b> — เอาคำใหม่ไปพูดเรื่องไซต์ เช่น "We need to <i>deliver</i> the steel today." จะติดกว่าท่องเฉยๆ</li>
          <li><b>อย่าเพิ่มโควตาตอนขาด</b> — ขาดวันไหนให้ทวนแทนเรียนใหม่ วันละพอดีๆ ดีกว่าวันเดียวเยอะแล้วหยุด</li>
        </ul>
      </>}
    </div>
  );
}
