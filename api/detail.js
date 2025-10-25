//api/detail.js
const express = require('express');
const db = require('../dbconnect');
const router = express.Router();

/**
 * @route   GET /api/detail/shipment/:id
 * @desc    ดึงข้อมูล Shipment 1 ชิ้น พร้อมข้อมูลผู้ส่ง/ผู้รับ
 * @access  Public
 */
router.get('/shipment/:id', async (req, res) => {
    const {
        id
    } = req.params;

    if (!id || isNaN(id)) { // ตรวจสอบว่า id ถูกส่งมาและเป็นตัวเลข
        return res.status(400).json({
            message: 'Valid Shipment ID is required'
        });
    }

    // คำสั่ง SQL ที่ JOIN ทุกตารางและเลือกข้อมูลที่ต้องการทั้งหมด
    const sqlQuery = `
        SELECT
            s.sm_id,
            s.status,
            s.created_at,
            s.name AS shipment_name,
            s.detail AS shipment_detail,
            s.img_sm AS shipment_image_path, -- เปลี่ยนชื่อเพื่อให้รู้ว่าเป็น path
            s.address AS receiver_delivery_address, -- ที่อยู่จัดส่งจาก shipment
            sender_user.name AS sender_name,
            sender_user.address AS sender_home_address,
            sender_user.phone AS sender_phone,
            receiver_user.name AS receiver_name,
            receiver_user.phone AS receiver_phone
        FROM
            shipment AS s
        LEFT JOIN -- ใช้ LEFT JOIN เผื่อกรณีไม่มีข้อมูลใน sender/receiver/user
            sender AS sender_table ON s.sender_id = sender_table.sen_id
        LEFT JOIN
            user AS sender_user ON sender_table.user_id = sender_user.user_id
        LEFT JOIN
            receiver AS receiver_table ON s.receiver_id = receiver_table.rc_id
        LEFT JOIN
            user AS receiver_user ON receiver_table.user_id = receiver_user.user_id
        WHERE
            s.sm_id = ?; -- ค้นหาจาก sm_id ที่ได้รับมา
    `;

    try {
        const [results] = await db.query(sqlQuery, [id]);

        if (results.length > 0) {
            const shipmentData = results[0];

            // --- จัดการ URL รูปภาพ ---
            // สมมติว่า img_sm เก็บ path เช่น 'shipment_img/abc.jpg'
            // และเซิร์ฟเวอร์รันอยู่ที่ http://yourdomain.com:3000
            // คุณต้องแก้ baseImageUrl ให้ตรงกับ URL จริงของคุณ
            const baseImageUrl = `${req.protocol}://${req.get('host')}/`; // e.g., http://localhost:3000/
            shipmentData.shipment_image_url = shipmentData.shipment_image_path ?
                baseImageUrl + shipmentData.shipment_image_path :
                null; // สร้าง URL เต็ม หรือ null ถ้าไม่มี path

            // --- จัดรูปแบบวันที่ ---
            if (shipmentData.created_at) {
                const date = new Date(shipmentData.created_at);
                // Format: DD/MM/YYYY (เพิ่ม 1 ให้เดือนเพราะ getMonth() เริ่มจาก 0)
                shipmentData.formatted_created_at = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
            } else {
                shipmentData.formatted_created_at = 'N/A';
            }

            // --- รวมที่อยู่และเบอร์โทร ---
            shipmentData.sender_full_address = `${shipmentData.sender_home_address || 'ไม่มีที่อยู่'} ${shipmentData.sender_phone || ''}`.trim();
            // ที่อยู่ผู้รับใช้ receiver_delivery_address จาก shipment + เบอร์โทรผู้รับจาก user
            shipmentData.receiver_full_address = `${shipmentData.receiver_delivery_address || 'ไม่มีที่อยู่'} ${shipmentData.receiver_phone || ''}`.trim();


            res.json(shipmentData); // ส่งข้อมูล object เดียวกลับไป
        } else {
            res.status(404).json({
                message: "ไม่พบข้อมูล shipment นี้"
            });
        }
    } catch (error) {
        console.error("Database Error:", error);
        res.status(500).json({
            message: "เกิดข้อผิดพลาดในการดึงข้อมูลจากฐานข้อมูล"
        });
    }
});

module.exports = router;