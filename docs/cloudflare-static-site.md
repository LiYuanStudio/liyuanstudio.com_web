# Cloudflare 全栈架构与迁移上线指南

本文档记录 LiYuan Studio 彻底解除 Vercel 与 MongoDB 依赖、全面迁入 Cloudflare 的最终架构与首次上线检查清单。

## 架构总览

| 域名 | Cloudflare 产品 | 源码目录 | 职责 |
| --- | --- | --- | --- |
| `https://www.liyuanstudio.com` | Cloudflare Pages（纯静态） | 根目录 `src/` + `static-site/` → `dist/` | 品牌首页、产品页、动态页、博客与公开作者阅读页；无任何账号/登录/工作台功能，无 Pages Functions |
| `https://liyuanstudio.com` | Cloudflare Workers | `workers-redirect/` | 301 重定向至 `https://www.liyuanstudio.com` |
| `https://api.liyuanstudio.com` | Cloudflare Workers + D1 | `cf-api/` | 公开只读内容 API（`/api/site-content`、`/api/news`、`/api/blog`、`/api/authors`、`/api/health`）与内置管理员 Web 控制台（`/`） |

## 内容发布链路

1. 管理员登录 `https://api.liyuanstudio.com/` 控制台，在 Cloudflare D1 中维护动态、博客与作者。
2. 管理员点击控制台右上角「发布静态官网」（调用 `POST /api/admin/publish`），触发 Cloudflare Pages Deploy Hook 或 GitHub Actions `publish-content.yml`；同时 `publish-content.yml` 也会每 15 分钟定时检查 `/api/site-content` 是否有变更。
3. 构建流水线执行：
   ```bash
   npm run sync:site-content
   npm run build:site -- --snapshot .site-content/public.json --out dist
   npx wrangler pages deploy dist --project-name liyuanstudiocom --branch main
   ```
4. `dist/` 仅包含预渲染 HTML、静态资源、`_headers`、`_redirects`、`sitemap.xml`、`robots.txt` 与 `site-content.json`，不附带任何后端代理或账号入口。

## 首次切流与数据迁移步骤（一次性平台配置）

以下步骤需要已登录目标 Cloudflare 账号的管理员执行（本地未登录 Wrangler，代码改造本身不会改动线上资源）：

### 1. 创建 D1 数据库并回填 `database_id`

```bash
npx wrangler d1 create liyuanstudio-db
```

将命令输出的 `database_id` 填入 `cf-api/wrangler.jsonc` 的 `d1_databases[0].database_id` 并提交。

### 2. 执行远程建表迁移

```bash
npm run db:migrate:remote --workspace=cf-api
```

### 3. 导入历史公开内容快照（零数据丢失）

若本地保留有从旧系统导出的 `.site-content/public.json`（含历史动态、博客与作者），执行：

```bash
npm run import-snapshot --workspace=cf-api -- --snapshot .site-content/public.json --out .site-content/d1-import.sql
npx wrangler d1 execute liyuanstudio-db --remote --config cf-api/wrangler.jsonc --file .site-content/d1-import.sql
```

### 4. 创建首个控制台管理员

```bash
npm run create-admin --workspace=cf-api -- --email admin@liyuanstudio.com --display-name "LiYuan Admin"
```

将输出的 `INSERT INTO admins ...` SQL 存入临时文件（位于 gitignored 的 `.site-content/` 内）并执行：

```bash
npx wrangler d1 execute liyuanstudio-db --remote --config cf-api/wrangler.jsonc --file .site-content/init-admin.sql
```

完成后删除该临时 SQL 文件。

### 5. 配置 Worker Secrets 与自定义域名

```bash
npx wrangler secret put SESSION_SECRET --config cf-api/wrangler.jsonc
npx wrangler secret put API_KEY --config cf-api/wrangler.jsonc
# 二选一（用于控制台「发布静态官网」按钮）：
npx wrangler secret put CF_DEPLOY_HOOK_URL --config cf-api/wrangler.jsonc
# 或
npx wrangler secret put GITHUB_TOKEN --config cf-api/wrangler.jsonc
```

部署 Worker 并在 Cloudflare Dashboard 为 `liyuanstudio-api` 绑定自定义域名 `api.liyuanstudio.com`：

```bash
npm run deploy:api
```

### 6. 配置 GitHub Actions 与清理旧平台

- GitHub Repository Secrets 仅保留：
  - `CLOUDFLARE_API_TOKEN`（需包含 Pages Deploy、Workers Scripts Edit、D1 Edit 权限）
  - `CLOUDFLARE_ACCOUNT_ID`
- 确认 `https://api.liyuanstudio.com/api/health` 与 `/api/site-content` 返回正常后，手动运行一次 `Publish static site to Cloudflare Pages` 工作流，验证 `https://www.liyuanstudio.com/` 全站静态访问正常。
- 验收通过后，即可在 Vercel 与 MongoDB Atlas 控制台停用并清理旧项目/集群及旧 GitHub Secrets（`VERCEL_TOKEN`、`DEPLOY_CONSOLE_API_KEY` 等）。
