import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
// สรุปการฝึกศัพท์ "วันนี้" (เวลาไทย) ส่ง LINE ให้แฟน (และตัวเองถ้าใส่ LINE_USER_ID)
// อ่านจาก Firestore: users/{uid}/vocabDays (SITE VOCAB), users/{uid}/oxDays (Oxford 3000 Dice)
// รันโดย GitHub Actions ทุกวัน ~21:30 น. ค่าลับทั้งหมดอยู่ใน GitHub Secrets ไม่อยู่ในโค้ด
import admin from "firebase-admin";
import { progressPng, crosswordPng } from "./chart.mjs";
import { build as buildXw, rng as xwRng, usable as xwUsable } from "../crossword/xw.js";
import { bundle, host, hostMany, fetchClips, fetchWordRecs, pruneCloud, demoFiles, tmp } from "./audio.mjs";


// ---- บันทึกประวัติการส่งทุกครั้ง: users/{uid}/lineLog (ทุกโหมด รวม ping/test/demo) ----
async function logSend(kind, to, text, extra = {}) {
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT || !process.env.VOCAB_UID) return;
    if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
    const who = (Array.isArray(to) ? to : [to]).map((id) => (id === process.env.LINE_PARTNER_USER_ID ? "partner" : id === process.env.LINE_USER_ID ? "me" : "other"));
    await admin.firestore().collection(`users/${process.env.VOCAB_UID}/lineLog`).add({
      at: new Date().toISOString(), date: new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10),
      mode: kind, to: who, event: process.env.GITHUB_EVENT_NAME || "", preview: String(text || "").slice(0, 300), ...extra,
    });
    console.log(`บันทึกประวัติแล้ว (${kind} → ${who.join(", ")})`);
  } catch (e) { console.error("บันทึกประวัติไม่สำเร็จ: " + (e.message || e)); }
}

// ---- โควตา LINE (แพ็กเกจฟรีไทย 300 ข้อความ/เดือน, นับ = จำนวนครั้งส่ง × จำนวนผู้รับ; หลาย bubble ในครั้งเดียวนับ 1) ----
// สำรองโควตาไว้ให้ "สรุปทุกคืน" ถึงสิ้นเดือนก่อน แล้วค่อยปล่อยให้ข้อความรอง (เตือน/ทดสอบ) ใช้ส่วนที่เหลือ
async function lineQuota() {
  try {
    const h = { Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` };
    const [q, c] = await Promise.all(["quota", "quota/consumption"].map((u) => fetch(`https://api.line.me/v2/bot/message/${u}`, { headers: h }).then((r) => r.json())));
    const limit = q.type === "limited" ? q.value : Infinity, used = c.totalUsage || 0;
    const now = new Date(Date.now() + 7 * 3600e3), dim = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const nightsLeft = dim - now.getUTCDate() + 1; // รวมคืนนี้
    const rec = [process.env.LINE_USER_ID, process.env.LINE_PARTNER_USER_ID].filter(Boolean).length;
    const q0 = { limit, used, left: limit - used, nightsLeft, reserve: nightsLeft * rec };
    console.log(`โควตา LINE: ใช้ ${used}/${limit} เหลือ ${q0.left} · สำรองสรุปถึงสิ้นเดือน ${q0.reserve} (${nightsLeft} คืน × ${rec} คน)`);
    return q0;
  } catch (e) { console.error("เช็กโควตาไม่ได้ (ส่งตามปกติ): " + (e.message || e)); return null; }
}
/** ตัดผู้รับให้พอโควตา: priority "summary" ใช้สำรองได้, "extra" (เตือน/ทดสอบ/ping) ใช้ได้เฉพาะส่วนเกินสำรอง; คนแรกใน list สำคัญกว่า */
async function fitQuota(to, priority) {
  const q = await lineQuota();
  if (!q || q.limit === Infinity) return to;
  // คืนนี้ของสรุปถูกนับในสำรองแล้ว → สรุปใช้ได้ทั้งหมดที่เหลือ
  const room = priority === "summary" ? q.left : q.left - q.reserve;
  const out = to.slice(0, Math.max(0, room));
  if (out.length < to.length) console.log(`⚠️ โควตาไม่พอ: ส่ง ${out.length}/${to.length} คน (${priority})`);
  return out;
}
const mode = process.env.MODE || "auto";
if (mode === "quota") { await lineQuota(); process.exit(0); } // ดูโควตาเฉย ๆ ไม่ส่งข้อความ // auto | test (test = ส่งให้ตัวเองเท่านั้น ไม่ต้องมี userId แฟน)
if (mode === "ping" || mode === "ping-partner" || mode === "ping-all") {
  // ทดสอบ LINE อย่างเดียว ไม่อ่าน Firebase
  const miss0 = ["LINE_CHANNEL_ACCESS_TOKEN", "LINE_USER_ID"].filter((k) => !process.env[k]);
  if (miss0.length) { console.error("ขาด Secrets: " + miss0.join(", ")); process.exit(1); }
  const pingTo = mode === "ping-all" ? [process.env.LINE_USER_ID, process.env.LINE_PARTNER_USER_ID].filter(Boolean)
    : [mode === "ping-partner" && process.env.LINE_PARTNER_USER_ID ? process.env.LINE_PARTNER_USER_ID : process.env.LINE_USER_ID];
  if (!/หมดอายุ|token/i.test(process.env.PING_TEXT || "")) { const ok = await fitQuota(pingTo, "extra"); pingTo.length = 0; pingTo.push(...ok); }
  if (!pingTo.length) { console.log("ข้าม ping — เก็บโควตาไว้ให้สรุปทุกคืน"); process.exit(0); }
  const r = await fetch(`https://api.line.me/v2/bot/message/${pingTo.length > 1 ? "multicast" : "push"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` },
    body: JSON.stringify({ to: pingTo.length > 1 ? pingTo : pingTo[0], messages: [{ type: "text", text: process.env.PING_TEXT || "✅ ทดสอบ LINE สำเร็จ\nบอทสรุปคำศัพท์พร้อมใช้งานแล้ว" }] }),
  });
  const b = await r.text();
  if (!r.ok) { console.error(`LINE ส่งไม่สำเร็จ ${r.status}: ${b}`); process.exit(1); }
  console.log("ping ส่งสำเร็จ");
  await logSend(mode, pingTo, process.env.PING_TEXT || "✅ ทดสอบ LINE สำเร็จ");
  process.exit(0);
}
const demo = mode === "demo"; // ข้อความตัวอย่าง ไม่อ่าน Firebase ส่งให้ตัวเอง
const need = demo ? ["LINE_CHANNEL_ACCESS_TOKEN", "LINE_USER_ID"]
  : ["FIREBASE_SERVICE_ACCOUNT", "VOCAB_UID", "LINE_CHANNEL_ACCESS_TOKEN", mode === "test" || mode === "remind" || !process.env.LINE_PARTNER_USER_ID ? "LINE_USER_ID" : "LINE_PARTNER_USER_ID"];
// ยังไม่มี userId แฟน → ส่งสรุปตามเวลาจริงให้ตัวเองไปก่อน
const noPartner = mode === "auto" && !process.env.LINE_PARTNER_USER_ID;
const miss = need.filter((k) => !process.env[k]);
if (miss.length) { console.error("ขาด Secrets: " + miss.join(", ")); process.exit(1); }

const { VOCAB_UID: uid, LINE_CHANNEL_ACCESS_TOKEN: token } = process.env;
const to = [process.env.LINE_PARTNER_USER_ID, process.env.SEND_TO_ME === "1" ? process.env.LINE_USER_ID : ""].filter(Boolean);
const name = process.env.LEARNER_NAME || "PP";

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

// ---- กันส่งซ้ำ: รอบ schedule หลายรอบต่อวัน → ส่งเฉพาะรอบแรก ----
const sentRef = db && uid ? db.doc(`users/${uid}/meta/lineSummary`) : null;
// GitHub cron เลื่อนได้หลายชั่วโมง → รอบอัตโนมัติส่งสรุปเฉพาะช่วง 21:00–23:59 เวลาไทย, เตือนเฉพาะ 18:00–21:29
const thH = new Date(Date.now() + 7 * 3600e3), hm = thH.getUTCHours() * 60 + thH.getUTCMinutes();
if (process.env.ONCE_PER_DAY && mode === "auto" && hm < 21 * 60) { console.log(`ตอนนี้ ${Math.floor(hm / 60)}:${String(hm % 60).padStart(2, "0")} ยังไม่ถึงช่วงส่งสรุป — ข้าม`); process.exit(0); }
if (mode === "auto" && sentRef && process.env.ONCE_PER_DAY) {
  const d0 = (await sentRef.get()).data() || {};
  const sentHour = d0.at ? new Date(new Date(d0.at).getTime() + 7 * 3600e3).getUTCHours() : 23;
  if (d0.lastSent === today && sentHour >= 21) { console.log(`วันนี้ (${today}) ส่งไปแล้ว — ข้าม`); process.exit(0); }
}

// ---- เตือนตอนเย็น (mode=remind): ส่งหา PP คนเดียว เฉพาะวันที่ยังไม่ได้ฝึก ----
if (mode === "remind") {
  if (process.env.ONCE_PER_DAY && (hm < 18 * 60 || hm >= 21 * 60 + 30)) { console.log("นอกช่วงเตือน — ข้าม"); process.exit(0); }
  if (practiced(today) || total > 0) { console.log("วันนี้ฝึกแล้ว — ไม่ต้องเตือน"); process.exit(0); }
  if (sentRef) { const d = (await sentRef.get()).data(); if (process.env.ONCE_PER_DAY && d?.lastRemind === today) { console.log("เตือนไปแล้ววันนี้"); process.exit(0); } }
  let prev = 0; for (let o = 1; practiced(bkk(-o)); o++) prev++;
  let sd = [...today].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11);
  const pk = (a) => { sd = (sd * 1664525 + 1013904223) >>> 0; return a[(sd >>> 8) % a.length]; };
  // โค้ชส่วนตัว: สไตล์เทรนเนอร์ฟิตเนส — ศัพท์ = กล้ามเนื้อ, วันละคำ = rep, แผน = โปรแกรมเทรน
  let knownN = 0;
  try { const sv = (await db.doc(`users/${uid}/shared/vocab`).get()).data()?.known || {}; knownN = Object.values(sv).filter((v) => v && (v.v === true || v.v === 1)).length; } catch { /* ไม่มีข้อมูลก็ข้าม */ }
  const goalN = Number(process.env.DAILY_GOAL || 10);
  const left = Math.max(0, 2977 - knownN), days = Math.ceil(left / goalN);
  const HEAD = [
    "💪 PP! ถึงเวลาเข้ายิมคำศัพท์แล้ว", "🏋️ โค้ชเรียกแล้ว PP — วันนี้ยังไม่ได้เทรนเลยนะ", "⏱️ PP วอร์มอัพสมองกันหน่อย",
    "🔥 PP ยังเหลือเซ็ตของวันนี้ค้างอยู่", "📋 เช็คโปรแกรมวันนี้: ยังไม่ได้เริ่มเลย PP", "🥊 PP พร้อมยัง? เซ็ตแรกรออยู่",
    "🏃 ยังไม่สายนะ PP — ลุยเซ็ตเดียวก็นับ", "🧠 กล้ามสมองยังไม่ได้ออกแรงวันนี้ PP",
  ];
  const STREAK = prev > 1 ? [
    `🔥 ทำมา ${prev} วันติด อย่าให้ขาดตอนวันนี้ ความต่อเนื่องคือสิ่งที่ทำให้กล้ามขึ้น`,
    `🔥 streak ${prev} วันกำลังสวย — ข้ามวันนี้เท่ากับเริ่มนับใหม่นะ`,
    `🔥 ${prev} วันติดแล้ว! โค้ชไม่ยอมให้หลุดง่ายๆ หรอก`,
  ] : [
    "วันแรกยากสุดเสมอ ผ่านวันนี้ไปได้ พรุ่งนี้จะง่ายขึ้น",
    "ไม่ต้องหนัก ขอแค่มาตามนัด ร่างกาย (และสมอง) จะจำเอง",
    "เริ่มใหม่ได้ทุกวัน วันนี้แหละวันที่ 1 ของ streak ใหม่",
  ];
  const SET = [
    `🎯 เซ็ตวันนี้: ${goalN} คำ (≈10 นาที) — ทอยลูกเต๋า ${goalN} ครั้ง จบ`,
    `🎯 โปรแกรมวันนี้: วอร์มอัพ 3 คำ → เซ็ตหลัก ${Math.max(goalN - 3, 2)} คำ → คูลดาวน์ ฟังเสียงทวน`,
    `🎯 แค่ ${Math.ceil(goalN / 2)} คำก็ยังดี — ทำครึ่งเซ็ตดีกว่าข้ามวัน`,
    `🎯 เป้าวันนี้ ${goalN} คำ · กด ✓ จำคำนี้ได้แล้ว ทุกคำที่มั่นใจ`,
  ];
  const PLAN = knownN ? [
    `📈 ตามแผน: จำได้แล้ว ${knownN.toLocaleString()} / 2,977 คำ · ถ้าวันละ ${goalN} คำ อีก ~${days} วันครบ Oxford 3000`,
    `📈 ความคืบหน้า ${Math.round((knownN / 2977) * 100)}% ของโปรแกรม — อย่าให้กราฟหยุดวันนี้`,
  ] : [`📈 ตามแผน วันละ ${goalN} คำ ≈ ${Math.ceil(2977 / goalN)} วันครบ Oxford 3000 — เริ่มนับวันแรกได้เลย`];
  const CLOSE = [
    "No pain, no gain — แต่วันนี้แค่ 10 นาทีเอง 😄", "โค้ชรออยู่ อย่าเทนะ 💪", "ทำเสร็จแล้วพักได้เต็มที่ ✌️",
    "กล้ามไม่ขึ้นในวันเดียว แต่หายได้ในไม่กี่วัน — ไปลุย!", "Consistency > Intensity 🔁", "Let's go PP! 🚀",
  ];
  const coach = [pk(HEAD), pk(STREAK), "", pk(SET), pk(PLAN), "", pk(CLOSE), "", "👉 กด “เมนูแอป” ด้านล่างเพื่อเริ่มเทรน", `📨 สรุปจะส่งหา ${process.env.PARTNER_NAME || "แฟน"} ราว 21:30 น.`];
  // สไตล์เดิม (เตือนเบาๆ) — เก็บไว้สลับ
  const soft = [
    pk(["⏰ ยังไม่ได้ฝึกวันนี้นะ PP", "🐷 PP~ วันนี้ยังไม่ได้ฝึกเลย", "📚 เตือนเบาๆ: วันนี้ยังไม่มีการฝึก", "⏰ อีกนิดเดียวก็หมดวันแล้ว"]),
    prev > 1 ? `🔥 streak ${prev} วันจะหลุดถ้าไม่ฝึกวันนี้` : pk(["ทอยลูกเต๋าสัก 5 คำก็พอ 🎲", "ฝึก 5 นาทีก่อนนอนก็ได้ 👍", "เริ่มจากคำเดียวก่อนก็ได้ 🙂"]),
    "", "👉 กด “เมนูแอป” ด้านล่างเพื่อเปิดแอปฝึก", `📨 สรุปจะส่งหา ${process.env.PARTNER_NAME || "แฟน"} ราว 21:30 น.`,
  ];
  // REMIND_STYLE: coach | soft | mix (ค่าเริ่มต้น mix = สลับวันเว้นวัน)
  const style = (process.env.REMIND_STYLE || "mix").toLowerCase();
  const dayNo = Math.floor(Date.parse(today + "T00:00:00Z") / 864e5);
  const useCoach = style === "coach" || (style !== "soft" && dayNo % 2 === 0);
  const txt = (useCoach ? coach : soft).join("\n");
  console.log(`สไตล์เตือน: ${useCoach ? "coach" : "soft"} (${style})`);
  const rTo = await fitQuota([process.env.LINE_USER_ID, process.env.LINE_PARTNER_USER_ID].filter(Boolean), "extra");
  if (!rTo.length) { console.log("ข้ามการเตือน — เก็บโควตาไว้ให้สรุปทุกคืน"); process.exit(0); }
  const r = await fetch(`https://api.line.me/v2/bot/message/${rTo.length > 1 ? "multicast" : "push"}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ to: rTo.length > 1 ? rTo : rTo[0], messages: [{ type: "text", text: txt }] }) });
  if (!r.ok) { console.error(`LINE ส่งไม่สำเร็จ ${r.status}: ${await r.text()}`); process.exit(1); }
  if (sentRef && process.env.ONCE_PER_DAY) await sentRef.set({ lastRemind: today }, { merge: true }); // เทสเองไม่นับ
  console.log("ส่งเตือนแล้ว:\n" + txt);
  await logSend("remind", rTo, txt, { style: useCoach ? "coach" : "soft" });
  process.exit(0);
}


// ---- รายการคำของแต่ละแอป (index เดียวกับที่ใช้เก็บเสียงอัดรายคำ vocabRec/oxRec) ----
function appWords(path) {
  try {
    const html = readFileSync(new URL(path, import.meta.url), "utf8");
    const lit = (name) => { const a = html.indexOf(`const ${name}=`); if (a < 0) return null; const b = html.indexOf("};", a); return new Function(`return ${html.slice(a + name.length + 7, b + 1)}`)(); };
    const RAW = lit("RAW"), AW = lit("AREA_WORDS") || { c: [], r: [] }, W = [];
    for (const c in RAW) for (const l of RAW[c].trim().split("\n")) { const q = l.split("|"); W.push({ e: q[0], t: q[1], s: q.slice(5, 8).map((x) => x.split("~")[0]) }); }
    for (const [, e, t, , ex] of AW.r) W.push({ e, t, s: [ex] });
    return W;
  } catch (e) { console.error(`อ่านรายการคำ ${path} ไม่ได้: ${e.message}`); return []; }
}
const STAGE_TH = { answer: "คำตอบ", reason: "เหตุผล", example: "ตัวอย่าง", action: "สิ่งที่จะทำ", situation: "สถานการณ์", complication: "ปัญหา", question: "คำถาม", finalAnswer: "สรุปคำตอบ", solution: "ทางแก้" };
// ---- คลิปเสียงฝึกพูด AREA ----
let voice = null;
if (fdb && uid) {
  try {
    const dir = tmp();
    let got = demo ? { files: demoFiles(), sessions: 2 } : await fetchClips({ db: fdb, uid, today, dir });
    let clipDay = today, areaN = got.files.length, wordN = 0;
    if (!demo) {
      // เสียงอัดรายคำจาก SITE VOCAB / Oxford 3000 (ปุ่ม 🎤 อัดใหม่ ในบทเรียน)
      let recs = [];
      try { recs = await fetchWordRecs({ db: fdb, uid, dir }); } catch (e) { console.error("อ่านเสียงรายคำไม่สำเร็จ: " + (e.message || e)); }
      let wr = recs.filter((r) => r.day === today);
      if (!got.files.length && !wr.length) { // วันนี้ไม่มีเสียงเลย → ใช้วันล่าสุดในรอบ 7 วัน
        const recent = await fdb.collection(`users/${uid}/clips`).where("date", ">=", bkk(-7)).get();
        const days = [...new Set([...recent.docs.map((d) => d.data().date), ...recs.map((r) => r.day)])].sort();
        if (days.length) {
          clipDay = days[days.length - 1];
          got = await fetchClips({ db: fdb, uid, today: clipDay, dir });
          wr = recs.filter((r) => r.day === clipDay);
        }
      }
      areaN = got.files.length; wordN = wr.length;
      const WL = { site: appWords("../site-vocab/index.html"), ox: appWords("../oxford3000/index.html") };
      got = { ...got, files: [...got.files, ...wr.map((r) => ({ file: r.file, word: WL[r.app][r.idx], app: r.app }))] };
      console.log(`เสียง ${clipDay}: AREA ${areaN} คลิป · อัดรายคำ ${wordN} คำ`);
    }
    const items = got.files.map((it) => {
      if (typeof it === "string") return it;
      if (it.area) return { file: it.file, label: `🗣️ AREA · ${STAGE_TH[it.area.stage] || it.area.stage}${it.area.question ? `\n   โจทย์: ${it.area.question.slice(0, 90)}` : ""}` };
      const w = it.word;
      if (!w) return { file: it.file, label: "🔤 (คำศัพท์)" };
      return { file: it.file, label: `${it.app === "site" ? "🏗️" : "📘"} ${w.e} – ${String(w.t).replace(/\s*\(.*?\)\s*/g, " ").trim()}${w.s?.length ? "\n" + w.s.filter(Boolean).map((x) => `   • ${x}`).join("\n") : ""}` };
    });
    const b = items.length ? bundle(items, dir) : null;
    if (b) {
      const url = await host({ admin, db: fdb, uid, file: b.file, today, site: hostSite });
      voice = { url, durationMs: Math.round(b.sec * 1000), clips: b.clips, sessions: got.sessions, sec: b.sec, day: clipDay, areaN, wordN, parts: b.parts };
      if (!demo) await fdb.doc(`users/${uid}/meta/lastVoice`).set({ url, durationMs: voice.durationMs, day: clipDay, clips: b.clips, labels: (b.parts || []).map((x) => x.label.split("\n")[0]), updatedAt: new Date().toISOString() }); // ให้บอทส่งคลิปล่าสุด
      console.log(`เสียง: ${b.clips} คลิป ${b.sec.toFixed(1)} วิ → ${url.replace(/[0-9a-f]{24}/, "…")}`);
    }
    if (!demo) { const n = await pruneCloud({ db: fdb, uid }); if (n) console.log(`ลบคลิปเก่าบน cloud ${n} คลิป`); }
  } catch (e) { console.error("ส่วนเสียงทำไม่สำเร็จ (ยังส่งข้อความปกติ): " + (e.message || e)); }
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// ---- คำแปลไทย (SITE VOCAB จาก site-vocab/index.html, Oxford จาก public/oxford3000.json) ----
import { readFileSync as rf } from "node:fs";
const TH = {}, LV = {};
try {
  const html = rf(new URL("../site-vocab/index.html", import.meta.url), "utf8");
  const raw = html.slice(html.indexOf("const RAW={"), html.indexOf("};", html.indexOf("const RAW={")));
  for (const m of raw.matchAll(/^\s*(?:"[^"\n]*":\s*)?`?([^|`"\n]+)\|([^|\n]+)\|/gm)) TH[m[1].trim().toLowerCase()] = m[2].trim();
} catch { /* ไม่มีคำแปลก็ส่งได้ */ }
try {
  for (const r of JSON.parse(rf(new URL("../public/oxford3000.json", import.meta.url), "utf8"))) {
    const k = String(r[0]).toLowerCase();
    TH[k] ??= r[1]; LV[k] = r[4];
  }
} catch { /* ignore */ }
const th = (w) => { const t = TH[String(w).toLowerCase()]; return t ? t.replace(/\s*\(.*?\)\s*/g, " ").trim().slice(0, 28) : ""; };
const knownSet = new Set(known.map((k) => String(k).toLowerCase()));
const bullet = (w) => `• ${w}${th(w) ? ` – ${th(w)}` : ""}${knownSet.has(String(w).toLowerCase()) ? " ✓" : ""}`;
const block = (arr, n = 5) => {
  const out = arr.slice(0, n).map(bullet);
  const rest = arr.slice(n);
  if (rest.length) out.push(`และอีก ${rest.length} คำ: ${rest.slice(0, 12).join(", ")}${rest.length > 12 ? " …" : ""}`);
  return out;
};
const partner = process.env.PARTNER_NAME || "";
const goal = Number(process.env.DAILY_GOAL || 10);
const dayTh = new Date(Date.now() + 7 * 3600e3).toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// ---- หลาย pattern ให้ข้อความไม่ซ้ำ/ไม่แข็ง — สุ่มแบบคงที่ต่อวัน (รันซ้ำวันเดียวกันได้ข้อความเดิม) ----
let seed = [...(process.env.SEED_DAY || today)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const fill = (t) => t.replaceAll("{n}", name).replaceAll("{p}", partner || "เธอ");

const HEAD = [
  "📊 รายงานฝึกอังกฤษ · {n}", "📚 สรุปการฝึกวันนี้ของ {n}", "🌙 อัปเดตก่อนนอนจาก {n}",
  "📝 บันทึกการฝึกประจำวัน · {n}", "✨ วันนี้ {n} ฝึกอะไรไปบ้าง", "📖 ภาษาอังกฤษวันนี้ของ {n}",
];
const GREET = ["🐷 ถึง {p}", "🐷 ส่งถึง {p}", "💌 สำหรับ {p}", "🐷 {p} ดูหน่อย", "🌷 ถึง {p}"];
const MOOD = {
  great: ["วันนี้ขยันเกินเป้าไปเยอะเลย 🚀", "ทำได้เกินเป้าแบบสบายๆ 💪", "วันนี้ไฟแรงมาก 🔥", "เกินเป้าอีกแล้ว เก่งจริง 👏"],
  goal: ["ถึงเป้าวันนี้แล้ว 👍", "ครบตามเป้าพอดี 🙌", "วันนี้ทำครบตามแผน 🎯", "เก็บครบตามเป้าเรียบร้อย 😊"],
  low: ["วันนี้ได้นิดหน่อย แต่ไม่หยุดฝึกก็ถือว่าดี 🌱", "น้อยไปหน่อย พรุ่งนี้ค่อยเก็บเพิ่ม 🙂", "ฝึกบ้างดีกว่าไม่ฝึก ค่อยเป็นค่อยไป 🐢", "วันยุ่งๆ ก็ยังแวะมาฝึก 👌"],
  voice: ["วันนี้เน้นฝึกพูดอย่างเดียว 🎙️", "วันนี้ไม่ได้ท่องศัพท์ แต่ฝึกพูด 🗣️"],
};
const CHEER = [
  "ช่วยส่งกำลังใจให้หน่อยนะ 🐷", "ชมสักคำ พรุ่งนี้จะได้ฝึกต่อ 😊", "ถ้าว่าง ลองถามศัพท์สักคำดูสิ 😉",
  "ลองให้พูดคำว่า “{w}” ให้ฟังดูนะ 😄", "คำที่น่าลองถามวันนี้: “{w}” 🤔", "",
];
const NONE = [
  "⏸️ วันนี้ยังไม่ได้ฝึกเลย", "😴 วันนี้พักการฝึกไปหนึ่งวัน", "📭 วันนี้ยังไม่มีบันทึกการฝึก", "⏸️ วันนี้ยังว่างอยู่ ยังไม่ได้เปิดแอปฝึก",
];
const NONE_CTA = [
  "💬 ทักไปเตือนเบาๆ ได้เลยนะ", "💬 ส่งสติกเกอร์ไปกระตุ้นหน่อยก็ดี 😆", "💬 พรุ่งนี้ช่วยเตือนอีกแรงนะ", "💬 ลองถามว่า “วันนี้ฝึกยัง?” ดูสิ",
];
const STREAK_MS = { 3: "🎉 ครบ 3 วันติดแล้ว!", 7: "🏅 ครบ 1 สัปดาห์ติดต่อกัน!", 14: "🏆 2 สัปดาห์ไม่หยุด!", 30: "👑 ครบ 30 วันติดต่อกัน!", 60: "💎 60 วันติด!", 100: "🌟 100 วันติด สุดยอด!" };

// ---- คำที่จำได้สะสม แยกระดับ (users/{uid}/shared/vocab — ใช้ร่วมกันทุกแอป) ----
const LV_TOTAL = {};
for (const k in LV) LV_TOTAL[LV[k]] = (LV_TOTAL[LV[k]] || 0) + 1;
let knownAll = [];
try {
  if (demo) knownAll = ["formwork", "rebar", "about", "above", "accept", "deliver", "measure", "achieve", "benefit", "estimate"];
  else if (fdb && uid) { const kv = (await fdb.doc(`users/${uid}/shared/vocab`).get()).data()?.known || {}; knownAll = Object.entries(kv).filter(([, v]) => v && (v.v === true || v.v === 1)).map(([k]) => k); }
} catch (e) { console.error("อ่านคำที่จำได้ไม่สำเร็จ: " + (e.message || e)); }
const lvOfWord = (w) => LV[String(w).toLowerCase()] || "SITE";
const byLv = {}; for (const w of knownAll) { const l = lvOfWord(w); byLv[l] = (byLv[l] || 0) + 1; }
const newByLv = {}; for (const w of known) { const l = lvOfWord(w); newByLv[l] = (newByLv[l] || 0) + 1; }
function knownBlock() {
  if (!knownAll.length && !known.length) return [];
  const out = ["", `🧠 คำที่จำได้สะสม ${knownAll.length.toLocaleString()} คำ (แยกตามระดับ)`];
  for (const l of ["A1", "A2", "B1", "B2"]) {
    const n = byLv[l] || 0, add = newByLv[l] ? ` (วันนี้ +${newByLv[l]})` : "";
    if (n || add) out.push(`• ${l}: ${n} คำ${add}`);
  }
  if (byLv.SITE || newByLv.SITE) out.push(`• ศัพท์ก่อสร้าง: ${byLv.SITE || 0} คำ${newByLv.SITE ? ` (วันนี้ +${newByLv.SITE})` : ""}`);
  if (known.length) out.push(`✓ จำได้ใหม่วันนี้: ${known.slice(0, 12).join(", ")}${known.length > 12 ? " …" : ""}`);
  return out;
}
const voiceLine = () => voice
  ? ["", (voice.areaN || voice.wordN ? `🔊 เสียงฝึก: ${[voice.areaN ? `AREA ${voice.areaN} คลิป` : "", voice.wordN ? `ออกเสียงคำศัพท์ ${voice.wordN} คำ` : ""].filter(Boolean).join(" · ")}\n` : "") + (voice.day === today ? pick(["🎙️ ฟังเสียงฝึกพูดวันนี้ในข้อความถัดไป 👇", "🎧 กดฟังเสียงพูดวันนี้ด้านล่างได้เลย 👇", "🗣️ เสียงฝึกพูดวันนี้อยู่ข้อความถัดไป 👇"])
      : `🎙️ วันนี้ยังไม่ได้ฝึกพูด — ฟังคลิปล่าสุด (${new Date(voice.day + "T00:00:00Z").toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "UTC" })}) ในข้อความถัดไป 👇`)]
  : ["", "🎙️ วันนี้ยังไม่มีคลิปฝึกพูด"];

const lines = [fill(pick(HEAD)), dayTh];
if (partner && mode !== "test") lines.splice(1, 0, fill(pick(GREET)));
if (total === 0 && !(voice && voice.day === today)) {
  let prev = 0; for (let o = 1; practiced(bkk(-o)); o++) prev++;
  lines.push("", pick(NONE) + (prev > 1 ? ` (เมื่อวานยังมี streak ${prev} วัน)` : ""), pick(NONE_CTA));
  lines.push(...knownBlock(), ...voiceLine());
} else {
  const qz = (s.q || 0) + (x.q || 0), qc = (s.qc || 0) + (x.qc || 0);
  const tier = !total ? "voice" : total >= goal * 1.5 ? "great" : total >= goal ? "goal" : "low";
  lines.push("");
  if (total) lines.push(`${total >= goal ? "✅" : "📈"} ${total} คำ (เป้า ${goal})${streak > 1 ? ` · 🔥 ติดต่อกัน ${streak} วัน` : ""}`);
  else if (streak > 1) lines.push(`🔥 ติดต่อกัน ${streak} วัน`);
  lines.push(pick(MOOD[tier]));
  if (STREAK_MS[streak]) lines.push(STREAK_MS[streak]);
  const stats = [
    known.length ? `จำได้ใหม่ ${known.length}` : "",
    qz ? `ข้อสอบ ${qc}/${qz} (${Math.round((qc / qz) * 100)}%)` : "",
    voice && voice.day === today ? `ฝึกพูด ${mmss(voice.sec)} นาที` : "",
  ].filter(Boolean);
  if (stats.length) lines.push(stats.join(" · "));
  if (count(s)) lines.push("", `🏗️ ศัพท์ก่อสร้าง (${count(s)})`, ...block(words(s)));
  if (count(x)) {
    const lv = [...new Set(words(x).map((w) => LV[String(w).toLowerCase()]).filter(Boolean))].sort();
    const lvTxt = lv.length ? ` · ${lv.length > 1 ? `${lv[0]}–${lv[lv.length - 1]}` : lv[0]}` : "";
    lines.push("", `📘 Oxford 3000 (${count(x)})${lvTxt}${x.dice ? ` · ทอย 🎲 ${x.dice}` : ""}`, ...block(words(x)));
  }
  lines.push(...knownBlock(), ...voiceLine());
  const all = [...words(s), ...words(x)];
  const w = (known[0] || all[Math.floor(all.length / 2)] || "").toString();
  const cheer = pick(CHEER);
  if (cheer && (w || !cheer.includes("{w}"))) lines.push("", fill(cheer).replace("{w}", w));
}
const text = lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n").slice(0, 4900);
console.log(text);

// ---- bubble ④ รูปกราฟ 7 วัน + ⑤ มินิเกมครอสเวิร์ดจากคำที่จำได้ (ส่งในครั้งเดียวกัน ไม่เสียโควตาเพิ่ม) ----
const APP = "https://bcomebacksaleapp-web.github.io/area-speaking-lab/";
// คำสำหรับเกม: คำที่ "จำได้แล้ว" ที่อยู่ใน Oxford 3000 (มีคำใบ้ไทย)
// ไม่ซ้ำ: คำที่เคยออกในโจทย์ประจำวันจะพัก XW_COOLDOWN วัน (เก็บประวัติที่ users/{uid}/meta/crossword)
// ลำดับ: คำที่เพิ่งจำได้วันนี้ (ที่ยังไม่เคยออก) → คำอื่นที่ยังไม่เคยออก/พักครบแล้ว (สุ่ม) → ถ้าไม่พอ ใช้คำที่ออกนานที่สุดก่อน
const XW_COOLDOWN = Number(process.env.XW_COOLDOWN || 30);
let SITEW = {}; try { SITEW = JSON.parse(rf(new URL("../crossword/site.json", import.meta.url), "utf8")); } catch { /* ไม่มีไฟล์ก็ใช้แค่ Oxford */ }
const inOx = (w) => xwUsable(w) && (LV[String(w).toLowerCase()] || SITEW[String(w).toUpperCase()]); // Oxford 3000 + ศัพท์ก่อสร้าง
let xwUsed = {};
const xwRef = fdb && uid ? fdb.doc(`users/${uid}/meta/crossword`) : null;
try { if (xwRef && !demo) xwUsed = (await xwRef.get()).data()?.used || {}; } catch (e) { console.error("อ่านประวัติครอสเวิร์ดไม่ได้: " + e.message); }
const coolCut = bkk(-XW_COOLDOWN);
const isFresh = (w) => !xwUsed[w] || xwUsed[w] < coolCut;
const allKnown = [...new Set([...known, ...knownAll].map((w) => String(w).toLowerCase()).filter(inOx))];
const newToday = [...new Set(known.map((w) => String(w).toLowerCase()).filter((w) => inOx(w) && isFresh(w)))];
const freshRest = allKnown.filter((w) => isFresh(w) && !newToday.includes(w));
{ const r = xwRng(today); for (let i = freshRest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [freshRest[i], freshRest[j]] = [freshRest[j], freshRest[i]]; } }
const stale = allKnown.filter((w) => !isFresh(w)).sort((a, b) => xwUsed[a].localeCompare(xwUsed[b]));
const xwOrder = [...newToday.slice(0, 6), ...freshRest, ...newToday.slice(6), ...stale];
const xwWords = xwOrder.slice(0, 14), xwExtra = xwOrder.slice(14, 54);
console.log(`คลังครอสเวิร์ด: ${allKnown.length} คำ · ยังไม่เคยออก/พักครบ ${allKnown.filter(isFresh).length} · พักอยู่ ${stale.length}`);
let xwUrl = `${APP}crossword/?${new URLSearchParams({ d: today, n: process.env.LEARNER_NAME || "PP", v: Date.now().toString(36), // v = กันแคชของเบราว์เซอร์ใน LINE
  ...(xwWords.length >= 4 ? { w: xwWords.join(",") } : {}) })}`;
{ const xs = []; for (const w of xwExtra) { if ((xwUrl + "&x=" + [...xs, w].join("%2C")).length > 980) break; xs.push(w); } if (xs.length) xwUrl += "&x=" + xs.join("%2C"); } // LINE จำกัด URI ~1000 ตัวอักษร
let chartUrl = null, xwImg = null;
if (fdb && uid && hostSite) {
  try {
    const dir = tmp(), files = [];
    const days = [...Array(7)].map((_, i) => { const k = bkk(i - 6); return { day: k, site: count(site[k]), ox: count(ox[k]) }; });
    const png = progressPng({
      name: process.env.LEARNER_NAME || "PP", days, goal,
      stats: { today: total, streak, known: knownAll.length, voiceSec: voice && voice.day === today ? voice.sec : 0 },
      levels: byLv,
    });
    writeFileSync(join(dir, "progress.png"), png); files.push({ file: join(dir, "progress.png"), ext: "png" });
    if (xwWords.length >= 4) {
      const P = buildXw(xwWords, today, 8), x = crosswordPng(P);
      writeFileSync(join(dir, "xw.png"), x.png); files.push({ file: join(dir, "xw.png"), ext: "png" });
      xwImg = { ratio: x.ratio, n: P.entries.length, words: P.entries.map((e) => e.word.toLowerCase()) };
      if (xwRef && !demo && mode !== "test") { // บันทึกว่าคำชุดนี้ออกแล้ว (ทดสอบไม่นับ)
        for (const w of xwImg.words) xwUsed[w] = today;
        for (const [w, d] of Object.entries(xwUsed)) if (d < bkk(-120)) delete xwUsed[w];
        await xwRef.set({ used: xwUsed, last: today, updatedAt: new Date().toISOString() });
      }
      console.log(`ครอสเวิร์ด: ${P.entries.length} คำ (${xwImg.words.join(", ")})`);
    }
    const urls = await hostMany({ admin, db: fdb, uid, files, today, site: hostSite });
    if (!demo) await fdb.doc(`users/${uid}/meta/crosswordLink`).set({ url: xwUrl, date: today, words: xwImg?.n || 0, updatedAt: new Date().toISOString() }); // ให้บอท LINE ส่งลิงก์ล่าสุดได้
    chartUrl = urls[0]; if (xwImg) xwImg.url = urls[1];
    console.log(`รูปกราฟ: ${Math.round(png.length / 1024)} KB → ${chartUrl.replace(/[0-9a-f]{24}/, "…")}`);
  } catch (e) { console.error("ทำรูปไม่สำเร็จ (ยังส่งข้อความปกติ): " + (e.message || e)); }
}
const lvRange = (() => { const ws = xwImg?.words || [], l = [...new Set(ws.map((w) => LV[w]).filter(Boolean))].sort(), st = ws.filter((w) => !LV[w] && SITEW[w.toUpperCase()]).length; return [l.length ? (l.length > 1 ? `${l[0]}–${l.at(-1)}` : l[0]) : "", st ? `🏗️ ก่อสร้าง ${st}` : ""].filter(Boolean).join(" · "); })();
const flex = {
  type: "flex", altText: "🧩 ครอสเวิร์ดจากคำที่จำได้ — แตะเพื่อเล่น",
  contents: { type: "bubble", size: "kilo",
    ...(xwImg?.url ? { hero: { type: "image", url: xwImg.url, size: "full", aspectRatio: xwImg.ratio, aspectMode: "cover", action: { type: "uri", label: "เล่น", uri: xwUrl } } } : {}),
    body: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "16px", contents: [
      { type: "text", text: "🧩 ครอสเวิร์ดคำที่จำได้", weight: "bold", size: "md", color: "#1B1E2E" },
      { type: "text", wrap: true, size: "xs", color: "#7A7F93",
        text: xwImg ? `${xwImg.n} คำจากคลังที่จำได้แล้ว (Oxford + ศัพท์ก่อสร้าง)${lvRange ? ` · ${lvRange}` : ""} · ใบ้ไทย ⇄ อังกฤษ` : "ฝึกคำพื้นฐาน A1–A2 · ใบ้ไทย ⇄ อังกฤษ" },
      { type: "text", wrap: true, size: "xs", color: "#7A7F93", text: `${who2()} เล่นทวนคำก่อนนอน 2 นาที 😉` },
    ] },
    footer: { type: "box", layout: "vertical", paddingAll: "12px", contents: [
      { type: "button", style: "primary", color: "#3B6FE0", height: "sm", action: { type: "uri", label: "เล่นเลย ▶", uri: xwUrl } },
    ] } },
};
function who2() { return partner && mode !== "test" ? `${process.env.PARTNER_NAME || "Namfon"} ลองแข่งกับ ${process.env.LEARNER_NAME || "PP"} ดูก็ได้ —` : "ลอง"; }
let targets = mode === "test" || demo || noPartner ? [process.env.LINE_USER_ID] : to;
// สรุปจริง: แฟนมาก่อน (จุดประสงค์หลัก); ทดสอบ/เดโม = ข้อความรอง
if (!(mode === "test" || demo)) targets = [...targets].sort((a) => (a === process.env.LINE_PARTNER_USER_ID ? -1 : 1));
targets = await fitQuota(targets, mode === "test" || demo ? "extra" : "summary");
if (!targets.length) { console.log("ข้าม — โควตา LINE เดือนนี้ไม่พอ"); process.exit(0); }
const url = targets.length > 1 ? "https://api.line.me/v2/bot/message/multicast" : "https://api.line.me/v2/bot/message/push";
const res = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ to: targets.length > 1 ? targets : targets[0], messages: [
    { type: "text", text: demo ? "🎬 ตัวอย่าง (ข้อมูลสมมติ)\n" + text : mode === "test" ? "🧪 ทดสอบ (ส่งถึงคุณคนเดียว)\n" + text : text },
    ...(chartUrl ? [{ type: "image", originalContentUrl: chartUrl, previewImageUrl: chartUrl }] : []),
    ...(voice && voice.parts?.some((x) => x.label) ? [{ type: "text", text: (`🎧 ในคลิปเสียง (${mmss(voice.sec)})${voice.day !== today ? ` · คลิปวันที่ ${voice.day}` : ""}\n` + voice.parts.map((x, i) => `${i + 1}. [${mmss(x.start)}] ${x.label}`).join("\n")).slice(0, 4900) }] : []),
    ...(voice ? [{ type: "audio", originalContentUrl: voice.url, duration: voice.durationMs }] : []),
    flex,
  ].slice(0, 5) }),
});
const body = await res.text();
if (!res.ok) { console.error(`LINE ส่งไม่สำเร็จ ${res.status}: ${body}`); process.exit(1); }
console.log(`ส่ง LINE แล้ว → ${targets.length} คน`);
await logSend(demo ? "demo" : mode, targets, text, { words: total, voice: !!voice });
if (mode === "auto" && sentRef) await sentRef.set({ lastSent: today, at: new Date().toISOString(), event: process.env.GITHUB_EVENT_NAME || "" }, { merge: true });
