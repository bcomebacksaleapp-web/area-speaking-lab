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
      try { if (ev.replyToken && (ev.type === 'message' || ev.type === 'postback' || ev.type === 'follow')) botReply_(ev); } catch (err) { console.error('bot', err); }
    });
    props.setProperty('LINE_SEEN_USERS', JSON.stringify(seen));
  } catch (err) { console.error(err); }
  return ContentService.createTextOutput('ok');
}

/* ======================= บอทตอบกลับ (Reply API — ไม่กินโควตา 300/เดือน) =======================
 * Script Properties ที่ต้องมี (วางเองเท่านั้น):
 *   LINE_TOKEN = Channel access token ของ Area Lab
 *   FB_SA      = เนื้อหาไฟล์ service account JSON (อ่าน Firestore)
 * ค่าที่ไม่ลับ (ตั้งไว้ในโค้ด): UID ผู้เรียน
 */
const VOCAB_UID = 'RWERlS23eedrz84UDVHWkaVL1vx2';
const FS_PROJECT = 'area-lab';
const GOAL = 10;
const QUICK = ['📊 สรุป', '📅 7 วัน', '🧠 คำที่จำได้', '🎲 สุ่มคำ', '🧩 ครอสเวิร์ด', '🎙️ เสียงล่าสุด', '📱 แอป', '❓ ช่วยเหลือ'];
const APPS = 'https://bcomebacksaleapp-web.github.io/area-speaking-lab/';

function botReply_(ev) {
  const raw = ev.type === 'message' && ev.message.type === 'text' ? ev.message.text : ev.type === 'postback' ? ev.postback.data : '';
  const t = String(raw || '').trim().toLowerCase();
  // 8 รูปแบบคำสั่ง (จับคำสำคัญ ไทย/อังกฤษ ไม่สนตัวพิมพ์)
  let text, extra = [];
  if (ev.type === 'follow') text = helpText_(true);
  else if (/7\s*วัน|สัปดาห์|week|ย้อนหลัง|ประวัติ/.test(t)) text = weekText_();
  else if (/สรุป|วันนี้|ฝึกหรือยัง|ฝึกยัง|stat|summary|รายงาน|streak|ไฟ/.test(t)) text = summaryText_();
  else if (/สุ่ม|random|ทาย|quiz|ศัพท์วันนี้/.test(t)) text = randomWordText_();
  else if (/จำได้|known|คลังคำ/.test(t)) text = knownText_();
  else if (/เกม|ครอสเวิร์ด|crossword|เล่น|ปริศนา/.test(t)) text = crosswordText_();
  else if (/เสียง|คลิป|voice|audio|ฟัง|พูด/.test(t)) { const v = voiceMsg_(); text = v.text; extra = v.audio ? [v.audio] : []; }
  else if (/แอป|app|ลิงก์|link|เปิด/.test(t)) text = appsText_();
  else if (/ช่วย|help|เมนู|menu|\?|คำสั่ง/.test(t)) text = helpText_();
  else if (ev.type === 'message' && ev.message.type !== 'text') text = 'ได้รับแล้ว 👍 ตอนนี้บอทอ่านได้แค่ข้อความตัวอักษรนะ\nแตะปุ่มด้านล่างได้เลย';
  else text = 'สวัสดี 🐷 บอท Area Lab ตอบได้ 8 คำสั่ง\nแตะปุ่มด้านล่าง หรือพิมพ์ "ช่วยเหลือ"';
  const qr = { items: QUICK.map((l) => ({ type: 'action', action: { type: 'message', label: l, text: l } })) };
  const msgs = [{ type: 'text', text: text.slice(0, 4900) }, ...extra];
  msgs[msgs.length - 1].quickReply = qr; // ปุ่มลัดติดกับข้อความสุดท้าย
  lineReply_(ev.replyToken, msgs);
}

function lineReply_(replyToken, messages) {
  const token = PropertiesService.getScriptProperties().getProperty('LINE_TOKEN');
  if (!token) throw new Error('ยังไม่ได้ใส่ LINE_TOKEN ใน Script Properties');
  const r = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ replyToken, messages }),
  });
  if (r.getResponseCode() !== 200) console.error('reply', r.getResponseCode(), r.getContentText());
}

function helpText_(hello) {
  return (hello ? 'ยินดีต้อนรับสู่ Area Lab 🐷☔\n\n' : '') + [
    '🤖 บอทตอบได้ 8 คำสั่ง (พิมพ์หรือแตะปุ่ม)',
    '1. 📊 สรุป — วันนี้ฝึกกี่คำ ถึงเป้าไหม + streak',
    '2. 📅 7 วัน — คำที่ฝึกรายวันย้อนหลัง',
    '3. 🧠 คำที่จำได้ — จำนวนสะสม + คำใหม่วันนี้',
    '4. 🎲 สุ่มคำ — ทวน 1 คำที่จำได้ + ประโยค',
    '5. 🧩 ครอสเวิร์ด — ลิงก์เกมประจำวัน',
    '6. 🎙️ เสียงล่าสุด — ฟังคลิปฝึกพูดล่าสุด',
    '7. 📱 แอป — ลิงก์เข้าแอปฝึกทั้งหมด',
    '8. ❓ ช่วยเหลือ — รายการคำสั่งนี้',
    '',
    '📨 สรุปเต็ม + กราฟ + คลิปเสียง ส่งอัตโนมัติทุกคืน 21:30',
  ].join('\n');
}

function weekText_() {
  const site = fsList_('vocabDays', ['we', 'w']), ox = fsList_('oxDays', ['we', 'w']);
  const DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'], rows = []; let tot = 0, hit = 0;
  for (let o = -6; o <= 0; o++) {
    const k = bkk_(o), n = cnt_(site[k]) + cnt_(ox[k]); tot += n; if (n >= GOAL) hit++;
    const d = new Date(k + 'T00:00:00+07:00'), bar = '▇'.repeat(Math.min(10, Math.round(n / 7)));
    rows.push(`${o === 0 ? 'วันนี้' : DOW[d.getDay()] + ' ' + d.getDate()}  ${n >= GOAL ? '✅' : n ? '▫️' : '·'} ${n} คำ ${bar}`);
  }
  return ['📅 7 วันล่าสุด', '', ...rows, '', `รวม ${tot} คำ · เฉลี่ย ${(tot / 7).toFixed(1)} คำ/วัน · ถึงเป้า ${hit}/7 วัน`].join('\n');
}

let OX_CACHE = null;
function oxData_() { // [en, th, ipa, reading, lvl, ex, exTh, ...] — โหลดจากเว็บแอป
  if (!OX_CACHE) OX_CACHE = JSON.parse(UrlFetchApp.fetch(APPS + 'oxford3000.json').getContentText());
  return OX_CACHE;
}
function randomWordText_() {
  const v = fsGet_('shared/vocab') || {}, known = v.known || {};
  const keys = Object.keys(known).filter((k) => known[k] && (known[k].v === true || known[k].v === 1));
  const ox = {}; oxData_().forEach((r) => { ox[String(r[0]).toLowerCase()] = r; });
  const pool = keys.filter((k) => ox[k.toLowerCase()]);
  if (!pool.length) return '🎲 ยังไม่มีคำที่จำได้ในคลัง Oxford — กด "จำได้แล้ว" ในแอปก่อนนะ';
  const r = ox[pool[Math.floor(Math.random() * pool.length)].toLowerCase()];
  return [`🎲 ทวน 1 คำ (จากที่จำได้ ${pool.length} คำ)`, '', `🔤 ${r[0]}  ${r[2] || ''}`, `🇹🇭 ${r[1]}  · ${r[4]}`, r[5] ? `\n💬 ${r[5]}` : '', r[6] ? `   ${r[6]}` : '', '', 'แตะ 🎲 สุ่มคำ อีกครั้งเพื่อทวนคำถัดไป'].filter((x) => x !== '').join('\n');
}
function voiceMsg_() {
  const v = fsGet_('meta/lastVoice');
  if (!v || !v.url) return { text: '🎙️ ยังไม่มีคลิปเสียงในระบบ — ฝึกพูดใน AREA หรืออัดเสียงในแอปศัพท์ก่อน (ต้อง login ให้ซิงก์)' };
  const age = Math.round((Date.parse(bkk_() + 'T00:00:00Z') - Date.parse(v.day + 'T00:00:00Z')) / 864e5);
  if (age > 29) return { text: `🎙️ คลิปล่าสุด (${v.day}) เก่าเกิน 30 วัน ถูกย้ายไปเก็บใน PC แล้ว` };
  const labels = (v.labels || []).slice(0, 8).map((l, i) => `${i + 1}. ${l}`).join('\n');
  return { text: `🎙️ คลิปเสียงล่าสุด · ${v.day} · ${v.clips || ''} คลิป\n${labels}`, audio: { type: 'audio', originalContentUrl: v.url, duration: v.durationMs || 10000 } };
}
function appsText_() {
  const ob = (u) => u + (u.indexOf('?') < 0 ? '?' : '&') + 'openExternalBrowser=1';
  return ['📱 แอปฝึกทั้งหมด (เปิดในเบราว์เซอร์ เพื่อ login + ซิงก์ได้)', '',
    `📘 Oxford 3000\n${ob(APPS + 'oxford3000/')}`, `🏗️ ศัพท์ก่อสร้าง\n${ob(APPS + 'site-vocab/')}`, `🗣️ AREA ฝึกพูด\n${ob(APPS)}`, `🧩 ครอสเวิร์ด\n${APPS}crossword/`].join('\n\n');
}

// ---------- Firestore (REST + service account) ----------
function fsToken_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('fs_token');
  if (hit) return hit;
  const sa = JSON.parse(PropertiesService.getScriptProperties().getProperty('FB_SA') || 'null');
  if (!sa) throw new Error('ยังไม่ได้ใส่ FB_SA ใน Script Properties');
  const now = Math.floor(Date.now() / 1000), b64 = (o) => Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, '');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(unsigned, sa.private_key)).replace(/=+$/, '');
  const r = JSON.parse(UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + sig } }).getContentText());
  cache.put('fs_token', r.access_token, 3000);
  return r.access_token;
}
const FS_BASE = () => `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents/users/${VOCAB_UID}/`;
function fsVal_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return +v.integerValue; if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('nullValue' in v) return null; if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsVal_);
  if ('mapValue' in v) { const o = {}; for (const k in (v.mapValue.fields || {})) o[k] = fsVal_(v.mapValue.fields[k]); return o; }
  return null;
}
const fsObj_ = (doc) => { const o = {}; for (const k in (doc && doc.fields) || {}) o[k] = fsVal_(doc.fields[k]); return o; };
function fsGet_(path) {
  const r = UrlFetchApp.fetch(FS_BASE() + path, { headers: { Authorization: 'Bearer ' + fsToken_() }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 ? fsObj_(JSON.parse(r.getContentText())) : null;
}
function fsList_(col, fields) {
  const out = {}; let page = '';
  do {
    const q = `?pageSize=300${fields.map((f) => '&mask.fieldPaths=' + f).join('')}${page ? '&pageToken=' + page : ''}`;
    const r = JSON.parse(UrlFetchApp.fetch(FS_BASE() + col + q, { headers: { Authorization: 'Bearer ' + fsToken_() } }).getContentText());
    (r.documents || []).forEach((d) => { out[d.name.split('/').pop()] = fsObj_(d); });
    page = r.nextPageToken || '';
  } while (page);
  return out;
}
const bkk_ = (o) => Utilities.formatDate(new Date(Date.now() + (o || 0) * 864e5), 'Asia/Bangkok', 'yyyy-MM-dd');
const cnt_ = (t) => (t && ((t.we && t.we.length) || (t.w && t.w.length))) || 0;

function summaryText_() {
  const site = fsList_('vocabDays', ['we', 'w', 'pl', 'ke']), ox = fsList_('oxDays', ['we', 'w', 'pl', 'ke', 'dice']);
  const today = bkk_(), s = site[today] || {}, x = ox[today] || {};
  const done = (k) => cnt_(site[k]) > 0 || cnt_(ox[k]) > 0 || (site[k] && site[k].pl > 0) || (ox[k] && ox[k].pl > 0);
  let streak = 0; for (let o = 0; done(bkk_(-o)); o++) streak++;
  let prev = 0; if (!streak) for (let o = 1; done(bkk_(-o)); o++) prev++;
  const n = cnt_(s) + cnt_(x), ke = (s.ke || []).length + (x.ke || []).length;
  const now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'HH:mm');
  const lines = [`📊 สรุปวันนี้ (ถึง ${now} น.)`, ''];
  if (!n) {
    lines.push('⏸️ วันนี้ยังไม่ได้ฝึก' + (prev > 1 ? ` — streak เมื่อวาน ${prev} วัน รีบกลับมาต่อ 🔥` : ''));
  } else {
    lines.push(`${n >= GOAL ? '✅' : '📈'} ${n} คำ (เป้า ${GOAL})${n >= GOAL ? ' ถึงเป้าแล้ว!' : ` อีก ${GOAL - n} คำถึงเป้า`}`);
    if (cnt_(s)) lines.push(`🏗️ ศัพท์ก่อสร้าง ${cnt_(s)} คำ`);
    if (cnt_(x)) lines.push(`📘 Oxford 3000 ${cnt_(x)} คำ${x.dice ? ` · ทอย 🎲 ${x.dice}` : ''}`);
    if (ke) lines.push(`🧠 จำได้ใหม่วันนี้ ${ke} คำ`);
    if (streak > 1) lines.push(`🔥 ติดต่อกัน ${streak} วัน`);
  }
  lines.push('', '📨 สรุปเต็ม + กราฟ + คลิปเสียง มาตอน 21:30');
  return lines.join('\n');
}

function knownText_() {
  const v = fsGet_('shared/vocab') || {}, known = v.known || {};
  const keys = Object.keys(known).filter((k) => known[k] && (known[k].v === true || known[k].v === 1));
  const s = fsList_('vocabDays', ['ke']), x = fsList_('oxDays', ['ke']), today = bkk_();
  const ke = ((s[today] || {}).ke || []).concat((x[today] || {}).ke || []);
  return [`🧠 คำที่จำได้สะสม ${keys.length.toLocaleString()} คำ`, ke.length ? `✓ วันนี้จำได้ใหม่ ${ke.length} คำ: ${ke.slice(0, 10).join(', ')}${ke.length > 10 ? ' …' : ''}` : '✓ วันนี้ยังไม่มีคำใหม่', '', '📊 แยกตามระดับ A1–B2 ดูในสรุป 21:30 หรือแท็บ "จำได้แล้ว" ในแอป Oxford'].join('\n');
}

function crosswordText_() {
  const link = fsGet_('meta/crosswordLink');
  const base = 'https://bcomebacksaleapp-web.github.io/area-speaking-lab/crossword/';
  if (link && link.url) return `🧩 ครอสเวิร์ดประจำวัน ${link.date || ''}\n${link.words ? link.words + ' คำจากคลังที่จำได้แล้ว\n' : ''}แตะเล่นเลย 👇\n${link.url}`;
  return `🧩 ครอสเวิร์ด (ชุดฝึก A1–A2)\nแตะเล่นเลย 👇\n${base}`;
}

/** ทดสอบบอทใน Apps Script (ไม่ส่ง LINE): ดูผลใน Execution log */
function testBot() { [summaryText_, weekText_, knownText_, randomWordText_, crosswordText_, () => voiceMsg_().text, appsText_, helpText_].forEach((f) => { console.log(f()); console.log('──────'); }); }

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
