// Create the LINE rich menu (6 tiles → the apps) from richmenu.jpg, make it the default, remove older menus.
import { readFileSync } from "node:fs";
const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
if (!token) { console.error("ขาด Secret: LINE_CHANNEL_ACCESS_TOKEN"); process.exit(1); }
const H = { Authorization: `Bearer ${token}` };
const BASE = "https://bcomebacksaleapp-web.github.io/area-speaking-lab/";
const ext = (u) => u + (u.includes("?") ? "&" : "?") + "openExternalBrowser=1"; // Google sign-in ไม่ทำงานในเบราว์เซอร์ของ LINE
const W = 2500 / 3, R = 843;
const tiles = [
  ["Oxford 3000", ext(BASE + "oxford3000/")],
  ["ศัพท์ก่อสร้าง", ext(BASE + "site-vocab/")],
  ["ฝึกพูด AREA", ext(BASE)],
  ["แผนจำศัพท์", ext(BASE) + "#tab=vocab&book=ox"],
  ["ความก้าวหน้า", ext(BASE) + "#tab=progress"],
  ["เกี่ยวกับบอท", "https://page.line.me/720lmnow"],
];
const areas = tiles.map(([label, uri], i) => ({
  bounds: { x: Math.round((i % 3) * W), y: Math.floor(i / 3) * R, width: Math.round(W), height: R },
  action: { type: "uri", label, uri },
}));
async function call(method, url, body, headers = {}) {
  const r = await fetch(url, { method, headers: { ...H, ...headers }, body });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${url} ${r.status}: ${t}`);
  return t ? JSON.parse(t) : {};
}
const old = (await call("GET", "https://api.line.me/v2/bot/richmenu/list")).richmenus ?? [];
const { richMenuId } = await call("POST", "https://api.line.me/v2/bot/richmenu", JSON.stringify({
  size: { width: 2500, height: 1686 }, selected: true, name: "Area Lab menu", chatBarText: "เมนูแอป", areas,
}), { "Content-Type": "application/json" });
await call("POST", `https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, readFileSync(new URL("./richmenu.jpg", import.meta.url)), { "Content-Type": "image/jpeg" });
await call("POST", `https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`);
for (const m of old) await call("DELETE", `https://api.line.me/v2/bot/richmenu/${m.richMenuId}`).catch((e) => console.error(e.message));
console.log(`ตั้งเมนูใหม่แล้ว ${richMenuId} (ลบเมนูเก่า ${old.length})`);
