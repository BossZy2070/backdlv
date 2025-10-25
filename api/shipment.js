const express = require('express');
const db = require('../dbconnect'); // mysql2/promise pool
const router = express.Router();

// 1. Import ที่จำเป็นสำหรับจัดการไฟล์
const multer = require('multer');
const path = require('path');

// 2. ตั้งค่า Multer (ตัวจัดการไฟล์อัปโหลด)
const storage = multer.diskStorage({
  // กำหนดโฟลเดอร์ที่จะใช้บันทึกไฟล์
  destination: function (req, file, cb) {
    // ‼️ สำคัญ: คุณต้องสร้างโฟลเดอร์ public/images/shipments ในโปรเจกต์ Backend ของคุณก่อน!
    cb(null, 'public/shipment_img');
  },
  // กำหนดชื่อไฟล์ใหม่ที่ไม่ซ้ำกัน
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'shipment-' + uniqueSuffix + path.extname(file.originalname));
  },
});

// สร้าง middleware ของ multer
const upload = multer({
  storage: storage,
});

// Helper: ค้นหา user_id จากข้อมูลที่อาจเป็น เบอร์, ชื่อ, หรือ id
async function resolveUserId(identifier, conn) {
  if (!identifier) return null;

  if (/^\d+$/.test(String(identifier).trim())) {
    const [rows] = await conn.query(
      'SELECT user_id FROM `user` WHERE user_id = ? LIMIT 1',
      [identifier]
    );
    if (rows.length) return rows[0].user_id;
  }

  const [byPhone] = await conn.query(
    'SELECT user_id FROM `user` WHERE phone = ? LIMIT 1',
    [identifier]
  );
  if (byPhone.length) return byPhone[0].user_id;

  const [byName] = await conn.query(
    'SELECT user_id FROM `user` WHERE name = ? LIMIT 1',
    [identifier]
  );
  if (byName.length) return byName[0].user_id;

  return null;
}

// Helper: สร้าง user ใหม่แบบง่ายๆ
async function createUser({
  name = null,
  phone = null
}, conn) {
  const [result] = await conn.query(
    'INSERT INTO `user` (phone, name, password, user_type) VALUES (?, ?, ?, ?)',
    [phone || null, name || null, '', 'user']
  );
  return result.insertId;
}

// Helper: ตรวจสอบ/สร้าง sender และคืนค่า sen_id
async function ensureSender(user_id, conn) {
  const [rows] = await conn.query(
    'SELECT sen_id FROM sender WHERE user_id = ? LIMIT 1',
    [user_id]
  );
  if (rows.length) return rows[0].sen_id;
  const [result] = await conn.query('INSERT INTO sender (user_id) VALUES (?)', [
    user_id,
  ]);
  return result.insertId;
}

// Helper: ตรวจสอบ/สร้าง receiver และคืนค่า rc_id
async function ensureReceiver(user_id, conn) {
  const [rows] = await conn.query(
    'SELECT rc_id FROM receiver WHERE user_id = ? LIMIT 1',
    [user_id]
  );
  if (rows.length) return rows[0].rc_id;
  const [result] = await conn.query(
    'INSERT INTO receiver (user_id) VALUES (?)',
    [user_id]
  );
  return result.insertId;
}

// POST /create - Endpoint สำหรับสร้าง shipment ใหม่พร้อมอัปโหลดรูป
// 3. เพิ่ม middleware `upload.single('image')` เข้าไป
router.post('/create', upload.single('image'), async (req, res) => {
  // ข้อมูล Text จะอยู่ใน req.body
  const {
    productName,
    productDetails,
    address,
    gps_latitude,
    gps_longitude,
    from,
    to,
  } = req.body || {};
  // ข้อมูลไฟล์ที่อัปโหลดจะอยู่ใน req.file
  const imageFile = req.file;

  if (!productName || !address || !from || !to) {
    return res.status(400).json({
      message: 'Missing required fields. Required: productName, address, from, to',
    });
  }

  // 4. ตรวจสอบว่ามีการส่งไฟล์รูปภาพมาด้วยหรือไม่
  if (!imageFile) {
    return res.status(400).json({
      message: 'Image file is required.',
    });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    // ส่วนของการจัดการ user, sender, receiver เหมือนเดิม
    let senderUserId = await resolveUserId(from, conn);
    let receiverUserId = await resolveUserId(to, conn);

    if (!senderUserId) {
      const maybePhone = /^\+?\d{3,}$/.test(String(from)) ? String(from) : null;
      senderUserId = await createUser({
          name: maybePhone ? null : String(from),
          phone: maybePhone,
        },
        conn
      );
    }

    if (!receiverUserId) {
      const maybePhone = /^\+?\d{3,}$/.test(String(to)) ? String(to) : null;
      receiverUserId = await createUser({
          name: maybePhone ? null : String(to),
          phone: maybePhone,
        },
        conn
      );
    }

    const senderId = await ensureSender(senderUserId, conn);
    const receiverId = await ensureReceiver(receiverUserId, conn);

    const imagePathForDb = path
      .join('shipment_img', imageFile.filename)
      .replace(/\\/g, '/');


    const insertQuery = `INSERT INTO shipment (sender_id, receiver_id, name, detail, img_sm, address, status, gps_latitude, gps_longitude) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const status = 'รอไรเดอร์รับงาน';

    const [insertResult] = await conn.query(insertQuery, [
      senderId,
      receiverId,
      productName,
      productDetails || null,
      imagePathForDb,
      address,
      status,
      gps_latitude || null, // เพิ่ม lat
      gps_longitude || null, // เพิ่ม long
    ]);

    await conn.commit();

    return res.status(201).json({
      message: 'Shipment created successfully',
      shipmentId: insertResult.insertId,
    });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Error creating shipment:', err);
    return res.status(500).json({
      message: 'Error creating shipment',
      error: err.message,
    });
  } finally {
    if (conn) conn.release();
  }
});

// เริ่มส่งของ: อัปเดตสถานะเป็น 'กำลังส่งสินค้า'
/**
 * @route   POST /api/rider/start-delivery
 * @body    { shipment_id }
 * @desc    Update shipment.status = 'กำลังส่งสินค้า'
 */
router.post("/start-delivery", async (req, res) => {
  const { shipment_id } = req.body;
  if (!shipment_id) {
    return res.status(400).json({ message: "invalid payload" });
  }
  try {
    await db.query(
      `UPDATE shipment SET status = 'กำลังส่งสินค้า' WHERE sm_id = ?`,
      [shipment_id]
    );
    return res.json({ ok: true });
  } catch (e) {
    console.error("start-delivery error:", e);
    return res.status(500).json({ message: "server error" });
  }
});


module.exports = router;