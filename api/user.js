const express = require("express");
const db = require("../dbconnect"); // mysql2/promise pool
const router = express.Router();
const multer = require('multer');
const path = require('path');

// --- Multer Storage for Profile Images ---
const profileStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'public/profile_img'); // โฟลเดอร์รูปโปรไฟล์
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const extension = path.extname(file.originalname);
        cb(null, 'profile-' + uniqueSuffix + extension); // ชื่อไฟล์รูปโปรไฟล์
    }
});
const uploadProfile = multer({
    storage: profileStorage
}).single('profileImage'); // Middleware สำหรับรูปโปรไฟล์

// --- 📍 Multer Storage for Vehicle Images ---
const vehicleStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'public/vehicle_img'); // <--- โฟลเดอร์รูปรถ
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const extension = path.extname(file.originalname);
        cb(null, 'vehicle-' + uniqueSuffix + extension); // <--- ชื่อไฟล์รูปรถ
    }
});
const uploadVehicle = multer({
    storage: vehicleStorage
}).single('vehicleImage'); // <--- Middleware สำหรับรูปรถ (ใช้ field name 'vehicleImage')
// --- สิ้นสุดการตั้งค่า Multer ---


router.use(express.json());
router.use(express.urlencoded({
    extended: true
}));

// GET /user (โค้ดเดิม)
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM user");
        res.json(rows);
    } catch (err) {
        console.error("Error executing GET /user:", err);
        res.status(500).send("Error fetching data from user table");
    }
});

// POST /login (โค้ดเดิม)
router.post("/login", async (req, res) => {
    const {
        phone,
        password
    } = req.body;
    if (!phone || !password) {
        return res.status(400).json({
            status: false,
            message: "Phone and password are required"
        });
    }
    try {
        const [rows] = await db.query("SELECT user_id, name, phone, password, user_type FROM user WHERE phone = ?", [phone]);
        if (rows.length === 0) {
            return res.status(404).json({
                status: false,
                message: "User not found"
            });
        }
        const user = rows[0];
        if (user.password !== password) {
            return res.status(400).json({
                status: false,
                message: "Invalid password"
            });
        }
        res.json({
            status: true,
            message: "Login successful!",
            user: {
                user_id: user.user_id,
                name: user.name,
                phone: user.phone,
                user_type: user.user_type,
            },
            session_token: "dummy-session-token",
        });
    } catch (err) {
        console.error("Error executing POST /login:", err);
        res.status(500).json({
            status: false,
            message: "Error fetching user data"
        });
    }
});

// POST /upload_profile (โค้ดเดิม)
router.post("/upload_profile", (req, res) => {
    uploadProfile(req, res, function (err) { // <--- ใช้ uploadProfile middleware
        if (err instanceof multer.MulterError) {
            console.error("Multer error uploading profile:", err);
            return res.status(500).json({
                status: false,
                message: "Error uploading image (Multer)"
            });
        } else if (err) {
            console.error("Unknown error uploading profile:", err);
            return res.status(500).json({
                status: false,
                message: "Error uploading image (Unknown)"
            });
        }
        if (!req.file) {
            return res.status(400).json({
                status: false,
                message: "No image file provided"
            });
        }
        const relativePath = path.join('profile_img', req.file.filename).replace(/\\/g, "/");
        console.log("Profile image uploaded:", relativePath);
        res.status(200).json({
            status: true,
            message: "Image uploaded successfully",
            filePath: relativePath
        });
    });
});

// --- 📍 เพิ่ม Route ใหม่สำหรับ Upload รูปรถ ---
router.post("/upload_vehicle", (req, res) => {
    uploadVehicle(req, res, function (err) { // <--- ใช้ uploadVehicle middleware
        if (err instanceof multer.MulterError) {
            console.error("Multer error uploading vehicle:", err);
            return res.status(500).json({
                status: false,
                message: "Error uploading vehicle image (Multer)"
            });
        } else if (err) {
            console.error("Unknown error uploading vehicle:", err);
            return res.status(500).json({
                status: false,
                message: "Error uploading vehicle image (Unknown)"
            });
        }

        if (!req.file) {
            return res.status(400).json({
                status: false,
                message: "No vehicle image file provided"
            });
        }

        // สร้าง path ที่จะส่งกลับ (relative path)
        const relativePath = path.join('vehicle_img', req.file.filename).replace(/\\/g, "/"); // ใช้ folder vehicle_img

        console.log("Vehicle image uploaded:", relativePath);
        // ส่ง path กลับไปใน field 'filePath'
        res.status(200).json({
            status: true,
            message: "Vehicle image uploaded successfully",
            filePath: relativePath
        });
    });
});
// --- สิ้นสุด Route Upload รูปรถ ---


// POST /register/user (โค้ดเดิมที่แก้แล้ว)
router.post("/register/user", async (req, res) => {
    // ดึงข้อมูลจาก body (เหมือนเดิม)
    const {
        name,
        phone,
        address,
        password,
        gps_latitude,
        gps_longitude,
        image // path รูปโปรไฟล์
    } = req.body;

    // ตรวจสอบข้อมูล (เหมือนเดิม)
    if (!name || !phone || !address || !password) {
        return res.status(400).json({
            status: false,
            message: "Name, phone, address, and password are required"
        });
    }

    // --- 📍 เริ่ม Transaction (ถ้า Database รองรับ) ---
    let connection; // ประกาศ connection นอก try block
    try {
        connection = await db.getConnection(); // ดึง connection จาก pool
        await connection.beginTransaction(); // เริ่ม Transaction

        const userType = 'user';

        // ตรวจสอบ phone ซ้ำ (เหมือนเดิม)
        const [existingUser] = await connection.query("SELECT user_id FROM user WHERE phone = ?", [phone]);
        if (existingUser.length > 0) {
            await connection.rollback(); // Rollback transaction
            connection.release(); // คืน connection
            return res.status(400).json({
                status: false,
                message: "Phone number is already registered"
            });
        }

        // --- 1. Insert ข้อมูลลงตาราง user ---
        const [userResult] = await connection.query(
            "INSERT INTO user (name, phone, address, password, user_type, gps_latitude, gps_longitude, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [name, phone, address, password, userType, gps_latitude, gps_longitude, image]
        );

        // --- 2. ดึง user_id ที่เพิ่งสร้าง ---
        const newUserId = userResult.insertId;
        if (!newUserId) {
            throw new Error("Failed to get insertId after user insert."); // เพิ่ม error check
        }


        // --- 3. Insert ข้อมูลลงตาราง address ---
        // ตรวจสอบว่ามีข้อมูล address และ gps ก่อน insert (อาจจะเป็น optional)
        if (address && gps_latitude != null && gps_longitude != null) {
            await connection.query(
                // ตรวจสอบชื่อคอลัมน์ให้ตรงกับ table address (address_name, gps_latitude, gps_longitude)
                "INSERT INTO address (user_id, address_name, gps_latitude, gps_longitude) VALUES (?, ?, ?, ?)",
                [newUserId, address, gps_latitude, gps_longitude] // ใช้ newUserId และข้อมูล address จาก req.body
            );
        } else {
            console.warn(`Skipping address insert for user ${newUserId} due to missing data.`);
            // อาจจะ log หรือจัดการกรณีที่ข้อมูล address ไม่ครบ
        }


        // --- 4. Commit Transaction ---
        await connection.commit();
        connection.release(); // คืน connection

        res.status(201).json({
            status: true,
            message: "User and address registered successfully" // แก้ไข message
        });

    } catch (err) {
        console.error("Error executing POST /register/user:", err);
        // --- 5. Rollback Transaction ถ้าเกิด Error ---
        if (connection) {
            await connection.rollback();
            connection.release(); // คืน connection แม้จะเกิด error
        }

        res.status(500).json({
            status: false,
            message: "Error registering user",
            error: err.message // ส่งรายละเอียด error กลับไป (optional)
        });
    }
});

// POST /register/rider -> ลงทะเบียน rider ใหม่ (แก้ไข)
router.post("/register/rider", async (req, res) => {
    // --- 📍 เพิ่ม vehicle_image ในการดึงค่า ---
    const {
        name,
        phone,
        password,
        license_plate,
        image, // path รูปโปรไฟล์ (จาก upload_profile)
        vehicle_image // path รูปรถ (จาก upload_vehicle)
    } = req.body;

    // ตรวจสอบข้อมูลหลัก (รูปไม่บังคับ)
    if (!name || !phone || !password || !license_plate) {
        return res.status(400).json({
            status: false,
            message: "Name, phone, password, and license plate are required"
        });
    }

    try {
        const userType = 'rider';

        // ตรวจสอบ phone ซ้ำ (โค้ดเดิม)
        const [existingUser] = await db.query("SELECT * FROM user WHERE phone = ?", [phone]);
        if (existingUser.length > 0) {
            return res.status(400).json({
                status: false,
                message: "Phone number is already registered"
            });
        }

        // ตรวจสอบ license_plate ซ้ำ (โค้ดเดิม)
        const [existingLicensePlate] = await db.query("SELECT * FROM rider WHERE license_plate = ?", [license_plate]);
        if (existingLicensePlate.length > 0) {
            return res.status(400).json({
                status: false,
                message: "License plate is already registered"
            });
        }

        // Insert into user table (โค้ดเดิมที่แก้แล้ว)
        const [userResult] = await db.query(
            "INSERT INTO user (name, phone, password, user_type, image) VALUES (?, ?, ?, ?, ?)",
            [name, phone, password, userType, image]
        );

        const userId = userResult.insertId;

        // --- 📍 แก้ไข INSERT into rider table ให้เพิ่ม vehicle_image ---
        await db.query(
            "INSERT INTO rider (user_id, license_plate, vehicle_image) VALUES (?, ?, ?)", // เพิ่ม , vehicle_image และ ?
            [userId, license_plate, vehicle_image] // เพิ่ม , vehicle_image
        );
        // --- สิ้นสุดการแก้ไข ---


        console.log('Received rider data:', {
            name,
            phone,
            password,
            license_plate,
            image,
            vehicle_image
        }); // แสดง log ข้อมูลที่รับมา
        console.log('User Result:', userResult);

        res.status(201).json({
            status: true,
            message: "Rider registered successfully"
        });

    } catch (err) {
        console.error("Error executing POST /register/rider:", err);
        res.status(500).json({
            status: false,
            message: "Error registering rider",
            error: err.message
        });
    }
});

router.get('/addresses', async (req, res) => {
    const { phone } = req.query;

    if (!phone) {
        return res.status(400).json({ message: 'Phone number is required' });
    }

    let conn;
    try {
        conn = await db.getConnection();

        // 1. ค้นหา user_id จากเบอร์โทร
        // และดึง default_address (สมมติว่าคอลัมน์ในตาราง `user` ชื่อ `address`)
        const [userRows] = await conn.query('SELECT user_id, address as default_address FROM user WHERE phone = ? LIMIT 1', [phone]);
        
        if (userRows.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        const userId = userRows[0].user_id;
        const defaultAddressText = userRows[0].default_address;

        // 2. ค้นหาที่อยู่ทั้งหมดจากตาราง address ที่เชื่อมกับ user_id
        // FIX: ดึงคอลัมน์ให้ถูกต้องตามฐานข้อมูล
        const [addressRows] = await conn.query('SELECT address_id, user_id, address_name, gps_latitude, gps_longitude FROM address WHERE user_id = ?', [userId]);

        // จัดการข้อมูลเพื่อระบุว่าอันไหนคือที่อยู่ default
        const addresses = addressRows.map(addr => ({
            ...addr,
            // FIX: เปรียบเทียบ `addr.address_name` (จากตาราง address)
            // กับ `defaultAddressText` (จากตาราง user)
            is_default: addr.address_name === defaultAddressText ? 1 : 0
        }));

        // เรียงให้ที่อยู่ default ขึ้นก่อน
        addresses.sort((a, b) => b.is_default - a.is_default);

        return res.status(200).json({ addresses: addresses });

    } catch (err) {
        console.error('Error fetching user addresses:', err);
        return res.status(500).json({ message: 'Internal server error', error: err.message });
    } finally {
        if (conn) conn.release();
    }
});


module.exports = router;