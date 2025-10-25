const express = require('express');
const db = require('../dbconnect');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();

// Helper function to create unique filenames
const generateUniqueFilename = (prefix, originalname, mimetype) => {
  const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
  let ext = path.extname(originalname);
  if (!ext && mimetype) {
    const m = mimetype.split('/').pop();
    ext = '.' + (m === 'jpeg' ? 'jpg' : m);
  }
  return `${prefix}-${uniqueSuffix}${ext}`;
};

// Configure multer for profile image uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, '../public/profile_img');
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, {
        recursive: true
      });
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    cb(null, generateUniqueFilename('profile', file.originalname, file.mimetype));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024
  }, // 5MB limit
  fileFilter: (req, file, cb) => {
    // ... (file filter logic - same as before) ...
    const mimetype = (file.mimetype || '').toLowerCase();
    const extFromName = path.extname(file.originalname || '').toLowerCase();
    const knownExts = ['.png', '.jpg', '.jpeg', '.webp', '.heic'];
    const allowedByMime = mimetype.startsWith('image/');
    const allowedByName = knownExts.includes(extFromName);
    const allowed = allowedByMime || allowedByName;
    if (allowed) {
      cb(null, true);
    } else {
      console.warn('Rejected upload: mimetype=', file.mimetype, 'originalname=', file.originalname);
      cb(new Error('Only image formats allowed!'));
    }
  }
});

// Multer storage for vehicle images
const vehicleStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, '../public/vehicle_img');
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, {
        recursive: true
      });
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    cb(null, generateUniqueFilename('vehicle', file.originalname, file.mimetype));
  }
});

const vehicleUpload = multer({
  storage: vehicleStorage,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    // ... (file filter logic - same as before) ...
    const mimetype = (file.mimetype || '').toLowerCase();
    const extFromName = path.extname(file.originalname || '').toLowerCase();
    const knownExts = ['.png', '.jpg', '.jpeg', '.webp', '.heic'];
    const allowedByMime = mimetype.startsWith('image/');
    const allowedByName = knownExts.includes(extFromName);
    const allowed = allowedByMime || allowedByName;
    if (allowed) {
      cb(null, true);
    } else {
      console.warn('Rejected vehicle upload: mimetype=', file.mimetype, 'originalname=', file.originalname);
      cb(new Error('Only image formats allowed!'));
    }
  }
});

router.use(express.json());

// API for uploading profile image (โค้ดเดิม)
router.post('/:userId/image', upload.single('profile_image'), async (req, res) => {
  const userId = req.params.userId;
  // --- (เพิ่มการแปลง userId เป็น Integer) ---
  const userIdInt = parseInt(userId, 10);
  if (isNaN(userIdInt)) {
    return res.status(400).json({
      status: false,
      message: "Invalid user ID format."
    });
  }
  try {
    if (!req.file) {
      return res.status(400).json({
        message: 'No file uploaded'
      });
    }
    const imagePathInDb = `profile_img/${req.file.filename}`;
    const imageUrlResponse = `/${imagePathInDb}`;

    // Delete old profile image if it exists
    const [oldImageResult] = await db.query('SELECT image FROM user WHERE user_id = ?', [userIdInt]); // ใช้ userIdInt
    if (oldImageResult && oldImageResult.length > 0 && oldImageResult[0].image) {
      const oldImagePath = path.join(__dirname, '../public', oldImageResult[0].image);
      if (fs.existsSync(oldImagePath)) {
        try {
          fs.unlinkSync(oldImagePath);
          console.log(`Deleted old profile image: ${oldImagePath}`);
        } catch (unlinkErr) {
          console.error(`Error deleting old profile image ${oldImagePath}:`, unlinkErr);
          // Decide if you want to proceed even if deletion fails
        }
      }
    }

    await db.query('UPDATE user SET image = ? WHERE user_id = ?', [imagePathInDb, userIdInt]); // ใช้ userIdInt
    res.status(200).json({
      message: 'Profile image uploaded successfully',
      imageUrl: imageUrlResponse
    });
  } catch (err) {
    console.error('Error uploading profile image:', err);
    res.status(500).json({
      message: 'Error uploading profile image',
      error: err.message
    });
  }
});

// API for uploading vehicle image (โค้ดเดิม)
router.post('/:userId/vehicle', vehicleUpload.single('vehicle_image'), async (req, res) => {
  const userId = req.params.userId;
  // --- (เพิ่มการแปลง userId เป็น Integer) ---
  const userIdInt = parseInt(userId, 10);
  if (isNaN(userIdInt)) {
    return res.status(400).json({
      status: false,
      message: "Invalid user ID format."
    });
  }
  try {
    if (!req.file) {
      return res.status(400).json({
        message: 'No file uploaded'
      });
    }
    const vehiclePathInDb = `vehicle_img/${req.file.filename}`;
    const vehicleUrlResponse = `/${vehiclePathInDb}`;

    // Delete old vehicle image if it exists
    const [oldVehicleResult] = await db.query('SELECT vehicle_image FROM rider WHERE user_id = ?', [userIdInt]); // ใช้ userIdInt
    if (oldVehicleResult && oldVehicleResult.length > 0 && oldVehicleResult[0].vehicle_image) {
      const oldVehicleImagePath = path.join(__dirname, '../public', oldVehicleResult[0].vehicle_image);
      if (fs.existsSync(oldVehicleImagePath)) {
        try {
          fs.unlinkSync(oldVehicleImagePath);
          console.log(`Deleted old vehicle image: ${oldVehicleImagePath}`);
        } catch (unlinkErr) {
          console.error(`Error deleting old vehicle image ${oldVehicleImagePath}:`, unlinkErr);
          // Decide if you want to proceed even if deletion fails
        }
      }
    }

    const [rcheck] = await db.query('SELECT * FROM rider WHERE user_id = ?', [userIdInt]); // ใช้ userIdInt
    if (!rcheck || rcheck.length === 0) {
      return res.status(404).json({
        message: 'Rider not found'
      });
    }

    await db.query('UPDATE rider SET vehicle_image = ? WHERE user_id = ?', [vehiclePathInDb, userIdInt]); // ใช้ userIdInt
    res.status(200).json({
      message: 'Vehicle image uploaded successfully',
      imageUrl: vehicleUrlResponse
    });
  } catch (err) {
    console.error('Error uploading vehicle image:', err);
    res.status(500).json({
      message: 'Error uploading vehicle image',
      error: err.message
    });
  }
});


// --- API สำหรับดึงข้อมูลโปรไฟล์ (GET /profile/:userId - ไม่เปลี่ยนแปลง) ---
router.get('/:userId', async (req, res) => {
  const userId = req.params.userId;
  // --- (เพิ่มการแปลง userId เป็น Integer) ---
  const userIdInt = parseInt(userId, 10);
  if (isNaN(userIdInt)) {
    return res.status(400).json({
      status: false,
      message: "Invalid user ID format."
    });
  }
  try {
    const [users] = await db.query(
      'SELECT user_id, name, phone, address, password, user_type, image, gps_latitude, gps_longitude FROM user WHERE user_id = ?', // เพิ่ม lat, lng ด้วย
      [userIdInt] // ใช้ userIdInt
    );
    if (users.length === 0) {
      return res.status(404).json({
        message: 'User not found'
      });
    }
    const user = users[0];

    let rider = null;
    let licensePlate = null;
    let vehicleImageUrl = null;

    if (user.user_type === 'rider') {
      const [riders] = await db.query(
        'SELECT license_plate, vehicle_image FROM rider WHERE user_id = ?',
        [userIdInt] // ใช้ userIdInt
      );
      if (riders.length > 0) {
        rider = riders[0];
        licensePlate = rider.license_plate;
        vehicleImageUrl = rider.vehicle_image ? `/${rider.vehicle_image}` : null;
      }
    }

    const profileImageUrl = user.image ? `/${user.image}` : null;

    const responseData = {
      user_id: user.user_id,
      name: user.name,
      phone: user.phone,
      address: user.address, // ส่ง address ที่ user เลือกไว้ล่าสุด
      gps_latitude: user.gps_latitude, // ส่ง lat ที่ user เลือกไว้ล่าสุด
      gps_longitude: user.gps_longitude, // ส่ง lng ที่ user เลือกไว้ล่าสุด
      password: user.password, // พิจารณาความปลอดภัย
      profileImage: profileImageUrl,
      isRider: user.user_type === 'rider',
      licensePlate: licensePlate,
      vehicleImage: vehicleImageUrl
    };

    res.status(200).json(responseData);
  } catch (err) {
    console.error('Error fetching user profile:', err);
    res.status(500).json({
      message: 'Error fetching user profile',
      error: err.message
    });
  }
});


// --- 📍 จุดแก้ไข: API สำหรับอัปเดตข้อมูลโปรไฟล์ (PUT /profile/:userId) ---
router.put('/:userId', async (req, res) => {
  const userId = req.params.userId;
  // --- (เพิ่มการแปลง userId เป็น Integer) ---
  const userIdInt = parseInt(userId, 10);
  if (isNaN(userIdInt)) {
    return res.status(400).json({
      status: false,
      message: "Invalid user ID format."
    });
  }
  // ดึงข้อมูล (ไม่รวม address)
  const {
    name,
    phone,
    // address, // <-- ลบ address ออกจากตรงนี้
    password,
    licensePlate
  } = req.body;

  try {
    const [rows] = await db.query('SELECT user_id, user_type FROM user WHERE user_id = ?', [userIdInt]); // ใช้ userIdInt
    if (!rows || rows.length === 0) {
      return res.status(404).json({
        message: 'User not found'
      });
    }
    const user = rows[0];

    const updates = [];
    const params = [];
    if (name !== undefined) {
      updates.push('name = ?');
      params.push(name);
    }
    if (phone !== undefined) {
      updates.push('phone = ?');
      params.push(phone);
    }
    // if (address !== undefined) { // <-- ลบเงื่อนไข address ออก
    //   updates.push('address = ?');
    //   params.push(address);
    // }
    if (password !== undefined && password !== '') {
      updates.push('password = ?');
      params.push(password); // ควร hash password ก่อนบันทึกจริง
    }

    if (updates.length > 0) {
      const sql = `UPDATE user SET ${updates.join(', ')} WHERE user_id = ?`;
      params.push(userIdInt); // ใช้ userIdInt
      await db.query(sql, params);
    }

    // อัปเดต licensePlate เฉพาะถ้า user เป็น rider
    if (user.user_type === 'rider' && licensePlate !== undefined) {
      const [rrows] = await db.query('SELECT * FROM rider WHERE user_id = ?', [userIdInt]); // ใช้ userIdInt
      if (rrows && rrows.length > 0) {
        await db.query('UPDATE rider SET license_plate = ? WHERE user_id = ?', [licensePlate, userIdInt]); // ใช้ userIdInt
      } else {
        console.warn(`User ${userIdInt} is a rider but has no entry in rider table.`);
        // อาจจะ INSERT ให้ถ้าต้องการ
      }
    }

    // --- (ส่วนดึงข้อมูลล่าสุดเพื่อส่งกลับ ไม่เปลี่ยนแปลง) ---
    // ดึงข้อมูลล่าสุดเพื่อส่งกลับ (เหมือนใน GET)
    const [freshUsers] = await db.query('SELECT user_id, name, phone, address, password, user_type, image, gps_latitude, gps_longitude FROM user WHERE user_id = ?', [userIdInt]); // ใช้ userIdInt
    if (freshUsers.length === 0) {
      throw new Error('Failed to refetch updated user data.');
    }
    const updatedUser = freshUsers[0];

    let updatedLicensePlate = null;
    let updatedVehicleImage = null;
    if (updatedUser.user_type === 'rider') {
      const [freshRiders] = await db.query('SELECT license_plate, vehicle_image FROM rider WHERE user_id = ?', [userIdInt]); // ใช้ userIdInt
      if (freshRiders.length > 0) {
        updatedLicensePlate = freshRiders[0].license_plate;
        updatedVehicleImage = freshRiders[0].vehicle_image ? `/${freshRiders[0].vehicle_image}` : null;
      }
    }
    const updatedProfileImageUrl = updatedUser.image ? `/${updatedUser.image}` : null;


    res.status(200).json({
      message: 'Profile updated successfully',
      profile: {
        name: updatedUser.name,
        phone: updatedUser.phone,
        address: updatedUser.address, // ยังคงส่ง address ปัจจุบันกลับไป
        gps_latitude: updatedUser.gps_latitude, // ส่ง lat ปัจจุบันกลับไป
        gps_longitude: updatedUser.gps_longitude, // ส่ง lng ปัจจุบันกลับไป
        profileImage: updatedProfileImageUrl,
        isRider: updatedUser.user_type === 'rider',
        licensePlate: updatedLicensePlate,
        vehicleImage: updatedVehicleImage
      }
    });

  } catch (err) {
    console.error('Error updating profile:', err);
    res.status(500).json({
      message: 'Error updating profile',
      error: err.message
    });
  }
});
// --- สิ้นสุดการแก้ไข ---


module.exports = router;