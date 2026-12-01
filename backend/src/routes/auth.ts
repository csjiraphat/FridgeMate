import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { getDatabase } from '../db';
import {
  actor, endMemberSession, guestId, issueGuest, issueMember, requireAccount, requireAdmin,
  requireMember, revokeMemberSessions,
} from '../middleware/session';
import passwordRecovery from './passwordRecovery';

const router = Router();
const db = getDatabase();
const guestSyncInProgress = new Set<string>();

router.use(passwordRecovery);
router.post('/guest', issueGuest);
router.get('/me', requireAccount, (_req, res) => {
  const { password_hash, ...profile } = actor(res).member!;
  res.json({ success: true, data: profile });
});
router.post('/logout', (req, res) => {
  endMemberSession(req, res);
  res.json({ success: true });
});

// Helper to validate email format
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// POST /api/auth/register - Register a new member
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, error: 'กรุณากรอกข้อมูลให้ครบถ้วน (อีเมล, รหัสผ่าน, ชื่อ)' });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'รูปแบบอีเมลไม่ถูกต้อง' });
    }

    if (password.length < 6 || Buffer.byteLength(password) > 72) {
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

    issueMember(req, res, newUser, 201);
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

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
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

    issueMember(req, res, user);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/auth/profile - Update user profile
router.put('/profile', requireMember, async (req: Request, res: Response) => {
  try {
    const { id } = actor(res);
    const { email, name } = req.body;

    if (typeof email !== 'string' || !isValidEmail(email.trim()) || typeof name !== 'string' || !name.trim()) {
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

// POST /api/auth/change-password - Change password from profile or forced reset
router.post('/change-password', requireAccount, async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ success: false, error: 'กรุณากรอกข้อมูลให้ครบถ้วน (รหัสผ่านปัจจุบัน, รหัสผ่านใหม่)' });
    }

    if (newPassword.length < 6 || Buffer.byteLength(newPassword) > 72) {
      return res.status(400).json({ success: false, error: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
    }

    const user = actor(res).member!;

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({ success: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    // Update in DB (clearing requires_password_change)
    const success = await db.resetUserPassword(user.id, passwordHash, false, user);

    if (!success) {
      return res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการเปลี่ยนรหัสผ่าน' });
    }

    revokeMemberSessions(user.id);
    issueMember(req, res, { ...user, password_hash: passwordHash, requires_password_change: false });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/auth/admin/users - Get all users (Admin only)
router.get('/admin/users', requireAdmin, async (req: Request, res: Response) => {
  try {
    const users = (await db.getAllUsers()).map(({ password_hash, ...profile }) => profile);
    res.json({ success: true, data: users });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/auth/admin/users/:id/ban - Toggle ban status (Admin only)
router.post('/admin/users/:id/ban', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { isBanned } = req.body;
    const targetUserId = req.params.id;
    if (typeof isBanned !== 'boolean') {
      return res.status(400).json({ success: false, error: 'กรุณาระบุสถานะการระงับบัญชี' });
    }

    const adminUser = actor(res).member!;
    const targetUser = await db.findUserById(targetUserId);

    const success = await db.setUserBanStatus(targetUserId, isBanned);
    
    if (success && isBanned) revokeMemberSessions(targetUserId);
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
router.delete('/admin/users/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const targetUserId = req.params.id;

    const adminUser = actor(res).member!;
    const targetUser = await db.findUserById(targetUserId);

    const success = await db.deleteUser(targetUserId);
    if (success) revokeMemberSessions(targetUserId);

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
router.get('/admin/stats', requireAdmin, async (req: Request, res: Response) => {
  try {
    const stats = await db.getAdminStats();
    res.json({ success: true, data: stats });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/auth/admin/audit-logs - Get admin audit logs (Admin only)
router.get('/admin/audit-logs', requireAdmin, async (req: Request, res: Response) => {
  try {
    const logs = await db.getAuditLogs();
    res.json({ success: true, data: logs });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Import only the guest records belonging to this device.
router.post('/sync', requireMember, async (req, res) => {
  const sourceId = guestId(req);
  if (!sourceId) return res.json({ success: true });
  if (guestSyncInProgress.has(sourceId)) {
    return res.status(409).json({ success: false, error: 'กำลังนำเข้าข้อมูลผู้เยี่ยมชม' });
  }
  guestSyncInProgress.add(sourceId);
  try {
    await db.importGuestData(sourceId, actor(res).id);
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'ไม่สามารถนำเข้าข้อมูลผู้เยี่ยมชมได้' });
  } finally {
    guestSyncInProgress.delete(sourceId);
  }
});

export default router;
