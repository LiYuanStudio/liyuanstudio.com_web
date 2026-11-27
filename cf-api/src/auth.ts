import type { Next } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { randomToken, secretsMatch, sha256Hex } from './crypto.js';
import type { AppContext, AuthenticatedAdmin } from './types.js';

const SESSION_TTL_SECONDS = 12 * 60 * 60;
const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
const THROTTLE_MAX_ATTEMPTS = 10;
const MIN_SECRET_LENGTH = 32;

function isHttpsRequest(c: AppContext): boolean {
  return new URL(c.req.url).protocol === 'https:';
}

export function sessionCookieName(c: AppContext): string {
  return isHttpsRequest(c) ? '__Host-liyuan_console' : 'liyuan_console';
}

export function getClientIp(c: AppContext): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export function isSameOriginMutation(c: AppContext): boolean {
  if (c.req.header('sec-fetch-site') === 'cross-site') return false;
  const origin = c.req.header('origin');
  const requestOrigin = new URL(c.req.url).origin;
  const consoleOrigin = c.env.CONSOLE_ORIGIN ? new URL(c.env.CONSOLE_ORIGIN).origin : requestOrigin;
  if (origin) {
    return origin === requestOrigin || origin === consoleOrigin;
  }
  return c.req.header('sec-fetch-site') === 'same-origin';
}

export async function checkLoginThrottle(db: D1Database, key: string): Promise<number | null> {
  const row = await db
    .prepare('SELECT attempts, window_started_at, locked_until FROM login_throttles WHERE key = ?')
    .bind(key)
    .first<{ attempts: number; window_started_at: string; locked_until: string | null }>();
  if (!row?.locked_until) return null;
  const lockedMs = Date.parse(row.locked_until) - Date.now();
  return lockedMs > 0 ? Math.ceil(lockedMs / 1000) : null;
}

export async function recordLoginFailure(db: D1Database, key: string): Promise<void> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const row = await db
    .prepare('SELECT attempts, window_started_at FROM login_throttles WHERE key = ?')
    .bind(key)
    .first<{ attempts: number; window_started_at: string }>();

  const withinWindow = row && now - Date.parse(row.window_started_at) < THROTTLE_WINDOW_MS;
  const nextAttempts = withinWindow ? row.attempts + 1 : 1;
  const windowStartedAt = withinWindow ? row.window_started_at : nowIso;
  const lockedUntil = nextAttempts >= THROTTLE_MAX_ATTEMPTS
    ? new Date(now + THROTTLE_WINDOW_MS).toISOString()
    : null;

  await db
    .prepare(
      `INSERT INTO login_throttles (key, attempts, window_started_at, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         attempts = excluded.attempts,
         window_started_at = excluded.window_started_at,
         locked_until = excluded.locked_until`,
    )
    .bind(key, nextAttempts, windowStartedAt, lockedUntil)
    .run();
}

export async function clearLoginThrottle(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM login_throttles WHERE key = ?').bind(key).run();
}

export async function createAdminSession(
  c: AppContext,
  admin: AuthenticatedAdmin,
): Promise<{ csrfToken: string }> {
  const rawToken = randomToken(32);
  const csrfToken = randomToken(24);
  const tokenHash = await sha256Hex(rawToken);
  const id = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO admin_sessions (id, admin_id, token_hash, csrf_token, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, admin.id, tokenHash, csrfToken, expiresAt, now.toISOString())
    .run();

  // Opportunistic cleanup of expired sessions. 顺带清理已过期会话。
  await c.env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').bind(now.toISOString()).run();

  setCookie(c, sessionCookieName(c), rawToken, {
    httpOnly: true,
    secure: isHttpsRequest(c),
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });

  return { csrfToken };
}

export async function revokeCurrentSession(c: AppContext): Promise<void> {
  const rawToken = getCookie(c, sessionCookieName(c));
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await c.env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  deleteCookie(c, sessionCookieName(c), {
    path: '/',
    secure: isHttpsRequest(c),
  });
}

export async function resolveSession(c: AppContext): Promise<{
  sessionId: string;
  admin: AuthenticatedAdmin;
  csrfToken: string;
} | null> {
  const rawToken = getCookie(c, sessionCookieName(c));
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const row = await c.env.DB.prepare(
    `SELECT s.id AS session_id, s.csrf_token, a.id AS admin_id, a.email, a.display_name
     FROM admin_sessions s
     JOIN admins a ON a.id = s.admin_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(tokenHash, nowIso)
    .first<{
      session_id: string;
      csrf_token: string;
      admin_id: string;
      email: string;
      display_name: string;
    }>();

  if (!row) return null;
  return {
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    admin: {
      id: row.admin_id,
      email: row.email,
      displayName: row.display_name,
    },
  };
}

export async function requireAdmin(c: AppContext, next: Next): Promise<Response | void> {
  const providedKey = c.req.header('x-api-key')?.trim();
  const configuredKey = c.env.API_KEY?.trim();
  if (providedKey && configuredKey && configuredKey.length >= MIN_SECRET_LENGTH) {
    if (await secretsMatch(providedKey, configuredKey)) {
      c.set('authMode', 'api-key');
      await next();
      return;
    }
    return c.json({ error: 'API Key 无效' }, 401);
  }

  const session = await resolveSession(c);
  if (!session) {
    return c.json({ error: '未登录或会话已过期' }, 401);
  }

  const method = c.req.method.toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!isSameOriginMutation(c)) {
      return c.json({ error: '请求来源校验失败' }, 403);
    }
    const csrfHeader = c.req.header('x-csrf-token') ?? '';
    if (!(await secretsMatch(csrfHeader, session.csrfToken))) {
      return c.json({ error: 'CSRF 令牌校验失败，请刷新控制台后重试' }, 403);
    }
  }

  c.set('authMode', 'session');
  c.set('admin', session.admin);
  c.set('csrfToken', session.csrfToken);
  c.set('sessionId', session.sessionId);
  await next();
}
