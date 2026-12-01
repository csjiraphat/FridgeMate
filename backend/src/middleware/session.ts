import { createHash, randomBytes } from 'node:crypto';
import { CookieOptions, Request, RequestHandler, Response } from 'express';
import { getDatabase, User } from '../db';

const SESSION_MS = 12 * 60 * 60 * 1000;
const GUEST_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE = 'fridgemate_session';
const GUEST_COOKIE = 'fridgemate_guest';
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const sessions = new Map<string, { userId: string; credentialTag: string; expiresAt: number }>();

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/api',
};

export function trustedWebOrigin(origin: string): boolean {
  const configured = process.env.WEB_ORIGINS?.split(',').map(value => value.trim()) ?? [];
  const development = ['http://localhost:8081', 'http://localhost:19006'];
  return configured.includes(origin) ||
    (process.env.NODE_ENV !== 'production' && development.includes(origin));
}

function cookie(req: Request, name: string): string | undefined {
  return req.headers.cookie?.split(';').map(value => value.trim())
    .find(value => value.startsWith(`${name}=`))?.slice(name.length + 1);
}

function memberToken(req: Request): string | undefined {
  return req.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ??
    cookie(req, SESSION_COOKIE);
}

function guestToken(req: Request): string | undefined {
  const token = req.get('X-Fridge-Guest') ?? cookie(req, GUEST_COOKIE);
  return token && TOKEN_PATTERN.test(token) ? token : undefined;
}

export function guestId(req: Request): string | undefined {
  const token = guestToken(req);
  return token ? `guest-${hash(token)}` : undefined;
}

export type Actor = { id: string; member?: User };

export function actor(res: Response): Actor {
  return res.locals.actor;
}

// Web requests carrying cookies come from the configured frontend origin.
export const verifyOrigin: RequestHandler = (req, res, next) => {
  const origin = req.get('Origin');
  if (origin && !trustedWebOrigin(origin)) {
    res.status(403).json({ success: false, error: 'Origin is not allowed' });
    return;
  }
  if (!origin && (cookie(req, SESSION_COOKIE) || cookie(req, GUEST_COOKIE)) &&
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    res.status(403).json({ success: false, error: 'Origin is required' });
    return;
  }
  next();
};

export function issueGuest(req: Request, res: Response): void {
  const token = guestToken(req) ?? randomBytes(32).toString('hex');
  res.set('Cache-Control', 'no-store');
  if (req.get('Origin')) {
    res.cookie(GUEST_COOKIE, token, { ...cookieOptions, maxAge: GUEST_MS });
    res.json({ success: true });
    return;
  }
  res.json({ success: true, token });
}

export function issueMember(req: Request, res: Response, user: User, status = 200): void {
  endMemberSession(req, res, false);
  const token = randomBytes(32).toString('hex');
  sessions.set(hash(token), {
    userId: user.id,
    credentialTag: hash(user.password_hash),
    expiresAt: Date.now() + SESSION_MS,
  });
  const { password_hash, ...profile } = user;
  res.set('Cache-Control', 'no-store');
  if (req.get('Origin')) {
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
    res.status(status).json({ success: true, data: profile });
    return;
  }
  res.status(status).json({ success: true, data: profile, token });
}

export function endMemberSession(req: Request, res: Response, clearCookie = true): void {
  const token = memberToken(req);
  if (token) sessions.delete(hash(token));
  if (clearCookie) res.clearCookie(SESSION_COOKIE, cookieOptions);
}

export function revokeMemberSessions(userId: string): void {
  for (const [key, session] of sessions) {
    if (session.userId === userId) sessions.delete(key);
  }
}

const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(key);
  }
}, 60_000);
cleanup.unref();

function authorize(level: 'guest' | 'account' | 'member' | 'admin'): RequestHandler {
  return async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    try {
      const guestOnly = level === 'guest' && req.get('X-Fridge-Scope') === 'guest';
      const token = guestOnly ? undefined : memberToken(req);
      if (token) {
        const key = hash(token);
        const session = sessions.get(key);
        const member = session && session.expiresAt > Date.now()
          ? await getDatabase().findUserById(session.userId)
          : null;
        if (!session || !member || member.is_banned || hash(member.password_hash) !== session.credentialTag) {
          endMemberSession(req, res);
        } else {
          if (level !== 'account' && member.requires_password_change) {
            res.status(403).json({ success: false, error: 'กรุณาเปลี่ยนรหัสผ่านก่อนใช้งาน' });
            return;
          }
          if (level === 'admin' && member.role !== 'admin') {
            res.status(403).json({ success: false, error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลผู้ดูแลระบบ' });
            return;
          }
          res.locals.actor = { id: member.id, member };
          next();
          return;
        }
      } else if (level === 'guest' && req.get('X-Fridge-Scope') !== 'member') {
        const id = guestId(req);
        if (id) {
          res.locals.actor = { id };
          next();
          return;
        }
      }
      res.status(401).json({ success: false, error: 'กรุณาเข้าสู่ระบบใหม่' });
    } catch {
      res.status(503).json({ success: false, error: 'ไม่สามารถตรวจสอบเซสชันได้' });
    }
  };
}

export const requireActor = authorize('guest');
export const requireAccount = authorize('account');
export const requireMember = authorize('member');
export const requireAdmin = authorize('admin');
