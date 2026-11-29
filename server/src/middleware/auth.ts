import { Context, Next } from 'hono';
import { getCookie } from 'hono/cookie';
import { jwtVerify, SignJWT } from 'jose';
import { and, eq } from 'drizzle-orm';
import { db } from '../db';
import { users, workspaceMembers } from '../db/schema';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET environment variable is required in production.');
    }
    return new TextEncoder().encode('yuumotion-dev-only-secret');
  }
  return new TextEncoder().encode(secret);
};

export const SESSION_COOKIE_NAME = 'yuumotion_session';
export const ADMIN_SESSION_COOKIE_NAME = 'yuumotion_admin_session';

export function getConfiguredAdminEmails(): string[] {
  const list = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const seedEmail = (process.env.ADMIN_SEED_EMAIL || '').trim().toLowerCase();
  if (seedEmail && !list.includes(seedEmail)) {
    list.push(seedEmail);
  }
  return list;
}

export async function signAdminSessionToken(): Promise<string> {
  return new SignJWT({ role: 'system_admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(getJwtSecret());
}

export async function resolveSystemAdminAccess(c: Context): Promise<{
  authorized: boolean;
  configured: boolean;
  mode: 'email' | 'key' | 'unconfigured';
  email?: string;
}> {
  const adminEmails = getConfiguredAdminEmails();
  const hasKey = Boolean(process.env.ADMIN_KEY && process.env.ADMIN_KEY.trim().length > 0);
  const configured = adminEmails.length > 0 || hasKey;

  if (!configured) {
    return { authorized: false, configured: false, mode: 'unconfigured' };
  }

  // Cek sesi admin key terlebih dahulu
  const adminToken = getCookie(c, ADMIN_SESSION_COOKIE_NAME);
  if (adminToken && hasKey) {
    try {
      const { payload } = await jwtVerify(adminToken, getJwtSecret());
      if (payload.role === 'system_admin') {
        return { authorized: true, configured: true, mode: 'key' };
      }
    } catch {
      // Lanjut cek sesi user biasa jika token admin kadaluarsa
    }
  }

  // Cek sesi user login yang email-nya terdaftar di ADMIN_EMAILS
  const userToken = getCookie(c, SESSION_COOKIE_NAME);
  if (userToken && adminEmails.length > 0) {
    try {
      const { payload } = await jwtVerify(userToken, getJwtSecret());
      const email = String(payload.email || '').trim().toLowerCase();
      if (email && adminEmails.includes(email)) {
        return { authorized: true, configured: true, mode: 'email', email };
      }
    } catch {
      // Abaikan jika sesi user tidak valid
    }
  }

  return {
    authorized: false,
    configured: true,
    mode: hasKey ? 'key' : 'email'
  };
}

export async function requireSystemAdmin(c: Context, next: Next) {
  const access = await resolveSystemAdminAccess(c);
  if (!access.configured) {
    return c.json(
      { error: 'Akses admin belum dikonfigurasi. Atur ADMIN_EMAILS atau ADMIN_KEY di environment server.' },
      503
    );
  }
  if (!access.authorized) {
    return c.json({ error: 'Forbidden: hanya System Admin yang dapat mengakses endpoint ini.' }, 403);
  }
  await next();
}

export interface AuthPayload {
  sub: string;
  email: string;
  name: string;
}

export type AppEnv = {
  Variables: {
    user: AuthPayload;
  };
};

export async function signSessionToken(payload: AuthPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecret());
}

export async function requireAuth(c: Context, next: Next) {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    c.set('user', {
      sub: String(payload.sub),
      email: String(payload.email || ''),
      name: String(payload.name || '')
    } as AuthPayload);
    await next();
  } catch {
    return c.json({ error: 'Invalid or expired session' }, 401);
  }
}

const ROLE_WEIGHT: Record<string, number> = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4
};

export function isSystemAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return getConfiguredAdminEmails().includes(email.trim().toLowerCase());
}

export async function isSystemAdminUserId(userId: string): Promise<boolean> {
  const adminEmails = getConfiguredAdminEmails();
  if (adminEmails.length === 0) return false;
  const rows = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return isSystemAdminEmail(rows[0]?.email);
}

export async function checkWorkspaceRole(
  userId: string,
  workspaceId: string,
  minRole: 'viewer' | 'member' | 'admin' | 'owner' = 'viewer'
): Promise<boolean> {
  const rows = await db
    .select()
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .limit(1);

  const member = rows[0];
  if (member) {
    return (ROLE_WEIGHT[member.role] || 0) >= ROLE_WEIGHT[minRole];
  }

  // System Admin Yuumotion dapat masuk & melihat workspace manapun (mode viewer), bukan owner/admin workspace
  if (minRole === 'viewer') {
    return isSystemAdminUserId(userId);
  }
  return false;
}

const rateHits = new Map<string, number[]>();
let lastPruneAt = Date.now();

export function rateLimitAuth(maxAttempts = 15, windowMs = 60_000) {
  return async (c: Context, next: Next) => {
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    const now = Date.now();

    // Bersihkan entri kadaluarsa secara berkala agar Map tidak tumbuh tanpa batas
    if (now - lastPruneAt > windowMs) {
      for (const [key, hits] of rateHits.entries()) {
        const active = hits.filter((ts) => now - ts < windowMs);
        if (active.length === 0) rateHits.delete(key);
        else rateHits.set(key, active);
      }
      lastPruneAt = now;
    }

    const recent = (rateHits.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxAttempts) {
      return c.json({ error: 'Terlalu banyak percobaan. Coba lagi sebentar.' }, 429);
    }
    recent.push(now);
    rateHits.set(ip, recent);
    await next();
  };
}
