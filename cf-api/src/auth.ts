import type { Next } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { randomToken, secretsMatch, sha256Hex } from './crypto.js';
import type { AccountRole, AppContext, AuthenticatedAdmin, AuthenticatedCliToken } from './types.js';

const SESSION_TTL_SECONDS = 12 * 60 * 60;
const DEFAULT_CLI_TOKEN_TTL_DAYS = 30;
const MAX_CLI_TOKEN_TTL_DAYS = 90;
const CLI_TOKEN_PREFIX = 'cb_live_';
const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
const THROTTLE_MAX_ATTEMPTS = 10;
const MIN_SECRET_LENGTH = 32;

export function normalizeAccountRole(raw: unknown): AccountRole {
  return raw === 'tester' ? 'tester' : 'admin';
}

export function extractBearerToken(c: AppContext): string | null {
  const header = c.req.header('authorization')?.trim();
  if (!header) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  return match ? match[1].trim() : null;
}

export async function createCliToken(
  db: D1Database,
  user: AuthenticatedAdmin,
  options?: { name?: string; ttlDays?: number },
): Promise<{ rawToken: string; token: AuthenticatedCliToken }> {
  const name = (options?.name ?? 'civbench-cli').trim().slice(0, 64) || 'civbench-cli';
  const rawDays = typeof options?.ttlDays === 'number' && Number.isFinite(options.ttlDays)
    ? Math.trunc(options.ttlDays)
    : DEFAULT_CLI_TOKEN_TTL_DAYS;
  const ttlDays = Math.min(Math.max(rawDays, 1), MAX_CLI_TOKEN_TTL_DAYS);
  const rawToken = `${CLI_TOKEN_PREFIX}${randomToken(32)}`;
  const tokenPrefix = rawToken.slice(0, 14);
  const tokenHash = await sha256Hex(rawToken);
  const id = crypto.randomUUID();
  const scopes = user.role === 'admin' ? ['civbench:run', 'civbench:admin'] : ['civbench:run'];
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000).toISOString();

  await db
    .prepare(
      `INSERT INTO cli_tokens (id, admin_id, name, token_prefix, token_hash, scopes_json, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, user.id, name, tokenPrefix, tokenHash, JSON.stringify(scopes), expiresAt, createdAt)
    .run();

  // Opportunistic cleanup of expired tokens. 顺带清理过期 CLI 令牌。
  await db.prepare('DELETE FROM cli_tokens WHERE expires_at <= ?').bind(createdAt).run();

  return {
    rawToken,
    token: {
      id,
      name,
      tokenPrefix,
      scopes,
      expiresAt,
      createdAt,
    },
  };
}

export async function resolveCliToken(c: AppContext): Promise<{
  user: AuthenticatedAdmin;
  token: AuthenticatedCliToken;
} | null> {
  const rawToken = extractBearerToken(c);
  if (!rawToken || !rawToken.startsWith(CLI_TOKEN_PREFIX)) return null;
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const row = await c.env.DB.prepare(
    `SELECT t.id AS token_id, t.name, t.token_prefix, t.scopes_json, t.expires_at, t.created_at, t.last_used_at,
            a.id AS admin_id, a.email, a.display_name, a.role
     FROM cli_tokens t
     JOIN admins a ON a.id = t.admin_id
     WHERE t.token_hash = ? AND t.revoked_at IS NULL AND t.expires_at > ?`,
  )
    .bind(tokenHash, nowIso)
    .first<{
      token_id: string;
      name: string;
      token_prefix: string;
      scopes_json: string;
      expires_at: string;
      created_at: string;
      last_used_at: string | null;
      admin_id: string;
      email: string;
      display_name: string;
      role: string;
    }>();

  if (!row) return null;

  await c.env.DB.prepare('UPDATE cli_tokens SET last_used_at = ? WHERE id = ?')
    .bind(nowIso, row.token_id)
    .run();

  let scopes: string[] = ['civbench:run'];
  try {
    const parsed = JSON.parse(row.scopes_json);
    if (Array.isArray(parsed)) {
      scopes = parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    scopes = ['civbench:run'];
  }

  return {
    user: {
      id: row.admin_id,
      email: row.email,
      displayName: row.display_name,
      role: normalizeAccountRole(row.role),
    },
    token: {
      id: row.token_id,
      name: row.name,
      tokenPrefix: row.token_prefix,
      scopes,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      lastUsedAt: nowIso,
    },
  };
}

export async function revokeCliTokenByHash(db: D1Database, rawToken: string): Promise<boolean> {
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const res = await db
    .prepare('UPDATE cli_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
    .bind(nowIso, tokenHash)
    .run();
  return Number(res.meta.changes ?? 0) > 0;
}

export async function listCliTokensForUser(db: D1Database, userId: string): Promise<AuthenticatedCliToken[]> {
  const nowIso = new Date().toISOString();
  const { results } = await db
    .prepare(
      `SELECT id, name, token_prefix, scopes_json, expires_at, created_at, last_used_at
       FROM cli_tokens
       WHERE admin_id = ? AND revoked_at IS NULL AND expires_at > ?
       ORDER BY created_at DESC`,
    )
    .bind(userId, nowIso)
    .all<Record<string, unknown>>();
  return results.map((row) => {
    let scopes: string[] = ['civbench:run'];
    try {
      const parsed = JSON.parse(String(row.scopes_json ?? '[]'));
      if (Array.isArray(parsed)) {
        scopes = parsed.filter((item): item is string => typeof item === 'string');
      }
    } catch {
      scopes = ['civbench:run'];
    }
    return {
      id: String(row.id),
      name: String(row.name),
      tokenPrefix: String(row.token_prefix),
      scopes,
      expiresAt: String(row.expires_at),
      createdAt: String(row.created_at),
      lastUsedAt: row.last_used_at ? String(row.last_used_at) : undefined,
    };
  });
}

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
    `SELECT s.id AS session_id, s.csrf_token, a.id AS admin_id, a.email, a.display_name, a.role
     FROM admin_sessions s
     JOIN admins a ON a.id = s.admin_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND a.role = 'admin'`,
  )
    .bind(tokenHash, nowIso)
    .first<{
      session_id: string;
      csrf_token: string;
      admin_id: string;
      email: string;
      display_name: string;
      role: string;
    }>();

  if (!row) return null;
  return {
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    admin: {
      id: row.admin_id,
      email: row.email,
      displayName: row.display_name,
      role: normalizeAccountRole(row.role),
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
