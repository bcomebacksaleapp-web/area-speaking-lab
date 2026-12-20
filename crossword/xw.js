// Crossword engine (ใช้ร่วมกัน: หน้าเกมบนเว็บ + สคริปต์สรุป LINE) — ไม่มี dependency
export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
export const clean = (w) => String(w).trim().toUpperCase();
export const usable = (w) => /^[A-Za-z]{3,10}$/.test(String(w).trim());

/** วางคำลงตาราง: คืน {rows, cols, entries:[{word,row,col,dir:'a'|'d',num}]} */
export function build(list, seed = "x", max = 8) {
  const words = [...new Set(list.filter(usable).map(clean))];
  const r = rng(seed);
  for (let i = words.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [words[i], words[j]] = [words[j], words[i]]; }
  let best = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const order = attempt === 0 ? [...words].sort((a, b) => b.length - a.length) : [...words].sort(() => r() - 0.5);
    const g = place(order, max);
    if (!best || g.entries.length > best.entries.length || (g.entries.length === best.entries.length && g.area < best.area)) best = g;
    if (best.entries.length >= Math.min(max, words.length) && attempt > 2) break;
  }
  return best;
}

function place(order, max) {
  const cell = new Map(); // "r,c" -> letter
  const get = (rr, cc) => cell.get(rr + "," + cc);
  const placed = [];
  const fits = (w, rr, cc, dir) => {
    const dr = dir === "d" ? 1 : 0, dc = dir === "a" ? 1 : 0;
    if (get(rr - dr, cc - dc) || get(rr + dr * w.length, cc + dc * w.length)) return -1;
    let cross = 0;
    for (let i = 0; i < w.length; i++) {
      const y = rr + dr * i, x = cc + dc * i, ch = get(y, x);
      if (ch) { if (ch !== w[i]) return -1; cross++; continue; }
      // ช่องข้าง ๆ ต้องว่าง (กันคำขนานติดกัน)
      if (get(y + dc, x + dr) || get(y - dc, x - dr)) return -1;
    }
    return cross;
  };
  const put = (w, rr, cc, dir) => {
    const dr = dir === "d" ? 1 : 0, dc = dir === "a" ? 1 : 0;
    for (let i = 0; i < w.length; i++) cell.set(rr + dr * i + "," + (cc + dc * i), w[i]);
    placed.push({ word: w, row: rr, col: cc, dir });
  };
  for (const w of order) {
    if (placed.length >= max) break;
    if (!placed.length) { put(w, 0, 0, "a"); continue; }
    let pick = null;
    for (const p of placed) for (let i = 0; i < p.word.length; i++) for (let j = 0; j < w.length; j++) {
      if (p.word[i] !== w[j]) continue;
      const dir = p.dir === "a" ? "d" : "a";
      const rr = p.dir === "a" ? p.row - j : p.row + i, cc = p.dir === "a" ? p.col + i : p.col - j;
      const c = fits(w, rr, cc, dir);
      if (c > 0) {
        // ให้คะแนน: ตัดกันมาก + ตารางกะทัดรัด
        const sc = c * 10 - spread(placed, w, rr, cc, dir);
        if (!pick || sc > pick.sc) pick = { rr, cc, dir, sc };
      }
    }
    if (pick) put(w, pick.rr, pick.cc, pick.dir);
  }
  // ตัดขอบ + ใส่หมายเลข
  let r0 = Infinity, c0 = Infinity, r1 = -Infinity, c1 = -Infinity;
  for (const k of cell.keys()) { const [a, b] = k.split(",").map(Number); r0 = Math.min(r0, a); c0 = Math.min(c0, b); r1 = Math.max(r1, a); c1 = Math.max(c1, b); }
  const entries = placed.map((p) => ({ ...p, row: p.row - r0, col: p.col - c0 }));
  const starts = [...new Set(entries.map((e) => e.row * 100 + e.col))].sort((a, b) => a - b);
  for (const e of entries) e.num = starts.indexOf(e.row * 100 + e.col) + 1;
  entries.sort((a, b) => a.num - b.num || (a.dir < b.dir ? -1 : 1));
  const rows = r1 - r0 + 1, cols = c1 - c0 + 1;
  return { rows, cols, entries, area: Math.max(rows, cols) ** 2 + rows * cols };
}
function spread(placed, w, rr, cc, dir) {
  let r0 = rr, c0 = cc, r1 = rr + (dir === "d" ? w.length - 1 : 0), c1 = cc + (dir === "a" ? w.length - 1 : 0);
  for (const p of placed) { r0 = Math.min(r0, p.row); c0 = Math.min(c0, p.col); r1 = Math.max(r1, p.row + (p.dir === "d" ? p.word.length - 1 : 0)); c1 = Math.max(c1, p.col + (p.dir === "a" ? p.word.length - 1 : 0)); }
  return Math.max(r1 - r0, c1 - c0);
}
