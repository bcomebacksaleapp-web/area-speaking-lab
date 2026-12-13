// สรุปการฝึกศัพท์ "วันนี้" (เวลาไทย) ส่ง LINE ให้แฟน (และตัวเองถ้าใส่ LINE_USER_ID)
// อ่านจาก Firestore: users/{uid}/vocabDays (SITE VOCAB), users/{uid}/oxDays (Oxford 3000 Dice)
// รันโดย GitHub Actions ทุกวัน ~21:30 น. ค่าลับทั้งหมดอยู่ใน GitHub Secrets ไม่อยู่ในโค้ด
import admin from "firebase-admin";
import { bundle, host, fetchClips, pruneCloud, demoFiles, tmp } from "./audio.mjs";

const mode = process.env.MODE || "auto"; // auto | test (test = ส่งให้ตัวเองเท่านั้น ไม่ต้องมี userId แฟน)
if (mode === "ping") {
  // ทดสอบ LINE อย่างเดียว ไม่อ่าน Firebase
  const miss0 = ["LINE_CHANNEL_ACCESS_TOKEN", "LINE_USER_ID"].filter((k) => !process.env[k]);
  if (miss0.length) { console.error("ขาด Secrets: " + miss0.join(", ")); process.exit(1); }
  const r = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` },
    body: JSON.stringify({ to: process.env.LINE_USER_ID, messages: [{ type: "text", text: "✅ ทดสอบ LINE สำเร็จ\nบอทสรุปคำศัพท์พร้อมใช้งานแล้ว" }] }),
  });
  const b = await r.text();
  if (!r.ok) { console.error(`LINE ส่งไม่สำเร็จ ${r.status}: ${b}`); process.exit(1); }
  console.log("ping ส่งสำเร็จ");
  process.exit(0);
}
const demo = mode === "demo"; // ข้อความตัวอย่าง ไม่อ่าน Firebase ส่งให้ตัวเอง
const need = demo ? ["LINE_CHANNEL_ACCESS_TOKEN", "LINE_USER_ID"]
  : ["FIREBASE_SERVICE_ACCOUNT", "VOCAB_UID", "LINE_CHANNEL_ACCESS_TOKEN", mode === "test" || !process.env.LINE_PARTNER_USER_ID ? "LINE_USER_ID" : "LINE_PARTNER_USER_ID"];
// ยังไม่มี userId แฟน → ส่งสรุปตามเวลาจริงให้ตัวเองไปก่อน
const noPartner = mode === "auto" && !process.env.LINE_PARTNER_USER_ID;
const miss = need.filter((k) => !process.env[k]);
if (miss.length) { console.error("ขาด Secrets: " + miss.join(", ")); process.exit(1); }

const { VOCAB_UID: uid, LINE_CHANNEL_ACCESS_TOKEN: token } = process.env;
const to = [process.env.LINE_PARTNER_USER_ID, process.env.SEND_TO_ME === "1" ? process.env.LINE_USER_ID : ""].filter(Boolean);
const name = process.env.LEARNER_NAME || "แฟน";

// demo ใช้ Firebase เฉพาะตอนมี service account (เพื่อฝากไฟล์เสียงตัวอย่าง) — ไม่อ่านข้อมูลการฝึกจริง
const hasFb = !!process.env.FIREBASE_SERVICE_ACCOUNT;
const fdb = hasFb ? (admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) }), admin.firestore()) : null;
const db = demo ? null : fdb;
const hostSite = process.env.HOSTING_SITE || (hasFb ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT).project_id : "");

// วันที่แบบเวลาไทย (UTC+7)
const bkk = (o = 0) => new Date(Date.now() + 7 * 3600e3 + o * 864e5).toISOString().slice(0, 10);
const today = bkk();

async function readApp(col) {
  const snap = await db.collection(`users/${uid}/${col}`).get();
  const days = {};
  snap.forEach((d) => { days[d.id] = d.data(); });
  return days;
}
function demoData() {
  const d = (o) => bkk(-o);
  return [
    { [d(0)]: { we: ["scaffolding", "formwork", "rebar", "slab", "handover"], ke: ["formwork"] }, [d(1)]: { we: ["beam", "column"] }, [d(2)]: { we: ["footing"] } },
    { [d(0)]: { we: ["achieve", "benefit", "deliver", "estimate", "improve", "measure", "require", "schedule"], ke: ["deliver", "measure"], dice: 8, q: 5, qc: 4 }, [d(1)]: { we: ["able"] }, [d(2)]: { we: ["about"] } },
  ];
}
const [site, ox] = demo ? demoData() : await Promise.all([readApp("vocabDays"), readApp("oxDays")]);

const words = (t) => (t?.we?.length ? t.we : []);
const count = (t) => (t?.we?.length ?? t?.w?.length ?? 0);
const practiced = (k) => count(site[k]) > 0 || count(ox[k]) > 0 || site[k]?.pl > 0 || ox[k]?.pl > 0;
let streak = 0; for (let o = 0; practiced(bkk(-o)); o++) streak++;

const s = site[today] || {}, x = ox[today] || {};
const total = count(s) + count(x);
const known = [...(s.ke || []), ...(x.ke || [])];
const list = (arr, n = 30) => arr.slice(0, n).join(", ") + (arr.length > n ? ` … (+${arr.length - n})` : "");
const dateTh = new Date(Date.now() + 7 * 3600e3).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// ---- คลิปเสียงฝึกพูด AREA ----
let voice = null;
if (fdb && uid) {
  try {
    const dir = tmp();
    const got = demo ? { files: demoFiles(), sessions: 2 } : await fetchClips({ db: fdb, uid, today, dir });
    const b = got.files.length ? bundle(got.files, dir) : null;
    if (b) {
      const url = await host({ admin, db: fdb, uid, file: b.file, today, site: hostSite });
      voice = { url, durationMs: Math.round(b.sec * 1000), clips: b.clips, sessions: got.sessions, sec: b.sec };
      console.log(`เสียง: ${b.clips} คลิป ${b.sec.toFixed(1)} วิ → ${url.replace(/[0-9a-f]{24}/, "…")}`);
    }
    if (!demo) { const n = await pruneCloud({ db: fdb, uid }); if (n) console.log(`ลบคลิปเก่าบน cloud ${n} คลิป`); }
  } catch (e) { console.error("ส่วนเสียงทำไม่สำเร็จ (ยังส่งข้อความปกติ): " + (e.message || e)); }
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

const lines = [`📚 สรุปฝึกศัพท์ของ${name} · ${dateTh}`];
if (total === 0 && !voice) {
  lines.push("วันนี้ยังไม่ได้ฝึกเลย 😅", "ช่วยทักไปเตือนหน่อยนะ 💛");
} else {
  lines.push(total ? `รวม ${total} คำ${streak > 1 ? ` · 🔥 ติดต่อกัน ${streak} วัน` : ""}` : "วันนี้ไม่ได้ฝึกศัพท์ แต่ฝึกพูด 👇");
  if (count(s)) lines.push("", `🏗️ ศัพท์ก่อสร้าง ${count(s)} คำ`, words(s).length ? list(words(s)) : "(ยังไม่มีรายชื่อคำ — อัปเดตแอปเป็นเวอร์ชันล่าสุด)");
  if (count(x)) lines.push("", `📘 Oxford 3000 ${count(x)} คำ${x.dice ? ` · ทอย 🎲 ${x.dice} ครั้ง` : ""}`, words(x).length ? list(words(x)) : "(ยังไม่มีรายชื่อคำ — อัปเดตแอปเป็นเวอร์ชันล่าสุด)");
  if (known.length) lines.push("", `✓ จำได้ใหม่ ${known.length} คำ: ${list(known, 20)}`);
  const qz = (s.q || 0) + (x.q || 0), qc = (s.qc || 0) + (x.qc || 0);
  if (qz) lines.push(`📝 ทำข้อสอบ ${qz} ข้อ ถูก ${qc}`);
}
if (voice) lines.push("", `🎙️ ฝึกพูด AREA ${voice.sessions} รอบ · คลิปรวม ${mmss(voice.sec)} นาที`, "กดฟังเสียงในข้อความถัดไป 👇");
const text = lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n").slice(0, 4900);
console.log(text);

const targets = mode === "test" || demo || noPartner ? [process.env.LINE_USER_ID] : to;
const url = targets.length > 1 ? "https://api.line.me/v2/bot/message/multicast" : "https://api.line.me/v2/bot/message/push";
const res = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ to: targets.length > 1 ? targets : targets[0], messages: [
    { type: "text", text: demo ? "🎬 ตัวอย่าง (ข้อมูลสมมติ)\n" + text : mode === "test" ? "🧪 ทดสอบ (ส่งถึงคุณคนเดียว)\n" + text : text },
    ...(voice ? [{ type: "audio", originalContentUrl: voice.url, duration: voice.durationMs }] : []),
  ] }),
});
const body = await res.text();
if (!res.ok) { console.error(`LINE ส่งไม่สำเร็จ ${res.status}: ${body}`); process.exit(1); }
console.log(`ส่ง LINE แล้ว → ${targets.length} คน`);
