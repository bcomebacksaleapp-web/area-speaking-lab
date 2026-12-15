# LINE สรุปฝึกศัพท์รายวัน → ส่งเข้า LINE แฟน

ทุกวันราว 21:30 น. GitHub Actions (`.github/workflows/vocab-line-summary.yml`) อ่านการฝึกของวันนี้จาก Firestore แล้วส่ง LINE:

```
📚 สรุปฝึกศัพท์ของวันใหม่ · 13 ธ.ค. 2569
รวม 5 คำ · 🔥 ติดต่อกัน 2 วัน

🏗️ ศัพท์ก่อสร้าง 3 คำ
formwork, rebar, curing

📘 Oxford 3000 2 คำ · ทอย 🎲 7 ครั้ง
accept, abroad

✓ จำได้ใหม่ 1 คำ: rebar
📝 ทำข้อสอบ 5 ข้อ ถูก 4
```

วันที่ไม่ได้ฝึกจะส่ง "วันนี้ยังไม่ได้ฝึกเลย 😅 ช่วยทักไปเตือนหน่อยนะ 💛"

## ข้อมูลมาจากไหน
- SITE VOCAB → `users/{uid}/vocabDays/{YYYY-MM-DD}`
- Oxford 3000 Dice → `users/{uid}/oxDays/{YYYY-MM-DD}`
- แอปต้อง **เข้าสู่ระบบ Google + ซิงก์ Firebase** (ใส่ `FB_CONFIG` ใน `site-vocab/index.html` และ `oxford3000/index.html`) ไม่งั้นข้อมูลอยู่แค่ในมือถือ สคริปต์อ่านไม่ได้

## ตั้งค่า (ทำครั้งเดียว)
1. **ให้แฟนแอดเพื่อน LINE OA** ตัวเดียวกับที่ใช้เตือน SITE VOCAB (สแกน QR ใน LINE Official Account Manager)
2. **หา userId ของแฟน** — LINE Developers → Messaging API → Webhook URL ใส่ลิงก์จาก https://webhook.site ชั่วคราว → เปิด Use webhook → ให้แฟนพิมพ์อะไรก็ได้ 1 ข้อความหา OA → ใน webhook.site ดู `events[0].source.userId` (ขึ้นต้นด้วย `U`) → เสร็จแล้วปิด webhook / ลบ URL
3. **GitHub → repo area-speaking-lab → Settings → Secrets and variables → Actions**
   - Secret ใหม่ `LINE_PARTNER_USER_ID` = userId ของแฟน
   - ใช้ของเดิม: `FIREBASE_SERVICE_ACCOUNT`, `VOCAB_UID`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_USER_ID`
   - Variables (ไม่บังคับ): `LEARNER_NAME` = ชื่อที่จะขึ้นในข้อความ (เช่น วันใหม่), `SEND_TO_ME` = `1` ถ้าอยากได้สำเนาด้วย
4. **ทดสอบ**: Actions → "Vocab - LINE daily summary" → Run workflow → mode `test` (ส่งให้ตัวเองคนเดียวก่อน) → ถ้าหน้าตาโอเค รันอีกครั้งด้วย `auto` เพื่อส่งถึงแฟนจริง

## โควตา LINE (แพ็กเกจฟรี)
ข้อความ 1 วัน × 1–2 คน ≈ 30–60 ข้อความ/เดือน (บวกเตือน SITE VOCAB อีก ≤30) — เช็คว่ายังอยู่ในโควตาฟรีของแพ็กเกจปัจจุบันได้ที่ LINE Official Account Manager → การใช้งานข้อความ

## ความเป็นส่วนตัว
ข้อความมีแค่จำนวนและรายชื่อคำศัพท์ที่ฝึก ไม่มีเสียงที่อัดหรือข้อมูลอื่น แฟนเลิกรับได้เองโดยบล็อก OA

## ⚙️ คู่มือการปรับแต่ง

### 1) ตัวแปร (ไม่ใช่ความลับ) — GitHub → Settings → Secrets and variables → Actions → แท็บ **Variables** → New variable
ไม่ตั้ง = ใช้ค่าเริ่มต้น · แก้แล้วมีผลรอบถัดไปทันที ไม่ต้องแก้โค้ด

| Variable | ค่าเริ่มต้น | ใช้ทำอะไร | ตัวอย่าง |
|---|---|---|---|
| `SEND_TO_ME` | `1` | รายงาน 21:30 ส่งสำเนาให้ PP ด้วยไหม | `0` = ส่งหา Namfon คนเดียว · `1` = ส่งทั้งสองคน |
| `LEARNER_NAME` | `PP` | ชื่อคนฝึกในหัวข้อรายงาน/ข้อความเตือน | `PP`, `ว่านไม้` |
| `PARTNER_NAME` | `Namfon ☔` | ชื่อในบรรทัดทัก (🐷 ถึง …) | `น้ำฝน ☔` |
| `DAILY_GOAL` | `10` | เป้าคำต่อวัน (ใช้ ✅/📈 และแผนในข้อความโค้ช) | `5`, `15` |
| `REMIND_STYLE` | `mix` | สไตล์ข้อความเตือน 20:00 | `mix` สลับวันเว้นวัน · `coach` โค้ชทุกวัน · `soft` เตือนเบาๆ ทุกวัน |

### 2) Secrets (ความลับ — แก้ที่แท็บ **Secrets**)
| Secret | ใช้ทำอะไร |
|---|---|
| `LINE_CHANNEL_ACCESS_TOKEN` | token บอท Area Lab (LINE Developers → Messaging API → Reissue) |
| `LINE_USER_ID` | userId ของ PP |
| `LINE_PARTNER_USER_ID` | userId ของ Namfon (ได้จาก webhook ตอนเธอทักบอท — ดูหัวข้อ 6) |
| `FIREBASE_SERVICE_ACCOUNT` | กุญแจอ่าน Firestore (Firebase → Service accounts → Generate new private key) |
| `VOCAB_UID` | uid ผู้ใช้ใน Firebase (คัดลอกจากปุ่มในแอป SITE VOCAB) |

### 3) เวลาส่ง — Apps Script "Area Lab - LINE summary scheduler"
แก้ค่าบนสุดของโค้ด แล้ว **Run → setup** 1 ครั้งเพื่อสร้างตัวตั้งเวลาใหม่
```js
const HOUR = 21, MINUTE = 30;              // รายงาน
const REMIND_HOUR = 20, REMIND_MINUTE = 0; // เตือนฝึก
const TOKEN_ALERT_DAYS = [90, 60, 30, 14, 7, 3, 1]; // เตือนก่อน token หมด (เช็คทุกวัน ~09:00)
```
- Google รันได้คลาดเคลื่อน ±15 นาที
- ช่วงที่ระบบยอมส่ง (กันส่งผิดเวลาถ้า GitHub เลื่อน): รายงาน 21:00–23:59 · เตือน 18:00–21:29 → ถ้าย้ายเวลานอกช่วงนี้ ต้องแก้ `summary.mjs` ด้วย
- GitHub cron (21:52 / 22:23 / 23:07) เป็นตัวสำรอง — ส่งแล้ววันนั้นจะข้ามเอง

### 4) ใครได้ข้อความอะไร
| ข้อความ | Namfon | PP | ปรับได้ที่ |
|---|---|---|---|
| 📊 รายงาน ~21:30 | ✅ | ✅ | `SEND_TO_ME` |
| ⏰ เตือนฝึก ~20:00 (เฉพาะวันที่ยังไม่ฝึก) | ✅ | ✅ | `summary.mjs` (โหมด remind) |
| 🔑 เตือน token ใกล้หมด | ✅ | ✅ | Apps Script `tokenCheck` |

### 5) ส่งเอง / ทดสอบ — GitHub → Actions → Vocab - LINE daily summary → Run workflow
| mode | ส่งอะไร | ถึงใคร | บันทึกประวัติ |
|---|---|---|---|
| `auto` | รายงานจริงของวันนี้ | ตาม `SEND_TO_ME` | ✅ |
| `scheduled` | เหมือน auto แต่ข้ามถ้าวันนี้ส่งแล้ว (ใช้กับตัวตั้งเวลา) | ตาม `SEND_TO_ME` | ✅ |
| `test` | รายงานจริง หัว 🧪 | PP | ✅ |
| `demo` | ข้อมูลสมมติ + เสียงตัวอย่าง | PP | ✅ |
| `remind` | ข้อความเตือน (ถ้ายังไม่ฝึก) | ทั้งสองคน | ✅ |
| `ping` | ข้อความในช่อง “ข้อความทดสอบ” | PP | ✅ |
| `ping-partner` | ข้อความในช่อง “ข้อความทดสอบ” | Namfon | ✅ |
| `ping-all` | ข้อความในช่อง “ข้อความทดสอบ” | ทั้งสองคน | ✅ |

- **บันทึกประวัติ** = ทุกครั้งที่ส่ง LINE สำเร็จ ระบบจะเก็บไว้ที่ Firestore `users/{uid}/lineLog` (เวลา, โหมด, ส่งถึง me/partner, ข้อความ 300 ตัวอักษรแรก) — ดูได้ที่ Firebase Console → Firestore
- **กันส่งซ้ำ** แยกจากประวัติ: เฉพาะ `auto`/`scheduled` (รายงาน) และ `remind` (เตือน) ที่นับว่า “วันนี้ส่งแล้ว” เพื่อไม่ให้ตัวตั้งเวลาส่งซ้ำ — โหมดทดสอบไม่ทำให้รอบจริงถูกข้าม

ในแอป AREA → ตั้งค่า → 📨 ส่งสรุป LINE ตอนนี้ ก็กดส่งได้ (ต้องวาง token ในเครื่องนั้นครั้งแรก)

### 6) เปลี่ยนคนรับ (เช่น เปลี่ยน LINE / เพิ่มคน)
1. Apps Script → Deploy → จัดการการทำให้ใช้งานได้ → คัดลอก URL `/exec` → LINE Developers → Webhook URL → วาง → เปิด **Use webhook**
2. ให้คนนั้นทักบอท 1 ข้อความ → Apps Script → Run **showLineUsers** → ได้ `U…`
3. ใส่ใน Secret `LINE_PARTNER_USER_ID` → **ปิด Use webhook** → Run **clearLineUsers**

### 7) ต่ออายุ token (ทุกปี — ระบบเตือนล่วงหน้าตั้งแต่ 90 วัน)
1. https://github.com/settings/personal-access-tokens → AREA send LINE → **Regenerate token** → คัดลอก
2. Apps Script → ⚙️ → Script Properties → `GH_TOKEN` → วางค่าใหม่ → บันทึก
3. (ถ้าใช้ปุ่มในแอป AREA) วาง token ใหม่ในแอปด้วย
