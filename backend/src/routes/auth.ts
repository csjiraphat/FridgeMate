import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { getDatabase } from '../db';

const router = Router();
const db = getDatabase();

// Helper to validate email format
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// POST /api/auth/register - Register a new member
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ success: false, error: 'กรุณากรอกข้อมูลให้ครบถ้วน (อีเมล, รหัสผ่าน, ชื่อ)' });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'รูปแบบอีเมลไม่ถูกต้อง' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
    }

    // Check if user already exists
    const existingUser = await db.findUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({ success: false, error: 'อีเมลนี้ถูกใช้งานแล้วในระบบ' });
    }

    // Hash password securely
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create user in DB
    const newUser = await db.createUser(email, passwordHash, name);

    // Omit password hash from response
    const { password_hash, ...userProfile } = newUser;

    res.status(201).json({ success: true, data: userProfile });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/auth/login - User login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'กรุณากรอกอีเมลและรหัสผ่าน' });
    }

    const user = await db.findUserByEmail(email);
    if (!user) {
      return res.status(400).json({ success: false, error: 'ไม่พบผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    // ตรวจสอบการแบน
    if (user.is_banned) {
      return res.status(403).json({ success: false, error: 'บัญชีผู้ใช้นี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' });
    }

    // Verify password hash
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({ success: false, error: 'ไม่พบผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    const { password_hash, ...userProfile } = user;
    res.json({ success: true, data: userProfile });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/auth/profile - Update user profile
router.put('/profile', async (req: Request, res: Response) => {
  try {
    const { id, email, name } = req.body;

    if (!id || !email || !name) {
      return res.status(400).json({ success: false, error: 'ไม่พบข้อมูลในการอัปเดตโปรไฟล์' });
    }

    // Check if new email is taken by another user
    const existingUser = await db.findUserByEmail(email);
    if (existingUser && existingUser.id !== id) {
      return res.status(400).json({ success: false, error: 'อีเมลนี้ถูกใช้งานโดยบัญชีอื่นแล้ว' });
    }

    const updatedUser = await db.updateUser(id, email, name);
    const { password_hash, ...userProfile } = updatedUser;

    res.json({ success: true, data: userProfile });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/auth/forgot-password - Recovery (simulates reset code)
router.post('/forgot-password', async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, error: 'กรุณากรอกอีเมลที่ต้องการกู้คืน' });
    }

    const user = await db.findUserByEmail(email);
    if (!user) {
      return res.status(400).json({ success: false, error: 'ไม่พบที่อยู่อีเมลนี้ในระบบ' });
    }

    // Generate simulated temporary reset password
    const tempPassword = `Fridge@${Math.floor(1000 + Math.random() * 9000)}`;
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(tempPassword, salt);

    // Reset password in DB
    await db.resetUserPassword(user.id, passwordHash);

    // Print to server console for development simulation
    console.log('\n=============================================');
    console.log(`[AUTH SYSTEM] รหัสผ่านชั่วคราวสำหรับ ${user.email} คือ: ${tempPassword}`);
    console.log('=============================================\n');

    res.json({
      success: true,
      message: 'รหัสผ่านใหม่ถูกสร้างแล้วชั่วคราว กรุณาตรวจสอบคอนโซลหลังบ้านเพื่อนำรหัสไปใช้ล็อกอินเปลี่ยนรหัสผ่าน',
      // We also return a hint in response for easy testing
      tempPasswordHint: tempPassword
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Helper to check if a user is admin
async function isAdminUser(userId: string): Promise<boolean> {
  if (!userId) return false;
  const user = await db.findUserById(userId);
  return user?.role === 'admin';
}

// GET /api/auth/admin/users - Get all users (Admin only)
router.get('/admin/users', async (req: Request, res: Response) => {
  try {
    const adminId = req.query.adminId as string;
    if (!await isAdminUser(adminId)) {
      return res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
    }

    const users = await db.getAllUsers();
    res.json({ success: true, data: users });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/auth/admin/users/:id/ban - Toggle ban status (Admin only)
router.post('/admin/users/:id/ban', async (req: Request, res: Response) => {
  try {
    const adminId = req.body.adminId as string;
    const { isBanned } = req.body;
    const targetUserId = req.params.id;

    if (!await isAdminUser(adminId)) {
      return res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
    }

    const adminUser = await db.findUserById(adminId);
    const targetUser = await db.findUserById(targetUserId);

    const success = await db.setUserBanStatus(targetUserId, isBanned);
    
    if (success && adminUser && targetUser) {
      await db.addAuditLog(
        adminUser.email,
        isBanned ? 'BAN_USER' : 'UNBAN_USER',
        `${isBanned ? 'ระงับ' : 'ปลดระงับ'}การใช้งานผู้ใช้: ${targetUser.email} (${targetUser.name})`
      );
    }

    res.json({ success, message: isBanned ? 'ระงับการใช้งานผู้ใช้เรียบร้อยแล้ว' : 'ยกเลิกการระงับผู้ใช้เรียบร้อยแล้ว' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DELETE /api/auth/admin/users/:id - Delete user (Admin only)
router.delete('/admin/users/:id', async (req: Request, res: Response) => {
  try {
    const adminId = req.query.adminId as string;
    const targetUserId = req.params.id;

    if (!await isAdminUser(adminId)) {
      return res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
    }

    const adminUser = await db.findUserById(adminId);
    const targetUser = await db.findUserById(targetUserId);

    const success = await db.deleteUser(targetUserId);

    if (success && adminUser && targetUser) {
      await db.addAuditLog(
        adminUser.email,
        'DELETE_USER',
        `ลบผู้ใช้งานถาวรพร้อมล้างข้อมูลในตู้เย็น: ${targetUser.email} (${targetUser.name})`
      );
    }

    res.json({ success, message: 'ลบผู้ใช้รายนี้ออกจากระบบสำเร็จ' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/auth/admin/stats - Get admin dashboard stats (Admin only)
router.get('/admin/stats', async (req: Request, res: Response) => {
  try {
    const adminId = req.query.adminId as string;
    if (!await isAdminUser(adminId)) {
      return res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
    }

    const stats = await db.getAdminStats();
    res.json({ success: true, data: stats });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/auth/admin/audit-logs - Get admin audit logs (Admin only)
router.get('/admin/audit-logs', async (req: Request, res: Response) => {
  try {
    const adminId = req.query.adminId as string;
    if (!await isAdminUser(adminId)) {
      return res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
    }

    const logs = await db.getAuditLogs();
    res.json({ success: true, data: logs });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;

