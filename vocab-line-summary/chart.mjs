// รูปสรุปความก้าวหน้า 7 วัน (PNG) สำหรับ bubble ที่ 4 ของข้อความ LINE
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
const F = (f) => new URL(`./fonts/${f}`, import.meta.url).pathname;
GlobalFonts.registerFromPath(F("Poppins-Bold.ttf"), "PopB");
GlobalFonts.registerFromPath(F("Poppins-Medium.ttf"), "PopM");
GlobalFonts.registerFromPath(F("Loma-Bold.otf"), "ThB");
GlobalFonts.registerFromPath(F("Loma.otf"), "Th");

const C = { bg: "#F7F4EC", card: "#FFFFFF", ink: "#1B1E2E", mute: "#7A7F93", line: "#E6E1D6", ox: "#3B6FE0", site: "#F2B233", goal: "#E0533B", avg: "#2E9E6B", today: "#1B1E2E" };
const DOW = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
const fnt = (g, px, fam) => { g.font = `${px}px ${fam}`; };

/**
 * d = { name, days:[{day:"YYYY-MM-DD", site, ox}] (7 วัน เก่า→ใหม่), goal, stats:{today, streak, known, voiceSec}, levels:{A1,A2,B1,B2,SITE} }
 */
export function progressPng(d) {
  const W = 1040, H = 1040, g = createCanvas(W, H).getContext("2d");
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);

  // หัวเรื่อง
  const d0 = new Date(d.days[0].day + "T00:00:00Z"), d1 = new Date(d.days.at(-1).day + "T00:00:00Z");
  g.fillStyle = C.ink; fnt(g, 52, "ThB"); g.fillText("ความก้าวหน้า 7 วัน", 60, 105);
  g.fillStyle = C.mute; fnt(g, 30, "Th");
  g.fillText(`${d.name} · ${d0.getUTCDate()}–${d1.getUTCDate()} ${MON[d1.getUTCMonth()]} ${d1.getUTCFullYear() + 543}`, 60, 150);

  // ช่องสถิติ 4 ช่อง
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const tiles = [
    ["คำวันนี้", String(d.stats.today), C.ox],
    ["ติดต่อกัน (วัน)", String(d.stats.streak), C.goal],
    ["จำได้สะสม", String(d.stats.known), "#2E9E6B"],
    ["ฝึกพูด (นาที)", d.stats.voiceSec ? mmss(d.stats.voiceSec) : "–", "#8A5CD6"],
  ];
  const tw = (W - 120 - 3 * 20) / 4;
  tiles.forEach(([lab, val, col], i) => {
    const x = 60 + i * (tw + 20), y = 190;
    g.fillStyle = C.card; rr(g, x, y, tw, 150, 22); g.fill();
    g.fillStyle = col; rr(g, x, y, 8, 150, [22, 0, 0, 22]); g.fill();
    g.fillStyle = C.ink; fnt(g, 58, "PopB"); g.fillText(val, x + 28, y + 85);
    g.fillStyle = C.mute; fnt(g, 26, "Th"); g.fillText(lab, x + 28, y + 125);
  });

  // กราฟแท่ง
  const cx = 60, cy = 380, cw = W - 120, ch = 440;
  g.fillStyle = C.card; rr(g, cx, cy, cw, ch, 26); g.fill();
  const px = cx + 70, py = cy + 70, pw = cw - 110, ph = ch - 160;
  const max = Math.max(d.goal * 1.25, ...d.days.map((x) => x.site + x.ox), 1);
  const step = max > 60 ? 20 : max > 30 ? 10 : 5, top = Math.ceil(max / step) * step;
  const Y = (v) => py + ph - (v / top) * ph;
  fnt(g, 22, "PopM"); g.textAlign = "right";
  for (let v = 0; v <= top; v += step) {
    g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.moveTo(px, Y(v)); g.lineTo(px + pw, Y(v)); g.stroke();
    g.fillStyle = C.mute; g.fillText(String(v), px - 14, Y(v) + 8);
  }
  g.textAlign = "left";
  const bw = pw / 7, barW = bw * 0.56;
  d.days.forEach((x, i) => {
    const bx = px + i * bw + (bw - barW) / 2, isT = i === d.days.length - 1;
    const hs = (x.site / top) * ph, ho = (x.ox / top) * ph;
    if (x.site + x.ox > 0) {
      g.save(); rr(g, bx, Y(x.site + x.ox), barW, hs + ho, 12); g.clip();
      g.fillStyle = C.ox; g.fillRect(bx, Y(x.ox), barW, ho);
      g.fillStyle = C.site; g.fillRect(bx, Y(x.site + x.ox), barW, hs);
      g.restore();
      g.fillStyle = x.site + x.ox >= d.goal ? C.goal : C.ink; fnt(g, 26, "PopB"); g.textAlign = "center";
      g.fillText(String(x.site + x.ox), bx + barW / 2, Y(x.site + x.ox) - 12);
    }
    const dt = new Date(x.day + "T00:00:00Z");
    g.textAlign = "center";
    g.fillStyle = isT ? C.today : C.mute; fnt(g, 26, isT ? "ThB" : "Th");
    g.fillText(isT ? "วันนี้" : DOW[dt.getUTCDay()], bx + barW / 2, py + ph + 40);
    fnt(g, 22, "PopM"); g.fillStyle = C.mute; g.fillText(String(dt.getUTCDate()), bx + barW / 2, py + ph + 70);
    g.textAlign = "left";
  });
  // เส้นเป้า
  g.setLineDash([12, 10]); g.strokeStyle = C.goal; g.lineWidth = 3;
  g.beginPath(); g.moveTo(px, Y(d.goal)); g.lineTo(px + pw, Y(d.goal)); g.stroke(); g.setLineDash([]);
  // เส้นค่าเฉลี่ย 7 วัน (นับทุกวัน รวมวันที่ไม่ได้ฝึก)
  const avg = d.days.reduce((a, x) => a + x.site + x.ox, 0) / d.days.length;
  g.strokeStyle = C.avg; g.lineWidth = 3; g.setLineDash([4, 8]); g.lineCap = "round";
  g.beginPath(); g.moveTo(px, Y(avg)); g.lineTo(px + pw, Y(avg)); g.stroke(); g.setLineDash([]); g.lineCap = "butt";
  // ป้ายเส้น: วางไว้ซ้าย/ขวาคนละฝั่ง กันซ้อนกันเมื่อค่าใกล้กัน
  const near = Math.abs(Y(avg) - Y(d.goal)) < 34;
  const tag = (txt, col, y, right) => {
    fnt(g, 24, "ThB"); const w = g.measureText(txt).width + 20, x = right ? px + pw - w : px + 6;
    g.fillStyle = "#FFFFFF"; rr(g, x, y - 18, w, 34, 10); g.fill();
    g.strokeStyle = col; g.lineWidth = 2; g.stroke();
    g.fillStyle = col; g.fillText(txt, x + 10, y + 8);
  };
  tag(`เป้า ${d.goal}`, C.goal, Y(d.goal), true);
  tag(`เฉลี่ย ${avg.toFixed(1)}`, C.avg, Y(avg), !near ? true : false);
  // คำอธิบายสี
  const lg = [[C.site, "ก่อสร้าง"], [C.ox, "Oxford"]];
  let lx = cx + 30; fnt(g, 24, "Th");
  for (const [col, t] of lg) { g.fillStyle = col; rr(g, lx, cy + 26, 22, 22, 6); g.fill(); g.fillStyle = C.ink; g.fillText(t, lx + 32, cy + 45); lx += 52 + g.measureText(t).width; }
  for (const [col, t, dash] of [[C.goal, "เป้า", [12, 10]], [C.avg, "ค่าเฉลี่ย 7 วัน", [4, 8]]]) {
    g.strokeStyle = col; g.lineWidth = 3; g.setLineDash(dash); g.beginPath(); g.moveTo(lx, cy + 37); g.lineTo(lx + 34, cy + 37); g.stroke(); g.setLineDash([]);
    g.fillStyle = C.ink; g.fillText(t, lx + 44, cy + 45); lx += 70 + g.measureText(t).width;
  }

  // ระดับคำที่จำได้
  const ly = 850; g.fillStyle = C.card; rr(g, 60, ly, W - 120, 140, 26); g.fill();
  g.fillStyle = C.mute; fnt(g, 26, "Th"); g.fillText("คำที่จำได้สะสม แยกตามระดับ", 90, ly + 45);
  const lv = [["A1", d.levels.A1], ["A2", d.levels.A2], ["B1", d.levels.B1], ["B2", d.levels.B2], ["ก่อสร้าง", d.levels.SITE]];
  const lw = (W - 180) / lv.length;
  lv.forEach(([k, v], i) => {
    const x = 90 + i * lw;
    g.fillStyle = C.ink; fnt(g, 44, "PopB"); g.fillText(String(v || 0), x, ly + 105);
    const nw = g.measureText(String(v || 0)).width;
    g.fillStyle = C.mute; fnt(g, 26, k.length > 2 ? "Th" : "PopM"); g.fillText(k, x + nw + 10, ly + 105);
  });
  return g.canvas.toBuffer("image/png");
}

/** รูปตัวอย่างครอสเวิร์ด (ช่องว่าง + เลขข้อ) สำหรับการ์ด LINE — คืน {png, ratio} */
export function crosswordPng(P, title = "ครอสเวิร์ด · คำที่จำได้") {
  const W = 1040, pad = 60, head = 150;
  const cs = Math.min(84, Math.floor((W - pad * 2) / P.cols)), gap = Math.max(4, Math.round(cs * 0.08));
  const gw = P.cols * cs, gh = P.rows * cs, H = Math.max(560, head + gh + pad);
  const g = createCanvas(W, H).getContext("2d");
  g.fillStyle = "#1B1E2E"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#FFFFFF"; fnt(g, 48, "ThB"); g.fillText(title, pad, 80);
  g.fillStyle = "#AEB3C7"; fnt(g, 28, "Th"); g.fillText(`${P.entries.length} คำ · แตะเพื่อเล่น`, pad, 122);
  const ox = (W - gw) / 2, oy = head + (H - head - pad - gh) / 2 + 10;
  const cells = new Set(), nums = {};
  for (const e of P.entries) { nums[e.row + "," + e.col] = e.num; for (let i = 0; i < e.word.length; i++) cells.add(`${e.row + (e.dir === "d" ? i : 0)},${e.col + (e.dir === "a" ? i : 0)}`); }
  for (const k of cells) {
    const [r, c] = k.split(",").map(Number), x = ox + c * cs + gap / 2, y = oy + r * cs + gap / 2;
    g.fillStyle = "#FFFFFF"; rr(g, x, y, cs - gap, cs - gap, Math.round(cs * 0.14)); g.fill();
    if (nums[k]) { g.fillStyle = "#7A7F93"; fnt(g, Math.round(cs * 0.26), "PopM"); g.fillText(String(nums[k]), x + cs * 0.08, y + cs * 0.3); }
  }
  return { png: g.canvas.toBuffer("image/png"), ratio: `${W}:${H}` };
}
