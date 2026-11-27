# Agent Guide — liyuanstudio.com_web

> This file is written for AI coding agents. It summarizes the actual Cloudflare-native architecture, build process, runtime behavior, and conventions in this repository.

## Project overview

This is the official marketing website and content API console for **LiYuan Studio**, running **100% on Cloudflare** (no Vercel, no MongoDB):

- **Public website (`www.liyuanstudio.com`):** A pure static pre-rendered React + TypeScript site hosted on **Cloudflare Pages** (`wrangler.jsonc`, output `dist/`). It exposes **zero account, login, registration, profile, or runtime backend API features**.
- **API & Web Console (`api.liyuanstudio.com`):** A standalone **Cloudflare Worker + Cloudflare D1** workspace (`cf-api/`, package `liyuanstudio-cf-api`) serving both public read-only JSON APIs and the built-in dark-mode Admin Web Console at `/`.
- **Apex redirect (`liyuanstudio.com`):** `workers-redirect/` redirects apex traffic to `https://www.liyuanstudio.com`.

## Tech stack

### Public Static Website (root)

- **Framework:** React 19 + TypeScript 5 (strict mode) + Vite 7
- **Pre-rendering:** `scripts/build-site.ts` compiles `src/site/render.tsx` via Vite SSR, renders every public page (`/`, `/products/`, `/products/papyrusdesktop/`, `/release/`, `/release/<slug>/`, `/blog/`, `/<author>/`, `/<author>/<number>/`, `/404.html`) into static HTML in `dist/`, and writes `_headers`, `_redirects`, `sitemap.xml`, `robots.txt`, and `site-content.json`.
- **Styling:** Plain CSS (`src/styles.css`, `src/theme.css`, component CSS), `@arco-design/web-react/icon` for GitHub icon.
- **Testing:** Vitest 4 + Testing Library + jsdom + axe-core accessibility checks (`npm run test:web`, `npm run coverage`).

### API & Console (`cf-api/`)

- **Runtime:** Cloudflare Workers + Hono 4 (`compatibility_flags: ["nodejs_compat"]`, Workers Logs + Traces enabled)
- **Database:** Cloudflare D1 (SQLite), schema in `cf-api/migrations/0001_initial.sql`
- **Auth:** Admin-only PBKDF2-SHA256 password hashing (Web Crypto), D1-backed opaque random sessions with `__Host-liyuan_console` (`HttpOnly; Secure; SameSite=Strict`) cookie, double-submit `X-CSRF-Token` + Origin checks, login throttling (`login_throttles`), plus timing-safe `X-API-Key` for programmatic access.
- **Testing:** Vitest 4 running real SQLite (`node:sqlite` `DatabaseSync`) against `cf-api/migrations/0001_initial.sql` (`npm run test:api`).

## Key files

| Path | Purpose |
|------|---------|
| `package.json` | Root workspace config (`workspaces: ["cf-api"]`) and build/test/deploy scripts |
| `wrangler.jsonc` | Cloudflare Pages config (`liyuanstudiocom`, `pages_build_output_dir: "dist"`) |
| `static-site/index.html` | HTML shell template for static pre-rendering |
| `static-site/headers.txt` | Copied to `dist/_headers` (strict CSP, HSTS, immutable `/assets/*` cache) |
| `src/lib/public-content.ts` | Shared strict allowlist validator (`parsePublicContent`) used by both static builder and `cf-api` |
| `src/site/` | Static page registry (`pages.ts`), SSR entry (`render.tsx`), client hydrator (`client.tsx`), router (`SitePage.tsx`) |
| `scripts/build-site.ts` | Pre-renders all public pages into `dist/` |
| `scripts/sync-site-content.ts` | Fetches `PublicContent` snapshot from `https://api.liyuanstudio.com/api/site-content` |
| `scripts/test-static-site.ts` | End-to-end static build & XSS/no-account verification |
| `scripts/check-secrets.ts` | Secret leak scanner across tracked files |
| `cf-api/wrangler.jsonc` | Cloudflare Worker + D1 (`DB`) config for `liyuanstudio-api` |
| `cf-api/migrations/0001_initial.sql` | D1 schema (`admins`, `admin_sessions`, `authors`, `news`, `blog_posts`, `login_throttles`) |
| `cf-api/src/index.ts` | Hono API + built-in Web Console routes |
| `cf-api/scripts/create-admin.ts` | Interactive PBKDF2 SQL generator for bootstrapping D1 admin accounts |
| `cf-api/scripts/snapshot-to-sql.ts` | Converts a `PublicContent` JSON snapshot into idempotent D1 import SQL |

## Common commands

```bash
npm run dev              # Local static site preview (reads .site-content/public.json if present)
npm run dev:api          # Local cf-api Worker + local D1 console
npm run sync:site-content # Fetch public snapshot from https://api.liyuanstudio.com/api/site-content
npm run build            # Typecheck + build pure static site into dist/ (pass -- --allow-empty if offline)
npm run build:api        # Typecheck + wrangler deploy --dry-run for cf-api
npm test                 # Run web + cf-api test suites
npm run test:site        # Full static build integration verification
npm run coverage         # Web unit test coverage (80% threshold)
npm run check:secrets    # Secret scan on tracked files
npm run deploy:site      # Deploy dist/ to Cloudflare Pages
npm run deploy:api       # Deploy cf-api Worker to Cloudflare
```

## Security & operational rules

- Never add Vercel, MongoDB/Mongoose, or public user account routes back to the website.
- Never commit `.env`, `cf-api/.dev.vars`, D1 SQL files with real password hashes, or API tokens.
- Keep `cf-api/worker-configuration.d.ts` synced with `cf-api/wrangler.jsonc` via `wrangler types --include-runtime=false --config cf-api/wrangler.jsonc cf-api/worker-configuration.d.ts` whenever bindings change.
- Always use parameterized `.prepare(...).bind(...)` queries in D1 and never interpolate untrusted input into SQL or `innerHTML`.
