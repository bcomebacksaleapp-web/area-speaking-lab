// สร้าง crossword/ex.json: { WORD: [[ประโยคอังกฤษ, คำแปลไทย], ...] } จากข้อมูลแอป Oxford 3000 (รันใหม่เมื่อข้อมูลคำเปลี่ยน)
import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync(new URL("../oxford3000/index.html", import.meta.url), "utf8");
const a = html.indexOf("const RAW="), b = html.indexOf("};", a);
const RAW = new Function(`return ${html.slice(a + 10, b + 1)}`)();
const out = {};
for (const c in RAW) for (const l of RAW[c].trim().split("\n")) {
  const p = l.split("|"); const w = p[0].trim().toUpperCase();
  if (!/^[A-Z]{3,10}$/.test(w)) continue;
  out[w] = p.slice(5, 8).map((x) => x.split("~").map((s) => s.trim())).filter(([e]) => e);
}
// ศัพท์ก่อสร้าง (SITE VOCAB): คำเดี่ยวภาษาอังกฤษ 3–10 ตัว → site.json (คำแปล + หมวด) และประโยคเข้า ex.json
const sh = readFileSync(new URL("../site-vocab/index.html", import.meta.url), "utf8");
const sa = sh.indexOf("const RAW="), sb = sh.indexOf("};", sa);
const SRAW = new Function(`return ${sh.slice(sa + 10, sb + 1)}`)();
const site = {};
for (const c in SRAW) for (const l of SRAW[c].trim().split("\n")) {
  const p = l.split("|"); const w = p[0].trim().toUpperCase();
  if (!/^[A-Z]{3,10}$/.test(w)) continue;
  site[w] = { th: p[1].trim(), cat: c.replace(/^.*?·\s*/, "").trim(), L: +p[4] || 1 };
  out[w] ??= p.slice(5, 8).map((x) => x.split("~").map((s) => s.trim())).filter(([e]) => e);
}
writeFileSync(new URL("./ex.json", import.meta.url), JSON.stringify(out));
writeFileSync(new URL("./site.json", import.meta.url), JSON.stringify(site));
console.log(Object.keys(out).length, "sentence words ·", Object.keys(site).length, "site words");
