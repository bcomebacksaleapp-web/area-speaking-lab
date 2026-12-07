// ตรวจว่า "วันนี้" (เวลาไทย) ฝึกศัพท์แล้วหรือยัง ถ้ายัง → ส่ง LINE เตือน
// รันโดย GitHub Actions ทุกวัน ~20:00 น. ค่าลับทั้งหมดอยู่ใน GitHub Secrets ไม่อยู่ในโค้ด
import admin from "firebase-admin";

const need = ["FIREBASE_SERVICE_ACCOUNT", "VOCAB_UID", "LINE_CHANNEL_ACCESS_TOKEN", "LINE_USER_ID"];
const miss = need.filter(k => !process.env[k]);
if (miss.length) { console.error("ขาด Secrets: " + miss.join(", ")); process.exit(1); }

const { VOCAB_UID: uid, LINE_CHANNEL_ACCESS_TOKEN: token, LINE_USER_ID: to } = process.env;
const appUrl = process.env.APP_URL || "";
const mode = process.env.MODE || "auto"; // auto | test

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();

// วันที่แบบเวลาไทย (UTC+7 ไม่มี daylight saving)
const bkk = (o = 0) => new Date(Date.now() + 7 * 3600e3 + o * 864e5).toISOString().slice(0, 10);

const snap = await db.collection(`users/${uid}/vocabDays`).get();
const days = {};
snap.forEach(d => { days[d.id] = d.data(); });
const active = k => { const t = days[k]; return !!(t && ((t.w && t.w.length) || t.pl)); };

const today = bkk();
const doneToday = active(today);
let streak = 0; for (let o = -1; active(bkk(o)); o--) streak++; // นับถึงเมื่อวาน
console.log(`today=${today} practiced=${doneToday} streakBeforeToday=${streak} docs=${snap.size}`);

if (doneToday && mode !== "test") { console.log("วันนี้ฝึกแล้ว ไม่ต้องเตือน"); process.exit(0); }

const t = days[today] || {};
const lines = mode === "test"
  ? ["✅ ทดสอบระบบเตือน SITE VOCAB สำเร็จ", `วันนี้ฝึกแล้ว ${(t.w || []).length} คำ · กด ▶ ${t.pl || 0} ครั้ง`, `streak ก่อนวันนี้: ${streak} วัน`]
  : streak > 0
    ? [`🔥 ไฟ ${streak} วันกำลังจะดับ!`, "วันนี้ยังไม่ได้ฝึกศัพท์หน้างาน", "กด ▶ ฟังศัพท์แค่ 1 คำก่อนเที่ยงคืน ก็รักษา streak ได้"]
    : ["📒 วันนี้ยังไม่ได้ฝึกศัพท์หน้างาน", "เริ่ม streak ใหม่วันนี้ แค่กด ▶ 1 ครั้ง"];
if (appUrl) lines.push(appUrl);

const res = await fetch("https://api.line.me/v2/bot/message/push", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ to, messages: [{ type: "text", text: lines.join("\n") }] }),
});
const body = await res.text();
if (!res.ok) { console.error(`LINE ส่งไม่สำเร็จ ${res.status}: ${body}`); process.exit(1); }
console.log("ส่ง LINE แล้ว");
