# liyuanstudio.com_web

LiYuan Studio 官网与内容 API 控制台，全面运行在 **Cloudflare**（无 Vercel、无 MongoDB）。

- **公开官网（`www.liyuanstudio.com`）**：React + TypeScript + Vite 预渲染生成的**纯静态网站**，部署在 **Cloudflare Pages**，不提供任何账号、登录、注册或工作台入口（类似 `moonshot.cn` 官网形态）。
- **API 与管理控制台（`api.liyuanstudio.com`）**：独立 **Cloudflare Worker + Cloudflare D1**（`cf-api/`），同一域名下同时提供公开只读 JSON API 与内置暗色 Web 管理控制台（管理动态、博客、作者、管理员并一键触发官网静态发布）。
- **Apex 重定向（`liyuanstudio.com`）**：`workers-redirect/` 将根域名 301 重定向至 `https://www.liyuanstudio.com`。

## 目录结构

```text
.
├── cf-api/                  # Cloudflare Worker + D1 API 与内置 Web 控制台（api.liyuanstudio.com）
│   ├── migrations/          # D1 SQLite 迁移脚本（0001_initial.sql）
│   ├── scripts/             # 管理员创建与快照导出 D1 SQL 工具
│   ├── src/                 # Hono Worker、PBKDF2/Cookie 鉴权、D1 读写、内置控制台 UI
│   └── wrangler.jsonc       # Worker + D1 绑定与可观测性配置
├── src/                     # 纯静态官网 React 组件、页面与静态渲染入口
├── static-site/             # 静态站 HTML 模板与 Cloudflare Pages 安全头（headers.txt）
├── scripts/                 # 静态站点构建、内容快照同步、集成测试与密钥扫描脚本
├── public/                  # 静态品牌资源、图标与图片
├── workers-redirect/        # liyuanstudio.com -> www.liyuanstudio.com 重定向 Worker
├── wrangler.jsonc           # Cloudflare Pages 纯静态站配置（输出目录 dist）
└── docs/cloudflare-static-site.md  # Cloudflare 架构、首次上线与数据迁移清单
```

## 常用脚本

| 脚本 | 说明 |
|---|---|
| `npm run dev` | 启动纯静态官网本地开发预览（自动读取 `.site-content/public.json`，无快照则空内容预览） |
| `npm run dev:api` | 启动 `cf-api` 本地 Cloudflare Worker + 本地 D1 控制台 |
| `npm run sync:site-content` | 从 `https://api.liyuanstudio.com/api/site-content` 拉取公开内容快照 |
| `npm run build` | 类型检查并预渲染纯静态官网至 `dist/`（无快照时可传 `-- --allow-empty`） |
| `npm run build:api` | 类型检查并执行 `cf-api` Wrangler 打包演练（`--dry-run`） |
| `npm run test` | 运行官网单测 + `cf-api`（内置 SQLite 实跑 D1 迁移）集成测试 |
| `npm run test:site` | 使用独立测试快照执行真实静态构建、XSS 与无账号路由校验 |
| `npm run check:secrets` | 扫描已追踪文件中的密钥与敏感配置 |
| `npm run deploy:site` | 发布 `dist/` 到 Cloudflare Pages（`liyuanstudiocom`） |
| `npm run deploy:api` | 发布 `cf-api` Worker 到 Cloudflare |

## API 与控制台（`https://api.liyuanstudio.com`）

### 内置 Web 控制台

- 访问 `https://api.liyuanstudio.com/` 即可打开管理员控制台（仅管理员登录，不开放公开注册）。
- 登录会话采用 D1 持久化高熵令牌哈希 + `HttpOnly; Secure; SameSite=Strict` Cookie（`__Host-liyuan_console`）与 CSRF 双重校验，同时支持 `X-API-Key` 供脚本或自动化调用。
- 支持在线增删改 **动态（News）**、**博客（Blog，含草稿/已发布与公开/不列出）**、**作者（Authors）**、**管理员（Admins）**，并可一键点击「发布静态官网」触发静态重建。

### 公开只读接口

- `GET /api/health` — D1 连通性健康检查
- `GET /api/site-content` — 静态官网全量公开快照（严格字段白名单，过滤草稿与私有数据）
- `GET /api/news`、`GET /api/news/:slug` — 公开动态列表与详情
- `GET /api/blog`、`GET /api/blog/:author/:number` — 公开博客列表与详情
- `GET /api/authors` — 公开作者列表

## 首次迁移到 Cloudflare 上线步骤

完整上线与数据导入说明见 [`docs/cloudflare-static-site.md`](docs/cloudflare-static-site.md)。简要流程：

1. 创建 D1 数据库 `liyuanstudio-db` 并把返回的 `database_id` 填入 `cf-api/wrangler.jsonc`。
2. 执行 `npm run db:migrate:remote --workspace=cf-api` 应用建表迁移。
3. 使用 `npm run import-snapshot --workspace=cf-api` 将历史导出的 `.site-content/public.json` 转为幂等 SQL 并通过 `wrangler d1 execute` 导入 D1。
4. 使用 `npm run create-admin --workspace=cf-api` 生成首个管理员 SQL 并导入 D1。
5. 通过 `wrangler secret put` 为 `cf-api` 配置 `SESSION_SECRET`、`API_KEY`，以及 `CF_DEPLOY_HOOK_URL`（或 `GITHUB_TOKEN`）。
6. 在 Cloudflare Dashboard 将自定义域名 `api.liyuanstudio.com` 绑定至 `liyuanstudio-api` Worker，并触发 `publish-content.yml` 发布纯静态官网至 `www.liyuanstudio.com`。
