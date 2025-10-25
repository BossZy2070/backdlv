const express = require('express');
const db = require('../dbconnect'); // เชื่อมต่อฐานข้อมูล mysql2/promise pool

const router = express.Router();

// API สำหรับดึงข้อมูล users ทั้งหมด (รองรับการกรอง user ที่ต้องการจะยกเว้นโดยส่ง excludeUserId)
router.get('/all', async (req, res) => {
  const excludeUserId = req.query.excludeUserId; // optional
  try {
    let query = 'SELECT user_id, name, phone, address, image FROM user WHERE user_type = "user"';
    const params = [];

    if (excludeUserId) {
      query += ' AND user_id != ?';
      params.push(excludeUserId);
    }

    query += ' ORDER BY name';

    const [results] = await db.query(query, params);
    return res.status(200).json(results);
  } catch (err) {
    console.error('Error fetching all users:', err);
    return res.status(500).json({ message: 'Error fetching users', error: err.message });
  }
});

// ฟังก์ชัน normalize เบอร์โทรศัพท์ - เอาเฉพาะตัวเลข
function normalizePhone(phone) {
  return phone.replace(/\D/g, '');
}

// API สำหรับค้นหาผู้ใช้จากเบอร์โทรศัพท์
router.get('/', async (req, res) => {
  const phone = req.query.phone; // รับเบอร์โทรศัพท์จาก query parameter
  const excludeUserId = req.query.excludeUserId; // optional

  if (!phone) {
    return res.status(400).json({ message: 'Phone number is required' });
  }

  // normalize เบอร์โทรที่ส่งมา
  const normalizedPhone = normalizePhone(phone);
  console.log(`Search request - Original: ${phone}, Normalized: ${normalizedPhone}, excludeUserId: ${excludeUserId}`);

  try {
    // ยืดหยุ่นสำหรับการค้นหา: เทียบตรงหรือค้นหาแบบ contains
    let query = 'SELECT user_id, name, phone, address, image FROM user WHERE user_type = "user" AND (phone = ? OR ? LIKE CONCAT("%", phone, "%") OR phone LIKE CONCAT("%", ?, "%"))';
    const params = [phone, normalizedPhone, normalizedPhone];

    if (excludeUserId) {
      query += ' AND user_id != ?';
      params.push(excludeUserId);
    }

    const [results] = await db.query(query, params);

    if (!results || results.length === 0) {
      return res.status(404).json({ message: 'No customer found for this phone number' });
    }

    // ส่งผลลัพธ์ทั้งหมดกลับไป (อาจมีผู้ใช้หลายรายการที่ match)
    return res.status(200).json(results);
  } catch (err) {
    console.error('Error querying database:', err);
    return res.status(500).json({ message: 'Error searching for customer', error: err.message });
  }
});

module.exports = router;
