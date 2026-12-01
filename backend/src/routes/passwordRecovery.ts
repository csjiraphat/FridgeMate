import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDatabase, User } from '../db';
import { revokeMemberSessions } from '../middleware/session';

const TTL_MS = 10 * 60 * 1000;
const SEND_INTERVAL_MS = 60 * 1000;
const CODE_DIGITS = 8;
const MAX_ATTEMPTS = 5;
const MAX_REQUESTS_PER_IP = 20;
const key = randomBytes(32);
const responseMessage = 'หากอีเมลนี้อยู่ในระบบ เราจะส่งรหัสสำหรับตั้งรหัสผ่านใหม่ให้คุณ';
const invalidCode = 'รหัสไม่ถูกต้อง หมดอายุ หรือถูกใช้แล้ว';

type Challenge = {
  userId: string;
  account: Pick<User, 'email' | 'password_hash'>;
  digest: Buffer;
  expiresAt: number;
  attempts: number;
  inUse: boolean;
};
const challenges = new Map<string, Challenge>();
const lastSent = new Map<string, number>();
const ipLimits = new Map<string, { expiresAt: number; count: number }>();
const router = Router();

const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [email, challenge] of challenges) {
    if (challenge.expiresAt <= now) challenges.delete(email);
  }
  for (const [email, sentAt] of lastSent) {
    if (sentAt + SEND_INTERVAL_MS <= now) lastSent.delete(email);
  }
  for (const [ip, limit] of ipLimits) {
    if (limit.expiresAt <= now) ipLimits.delete(ip);
  }
}, SEND_INTERVAL_MS);
cleanup.unref();

function digest(email: string, code: string): Buffer {
  return createHmac('sha256', key).update(email).update('\0').update(code).digest();
}

async function sendResetCode(email: string, apiKey: string): Promise<void> {
  const user = await getDatabase().findUserByEmail(email);
  if (!user || user.is_banned) return;

  const code = randomInt(10 ** CODE_DIGITS).toString().padStart(CODE_DIGITS, '0');
  const challenge: Challenge = {
    userId: user.id,
    account: { email: user.email, password_hash: user.password_hash },
    digest: digest(email, code),
    expiresAt: Date.now() + TTL_MS,
    attempts: 0,
    inUse: false,
  };
  challenges.set(email, challenge);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'FridgeMate <onboarding@resend.dev>',
        to: [user.email],
        subject: 'รหัสตั้งรหัสผ่านใหม่ของ FridgeMate',
        text: `รหัสตั้งรหัสผ่านใหม่ของคุณคือ ${code} ใช้ได้ครั้งเดียวภายใน 10 นาที`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error('Email delivery rejected');
  } catch {
    if (challenges.get(email) === challenge) challenges.delete(email);
    console.warn('[Password recovery] Email delivery failed');
  }
}

router.post('/forgot-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'กรุณากรอกอีเมลให้ถูกต้อง' });
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ success: false, error: 'ระบบส่งอีเมลยังไม่พร้อมใช้งาน' });
  }

  const now = Date.now();
  const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  let limit = ipLimits.get(ip);
  if (!limit || limit.expiresAt <= now) {
    limit = { count: 0, expiresAt: now + TTL_MS };
    ipLimits.set(ip, limit);
  }
  if (limit.count >= MAX_REQUESTS_PER_IP) {
    return res.status(429).json({ success: false, error: 'ขอรหัสบ่อยเกินไป กรุณาลองใหม่อีกครั้งภายหลัง' });
  }
  limit.count += 1;

  if (now - (lastSent.get(email) ?? 0) >= SEND_INTERVAL_MS && !challenges.get(email)?.inUse) {
    lastSent.set(email, now);
    void sendResetCode(email, apiKey).catch(() => {
      console.warn('[Password recovery] Unable to prepare request');
    });
  }
  return res.status(202).json({ success: true, message: responseMessage });
});

router.post('/reset-password', async (req, res) => {
  const { email, code, newPassword } = req.body ?? {};
  if (typeof email !== 'string' || email.length > 254 ||
    typeof code !== 'string' || !/^\d{8}$/.test(code)) {
    return res.status(400).json({ success: false, error: invalidCode });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6 || Buffer.byteLength(newPassword) > 72) {
    return res.status(400).json({ success: false, error: 'กรุณาตั้งรหัสผ่านใหม่อย่างน้อย 6 ตัวอักษร และไม่เกิน 72 ไบต์' });
  }

  const address = email.trim().toLowerCase();
  const challenge = challenges.get(address);
  if (!challenge || challenge.expiresAt <= Date.now() || challenge.inUse || challenge.attempts >= MAX_ATTEMPTS) {
    return res.status(400).json({ success: false, error: invalidCode });
  }
  challenge.attempts += 1;
  if (!timingSafeEqual(challenge.digest, digest(address, code))) {
    return res.status(400).json({ success: false, error: invalidCode });
  }

  challenge.inUse = true;
  try {
    const db = getDatabase();
    const passwordHash = await bcrypt.hash(newPassword, 10);
    if (challenges.get(address) !== challenge || challenge.expiresAt <= Date.now() ||
      !await db.resetUserPassword(challenge.userId, passwordHash, false, challenge.account)) {
      return res.status(400).json({ success: false, error: invalidCode });
    }
    challenges.delete(address);
    revokeMemberSessions(challenge.userId);
    return res.json({ success: true, message: 'ตั้งรหัสผ่านใหม่สำเร็จ กรุณาเข้าสู่ระบบอีกครั้ง' });
  } catch {
    return res.status(500).json({ success: false, error: 'ไม่สามารถตั้งรหัสผ่านใหม่ได้' });
  } finally {
    challenge.inUse = false;
  }
});

export default router;
