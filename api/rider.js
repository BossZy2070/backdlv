const express = require("express");
const db = require("../dbconnect"); // สมมติว่าไฟล์นี้ export connection pool ออกมา
const router = express.Router();

router.use(express.json());
router.use(express.urlencoded({
    extended: true
}));

async function getRiderIdByUserId(connOrPool, user_id) {
  const [rows] = await connOrPool.query(
    'SELECT rider_id FROM rider WHERE user_id=? LIMIT 1',
    [user_id]
  );
  return rows.length ? rows[0].rider_id : null;
}


/**
 * @route   GET /api/rider/pending-shipments
 * @desc    ดึงข้อมูลการจัดส่งทั้งหมดที่มีสถานะ 'Pending' พร้อมชื่อผู้ส่งและผู้รับ (แก้ไขตาม Schema ใหม่)
 * @access  Public
 */
router.get("/pending-shipments", async (req, res) => {

    const sqlQuery = `
        SELECT
            s.sm_id,
            s.name AS shipment_name,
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
            s.status = 'รอไรเดอร์รับงาน'
        ORDER BY
            s.created_at DESC;
    `;

    try {
        const [results] = await db.query(sqlQuery);
        res.json(results);
    } catch (error) {
        console.error("Database Error:", error);
        res.status(500).json({
            message: "เกิดข้อผิดพลาดในการดึงข้อมูลจากฐานข้อมูล"
        });
    }
});

/**
 * @route   GET /api/rider/shipment-details/:id
 * @desc    ดึงข้อมูล shipment 1 ชิ้น พร้อมชื่อและที่อยู่ของผู้ส่ง/ผู้รับ
 * @access  Public
 */
router.get("/shipment-details/:id", async (req, res) => {
    const {
        id
    } = req.params; // ดึง sm_id ที่ส่งมาทาง URL

    const sqlQuery = `
        SELECT
            s.sm_id,
            s.name AS shipment_name,
            s.detail AS shipment_detail,
            s.img_sm AS shipment_image_url,
            s.address AS receiver_address,
            s.gps_latitude AS receiver_lat,
            s.gps_longitude AS receiver_lon,
            sender_user.name AS sender_name,
            sender_user.address AS sender_address,
            sender_user.gps_latitude AS sender_lat,
            sender_user.gps_longitude AS sender_lon,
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
            s.sm_id = ?;
    `;

    try {
        const [results] = await db.query(sqlQuery, [id]);

        if (results.length > 0) {
            res.json(results[0]); // ส่งข้อมูลกลับไปแค่ object เดียว (ไม่ใช่ array)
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

// รับงาน: อัปเดตสถานะ + บันทึกพิกัดแรก
/**
 * @route   POST /api/rider/accept
 * @body    { shipment_id, gps_latitude, gps_longitude }
 * @desc    Update shipment.status = 'กำลังมารับสินค้า' และ insert ลง shipmentstatus 1 แถว
 */
router.post("/accept", async (req, res) => {
    const {
        shipment_id,
        gps_latitude,
        gps_longitude
    } = req.body;

    if (!shipment_id || gps_latitude == null || gps_longitude == null) {
        return res.status(400).json({
            message: "invalid payload"
        });
    }

    const conn = await db.getConnection(); // ถ้าใช้ mysql2 pool
    try {
        await conn.beginTransaction();

        // 1) update status
        await conn.query(
            `UPDATE shipment SET status = 'กำลังมารับสินค้า' WHERE sm_id = ?`,
            [shipment_id]
        );

        // 2) insert first status row
        await conn.query(
            `INSERT INTO shipmentstatus (shipment_id, gps_latitude, gps_longitude)
       VALUES (?, ?, ?)`,
            [shipment_id, gps_latitude, gps_longitude]
        );

        await conn.commit();
        return res.json({
            ok: true
        });
    } catch (e) {
        await conn.rollback();
        console.error("accept error:", e);
        return res.status(500).json({
            message: "server error"
        });
    } finally {
        conn.release();
    }
});

// Tracking: แทรกพิกัดทุกครั้งที่เรียก (ทุกๆ ~3 วินาทีจากแอป)
/**
 * @route   POST /api/rider/track
 * @body    { shipment_id, gps_latitude, gps_longitude }
 * @desc    Insert แถวใหม่ลง shipmentstatus (status_timestamp เป็น CURRENT_TIMESTAMP)
 */
router.post("/track", async (req, res) => {
    const {
        shipment_id,
        gps_latitude,
        gps_longitude
    } = req.body;

    if (!shipment_id || gps_latitude == null || gps_longitude == null) {
        return res.status(400).json({
            message: "invalid payload"
        });
    }

    try {
        await db.query(
            `INSERT INTO shipmentstatus (shipment_id, gps_latitude, gps_longitude)
       VALUES (?, ?, ?)`,
            [shipment_id, gps_latitude, gps_longitude]
        );

        return res.json({
            ok: true
        });
    } catch (e) {
        console.error("track error:", e);
        return res.status(500).json({
            message: "server error"
        });
    }
});

// เริ่มส่งของ: อัปเดตสถานะเป็น 'กำลังส่งสินค้า'
/**
 * @route   POST /rider/start-delivery
 * @body    { shipment_id }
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

// จบงาน: อัปเดตสถานะเป็น 'จัดส่งสำเร็จ'
/**
 * @route   POST /rider/finish-delivery
 * @body    { shipment_id }
 */
router.post("/finish-delivery", async (req, res) => {
  const { shipment_id } = req.body;
  if (!shipment_id) {
    return res.status(400).json({ message: "invalid payload" });
  }
  try {
    await db.query(
      `UPDATE shipment SET status = 'จัดส่งสำเร็จ' WHERE sm_id = ?`,
      [shipment_id]
    );
    return res.json({ ok: true });
  } catch (e) {
    console.error("finish-delivery error:", e);
    return res.status(500).json({ message: "server error" });
  }
});


module.exports = router;

