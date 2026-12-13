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
