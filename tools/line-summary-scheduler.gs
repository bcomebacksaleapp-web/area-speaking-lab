/**
 * Area Lab — ตัวตั้งเวลาส่งสรุป LINE (Google Apps Script)
 * ทุกวันราว 20:00 น. เตือน PP ถ้ายังไม่ได้ฝึก (mode=remind-scheduled)
 * ทุกวันราว 21:30 น. (±15 นาที) สั่ง GitHub workflow "Vocab - LINE daily summary" แบบ mode=scheduled
 * (ถ้าวันนั้นส่งไปแล้ว ระบบจะข้ามเอง ไม่ส่งซ้ำ)
 *
 * ติดตั้งครั้งเดียว:
 * 1) script.google.com → New project → วางโค้ดนี้ทั้งหมด → บันทึก
 * 2) ⚙️ Project Settings → Time zone: (GMT+07:00) Bangkok
 * 3) ⚙️ Project Settings → Script Properties → Add: GH_TOKEN = github_pat_… (สิทธิ์ Actions: Read and write เฉพาะ repo area-speaking-lab)
 * 4) เลือกฟังก์ชัน setup → Run → อนุญาตสิทธิ์ (ครั้งแรก) — จะสร้างตัวตั้งเวลาทุกวัน 21:30
 * 5) อยากเทส: เลือก testNow → Run (ส่งแบบ test เข้า LINE ของคุณ)
 */
const REPO = 'bcomebacksaleapp-web/area-speaking-lab';
const WORKFLOW = 'vocab-line-summary.yml';
const HOUR = 21, MINUTE = 30;          // ส่งสรุปหา Namfon
const REMIND_HOUR = 20, REMIND_MINUTE = 0; // เตือน PP ถ้ายังไม่ได้ฝึก
const TOKEN_ALERT_DAYS = [90, 60, 30, 14, 7, 3, 1]; // เตือนก่อน GH_TOKEN หมดอายุ (ตรวจทุกวัน ~09:00)
const TOKEN_PAGE = 'https://github.com/settings/personal-access-tokens';

function dispatch_(mode, text) {
  const token = PropertiesService.getScriptProperties().getProperty('GH_TOKEN');
  if (!token) throw new Error('ยังไม่ได้ใส่ GH_TOKEN ใน Script Properties');
  const res = UrlFetchApp.fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    payload: JSON.stringify({ ref: 'main', inputs: text ? { mode, text } : { mode } }),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code !== 204) throw new Error(`GitHub ตอบ ${code}: ${res.getContentText().slice(0, 300)}`);
  console.log(`สั่ง ${mode} แล้ว`);
}

/** ตัวตั้งเวลาเรียกฟังก์ชันนี้ทุกวัน */
function dailySummary() {
  try { dispatch_('scheduled'); }
  catch (e) { Utilities.sleep(60 * 1000); dispatch_('scheduled'); } // ลองใหม่อีกครั้งหลัง 1 นาที
}

/** ตัวตั้งเวลาเตือนตอนเย็น */
function eveningRemind() {
  try { dispatch_('remind-scheduled'); }
  catch (e) { Utilities.sleep(60 * 1000); dispatch_('remind-scheduled'); }
}

/** รันครั้งเดียว: ลบตัวตั้งเวลาเก่าของโปรเจกต์นี้ แล้วสร้างใหม่ เตือน 20:00 + สรุป 21:30 (±15 นาที) */
function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('eveningRemind').timeBased().everyDays(1).atHour(REMIND_HOUR).nearMinute(REMIND_MINUTE).inTimezone('Asia/Bangkok').create();
  ScriptApp.newTrigger('tokenCheck').timeBased().everyDays(1).atHour(9).nearMinute(0).inTimezone('Asia/Bangkok').create();
  ScriptApp.newTrigger('dailySummary').timeBased().everyDays(1).atHour(HOUR).nearMinute(MINUTE).inTimezone('Asia/Bangkok').create();
  console.log(`ตั้งเวลาแล้ว: เช็ค token ~09:00 · เตือน ~${REMIND_HOUR}:${String(REMIND_MINUTE).padStart(2, '0')} · สรุป ~${HOUR}:${MINUTE}`);
}

/** เทส: ส่งสรุปจริงของวันนี้เข้า LINE ของคุณคนเดียว */
function testNow() { dispatch_('test'); }

/** เทสเตือน (ส่งเฉพาะถ้าวันนี้ยังไม่ได้ฝึก) */
function testRemind() { dispatch_('remind'); }

/* ---------- รับ userId จาก LINE webhook (ใช้ชั่วคราวตอนหา userId ของแฟน) ----------
 * Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone) → เอา URL ไปใส่ Webhook URL ของบอท
 * ให้แฟนพิมพ์ข้อความหาบอท 1 ครั้ง → รันฟังก์ชัน showLineUsers ดู userId → ปิด webhook ใน LINE Developers
 * เก็บเฉพาะ userId + เวลา (ไม่เก็บข้อความ) ไว้ใน Script Properties ของโปรเจกต์นี้เท่านั้น
 */
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const props = PropertiesService.getScriptProperties();
    const seen = JSON.parse(props.getProperty('LINE_SEEN_USERS') || '{}');
    (body.events || []).forEach((ev) => {
      const id = ev.source && ev.source.userId;
      if (id) seen[id] = { type: ev.type, at: new Date().toISOString() };
    });
    props.setProperty('LINE_SEEN_USERS', JSON.stringify(seen));
  } catch (err) { console.error(err); }
  return ContentService.createTextOutput('ok');
}

/** ดู userId ที่บอทได้รับ (คนที่ทักบอทล่าสุดอยู่บนสุด) */
function showLineUsers() {
  const seen = JSON.parse(PropertiesService.getScriptProperties().getProperty('LINE_SEEN_USERS') || '{}');
  Object.entries(seen).sort((a, b) => b[1].at.localeCompare(a[1].at)).forEach(([id, v]) => console.log(`${id}  ${v.type}  ${v.at}`));
  if (!Object.keys(seen).length) console.log('ยังไม่มีใครทักบอท');
}

/** ล้างรายการ userId ที่เก็บไว้ */
function clearLineUsers() { PropertiesService.getScriptProperties().deleteProperty('LINE_SEEN_USERS'); }

/* ---------- เตือนก่อน GH_TOKEN หมดอายุ ----------
 * อ่านวันหมดอายุจริงจาก GitHub (header github-authentication-token-expiration) ไม่ต้องจดเอง
 * เตือนทาง LINE หา PP เมื่อเหลือ ≤ 90/60/30/14/7/3/1 วัน (แต่ละระดับเตือนครั้งเดียว ถ้าวันไหนตัวตั้งเวลาพลาดก็ยังไม่หลุด)
 * ต่ออายุแล้ว (Regenerate + วาง GH_TOKEN ใหม่) ระบบจะรีเซ็ตเองเมื่อวันหมดอายุเปลี่ยน
 */
function tokenStatus_() {
  const token = PropertiesService.getScriptProperties().getProperty('GH_TOKEN');
  if (!token) return { ok: false, why: 'ยังไม่ได้ใส่ GH_TOKEN' };
  const res = UrlFetchApp.fetch(`https://api.github.com/repos/${REPO}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }, muteHttpExceptions: true,
  });
  if (res.getResponseCode() === 401) return { ok: false, why: 'token หมดอายุหรือถูกลบแล้ว' };
  const h = res.getAllHeaders();
  const raw = h['github-authentication-token-expiration'] || h['Github-Authentication-Token-Expiration'];
  if (!raw) return { ok: true, never: true };
  const m = String(raw).match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})\s*(?:UTC|([+-])(\d{2}):?(\d{2}))?/);
  if (!m) return { ok: true, never: true };
  const off = m[7] ? (m[7] === '-' ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9])) : 0;
  const exp = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - off * 60000);
  const days = Math.ceil((exp.getTime() - Date.now()) / 864e5);
  return { ok: true, exp, days, raw: String(raw) };
}

function tokenCheck() {
  const st = tokenStatus_();
  const props = PropertiesService.getScriptProperties();
  if (!st.ok) { console.error(st.why); return; } // หมดแล้วส่ง LINE ไม่ได้ — ต้องต่ออายุเอง
  if (st.never) { console.log('token ไม่มีวันหมดอายุ'); return; }
  const key = 'TOKEN_ALERTED_' + st.raw.slice(0, 10); // รีเซ็ตเองเมื่อได้ token ใหม่ (วันหมดอายุเปลี่ยน)
  const done = JSON.parse(props.getProperty(key) || '[]');
  const due = TOKEN_ALERT_DAYS.filter((d) => st.days <= d && !done.includes(d));
  console.log(`token เหลือ ${st.days} วัน (หมด ${st.raw}) · ต้องเตือน: ${due.join(',') || '-'}`);
  if (!due.length) return;
  const d = Utilities.formatDate(st.exp, 'Asia/Bangkok', 'd MMM yyyy');
  const urgent = st.days <= 7 ? '🚨' : st.days <= 30 ? '⚠️' : '🔑';
  const text = `${urgent} token ระบบสรุป LINE จะหมดอายุในอีก ${st.days} วัน (${d})\n` +
    `ถ้าหมดแล้วจะหยุดส่งรายงานและข้อความเตือนทั้งหมด (PP เป็นคนต่ออายุ)\n\n` +
    `วิธีต่ออายุ (2 นาที):\n1) ${TOKEN_PAGE} → AREA send LINE → Regenerate token → คัดลอก\n` +
    `2) Apps Script "Area Lab - LINE summary scheduler" → ⚙️ → Script Properties → GH_TOKEN → วางค่าใหม่ → บันทึก`;
  dispatch_('ping-all', text);
  props.setProperty(key, JSON.stringify(done.concat(due)));
}

/** เทส: ส่งสถานะ token ปัจจุบันเข้า LINE ของ PP (ไม่นับเป็นการเตือน) */
function testTokenCheck() {
  const st = tokenStatus_();
  if (!st.ok) { console.error(st.why); return; }
  const msg = st.never ? '🔑 token ไม่มีวันหมดอายุ' : `🔑 ทดสอบระบบเตือน token: เหลือ ${st.days} วัน (หมด ${Utilities.formatDate(st.exp, 'Asia/Bangkok', 'd MMM yyyy')})\nจะเตือนอีกครั้งเมื่อเหลือ ${TOKEN_ALERT_DAYS.join('/')} วัน`;
  console.log(msg);
  dispatch_('ping', msg);
}
