import { oxfordUrl } from '../lib/oxford.ts';
import { useMemo, useState } from 'react';
import { VOCAB } from '../data/vocab';
import { CATEGORIES, catName } from '../data/meta';
import { actions, useData } from '../lib/storage';
import type { CategoryId } from '../types';
import { ListenButton } from '../components/ui';
import { OxfordVocab } from './OxfordVocab';


export function Vocab() {
  const { favorites, known = [] } = useData();
  const [q, setQ] = useState('');
  const [book, setBook] = useState<'site' | 'ox'>(() => (localStorage.getItem('area-vocab-book') === 'ox' ? 'ox' : 'site'));
  const pickBook = (b: 'site' | 'ox') => { setBook(b); try { localStorage.setItem('area-vocab-book', b); } catch { /* storage off */ } };
  const [cat, setCat] = useState<CategoryId | 'all' | 'fav' | 'known' | 'site'>('all');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return VOCAB.filter((v) => (cat === 'all' ? true : cat === 'fav' ? favorites.includes(v.en) : cat === 'known' ? known.includes(v.en) : cat === 'site' ? v.src === 'site' || v.shared : v.cat === cat))
      .filter((v) => !t || v.en.toLowerCase().includes(t) || v.th.includes(t) || v.example.toLowerCase().includes(t) || (v.reading ?? '').includes(t))
      .sort((a, b) => a.en.localeCompare(b.en));
  }, [q, cat, favorites, known]);

  return (
    <div className="page">
      <h2 className="h2">คลังคำศัพท์</h2>
      <div className="booktabs" role="tablist" aria-label="ชุดคำศัพท์">
        <button role="tab" aria-selected={book === 'site'} className={book === 'site' ? 'on' : ''} onClick={() => pickBook('site')}>🏗️ ศัพท์ก่อสร้าง <small>{VOCAB.length}</small></button>
        <button role="tab" aria-selected={book === 'ox'} className={book === 'ox' ? 'on' : ''} onClick={() => pickBook('ox')}>📘 Oxford 3000 <small>2,977</small></button>
      </div>
      {book === 'ox' ? <OxfordVocab /> : <>
      <p className="muted">{VOCAB.length} คำ · ค้นหาได้ทั้งอังกฤษ ไทย และคำอ่าน · ⭐ {favorites.length} คำโปรด · ✓ {known.length} จำได้แล้ว · ซิงก์กับแอป SITE VOCAB</p>
      <input className="search" type="search" placeholder="ค้นหา เช่น concrete หรือ คอนกรีต" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="pills" role="tablist">
        <button className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>ทั้งหมด</button>
        <button className={cat === 'fav' ? 'on' : ''} onClick={() => setCat('fav')}>⭐ โปรด</button>
        <button className={cat === 'known' ? 'on' : ''} onClick={() => setCat('known')}>✓ จำได้แล้ว</button>
        <button className={cat === 'site' ? 'on' : ''} onClick={() => setCat('site')}>🦺 SITE VOCAB</button>
        {CATEGORIES.map((c) => <button key={c.id} className={cat === c.id ? 'on' : ''} onClick={() => setCat(c.id)}>{c.icon} {c.th}</button>)}
      </div>
      <ul className="vlist">
        {list.map((v) => {
          const fav = favorites.includes(v.en);
          const isKnown = known.includes(v.en);
          return (
            <li key={v.en} className="card vitem">
              <div className="v-top">
                <div>
                  <b className="v-en">{v.en}</b> <span className="pron">{v.pron}</span>
                  {v.reading && <div className="v-read">อ่านว่า {v.reading}</div>}
                  <div className="v-th">{v.th}</div>
                </div>
                <span className="row">
                <button className={`known ${isKnown ? 'on' : ''}`} onClick={() => actions.toggleKnown(v.en)} aria-pressed={isKnown} aria-label={isKnown ? `ยกเลิกจำได้ ${v.en}` : `ทำเครื่องหมายว่าจำ ${v.en} ได้แล้ว`}>{isKnown ? '✓ จำได้' : 'จำได้?'}</button>
                <button className={`star ${fav ? 'on' : ''}`} onClick={() => actions.toggleFavorite(v.en)} aria-pressed={fav} aria-label={fav ? `เอา ${v.en} ออกจากคำโปรด` : `เพิ่ม ${v.en} เป็นคำโปรด`}>{fav ? '★' : '☆'}</button>
                </span>
              </div>
              <div className="v-ex">“{v.example}”</div>
              <div className="row between">
                <span className="chip">{catName(v.cat).icon} {catName(v.cat).th}</span>
                <span className="row">
                  <ListenButton text={v.en} label="คำ" small />
                  <ListenButton text={v.th} lang="th-TH" label="ไทย" small />
                  <ListenButton text={v.example} label="ประโยค" small />
                  <a className="btn ghost sm" href={oxfordUrl(v.en)} target="_blank" rel="noopener noreferrer" aria-label={`ดู ${v.en} ใน Oxford Learner's Dictionaries (เปิดเว็บภายนอก)`}>📚 Oxford ↗</a>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="muted center-t">{cat === 'fav' ? 'ยังไม่มีคำโปรด — กดดาวที่คำศัพท์เพื่อบันทึก' : 'ไม่พบคำศัพท์'}</p>}
      </>}
    </div>
  );
}
