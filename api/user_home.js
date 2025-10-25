//api/user_home.js
const express = require('express');
const db = require('../dbconnect');
const router = express.Router();

/**
 * @route   GET /api/user_home/my-shipments/:userId
 * @desc    ดึงข้อมูล Shipment ทั้งหมดที่ user คนนั้นเป็นผู้ส่งหรือผู้รับ
 * @access  Public
 */
router.get('/my-shipments/:userId', async (req, res) => {
    const { userId } = req.params;

    if (!userId) {
        return res.status(400).json({ message: 'User ID is required' });
    }

    // คำสั่ง SQL ที่ JOIN ทุกตารางที่เกี่ยวข้อง
    const sqlQuery = `
        SELECT
            s.sm_id,
            s.name AS shipment_name,
            s.status,
            sender_user.name AS sender_name,
            receiver_user.name AS receiver_name
        FROM
            shipment AS s
        JOIN
            sender AS sender_table ON s.sender_id = sender_table.sen_id
        JOIN
            user AS sender_user ON sender_table.user_id = sender_user.user_id
        JOIN
            receiver AS receiver_table ON s.receiver_id = receiver_table.rc_id
        JOIN
            user AS receiver_user ON receiver_table.user_id = receiver_user.user_id
        WHERE
            sender_table.user_id = ? OR receiver_table.user_id = ?
        ORDER BY
            s.created_at DESC;
    `;

    try {
        // ส่ง userId เข้าไปใน Query 2 ครั้ง (สำหรับ OR condition)
        const [results] = await db.query(sqlQuery, [userId, userId]);
        res.json(results);
    } catch (error) {
        console.error("Database Error:", error);
        res.status(500).json({
            message: "เกิดข้อผิดพลาดในการดึงข้อมูลจากฐานข้อมูล"
        });
    }
});

module.exports = router;