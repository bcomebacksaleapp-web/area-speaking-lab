import { useEffect, useMemo, useState } from 'react';
import { actions, useData } from '../lib/storage';
import { ListenButton } from '../components/ui';
import { oxfordUrl } from '../lib/oxford.ts';
import { OxDice, DiceAutoToggle, diceAutoSpeak } from '../components/OxDice';
import { OxPlan } from '../components/OxPlan';

/**
 * Oxford 3000 word bank (same data as the Oxford 3000 Dice app in /oxford3000/).
 * Kept apart from the construction vocabulary: loaded on demand from oxford3000.json and never mixed into
 * practice scenarios or the coach. Known / favourite marks use the same keys as SITE VOCAB and Oxford 3000 Dice,
 * so they sync through users/{uid}/shared/vocab.
 * Row: [en, th, ipa, thaiReading, level, present, presentTh, past, continuous]
 */
type Row = [string, string, string, string, string, string, string, string, string];
type Filter = 'all' | 'A1' | 'A2' | 'B1' | 'B2' | 'fav' | 'known' | 'new';

const PAGE = 60;
let cache: Row[] | null = null;

export function OxfordVocab() {
  const { favorites, known = [] } = useData();
  const [rows, setRows] = useState<Row[] | null>(cache);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter>(() => (localStorage.getItem('area-ox-filter') as Filter) || 'all');
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (cache) return;
    fetch('./oxford3000.json')
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: Row[]) => { cache = d; setRows(d); })
      .catch((e) => setErr(`โหลดคลังคำ Oxford 3000 ไม่ได้ (${e.message}) — ต่อเน็ตแล้วลองใหม่`));
  }, []);

  useEffect(() => { try { localStorage.setItem('area-ox-filter', f); } catch { /* storage off */ } setLimit(PAGE); }, [f, q]);

  const favSet = useMemo(() => new Set(favorites.map((w) => w.toLowerCase())), [favorites]);
  const knownSet = useMemo(() => new Set(known.map((w) => w.toLowerCase())), [known]);

  const test = (r: Row, k: Filter) =>
    k === 'all' ? true : k === 'fav' ? favSet.has(r[0].toLowerCase()) : k === 'known' ? knownSet.has(r[0].toLowerCase())
      : k === 'new' ? !knownSet.has(r[0].toLowerCase()) : r[4] === k;

  const list = useMemo(() => {
    if (!rows) return [];
    const t = q.trim().toLowerCase();
    return rows.filter((r) => test(r, f) && (!t || r[0].toLowerCase().includes(t) || r[1].includes(t) || r[3].includes(t)));
  }, [rows, q, f, favSet, knownSet]);

  const pills: [Filter, string][] = [['all', 'ทั้งหมด'], ['A1', 'A1'], ['A2', 'A2'], ['B1', 'B1'], ['B2', 'B2'], ['fav', '⭐ โปรด'], ['known', '✓ จำได้แล้ว'], ['new', 'ยังไม่จำ']];

  const card = (r: Row, hl = false) => {
          const [en, th, pron, reading, lvl, ex, exTh, past, cont] = r;
          const isFav = favSet.has(en.toLowerCase());
          const isKnown = knownSet.has(en.toLowerCase());
          return (
            <li key={en} className={`card vitem${hl ? ' ox-hit' : ''}`}>
              <div className="v-top">
                <div>
                  <b className="v-en">{en}</b> <span className="pron">{pron}</span>
                  {reading && <div className="v-read">อ่านว่า {reading}</div>}
                  <div className="v-th">{th}</div>
                </div>
                <span className="row">
                  <button className={`known ${isKnown ? 'on' : ''}`} onClick={() => actions.toggleKnown(en)} aria-pressed={isKnown} aria-label={isKnown ? `ยกเลิกจำได้ ${en}` : `ทำเครื่องหมายว่าจำ ${en} ได้แล้ว`}>{isKnown ? '✓ จำได้' : 'จำได้?'}</button>
                  <button className={`star ${isFav ? 'on' : ''}`} onClick={() => actions.toggleFavorite(en)} aria-pressed={isFav} aria-label={isFav ? `เอา ${en} ออกจากคำโปรด` : `เพิ่ม ${en} เป็นคำโปรด`}>{isFav ? '★' : '☆'}</button>
                </span>
              </div>
              <div className="v-ex">“{ex}”<div className="muted">{exTh}</div></div>
              <div className="muted" style={{ fontSize: 13 }}>ทำแล้ว: {past} · กำลังทำ: {cont}</div>
              <div className="row between">
                <span className="chip">📘 {lvl}</span>
                <span className="row">
                  <ListenButton text={en} label="คำ" small />
                  <ListenButton text={ex} label="ประโยค" small />
                  <a className="btn ghost sm" href={oxfordUrl(en)} target="_blank" rel="noopener noreferrer" aria-label={`ดู ${en} ใน Oxford Learner's Dictionaries (เปิดเว็บภายนอก)`}>📚 Oxford ↗</a>
                </span>
              </div>
            </li>
          );
  };

  const [hit, setHit] = useState<Row | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const roll = () => {
    const base = list.length ? list : rows ?? [];
    const fresh = base.filter((r) => !knownSet.has(r[0].toLowerCase()));
    let pool = (fresh.length ? fresh : base).filter((r) => !recent.includes(r[0]));
    if (!pool.length) pool = base;
    if (!pool.length) return null;
    const r = pool[Math.floor(Math.random() * pool.length)];
    return r;
  };
  const land = (r: Row | null) => {
    if (!r) return;
    setHit(r);
    setRecent((x) => [...x.filter((w) => w !== r[0]), r[0]].slice(-20));
    if (diceAutoSpeak()) try { const u = new SpeechSynthesisUtterance(r[0]); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no voice */ }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rowsEl = useMemo(() => list.slice(0, limit).map((r) => card(r)), [list, limit, favSet, knownSet]);

  const lvStats = useMemo(() => {
    const total = { A1: 0, A2: 0, B1: 0, B2: 0 }, done = { A1: 0, A2: 0, B1: 0, B2: 0 };
    for (const r of rows ?? []) { const l = r[4] as keyof typeof total; if (!(l in total)) continue; total[l]++; if (knownSet.has(r[0].toLowerCase())) done[l]++; }
    return { total, done };
  }, [rows, knownSet]);

  if (err) return <p className="muted center-t">{err}</p>;
  if (!rows) return <p className="muted center-t">กำลังโหลดคลังคำ Oxford 3000…</p>;

  return (
    <>
      <p className="muted">{rows.length.toLocaleString()} คำ · ระดับ A1–B2 · แยกจากศัพท์ก่อสร้าง · ✓ จำได้ / ⭐ ซิงก์กับแอป Oxford 3000 Dice</p>
      <OxPlan total={lvStats.total} done={lvStats.done} />
      <div className="ox-dicebox card">
        <OxDice pick={roll} onLand={land} />
        <DiceAutoToggle />
        <div className="ox-dicetxt"><b>ทอยลูกเต๋า สุ่ม 1 คำ</b><span className="muted">สุ่มจากตัวกรองที่เลือก ({list.length.toLocaleString()} คำ) · คำที่ยังไม่จำมาก่อน</span></div>
      </div>
      {hit && <ul className="vlist">{card(hit, true)}</ul>}
      <input className="search" type="search" placeholder="ค้นหา เช่น accept หรือ ยอมรับ" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="pills" role="tablist">
        {pills.map(([k, label]) => (
          <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{label} · {rows.filter((r) => test(r, k)).length}</button>
        ))}
      </div>
      <ul className="vlist">
        {rowsEl}
      </ul>
      {list.length > limit && <div className="center-t"><button className="btn ghost" onClick={() => setLimit(limit + PAGE)}>แสดงเพิ่ม ({list.length - limit} คำ)</button></div>}
      {list.length === 0 && <p className="muted center-t">{f === 'fav' ? 'ยังไม่มีคำโปรดใน Oxford 3000' : 'ไม่พบคำศัพท์'}</p>}
      <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>รายการคำและระดับอ้างอิง Oxford 3000™ (Oxford University Press) · คำแปลและประโยคเขียนขึ้นใหม่ · <a href="./oxford3000/" target="_blank" rel="noopener">เปิดแอป Oxford 3000 Dice 🎲</a></p>
    </>
  );
}
