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

function dispatch_(mode) {
  const token = PropertiesService.getScriptProperties().getProperty('GH_TOKEN');
  if (!token) throw new Error('ยังไม่ได้ใส่ GH_TOKEN ใน Script Properties');
  const res = UrlFetchApp.fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    payload: JSON.stringify({ ref: 'main', inputs: { mode } }),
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
  ScriptApp.newTrigger('dailySummary').timeBased().everyDays(1).atHour(HOUR).nearMinute(MINUTE).inTimezone('Asia/Bangkok').create();
  console.log(`ตั้งเวลาแล้ว: เตือน ~${REMIND_HOUR}:${String(REMIND_MINUTE).padStart(2, '0')} · สรุป ~${HOUR}:${MINUTE}`);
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
