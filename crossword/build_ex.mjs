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
writeFileSync(new URL("./ex.json", import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, "words");
