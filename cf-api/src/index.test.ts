import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPassword, verifyPassword } from './crypto.js';
import { createApiApp } from './index.js';
import type { WorkerBindings } from './types.js';

const MIGRATION_SQL = [
  readFileSync(resolve(import.meta.dirname, '../migrations/0001_initial.sql'), 'utf8'),
  readFileSync(resolve(import.meta.dirname, '../migrations/0002_civbench_cli_auth.sql'), 'utf8'),
].join('\n');

// Real SQLite adapter implementing Cloudflare D1Database for high-fidelity tests.
// 使用 Node 内置 SQLite 驱动模拟 Cloudflare D1 接口，直接执行真实迁移 DDL 与参数化 SQL。
function createSqliteD1(sqlite: DatabaseSync): D1Database {
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec(MIGRATION_SQL);

  function makeStatement(query: string, params: unknown[] = []): D1PreparedStatement {
    return {
      bind(...values: unknown[]) {
        return makeStatement(query, values);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const row = sqlite.prepare(query).get(...(params as never[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const rows = sqlite.prepare(query).all(...(params as never[])) as T[];
        return { results: rows, success: true, meta: { changes: 0 } };
      },
      async run(): Promise<D1Result<never>> {
        const info = sqlite.prepare(query).run(...(params as never[]));
        return {
          results: [],
          success: true,
          meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
        };
      },
    };
  }

  return {
    prepare(query: string) {
      return makeStatement(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const stmt of statements) {
        results.push((await stmt.all()) as D1Result<T>);
      }
      return results;
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
  };
}

describe('cf-api Worker + D1 Console', () => {
  let sqlite: DatabaseSync;
  let db: D1Database;
  let env: WorkerBindings;
  let app: ReturnType<typeof createApiApp>;

  beforeEach(async () => {
    sqlite = new DatabaseSync(':memory:');
    db = createSqliteD1(sqlite);
    env = {
      DB: db,
      CONSOLE_ORIGIN: 'https://api.liyuanstudio.com',
      SITE_ORIGIN: 'https://www.liyuanstudio.com',
      CORS_ORIGIN: 'https://www.liyuanstudio.com,https://liyuanstudio.com,https://api.liyuanstudio.com',
      GITHUB_OWNER: 'LiYuanStudio',
      GITHUB_REPO: 'liyuanstudio.com_web',
      PUBLISH_WORKFLOW: 'publish-content.yml',
      SESSION_SECRET: 'test-session-secret-0123456789abcdef',
      API_KEY: 'test-admin-api-key-0123456789abcdef',
    };
    app = createApiApp();

    const now = new Date().toISOString();
    const passHash = await hashPassword('StrongPass!12345', 10_000);
    await db
      .prepare('INSERT INTO admins (id, email, password_hash, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind('admin-1', 'admin@liyuanstudio.com', passHash, 'Studio Admin', now, now)
      .run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    sqlite.close();
  });

  async function req(path: string, init?: RequestInit): Promise<Response> {
    return app.fetch(new Request(`https://api.liyuanstudio.com${path}`, init), env);
  }

  async function loginCookie(): Promise<{ cookie: string; csrfToken: string }> {
    const res = await req('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://api.liyuanstudio.com',
      },
      body: JSON.stringify({ email: 'admin@liyuanstudio.com', password: 'StrongPass!12345' }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { csrfToken: string; admin: { email: string } };
    expect(body.admin.email).toBe('admin@liyuanstudio.com');
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('__Host-liyuan_console=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Strict');
    const cookie = setCookie.split(';')[0];
    return { cookie, csrfToken: body.csrfToken };
  }

  it('hashes and verifies PBKDF2 passwords safely', async () => {
    const hash = await hashPassword('MySecurePass99', 10_000);
    expect(hash.startsWith('pbkdf2_sha256$10000$')).toBe(true);
    expect(await verifyPassword('MySecurePass99', hash)).toBe(true);
    expect(await verifyPassword('WrongPass99', hash)).toBe(false);
    expect(await verifyPassword('MySecurePass99', 'invalid-format')).toBe(false);
  });

  it('serves the built-in Web Console UI with strict CSP and noindex headers', async () => {
    const htmlRes = await req('/');
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(htmlRes.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(await htmlRes.text()).toContain('LiYuan Studio API 控制台');

    const jsRes = await req('/console.js');
    expect(jsRes.status).toBe(200);
    expect(await jsRes.text()).toContain('/api/admin/publish');

    const cssRes = await req('/console.css');
    expect(cssRes.status).toBe(200);
  });

  it('reports health via D1 and serves empty public site-content initially', async () => {
    const health = await req('/api/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, runtime: 'cloudflare-workers', database: 'd1' });

    const content = await req('/api/site-content');
    expect(content.status).toBe(200);
    expect(await content.json()).toEqual({ version: 1, news: [], posts: [], authors: [] });
  });

  it('blocks unauthenticated and CSRF-missing admin mutations, and supports X-API-Key', async () => {
    const unauth = await req('/api/admin/news', { method: 'GET' });
    expect(unauth.status).toBe(401);

    const badKey = await req('/api/admin/news', { headers: { 'X-API-Key': 'wrong-key' } });
    expect(badKey.status).toBe(401);

    const goodKey = await req('/api/admin/news', { headers: { 'X-API-Key': env.API_KEY! } });
    expect(goodKey.status).toBe(200);

    const { cookie } = await loginCookie();
    const missingCsrf = await req('/api/admin/news', {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: 'https://api.liyuanstudio.com',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'No CSRF', slug: 'no-csrf', date: '2026-11-27' }),
    });
    expect(missingCsrf.status).toBe(403);
  });

  it('manages authors, news, blog posts, and exports only published/public posts to /api/site-content', async () => {
    const { cookie, csrfToken } = await loginCookie();
    const headers = {
      Cookie: cookie,
      Origin: 'https://api.liyuanstudio.com',
      'X-CSRF-Token': csrfToken,
      'Content-Type': 'application/json',
    };

    // Create author
    const authorRes = await req('/api/admin/authors', {
      method: 'POST',
      headers,
      body: JSON.stringify({ username: 'liyuan', displayName: 'LiYuan Team', bio: '工作室编辑部' }),
    });
    expect(authorRes.status).toBe(201);

    // Create news
    const newsRes = await req('/api/admin/news', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: '全面迁入 Cloudflare',
        slug: 'migrate-to-cloudflare',
        tag: '工程动态',
        date: '2026-11-27',
        description: '解除 Vercel 与 MongoDB 依赖。',
        content: '## 迁移完成\n\n全面使用 Cloudflare Pages + Workers + D1。',
      }),
    });
    expect(newsRes.status).toBe(201);

    // Create 1 published public post + 1 draft post
    const pubPostRes = await req('/api/admin/blog', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: '为什么我们切到纯静态官网',
        slug: 'why-static-site',
        authorUsername: 'liyuan',
        category: '工程',
        tags: ['Cloudflare', 'D1'],
        status: 'published',
        visibility: 'public',
        content: '纯静态页面更快、更稳定。',
      }),
    });
    expect(pubPostRes.status).toBe(201);
    const pubPost = ((await pubPostRes.json()) as { post: { id: string; blogNumber: number } }).post;
    expect(pubPost.blogNumber).toBe(1);

    const draftPostRes = await req('/api/admin/blog', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: '内部草稿不可泄露',
        slug: 'secret-draft',
        authorUsername: 'liyuan',
        status: 'draft',
        visibility: 'public',
        content: '草稿正文',
      }),
    });
    expect(draftPostRes.status).toBe(201);

    // Public site-content should only include published+public posts
    const siteContentRes = await req('/api/site-content');
    expect(siteContentRes.status).toBe(200);
    const siteContent = (await siteContentRes.json()) as {
      news: Array<{ slug: string }>;
      posts: Array<{ slug: string; blogNumber: number }>;
      authors: Array<{ username: string }>;
    };
    expect(siteContent.news.map((n) => n.slug)).toEqual(['migrate-to-cloudflare']);
    expect(siteContent.posts.map((p) => p.slug)).toEqual(['why-static-site']);
    expect(siteContent.authors.map((a) => a.username)).toEqual(['liyuan']);

    // Delete news and confirm removal
    const delRes = await req('/api/admin/news/migrate-to-cloudflare', { method: 'DELETE', headers });
    expect(delRes.status).toBe(200);
    const afterDel = await req('/api/news/migrate-to-cloudflare');
    expect(afterDel.status).toBe(404);
  });

  it('triggers Cloudflare Pages Deploy Hook when configured', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    env.CF_DEPLOY_HOOK_URL = 'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/test-hook-id';

    const res = await req('/api/admin/publish', {
      method: 'POST',
      headers: { 'X-API-Key': env.API_KEY! },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; provider: string };
    expect(body.ok).toBe(true);
    expect(body.provider).toBe('cloudflare-deploy-hook');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('throttles repeated failed login attempts', async () => {
    for (let i = 0; i < 10; i += 1) {
      const fail = await req('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://api.liyuanstudio.com',
          'cf-connecting-ip': '203.0.113.10',
        },
        body: JSON.stringify({ email: 'admin@liyuanstudio.com', password: 'WrongPassword!' }),
      });
      expect(fail.status).toBe(401);
    }

    const locked = await req('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://api.liyuanstudio.com',
        'cf-connecting-ip': '203.0.113.10',
      },
      body: JSON.stringify({ email: 'admin@liyuanstudio.com', password: 'StrongPass!12345' }),
    });
    expect(locked.status).toBe(429);
  });

  it('supports CivBench CLI login, token introspection, revocation, and tester role isolation', async () => {
    // Existing admin can sign in via CLI without browser Origin header
    const cliLogin = await req('/api/auth/cli/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@liyuanstudio.com',
        password: 'StrongPass!12345',
        label: 'workstation',
        ttlDays: 14,
      }),
    });
    expect(cliLogin.status).toBe(200);
    const cliPayload = (await cliLogin.json()) as {
      token: string;
      tokenInfo: { id: string; name: string; scopes: string[] };
      user: { id: string; email: string; role: string };
    };
    expect(cliPayload.token.startsWith('cb_live_')).toBe(true);
    expect(cliPayload.user.role).toBe('admin');
    expect(cliPayload.tokenInfo.scopes).toEqual(['civbench:run', 'civbench:admin']);

    // Whoami works with Bearer token (also used over Service Binding by CivBench Worker)
    const whoami = await req('/api/auth/cli/whoami', {
      headers: { Authorization: `Bearer ${cliPayload.token}` },
    });
    expect(whoami.status).toBe(200);
    const whoBody = (await whoami.json()) as { user: { email: string; role: string }; token: { id: string } };
    expect(whoBody.user.email).toBe('admin@liyuanstudio.com');
    expect(whoBody.token.id).toBe(cliPayload.tokenInfo.id);

    // Admin creates a tester account via console session
    const { cookie, csrfToken } = await loginCookie();
    const createTester = await req('/api/admin/admins', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://api.liyuanstudio.com',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        email: 'tester@liyuanstudio.com',
        displayName: 'CivBench Tester',
        password: 'TesterPass!12345',
        role: 'tester',
      }),
    });
    expect(createTester.status).toBe(201);

    // Tester is blocked from CMS web console login
    const testerConsole = await req('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://api.liyuanstudio.com',
      },
      body: JSON.stringify({ email: 'tester@liyuanstudio.com', password: 'TesterPass!12345' }),
    });
    expect(testerConsole.status).toBe(403);

    // Tester can log into CivBench CLI with civbench:run scope only
    const testerCli = await req('/api/auth/cli/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'tester@liyuanstudio.com', password: 'TesterPass!12345' }),
    });
    expect(testerCli.status).toBe(200);
    const testerPayload = (await testerCli.json()) as {
      token: string;
      tokenInfo: { id: string; scopes: string[] };
      user: { role: string };
    };
    expect(testerPayload.user.role).toBe('tester');
    expect(testerPayload.tokenInfo.scopes).toEqual(['civbench:run']);

    // Tester cannot revoke admin's token
    const crossRevoke = await req(`/api/auth/cli/tokens/${cliPayload.tokenInfo.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${testerPayload.token}` },
    });
    expect(crossRevoke.status).toBe(404);

    // CLI logout revokes tester token immediately
    const logoutRes = await req('/api/auth/cli/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${testerPayload.token}` },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogout = await req('/api/auth/cli/whoami', {
      headers: { Authorization: `Bearer ${testerPayload.token}` },
    });
    expect(afterLogout.status).toBe(401);
  });
});
