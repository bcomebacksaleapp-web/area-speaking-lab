# SITE VOCAB · ศัพท์หน้างาน (GitHub Pages + Firebase + เตือนทาง LINE)
> **อยู่ใน repo ของ AREA Speaking Lab เป็นโฟลเดอร์แยก `site-vocab/`** — ไม่ปนกับโค้ด AREA (`src/`), แก้/ย้ายออกเป็น repo ของตัวเองได้ทั้งโฟลเดอร์
> - ไฟล์เดียวที่อยู่นอกโฟลเดอร์: `.github/workflows/site-vocab-line-reminder.yml` (GitHub อ่าน workflow ได้เฉพาะที่ root) ซึ่งรันใน `site-vocab/reminder`
> - **Deploy:** ตอนปล่อย AREA (push `dist/` ขึ้น `gh-pages`) ให้คัดลอกโฟลเดอร์นี้ไปด้วย: `cp -r site-vocab dist/site-vocab` →
>   แอปจะอยู่ที่ `https://bcomebacksaleapp-web.github.io/area-speaking-lab/site-vocab/` (โดเมนเดียวกับ AREA จึงใช้ Authorized domain เดิมใน Firebase)
> - ขั้นที่ 2 ด้านล่าง (สร้าง repo ใหม่) ข้ามได้ถ้าใช้วิธีนี้


แอปท่องศัพท์ก่อสร้าง EN–TH ที่ซิงก์ข้อมูลระหว่างคอมและ iPhone ผ่าน Firestore
และส่ง LINE เตือนตอนประมาณ 20:00 น. ถ้าวันนั้นยังไม่ได้ฝึก

```
[iPhone Home Screen] ─┐                          ┌─ users/{uid}/vocabDays/{YYYY-MM-DD}  (บันทึกรายวัน)
                      ├─ Google Sign-in + Firestore ┤
[คอม Edge/Chrome]    ─┘                          └─ users/{uid}/vocab/state            (คำที่จำได้, ยอดกด ▶, บทเรียนวันนี้)

[GitHub Actions 19:45]  → อ่าน Firestore (service account) → วันนี้ยังไม่ฝึก? → LINE Messaging API push
```

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html` | ตัวแอป + โค้ดซิงก์ (แก้ `FB_CONFIG` บรรทัดเดียว) |
| `sw.js`, `manifest.json`, `icon-*.png` | ทำให้ติดตั้งเป็นไอคอน Home Screen และเปิดออฟไลน์ได้ |
| `reminder/check.mjs` | สคริปต์เช็คแล้วส่ง LINE |
| `.github/workflows/line-reminder.yml` | ตั้งเวลารันทุกวัน |

ค่าใช้จ่าย: **0 บาท** (GitHub Pages/Actions ฟรีสำหรับ repo สาธารณะ, Firestore Spark, LINE OA แพ็กเกจฟรี)

---

## ขั้นที่ 1 — Firebase (ใช้โปรเจกต์เดียวกับแอป Check-in ได้)

1. Firebase Console → โปรเจกต์ Check-in เดิม → ⚙️ **Project settings → General → Your apps → Config**
   คัดลอก `apiKey, authDomain, projectId, appId` ไปแทน `REPLACE_ME` ใน `index.html` (ค้นคำว่า `FB_CONFIG`)
2. **Firestore → Rules** ต้องเป็นแบบล็อกอีเมลเจ้าของทุก path (ถ้าใช้ของ Check-in อยู่แล้ว ไม่ต้องแก้):
   ```
   match /{document=**} {
     allow read, write: if request.auth != null && request.auth.token.email == "อีเมลคุณ@gmail.com";
   }
   ```
3. **Authentication → Settings → Authorized domains** ต้องมี `<username>.github.io` (มีแล้วถ้าใช้กับ Check-in)

> ถ้าสร้างโปรเจกต์ใหม่: ทำตามขั้นเดียวกับ Check-in — Firestore ชื่อ `(default)`, location `asia-southeast1`, เปิด Google sign-in

## ขั้นที่ 2 — อัปขึ้น GitHub Pages

1. สร้าง repo ใหม่แบบ **Public** เช่น `site-vocab`
2. อัปโหลดไฟล์ทั้งหมด (ยกเว้น `node_modules` ถ้ามี)
   - ⚠️ โฟลเดอร์ `.github` เป็นไฟล์ซ่อน บน Mac ลากไม่ติด → ใช้ **Add file → Create new file** พิมพ์ชื่อ
     `.github/workflows/line-reminder.yml` แล้ววางเนื้อหาจากไฟล์นี้
3. **Settings → Pages → Deploy from a branch → main / (root)** → รอ 1–2 นาที ได้ลิงก์ `https://<username>.github.io/site-vocab/`

## ขั้นที่ 3 — เข้าสู่ระบบในแอป แล้วเอา UID

1. เปิดลิงก์ Pages → แท็บ **บันทึกการฝึก** → **เข้าสู่ระบบ Google** (Gmail เดียวกับใน Rules)
2. สถานะต้องขึ้น **ซิงก์ Cloud: Working** (สีเขียว)
3. กด **คัดลอก UID** → เก็บไว้ใช้ขั้นที่ 5
4. iPhone: เปิดลิงก์ใน Safari → แชร์ → **Add to Home Screen** → เปิดจากไอคอน แล้วล็อกอินอีกครั้ง

## ขั้นที่ 4 — LINE Messaging API

1. https://developers.line.biz/console → Provider → **Create a Messaging API channel**
   (ถ้ามีบอทจากโปรเจกต์ LINE Scheduler อยู่แล้ว ใช้ตัวเดิมได้)
2. แท็บ **Messaging API** → สแกน QR **เพิ่มบอทเป็นเพื่อน** (ไม่งั้นส่งไม่ถึง)
3. แท็บ **Messaging API** → ล่างสุด **Channel access token (long-lived) → Issue** → คัดลอก
4. แท็บ **Basic settings** → ล่างสุด **Your user ID** (ขึ้นต้นด้วย `U…`) → คัดลอก

## ขั้นที่ 5 — Service account สำหรับให้ Actions อ่าน Firestore

1. Firebase → ⚙️ Project settings → **Service accounts → Generate new private key** → ได้ไฟล์ `.json`
2. ⚠️ ไฟล์นี้คือ **สิทธิ์แอดมินเต็ม** — ห้ามอัปขึ้น repo, ห้ามวางในแอป ใช้เฉพาะใน GitHub Secrets
   (ถ้าเผลอหลุด: Google Cloud → IAM → Service Accounts → Keys → ลบ key ทิ้งทันที)

## ขั้นที่ 6 — ใส่ค่าลับใน GitHub

repo → **Settings → Secrets and variables → Actions**

แท็บ **Secrets → New repository secret** (4 ตัว):

| ชื่อ | ค่า |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | เนื้อหาไฟล์ `.json` จากขั้นที่ 5 ทั้งไฟล์ (เปิดด้วย Notepad แล้ววางทั้งหมด) |
| `VOCAB_UID` | UID จากขั้นที่ 3 |
| `LINE_CHANNEL_ACCESS_TOKEN` | token จากขั้นที่ 4 |
| `LINE_USER_ID` | User ID `U…` จากขั้นที่ 4 |

แท็บ **Variables → New repository variable** (ไม่บังคับ): `APP_URL` = ลิงก์ Pages (แนบในข้อความ LINE ให้กดเปิดแอปได้เลย)

หลังใส่ครบ ลบไฟล์ service account `.json` ออกจากเครื่องได้

## ขั้นที่ 7 — ทดสอบ

1. repo → แท็บ **Actions** → **LINE reminder (SITE VOCAB)** → **Run workflow** → mode = `test`
2. ภายใน ~1 นาที LINE ต้องได้ข้อความ “✅ ทดสอบระบบเตือน SITE VOCAB สำเร็จ”
3. ถ้าแดง → กดเข้า run ดู log:

| log | สาเหตุ / แก้ |
|---|---|
| `ขาด Secrets: ...` | ชื่อ secret สะกดไม่ตรง |
| `LINE ส่งไม่สำเร็จ 401` | token ผิด/หมดอายุ → Issue ใหม่ |
| `LINE ส่งไม่สำเร็จ 400 ... to` | User ID ผิด หรือยังไม่ได้แอดบอทเป็นเพื่อน |
| `docs=0` ทั้งที่ฝึกแล้ว | VOCAB_UID ไม่ตรง / ในแอปยังไม่ขึ้น Working |
| `Failed to parse private key` | วาง JSON ไม่ครบ ต้องวางทั้งไฟล์ตั้งแต่ `{` ถึง `}` |

---

## ซิงก์คำศัพท์กับแอป AREA Speaking Lab

- **คลังศัพท์รวมกัน:** แอปนี้มีศัพท์จาก AREA เพิ่ม 287 คำ (หมวดขึ้นต้น “AREA ·”) รวมเป็น 495 คำ ฝั่ง AREA ก็ได้ศัพท์จากแอปนี้ 144 คำ
  - คำอ่านไทยของคำจาก AREA สร้างอัตโนมัติจาก IPA (มีหมายเหตุบอกในบทเรียน) และมีประโยคตัวอย่าง 1 ประโยค ไม่ใช่ 3 แบบ
- **ความคืบหน้าตรงกัน:** “จำได้แล้ว” และ ⭐ คำโปรด ซิงก์ผ่าน `users/{uid}/shared/vocab` จำคำได้ในแอปไหน อีกแอปก็ขึ้นตาม (นับตามตัวสะกดภาษาอังกฤษ)
- **เงื่อนไข:** ทั้ง 2 แอปต้องใช้ **Firebase โปรเจกต์เดียวกัน** และเข้าสู่ระบบ **Gmail เดียวกัน** (Rules แบบ `match /{document=**}` ครอบคลุม path ใหม่แล้ว)
- **ไม่ซิงก์ข้ามแอป:** บทเรียนวันนี้, streak, บันทึกการฝึก, เสียงที่อัด (ซิงก์เฉพาะระหว่างเครื่องของแอปนี้)
- ปุ่ม “ล้างความจำทั้งหมด” จะล้างคำที่จำได้ในแอป AREA ด้วย

## ใช้งานจริง

- **เตือนเมื่อไหร่:** ทุกวันราว 19:45–20:15 (GitHub Actions ดีเลย์ได้ 5–20 นาที) **เฉพาะวันที่ยังไม่ฝึก**
- **นับว่าฝึกแล้ว:** กด ▶ อย่างน้อย 1 ครั้ง หรือฝึก 1 คำ — ข้อมูลขึ้น cloud ภายใน ~3 วินาทีหลังกด (ต้องมีเน็ต)
- **ข้อความ:** มี streak จะขึ้น “🔥 ไฟ N วันกำลังจะดับ!” / ยังไม่มีจะชวนเริ่มใหม่
- **ซิงก์หลายเครื่อง:** บันทึกรายวันรวมกันจากทุกเครื่อง (union คำ, ใช้ค่าสูงสุดของตัวนับ)
- **เสียงที่อัด** ยังเก็บเฉพาะเครื่องนั้น (ไม่ขึ้น cloud เพื่อประหยัดพื้นที่)

## ข้อควรรู้

- **GitHub ปิด workflow ตั้งเวลาอัตโนมัติ ถ้า repo สาธารณะไม่มี commit 60 วัน** → จะมีอีเมลเตือนก่อน กด “Enable workflow” หรือ commit อะไรก็ได้ 1 ครั้ง
- แก้ `index.html` ทุกครั้ง → เพิ่มเลขใน `sw.js` (`vocab-v1` → `vocab-v2`) ไม่งั้น iPhone ยังใช้โค้ดเก่า (ปิดเปิดไอคอน 2 รอบ)
- เปลี่ยนเวลาเตือน: แก้ `cron` ใน workflow (เวลา UTC = เวลาไทย − 7 ชม.)
- ปุ่มอัดเสียง/เช็คการออกเสียง: เวอร์ชัน GitHub Pages ใช้เสียงของเครื่อง (iPhone Speak) ได้ปกติ ส่วน “Claude voice” และ “เช็คการออกเสียง” ใช้ได้เฉพาะเวอร์ชันใน Claude

## ต่อยอด

- ส่ง “คำประจำวัน” 1 คำพร้อมคำอ่านไปกับข้อความเตือน
- สรุปรายสัปดาห์ทุกวันอาทิตย์ (ฝึกกี่วัน กี่คำ)
- เตือนครั้งที่ 2 ตอน 22:00 ถ้ายังไม่ฝึก
