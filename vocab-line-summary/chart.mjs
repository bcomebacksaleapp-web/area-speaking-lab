// รูปสำหรับข้อความ LINE: กราฟความก้าวหน้า 7 วัน (bubble ②) และตัวอย่างครอสเวิร์ด (bubble ⑤)
// ฟอนต์: IBM Plex Sans Thai (OFL) — ไทย + ละติน ในไฟล์เดียว
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
const F = (f) => new URL(`./fonts/${f}`, import.meta.url).pathname;
GlobalFonts.registerFromPath(F("PlexThai-400.ttf"), "Plex");
GlobalFonts.registerFromPath(F("PlexThai-600.ttf"), "PlexSB");
GlobalFonts.registerFromPath(F("PlexThai-700.ttf"), "PlexB");

const C = { bg: "#F5F3EE", card: "#FFFFFF", ink: "#171A2B", ink2: "#3D4257", mute: "#8A8FA3", grid: "#EEEBE3", line: "#E3DED2",
  ox: "#3B6FE0", site: "#F2B233", goal: "#E0533B", avg: "#2E9E6B", voice: "#8A5CD6",
  lv: { A1: "#9DBBF5", A2: "#5C8CEB", B1: "#3B6FE0", B2: "#24479E", SITE: "#F2B233" } };
const DOW = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
const fnt = (g, px, fam = "Plex") => { g.font = `${px}px ${fam}`; };
const txt = (g, s, x, y, px, fam, col, align = "left") => { fnt(g, px, fam); g.fillStyle = col; g.textAlign = align; g.fillText(s, x, y); g.textAlign = "left"; return g.measureText(s).width; };
const card = (g, x, y, w, h, r = 24) => { g.save(); g.shadowColor = "rgba(23,26,43,0.06)"; g.shadowBlur = 18; g.shadowOffsetY = 4; g.fillStyle = C.card; rr(g, x, y, w, h, r); g.fill(); g.restore(); };

/**
 * d = { name, days:[{day:"YYYY-MM-DD", site, ox}] (7 วัน เก่า→ใหม่), goal, stats:{today, streak, known, voiceSec}, levels:{A1,A2,B1,B2,SITE} }
 */
export function progressPng(d) {
  const W = 1040, H = 1040, M = 52, g = createCanvas(W, H).getContext("2d");
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);

  // ── หัวเรื่อง ──
  const d0 = new Date(d.days[0].day + "T00:00:00Z"), d1 = new Date(d.days.at(-1).day + "T00:00:00Z");
  const range = `${d0.getUTCDate()}${d0.getUTCMonth() !== d1.getUTCMonth() ? " " + MON[d0.getUTCMonth()] : ""} – ${d1.getUTCDate()} ${MON[d1.getUTCMonth()]} ${d1.getUTCFullYear() + 543}`;
  txt(g, "AREA LAB  ·  รายงานการฝึก", M, 78, 22, "PlexSB", C.mute);
  txt(g, "ความก้าวหน้า 7 วัน", M, 132, 48, "PlexB", C.ink);
  // ชิปชื่อ + ช่วงวันที่ (ชิดขวา)
  fnt(g, 24, "PlexSB"); const nw = g.measureText(d.name).width + 36;
  g.fillStyle = C.ink; rr(g, W - M - nw, 52, nw, 44, 22); g.fill();
  txt(g, d.name, W - M - nw / 2, 82, 24, "PlexSB", "#FFFFFF", "center");
  txt(g, range, W - M, 130, 24, "Plex", C.ink2, "right");

  // ── KPI 4 ช่อง ──
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const kpi = [
    ["คำที่ฝึกวันนี้", String(d.stats.today), "คำ", C.ox],
    ["ฝึกติดต่อกัน", String(d.stats.streak), "วัน", C.goal],
    ["จำได้สะสม", d.stats.known.toLocaleString("en-US"), "คำ", C.avg],
    ["ฝึกพูดวันนี้", d.stats.voiceSec ? mmss(d.stats.voiceSec) : "–", d.stats.voiceSec ? "นาที" : "", C.voice],
  ];
  const ky = 168, kh = 132, kg = 16, kw = (W - 2 * M - 3 * kg) / 4;
  kpi.forEach(([lab, val, unit, col], i) => {
    const x = M + i * (kw + kg);
    card(g, x, ky, kw, kh, 20);
    g.fillStyle = col; g.beginPath(); g.arc(x + 30, ky + 38, 6, 0, Math.PI * 2); g.fill();
    txt(g, lab, x + 46, ky + 46, 21, "PlexSB", C.mute);
    const vw = txt(g, val, x + 24, ky + 108, 52, "PlexB", C.ink);
    if (unit) txt(g, unit, x + 24 + vw + 8, ky + 108, 22, "Plex", C.mute);
  });

  // ── กราฟแท่ง ──
  const cx = M, cy = 320, cw = W - 2 * M, ch = 470;
  card(g, cx, cy, cw, ch);
  txt(g, "คำที่ฝึกต่อวัน", cx + 32, cy + 52, 26, "PlexSB", C.ink);
  // คำอธิบายสัญลักษณ์ (ชิดขวา)
  const avg = d.days.reduce((a, x) => a + x.site + x.ox, 0) / d.days.length;
  const leg = [["box", C.site, "ก่อสร้าง"], ["box", C.ox, "Oxford"], ["dash", C.goal, `เป้า ${d.goal}`], ["dot", C.avg, `เฉลี่ย ${avg.toFixed(1)}`]];
  fnt(g, 20, "Plex");
  let lx = cx + cw - 32 - leg.reduce((a, [, , t]) => a + 34 + g.measureText(t).width + 20, -20);
  for (const [k, col, t] of leg) {
    if (k === "box") { g.fillStyle = col; rr(g, lx, cy + 34, 18, 18, 5); g.fill(); }
    else { g.strokeStyle = col; g.lineWidth = 3; g.setLineDash(k === "dash" ? [8, 6] : [2, 6]); g.lineCap = "round"; g.beginPath(); g.moveTo(lx, cy + 43); g.lineTo(lx + 24, cy + 43); g.stroke(); g.setLineDash([]); g.lineCap = "butt"; }
    lx += 34 + txt(g, t, lx + (k === "box" ? 26 : 32) , cy + 50, 20, "Plex", C.ink2) + 20 - (k === "box" ? 6 : 0);
  }
  const px = cx + 78, py = cy + 96, pw = cw - 110, ph = ch - 196;
  const max = Math.max(d.goal * 1.3, avg * 1.2, ...d.days.map((x) => x.site + x.ox), 1);
  const step = max > 80 ? 25 : max > 40 ? 20 : max > 20 ? 10 : 5, top = Math.ceil(max / step) * step;
  const Y = (v) => py + ph - (v / top) * ph;
  for (let v = 0; v <= top; v += step) {
    g.strokeStyle = v === 0 ? C.line : C.grid; g.lineWidth = v === 0 ? 2 : 1.5; g.beginPath(); g.moveTo(px, Y(v)); g.lineTo(px + pw, Y(v)); g.stroke();
    txt(g, String(v), px - 18, Y(v) + 7, 19, "Plex", C.mute, "right");
  }
  const bw = pw / 7, barW = Math.min(64, bw * 0.52);
  d.days.forEach((x, i) => {
    const bx = px + i * bw + (bw - barW) / 2, isT = i === d.days.length - 1, tot = x.site + x.ox;
    if (tot > 0) {
      const yt = Y(tot), r = Math.min(10, (ph * tot) / top / 2);
      g.save(); g.beginPath(); g.roundRect(bx, yt, barW, Y(0) - yt, [r, r, 0, 0]); g.clip();
      g.fillStyle = C.ox; g.fillRect(bx, Y(x.ox), barW, Y(0) - Y(x.ox));
      g.fillStyle = C.site; g.fillRect(bx, yt, barW, Y(x.ox) - yt);
      g.restore();
      txt(g, String(tot), bx + barW / 2, yt - 12, 22, "PlexSB", tot >= d.goal ? C.ink : C.mute, "center");
    } else {
      g.fillStyle = C.grid; rr(g, bx, Y(0) - 6, barW, 6, 3); g.fill();
    }
    const dt = new Date(x.day + "T00:00:00Z");
    if (isT) { g.fillStyle = "#EEF3FD"; rr(g, px + i * bw + 6, Y(0) + 12, bw - 12, 66, 12); g.fill(); }
    txt(g, isT ? "วันนี้" : DOW[dt.getUTCDay()], bx + barW / 2, Y(0) + 42, 21, isT ? "PlexB" : "PlexSB", isT ? C.ox : C.ink2, "center");
    txt(g, String(dt.getUTCDate()), bx + barW / 2, Y(0) + 68, 18, "Plex", C.mute, "center");
  });
  // เส้นเป้า + เส้นเฉลี่ย (ป้ายเล็กชิดขวา, หลบกันเมื่อค่าใกล้กัน)
  const line = (v, col, dash) => { g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash(dash); g.lineCap = "round"; g.beginPath(); g.moveTo(px, Y(v)); g.lineTo(px + pw, Y(v)); g.stroke(); g.setLineDash([]); g.lineCap = "butt"; };
  line(d.goal, C.goal, [8, 6]); line(avg, C.avg, [2, 6]);

  // ── คำที่จำได้แยกระดับ ──
  const ly = 810, lh = 178; card(g, M, ly, W - 2 * M, lh);
  const lvs = [["A1", "A1"], ["A2", "A2"], ["B1", "B1"], ["B2", "B2"], ["SITE", "ก่อสร้าง"]], tot = lvs.reduce((a, [k]) => a + (d.levels[k] || 0), 0) || 1;
  txt(g, "คำที่จำได้สะสม แยกตามระดับ", M + 32, ly + 48, 24, "PlexSB", C.ink);
  txt(g, `${d.stats.known.toLocaleString("en-US")} คำ`, W - M - 32, ly + 48, 24, "PlexB", C.ink, "right");
  const bx0 = M + 32, bwAll = W - 2 * M - 64; let bx = bx0;
  g.save(); rr(g, bx0, ly + 68, bwAll, 14, 7); g.clip(); g.fillStyle = C.grid; g.fillRect(bx0, ly + 68, bwAll, 14);
  for (const [k] of lvs) { const w = ((d.levels[k] || 0) / tot) * bwAll; g.fillStyle = C.lv[k]; g.fillRect(bx, ly + 68, w, 14); bx += w; }
  g.restore();
  const colW = bwAll / lvs.length;
  lvs.forEach(([k, lab], i) => {
    const x = bx0 + i * colW;
    g.fillStyle = C.lv[k]; rr(g, x, ly + 112, 14, 14, 4); g.fill();
    txt(g, lab, x + 22, ly + 125, 19, "PlexSB", C.mute);
    txt(g, String(d.levels[k] || 0), x, ly + 158, 28, "PlexB", C.ink);
  });
  return g.canvas.toBuffer("image/png");
}

/** รูปตัวอย่างครอสเวิร์ด (ช่องว่าง + เลขข้อ) สำหรับการ์ด LINE — คืน {png, ratio} */
export function crosswordPng(P, title = "ครอสเวิร์ด · คำที่จำได้") {
  const W = 1040, pad = 60, head = 150;
  const cs = Math.min(84, Math.floor((W - pad * 2) / P.cols)), gap = Math.max(4, Math.round(cs * 0.08));
  const gw = P.cols * cs, gh = P.rows * cs, H = Math.max(560, head + gh + pad);
  const g = createCanvas(W, H).getContext("2d");
  g.fillStyle = "#171A2B"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#FFFFFF"; fnt(g, 46, "PlexB"); g.fillText(title, pad, 80);
  g.fillStyle = "#AEB3C7"; fnt(g, 26, "Plex"); g.fillText(`${P.entries.length} คำ · แตะเพื่อเล่น`, pad, 122);
  const ox = (W - gw) / 2, oy = head + (H - head - pad - gh) / 2 + 10;
  const cells = new Set(), nums = {};
  for (const e of P.entries) { nums[e.row + "," + e.col] = e.num; for (let i = 0; i < e.word.length; i++) cells.add(`${e.row + (e.dir === "d" ? i : 0)},${e.col + (e.dir === "a" ? i : 0)}`); }
  for (const k of cells) {
    const [r, c] = k.split(",").map(Number), x = ox + c * cs + gap / 2, y = oy + r * cs + gap / 2;
    g.fillStyle = "#FFFFFF"; rr(g, x, y, cs - gap, cs - gap, Math.round(cs * 0.14)); g.fill();
    if (nums[k]) { g.fillStyle = "#7A7F93"; fnt(g, Math.round(cs * 0.26), "PlexSB"); g.fillText(String(nums[k]), x + cs * 0.08, y + cs * 0.3); }
  }
  return { png: g.canvas.toBuffer("image/png"), ratio: `${W}:${H}` };
}
