//api/address.js
const express = require('express');
const db = require('../dbconnect'); // ตรวจสอบว่า path ไปยัง dbconnect ถูกต้อง
const router = express.Router();

// Middleware สำหรับ parse JSON body
router.use(express.json());
router.use(express.urlencoded({
    extended: true
}));

// --- POST /address ---
// Endpoint สำหรับเพิ่มที่อยู่ใหม่
router.post('/', async (req, res) => {
    // 1. ดึงข้อมูลจาก request body
    const {
        user_id,
        address_name,
        gps_latitude,
        gps_longitude
    } = req.body;

    // 2. ตรวจสอบข้อมูลที่จำเป็น
    if (user_id == null || !address_name || gps_latitude == null || gps_longitude == null) {
        return res.status(400).json({
            status: false,
            message: "Missing required fields: user_id, address_name, gps_latitude, gps_longitude",
        });
    }

    // 2.1 แปลง user_id เป็น Integer
    const userIdInt = parseInt(user_id, 10);
    if (isNaN(userIdInt)) {
        return res.status(400).json({
            status: false,
            message: "Invalid user ID format."
        });
    }


    try {
        // 3. ตรวจสอบว่า user_id มีอยู่จริงในตาราง user
        const [users] = await db.query('SELECT user_id FROM user WHERE user_id = ?', [userIdInt]);
        if (users.length === 0) {
            return res.status(404).json({
                status: false,
                message: `User with user_id ${userIdInt} not found.`
            });
        }

        // 4. ทำการ INSERT ข้อมูลลงในตาราง address
        const [result] = await db.query(
            'INSERT INTO address (user_id, address_name, gps_latitude, gps_longitude) VALUES (?, ?, ?, ?)',
            [userIdInt, address_name, gps_latitude, gps_longitude]
        );

        // 5. ตรวจสอบผลลัพธ์การ INSERT
        if (result.affectedRows > 0) {
            res.status(201).json({
                status: true,
                message: "Address added successfully",
                address_id: result.insertId
            });
        } else {
            res.status(500).json({
                status: false,
                message: "Failed to add address, no rows affected."
            });
        }

    } catch (err) {
        // 6. จัดการ Error
        console.error("Error executing POST /address:", err);
        res.status(500).json({
            status: false,
            message: "Error adding address to database",
            error: err.message
        });
    }
});


// --- GET /address/user/:userId ---
// Endpoint สำหรับดึงรายการที่อยู่ทั้งหมดของผู้ใช้
router.get('/user/:userId', async (req, res) => {
    // 1. ดึง userId จาก URL parameter
    const userId = req.params.userId;

    // 2. ตรวจสอบและแปลง userId เป็น Integer
    const userIdInt = parseInt(userId, 10);
    if (isNaN(userIdInt)) {
        return res.status(400).json({
            status: false,
            message: "Invalid user ID format."
        });
    }

    try {
        // 3. Query ข้อมูลจากตาราง address
        const [addresses] = await db.query(
            'SELECT address_id, address_name, gps_latitude, gps_longitude FROM address WHERE user_id = ? ORDER BY address_id DESC',
            [userIdInt]
        );

        // 4. ส่งข้อมูลที่ได้กลับไป
        res.status(200).json(addresses);

    } catch (err) {
        // 5. จัดการ Error
        console.error(`Error executing GET /address/user/${userIdInt}:`, err);
        res.status(500).json({
            status: false,
            message: "Error fetching addresses from database",
            error: err.message
        });
    }
});

// --- PUT /address/update-user-profile/:userId ---  <-- ย้ายมาที่นี่และเปลี่ยน path เล็กน้อย
// Endpoint สำหรับอัปเดตที่อยู่หลักในโปรไฟล์ user (ตาราง user)
router.put('/update-user-profile/:userId', async (req, res) => {
    const userId = req.params.userId;
    // <-- CHANGED: รับ gps_latitude และ gps_longitude กลับเข้ามา
    const {
        address,
        gps_latitude,
        gps_longitude
    } = req.body;

    // <-- CHANGED: ตรวจสอบข้อมูลให้ครบถ้วน
    if (!userId || address === undefined || gps_latitude == null || gps_longitude == null) {
        return res.status(400).json({
            status: false,
            message: "Missing required fields: userId (in URL), address, gps_latitude, gps_longitude (in body)",
        });
    }

    const userIdInt = parseInt(userId, 10);
    if (isNaN(userIdInt)) {
        return res.status(400).json({
            status: false,
            message: "Invalid user ID format."
        });
    }

    try {
        // <-- CHANGED: อัปเดตทั้ง 3 คอลัมน์ในตาราง user
        const [result] = await db.query(
            'UPDATE user SET address = ?, gps_latitude = ?, gps_longitude = ? WHERE user_id = ?',
            [address, gps_latitude, gps_longitude, userIdInt] // <-- เพิ่มตัวแปรเข้าไป
        );

        if (result.affectedRows > 0) {
            res.status(200).json({
                status: true,
                message: "User profile address updated successfully",
            });
        } else {
            res.status(404).json({
                status: false,
                message: `User with user_id ${userIdInt} not found. No update occurred.`,
            });
        }
    } catch (err) {
        console.error(`Error executing PUT /address/update-user-profile/${userIdInt}:`, err);
        res.status(500).json({
            status: false,
            message: "Error updating user profile address in database",
            error: err.message
        });
    }
});



module.exports = router;