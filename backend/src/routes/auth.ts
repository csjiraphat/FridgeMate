import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import * as https from 'https';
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

interface LoginTracker {
  failedAttempts: number;
  lastFailedTime: number;
  lockoutUntil: number;
}

const loginTracker = new Map<string, LoginTracker>();

// POST /api/auth/login - User login
router.post('/login', async (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'กรุณากรอกอีเมลและรหัสผ่าน' });
  }

  const emailKey = email.toLowerCase().trim();
  const now = Date.now();
  const tracker = loginTracker.get(emailKey) || { failedAttempts: 0, lastFailedTime: 0, lockoutUntil: 0 };

  // Check lockout
  if (tracker.lockoutUntil > now) {
    const diffMs = tracker.lockoutUntil - now;
    const minutesLeft = Math.floor(diffMs / 1000 / 60);
    const secondsLeft = Math.ceil((diffMs / 1000) % 60);
    const timeString = `${minutesLeft} นาที ${secondsLeft} วินาที`;

    // Log login spam attempt during lockout
    await db.addAuditLog(
      'system@fridgemate.com',
      'LOGIN_SPAM_LIMIT',
      `ความพยายามเข้าสู่ระบบถูกปฏิเสธ: บัญชีผู้ใช้งานที่ถูกล็อก ${email} พยายามเข้าใช้งาน (เวลารอคงเหลือ ${timeString})`,
      emailKey
    );

    return res.status(429).json({
      success: false,
      error: `คุณพยายามเข้าสู่ระบบผิดพลาดบ่อยเกินไป บัญชีนี้ถูกระงับการเข้าสู่ระบบชั่วคราว กรุณารออีก ${timeString} แล้วลองใหม่อีกครั้ง`
    });
  }

  try {
    const user = await db.findUserByEmail(email);
    if (!user) {
      // Failed login - user not found
      tracker.failedAttempts += 1;
      tracker.lastFailedTime = now;
      if (tracker.failedAttempts >= 5) {
        tracker.lockoutUntil = now + 15 * 60 * 1000; // 15 minutes lockout
        await db.addAuditLog(
          'system@fridgemate.com',
          'LOGIN_LOCKOUT',
          `ตรวจพบพฤติกรรมน่าสงสัย: บัญชีผู้ใช้งาน ${email} กรอกข้อมูลผิดติดต่อกันครบ 5 ครั้ง ถูกล็อกการเข้าใช้งานเป็นเวลา 15 นาที`,
          emailKey
        );
      } else {
        await db.addAuditLog(
          'system@fridgemate.com',
          'LOGIN_FAILED',
          `ความพยายามเข้าสู่ระบบล้มเหลว: ไม่พบอีเมลผู้ใช้งาน ${email} ในระบบ (ครั้งที่ ${tracker.failedAttempts}/5)`,
          emailKey
        );
      }
      loginTracker.set(emailKey, tracker);

      return res.status(400).json({ success: false, error: 'ไม่พบผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    // Check ban status
    if (user.is_banned) {
      await db.addAuditLog(
        user.email,
        'LOGIN_BANNED',
        `ความพยายามเข้าสู่ระบบถูกปฏิเสธ: บัญชีที่ถูกระงับการใช้งาน ${user.name} (${user.email}) พยายามเข้าใช้งานระบบ`,
        emailKey
      );
      return res.status(403).json({ success: false, error: 'บัญชีผู้ใช้นี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' });
    }

    // Verify password hash
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      // Failed login - wrong password
      tracker.failedAttempts += 1;
      tracker.lastFailedTime = now;
      if (tracker.failedAttempts >= 5) {
        tracker.lockoutUntil = now + 15 * 60 * 1000; // 15 minutes lockout
        await db.addAuditLog(
          'system@fridgemate.com',
          'LOGIN_LOCKOUT',
          `ตรวจพบพฤติกรรมน่าสงสัย: บัญชีผู้ใช้งาน ${user.email} ป้อนรหัสผ่านผิดติดต่อกันครบ 5 ครั้ง ถูกล็อกการเข้าใช้งานเป็นเวลา 15 นาที`,
          emailKey
        );
      } else {
        await db.addAuditLog(
          user.email,
          'LOGIN_FAILED',
          `ความพยายามเข้าสู่ระบบล้มเหลว: บัญชีผู้ใช้งาน ${user.name} (${user.email}) ป้อนรหัสผ่านไม่ถูกต้อง (ครั้งที่ ${tracker.failedAttempts}/5)`,
          emailKey
        );
      }
      loginTracker.set(emailKey, tracker);

      return res.status(400).json({ success: false, error: 'ไม่พบผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    // Successful login - reset failure tracker
    loginTracker.delete(emailKey);

    // Audit logs for login types
    if (user.requires_password_change) {
      await db.addAuditLog(
        user.email,
        'TEMP_PASSWORD_LOGIN',
        `ผู้ใช้งาน ${user.name} (${user.email}) เข้าสู่ระบบสำเร็จด้วยรหัสผ่านชั่วคราว`,
        emailKey
      );
    } else {
      await db.addAuditLog(
        user.email,
        'USER_LOGIN',
        `ผู้ใช้งาน ${user.name} (${user.email}) เข้าสู่ระบบสำเร็จ`,
        emailKey
      );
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

// Helper to send email via Resend API
async function sendEmailWithResend(to: string, tempPassword: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[AUTH SYSTEM] Missing RESEND_API_KEY. Skip sending email.');
    return false;
  }

  const recipient = process.env.TEST_EMAIL_RECIPIENT || to;
  if (process.env.TEST_EMAIL_RECIPIENT) {
    console.log(`[AUTH SYSTEM] Redirecting email from ${to} to test recipient: ${recipient}`);
  }

  const postData = JSON.stringify({
    from: 'FridgeMate <onboarding@resend.dev>',
    to: [recipient],
    subject: 'รหัสผ่านชั่วคราวสำหรับเข้าใช้งาน FridgeMate',
    html: `
      <div style="font-family: sans-serif; padding: 20px; color: #2F3E46; background-color: #F9F6F0; border-radius: 12px; border: 1px solid #EBE7DF; max-width: 500px; margin: 0 auto;">
        <h2 style="color: #C6A880; border-bottom: 2px solid #EBE7DF; padding-bottom: 10px; margin-top: 0;">รหัสผ่านชั่วคราวของคุณได้รับการรีเซ็ตแล้ว 🔑</h2>
        <p>เรียนผู้ใช้งาน FridgeMate,</p>
        <p>คุณได้ทำการร้องขอกู้คืนรหัสผ่าน ระบบจึงได้ออกรหัสผ่านชั่วคราวสำหรับเข้าสู่ระบบใหม่ดังนี้:</p>
        <div style="background-color: #FFFFFF; border: 1.5px solid #EBE7DF; padding: 16px; border-radius: 8px; text-align: center; margin: 24px 0;">
          <span style="font-size: 24px; font-weight: bold; letter-spacing: 1.5px; color: #E07A5F;">${tempPassword}</span>
        </div>
        <p style="color: #E07A5F; font-weight: bold; font-size: 13px;">* ข้อสำคัญ: เมื่อล็อกอินด้วยรหัสผ่านชั่วคราวนี้ ระบบจะบังคับให้คุณเปลี่ยนเป็นรหัสผ่านใหม่ทันทีก่อนการใช้งาน</p>
        <p style="margin-top: 24px; border-top: 1px solid #EBE7DF; padding-top: 12px; font-size: 12px; color: #8FADB0;">
          ขอแสดงความนับถือ,<br/>ทีมงาน FridgeMate
        </p>
      </div>
    `
  });

  return new Promise((resolve) => {
    const options = {
      hostname: 'api.resend.com',
      port: 443,
      path: '/emails',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          console.log(`[AUTH SYSTEM] Email sent successfully via Resend to: ${to}`);
          resolve(true);
        } else {
          console.error(`[AUTH SYSTEM] Resend returned error status ${res.statusCode}:`, body);
          resolve(false);
        }
      });
    });

    req.on('error', (e) => {
      console.error('[AUTH SYSTEM] Failed to send email via Resend:', e);
      resolve(false);
    });

    req.write(postData);
    req.end();
  });
}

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
    await db.resetUserPassword(user.id, passwordHash, true);

    // Print to server console for development simulation
    console.log('\n=============================================');
    console.log(`[AUTH SYSTEM] รหัสผ่านชั่วคราวสำหรับ ${user.email} คือ: ${tempPassword}`);
    console.log('=============================================\n');

    // Send actual email via Resend platform
    await sendEmailWithResend(user.email, tempPassword);

    res.json({
      success: true,
      message: 'ระบบได้ส่งรหัสผ่านชั่วคราวไปยังอีเมลของท่านเรียบร้อยแล้ว กรุณาตรวจสอบกล่องจดหมายของคุณ'
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/auth/change-password - Change password from profile or forced reset
router.post('/change-password', async (req: Request, res: Response) => {
  try {
    const { userId, currentPassword, newPassword } = req.body;

    if (!userId || !currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'กรุณากรอกข้อมูลให้ครบถ้วน (รหัสผ่านปัจจุบัน, รหัสผ่านใหม่)' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, error: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
    }

    const user = await db.findUserById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: 'ไม่พบผู้ใช้ในระบบ' });
    }

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({ success: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    // Update in DB (clearing requires_password_change)
    const success = await db.resetUserPassword(user.id, passwordHash, false);

    if (!success) {
      return res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการเปลี่ยนรหัสผ่าน' });
    }

    res.json({ success: true, message: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว' });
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
        `${isBanned ? 'ระงับ' : 'ปลดระงับ'}การใช้งานผู้ใช้: ${targetUser.email} (${targetUser.name})`,
        targetUser.email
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
        `ลบผู้ใช้งานถาวรพร้อมล้างข้อมูลในตู้เย็น: ${targetUser.email} (${targetUser.name})`,
        targetUser.email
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

// POST /api/auth/sync - Sync local guest data (ingredients and recipes) to the member's account
router.post('/sync', async (req: Request, res: Response) => {
  try {
    const { userId, ingredients, recipes } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, error: 'ต้องระบุ User ID สำหรับการซิงค์ข้อมูล' });
    }

    // Check if the user exists
    const user = await db.findUserById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: 'ไม่พบข้อมูลผู้ใช้ในระบบ' });
    }

    // 1. Sync ingredients
    if (ingredients && Array.isArray(ingredients)) {
      for (const ing of ingredients) {
        await db.addIngredient(
          userId,
          ing.name,
          ing.category,
          parseFloat(ing.quantity) || 1,
          ing.unit || 'ชิ้น',
          ing.expiryDate
        );
      }
    }

    // 2. Sync custom recipes
    if (recipes && Array.isArray(recipes)) {
      for (const rec of recipes) {
        await db.addCustomRecipe(
          userId,
          rec.title,
          rec.prepTime || '15 mins',
          rec.difficulty || 'ง่าย',
          rec.instructions || [],
          rec.ingredients || [],
          false // isGlobal = false
        );
      }
    }

    // 3. Clear guest data from Mock Database
    await db.clearGuestData();

    res.json({ success: true, message: 'ซิงค์ข้อมูลจากอุปกรณ์เรียบร้อยแล้ว' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;

