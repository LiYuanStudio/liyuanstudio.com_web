import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import {
  checkLoginThrottle,
  clearLoginThrottle,
  createAdminSession,
  createCliToken,
  extractBearerToken,
  getClientIp,
  isSameOriginMutation,
  listCliTokensForUser,
  normalizeAccountRole,
  recordLoginFailure,
  requireAdmin,
  resolveCliToken,
  resolveSession,
  revokeCliTokenByHash,
  revokeCurrentSession,
} from './auth.js';
import { hashPassword, secretsMatch, verifyPassword } from './crypto.js';
import {
  ValidationError,
  createBlogPost,
  createNews,
  deleteAuthor,
  deleteBlogPost,
  deleteNews,
  exportPublicSiteContent,
  getNewsBySlug,
  getPublicBlogPost,
  listAdmins,
  listAuthors,
  listBlogPosts,
  listNews,
  updateBlogPost,
  updateNews,
  upsertAuthor,
  validateEmail,
  validatePassword,
} from './db.js';
import { triggerStaticPublish } from './publish.js';
import type { AppContext, AppEnv } from './types.js';
import { consoleCss, consoleHtml, consoleJs } from './ui.js';

const MAX_BODY_BYTES = 1024 * 1024;
const REQUEST_ID_RE = /^[a-zA-Z0-9._:-]{1,100}$/;

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

async function readJsonObject(c: AppContext): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await c.req.json();
  } catch {
    throw new ValidationError('请求体必须是有效的 JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ValidationError('请求体必须是 JSON 对象');
  }
  return parsed as Record<string, unknown>;
}

export function createApiApp() {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    const incoming = c.req.header('x-request-id');
    const requestId = incoming && REQUEST_ID_RE.test(incoming) ? incoming : crypto.randomUUID();
    c.set('requestId', requestId);
    const started = Date.now();
    await next();
    c.header('X-Request-Id', requestId);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('X-Frame-Options', 'DENY');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    console.log(JSON.stringify({
      event: 'http.request',
      requestId,
      method: c.req.method,
      path: new URL(c.req.url).pathname,
      status: c.res.status,
      durationMs: Date.now() - started,
    }));
  });

  app.use('/api/*', async (c, next) => {
    const allowed = parseAllowedOrigins(c.env.CORS_ORIGIN);
    const middleware = cors({
      origin: (origin) => (allowed.includes(origin) ? origin : ''),
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-CSRF-Token', 'X-Request-Id'],
      credentials: true,
    });
    return middleware(c, next);
  });

  app.use('/api/*', bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) => c.json({ error: '请求体过大' }, 413),
  }));

  // --- Built-in Web Console UI (served on api.liyuanstudio.com/) ---

  function applyConsoleHeaders(c: AppContext) {
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex, nofollow');
    c.header(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; connect-src 'self'; form-action 'self'",
    );
  }

  app.get('/', (c) => {
    applyConsoleHeaders(c);
    return c.html(consoleHtml(c.env.SITE_ORIGIN || 'https://www.liyuanstudio.com'));
  });

  app.get('/console.css', (c) => {
    applyConsoleHeaders(c);
    return c.body(consoleCss, 200, { 'Content-Type': 'text/css; charset=UTF-8' });
  });

  app.get('/console.js', (c) => {
    applyConsoleHeaders(c);
    return c.body(consoleJs, 200, { 'Content-Type': 'text/javascript; charset=UTF-8' });
  });

  // --- Public read-only API ---

  app.get('/api/health', async (c) => {
    await c.env.DB.prepare('SELECT 1 AS ok').first();
    c.header('Cache-Control', 'no-store');
    return c.json({ ok: true, runtime: 'cloudflare-workers', database: 'd1' });
  });

  app.get('/api/site-content', async (c) => {
    const content = await exportPublicSiteContent(c.env.DB);
    c.header('Cache-Control', 'no-store');
    return c.json(content);
  });

  app.get('/api/news', async (c) => {
    const news = await listNews(c.env.DB);
    return c.json({ news });
  });

  app.get('/api/news/:slug', async (c) => {
    const item = await getNewsBySlug(c.env.DB, c.req.param('slug'));
    if (!item) return c.json({ error: '动态不存在' }, 404);
    return c.json({ news: item });
  });

  app.get('/api/blog', async (c) => {
    const posts = await listBlogPosts(c.env.DB, true);
    return c.json({ posts });
  });

  app.get('/api/blog/:author/:number', async (c) => {
    const blogNumber = Number(c.req.param('number'));
    if (!Number.isSafeInteger(blogNumber) || blogNumber <= 0) {
      return c.json({ error: '文章编号无效' }, 400);
    }
    const post = await getPublicBlogPost(c.env.DB, c.req.param('author'), blogNumber);
    if (!post) return c.json({ error: '文章不存在' }, 404);
    return c.json({ post });
  });

  app.get('/api/authors', async (c) => {
    const authors = await listAuthors(c.env.DB);
    return c.json({ authors });
  });

  // --- Console Auth API (Admin only, no public registration) ---

  app.get('/api/auth/me', async (c) => {
    c.header('Cache-Control', 'no-store');
    const session = await resolveSession(c);
    if (!session) return c.json({ admin: null }, 200);
    return c.json({ admin: session.admin, csrfToken: session.csrfToken });
  });

  app.post('/api/auth/login', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!isSameOriginMutation(c)) {
      return c.json({ error: '请求来源无效' }, 403);
    }
    const body = await readJsonObject(c);
    const email = validateEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) return c.json({ error: '请输入密码' }, 400);

    const ipKey = `ip:${getClientIp(c)}`;
    const emailKey = `email:${email}`;
    const [ipRetry, emailRetry] = await Promise.all([
      checkLoginThrottle(c.env.DB, ipKey),
      checkLoginThrottle(c.env.DB, emailKey),
    ]);
    const retryAfter = Math.max(ipRetry ?? 0, emailRetry ?? 0);
    if (retryAfter > 0) {
      c.header('Retry-After', String(retryAfter));
      return c.json({ error: '登录尝试过于频繁，请稍后再试' }, 429);
    }

    const row = await c.env.DB.prepare(
      'SELECT id, email, password_hash, display_name, role FROM admins WHERE email = ?',
    )
      .bind(email)
      .first<{ id: string; email: string; password_hash: string; display_name: string; role: string }>();

    const valid = row ? await verifyPassword(password, row.password_hash) : false;
    if (!row || !valid) {
      await Promise.all([
        recordLoginFailure(c.env.DB, ipKey),
        recordLoginFailure(c.env.DB, emailKey),
      ]);
      return c.json({ error: '邮箱或密码错误' }, 401);
    }

    const role = normalizeAccountRole(row.role);
    if (role !== 'admin') {
      return c.json({ error: '评测账号无权登录官网内容控制台，请使用 CivBench CLI 登录' }, 403);
    }

    await Promise.all([
      clearLoginThrottle(c.env.DB, ipKey),
      clearLoginThrottle(c.env.DB, emailKey),
    ]);

    const admin = { id: row.id, email: row.email, displayName: row.display_name, role };
    const { csrfToken } = await createAdminSession(c, admin);
    return c.json({ admin, csrfToken });
  });

  // --- CivBench CLI Token Auth API (supports existing admin & tester accounts) ---
  // 复用原有 admins 账户与 PBKDF2 密码校验，向本地 CLI 签发可吊销 Bearer Token，并可供 CivBench Worker 通过 Service Binding 鉴权。

  app.post('/api/auth/cli/login', async (c) => {
    c.header('Cache-Control', 'no-store');
    const body = await readJsonObject(c);
    const email = validateEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) return c.json({ error: '请输入密码' }, 400);

    const ipKey = `cli-ip:${getClientIp(c)}`;
    const emailKey = `cli-email:${email}`;
    const [ipRetry, emailRetry] = await Promise.all([
      checkLoginThrottle(c.env.DB, ipKey),
      checkLoginThrottle(c.env.DB, emailKey),
    ]);
    const retryAfter = Math.max(ipRetry ?? 0, emailRetry ?? 0);
    if (retryAfter > 0) {
      c.header('Retry-After', String(retryAfter));
      return c.json({ error: '登录尝试过于频繁，请稍后再试' }, 429);
    }

    const row = await c.env.DB.prepare(
      'SELECT id, email, password_hash, display_name, role FROM admins WHERE email = ?',
    )
      .bind(email)
      .first<{ id: string; email: string; password_hash: string; display_name: string; role: string }>();

    const valid = row ? await verifyPassword(password, row.password_hash) : false;
    if (!row || !valid) {
      await Promise.all([
        recordLoginFailure(c.env.DB, ipKey),
        recordLoginFailure(c.env.DB, emailKey),
      ]);
      return c.json({ error: '邮箱或密码错误' }, 401);
    }

    await Promise.all([
      clearLoginThrottle(c.env.DB, ipKey),
      clearLoginThrottle(c.env.DB, emailKey),
    ]);

    const user = {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: normalizeAccountRole(row.role),
    };
    const name = typeof body.name === 'string' ? body.name : typeof body.label === 'string' ? body.label : 'civbench-cli';
    const ttlDays = typeof body.ttlDays === 'number' ? body.ttlDays : undefined;
    const issued = await createCliToken(c.env.DB, user, { name, ttlDays });
    return c.json({
      token: issued.rawToken,
      tokenInfo: issued.token,
      user,
    });
  });

  app.get('/api/auth/cli/whoami', async (c) => {
    c.header('Cache-Control', 'no-store');
    const resolved = await resolveCliToken(c);
    if (!resolved) {
      return c.json({ error: 'CLI 令牌无效或已过期' }, 401);
    }
    return c.json({ user: resolved.user, token: resolved.token });
  });

  app.post('/api/auth/cli/logout', async (c) => {
    c.header('Cache-Control', 'no-store');
    const rawToken = extractBearerToken(c);
    if (!rawToken) {
      return c.json({ error: '缺少 Bearer 令牌' }, 401);
    }
    await revokeCliTokenByHash(c.env.DB, rawToken);
    return c.json({ ok: true });
  });

  app.get('/api/auth/cli/tokens', async (c) => {
    c.header('Cache-Control', 'no-store');
    const cli = await resolveCliToken(c);
    if (cli) {
      const tokens = await listCliTokensForUser(c.env.DB, cli.user.id);
      return c.json({ user: cli.user, tokens });
    }
    const session = await resolveSession(c);
    if (session) {
      const tokens = await listCliTokensForUser(c.env.DB, session.admin.id);
      return c.json({ user: session.admin, tokens });
    }
    return c.json({ error: '未登录或令牌无效' }, 401);
  });

  app.delete('/api/auth/cli/tokens/:id', async (c) => {
    c.header('Cache-Control', 'no-store');
    const targetId = c.req.param('id');
    const nowIso = new Date().toISOString();
    const cli = await resolveCliToken(c);
    let actor = cli?.user;
    if (!actor) {
      const session = await resolveSession(c);
      if (!session) return c.json({ error: '未登录或令牌无效' }, 401);
      if (!isSameOriginMutation(c)) return c.json({ error: '请求来源校验失败' }, 403);
      const csrfHeader = c.req.header('x-csrf-token') ?? '';
      if (!(await secretsMatch(csrfHeader, session.csrfToken))) {
        return c.json({ error: 'CSRF 令牌校验失败' }, 403);
      }
      actor = session.admin;
    }

    const res = actor.role === 'admin'
      ? await c.env.DB.prepare('UPDATE cli_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
          .bind(nowIso, targetId)
          .run()
      : await c.env.DB.prepare(
          'UPDATE cli_tokens SET revoked_at = ? WHERE id = ? AND admin_id = ? AND revoked_at IS NULL',
        )
          .bind(nowIso, targetId, actor.id)
          .run();

    if (!res.meta.changes) return c.json({ error: 'CLI 令牌不存在或已吊销' }, 404);
    return c.json({ ok: true });
  });

  app.post('/api/auth/logout', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!isSameOriginMutation(c)) {
      return c.json({ error: '请求来源无效' }, 403);
    }
    const session = await resolveSession(c);
    if (session) {
      const csrfHeader = c.req.header('x-csrf-token') ?? '';
      if (!(await secretsMatch(csrfHeader, session.csrfToken))) {
        return c.json({ error: 'CSRF 令牌校验失败' }, 403);
      }
    }
    await revokeCurrentSession(c);
    return c.json({ ok: true });
  });

  app.post('/api/auth/password', requireAdmin, async (c) => {
    c.header('Cache-Control', 'no-store');
    const admin = c.get('admin');
    if (!admin) return c.json({ error: '仅会话管理员可修改自身密码' }, 400);

    const body = await readJsonObject(c);
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = validatePassword(body.newPassword);

    const row = await c.env.DB.prepare('SELECT password_hash FROM admins WHERE id = ?')
      .bind(admin.id)
      .first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
      return c.json({ error: '当前密码不正确' }, 401);
    }

    const nextHash = await hashPassword(newPassword);
    const now = new Date().toISOString();
    await c.env.DB.prepare('UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(nextHash, now, admin.id)
      .run();

    // Revoke other sessions and active CLI tokens for this admin. 清理该管理员的其他登录会话与 CLI 令牌。
    const currentSessionId = c.get('sessionId');
    if (currentSessionId) {
      await c.env.DB.prepare('DELETE FROM admin_sessions WHERE admin_id = ? AND id != ?')
        .bind(admin.id, currentSessionId)
        .run();
    }
    await c.env.DB.prepare('UPDATE cli_tokens SET revoked_at = ? WHERE admin_id = ? AND revoked_at IS NULL')
      .bind(now, admin.id)
      .run();

    return c.json({ ok: true });
  });

  // --- Admin Console & Programmatic API (/api/admin/*) ---

  app.use('/api/admin/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    return requireAdmin(c, next);
  });

  app.get('/api/admin/news', async (c) => c.json({ news: await listNews(c.env.DB) }));
  app.post('/api/admin/news', async (c) => {
    const body = await readJsonObject(c);
    const created = await createNews(c.env.DB, body);
    return c.json({ news: created }, 201);
  });
  app.patch('/api/admin/news/:slug', async (c) => {
    const body = await readJsonObject(c);
    const updated = await updateNews(c.env.DB, c.req.param('slug'), body);
    return c.json({ news: updated });
  });
  app.delete('/api/admin/news/:slug', async (c) => {
    await deleteNews(c.env.DB, c.req.param('slug'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/blog', async (c) => c.json({ posts: await listBlogPosts(c.env.DB, false) }));
  app.post('/api/admin/blog', async (c) => {
    const body = await readJsonObject(c);
    const created = await createBlogPost(c.env.DB, body);
    return c.json({ post: created }, 201);
  });
  app.patch('/api/admin/blog/:id', async (c) => {
    const body = await readJsonObject(c);
    const updated = await updateBlogPost(c.env.DB, c.req.param('id'), body);
    return c.json({ post: updated });
  });
  app.delete('/api/admin/blog/:id', async (c) => {
    await deleteBlogPost(c.env.DB, c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/authors', async (c) => c.json({ authors: await listAuthors(c.env.DB) }));
  app.post('/api/admin/authors', async (c) => {
    const body = await readJsonObject(c);
    const created = await upsertAuthor(c.env.DB, body);
    return c.json({ author: created }, 201);
  });
  app.patch('/api/admin/authors/:username', async (c) => {
    const body = await readJsonObject(c);
    const updated = await upsertAuthor(c.env.DB, body, c.req.param('username'));
    return c.json({ author: updated });
  });
  app.delete('/api/admin/authors/:username', async (c) => {
    await deleteAuthor(c.env.DB, c.req.param('username'));
    return c.json({ ok: true });
  });

  app.get('/api/admin/admins', async (c) => c.json({ admins: await listAdmins(c.env.DB) }));
  app.post('/api/admin/admins', async (c) => {
    const body = await readJsonObject(c);
    const email = validateEmail(body.email);
    const displayName = typeof body.displayName === 'string' && body.displayName.trim()
      ? body.displayName.trim().slice(0, 40)
      : email.split('@')[0];
    const password = validatePassword(body.password);
    const roleRaw = body.role === undefined ? 'admin' : body.role;
    if (roleRaw !== 'admin' && roleRaw !== 'tester') {
      throw new ValidationError('角色仅支持 admin 或 tester');
    }
    const role = roleRaw;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(password);

    try {
      await c.env.DB.prepare(
        'INSERT INTO admins (id, email, password_hash, display_name, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(id, email, passwordHash, displayName, role, now, now)
        .run();
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed/i.test(error.message)) {
        return c.json({ error: '该账号邮箱已存在' }, 409);
      }
      throw error;
    }

    return c.json({ admin: { id, email, displayName, role, createdAt: now, updatedAt: now } }, 201);
  });

  app.delete('/api/admin/admins/:id', async (c) => {
    const targetId = c.req.param('id');
    const current = c.get('admin');
    if (current && current.id === targetId) {
      return c.json({ error: '不能移除当前正在登录的管理员' }, 400);
    }
    const target = await c.env.DB.prepare('SELECT id, role FROM admins WHERE id = ?')
      .bind(targetId)
      .first<{ id: string; role: string }>();
    if (!target) return c.json({ error: '管理员不存在' }, 404);
    if (target.role !== 'tester') {
      const countRow = await c.env.DB.prepare("SELECT COUNT(*) AS count FROM admins WHERE role = 'admin'")
        .first<{ count: number }>();
      if ((countRow?.count ?? 0) <= 1) {
        return c.json({ error: '至少需要保留一位管理员' }, 400);
      }
    }
    const result = await c.env.DB.prepare('DELETE FROM admins WHERE id = ?').bind(targetId).run();
    if (!result.meta.changes) return c.json({ error: '管理员不存在' }, 404);
    return c.json({ ok: true });
  });

  app.post('/api/admin/publish', async (c) => {
    const result = await triggerStaticPublish(c.env);
    return c.json(result, result.ok ? 200 : result.provider === 'unconfigured' ? 501 : 502);
  });

  app.onError((error, c) => {
    if (error instanceof ValidationError) {
      return c.json({ error: error.message }, error.status);
    }
    console.error(JSON.stringify({
      event: 'http.error',
      requestId: c.get('requestId') || 'unknown',
      error: error instanceof Error ? error.message : String(error),
    }));
    return c.json({ error: '服务器内部错误' }, 500);
  });

  return app;
}

const app = createApiApp();

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Env>;
