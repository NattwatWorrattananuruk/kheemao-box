# Checkpoint: cloud → dashboard

## 1. Firebase Console (ทำครั้งเดียว)
1. สร้างโปรเจกต์ → **Build → Firestore Database → Create database** (production mode, region `asia-southeast1`)
2. **Project settings → General → Your apps → Web (</>)** → คัดลอกค่า config
3. **Project settings → Service accounts → Generate new private key** → เก็บไฟล์ JSON ไว้นอกโฟลเดอร์โปรเจกต์ เช่น `C:/keys/` (ห้าม commit)

## 2. ตั้งค่าไฟล์ในเครื่อง (ไม่ถูก commit)
`dashboard/.env.local`
```
VITE_DATA_SOURCE=firebase
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=<project>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<project>
VITE_FIREBASE_APP_ID=...
```
`bridge/.env`
```
GOOGLE_APPLICATION_CREDENTIALS=C:/keys/<ไฟล์ key>.json
```

## 3. Deploy rules + hosting (ทำแล้ว 20 พ.ย.)
Rules (ใช้ service account ไม่ต้อง login):
```
cd bridge
node --env-file=.env deploy-rules.js
```
Hosting:
```
npm --prefix dashboard run build
$env:GOOGLE_APPLICATION_CREDENTIALS="C:/keys/embedded-285da-firebase-adminsdk-fbsvc-dace348f21.json"; npx firebase-tools@14 deploy --only hosting --project embedded-285da
```
URL: https://embedded-285da.web.app

## 4. รัน bridge
```
cd bridge
npm run mock      # จำลอง gateway → Firestore (สั่งด้วยปุ่ม)
npm run auto      # เป่าสุ่มอัตโนมัติทุก 15 วินาที
```
ปุ่มในเทอร์มินัล: `c` เช็กอินกุญแจ · `a` เป่ามีแอลกอฮอล์ · `n` ไม่มีแอลกอฮอล์ · `f` พัดลม · `s` สเปรย์ · `m` น้ำยาบ้วนปาก · `b` สุ่ม

เมื่อ gateway จริงส่ง MQTT ได้: ตั้ง `MQTT_URL` ใน `bridge/.env` แล้ว `npm run mqtt`
หัวข้อ MQTT: `kheemao/node/<node_id>/telemetry`, `kheemao/gateway/blow`, `kheemao/gateway/slot` (รูปแบบใน `dashboard/src/data/contract.md`)

## 5. ช็อตในคลิป (~45 วินาที)
1. แบ่งจอ: ซ้าย Firestore Console (collection `blows`), ขวา `https://<project>.web.app`
2. กด `a` ในเทอร์มินัล → เอกสารใหม่ขึ้นใน `blows` → แดชบอร์ดขึ้น "Over limit" และกราฟลมเป่า
3. กด `n` กับแขกที่ใกล้ผ่าน → "Clear" → latch เปิด 10 วิ → แถบกลายเป็น Collected
4. ชี้ `node_id` ในเอกสาร, ป้าย SIM ของ node-02/03, ตัวเลข "Cloud → dashboard, measured"
5. พูดตรงๆ ว่าตอนนี้ gateway จำลองด้วย bridge (แดชบอร์ดขึ้นป้ายนี้ให้อัตโนมัติ)

## ข้อควรระวัง
- โหมด mock ล้าง collection `guests`, `slots`, `blows`, `nodes` ทุกครั้งที่เริ่ม
- Free plan เขียนได้ 20,000 ครั้ง/วัน; bridge เขียน node ทุก 5 วินาที (~2,200 ครั้ง/ชม.) พอสำหรับอัดคลิป แต่อย่าเปิดทิ้งไว้ทั้งวัน
