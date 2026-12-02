import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { parsePublicContent, type PublicContent } from './src/lib/public-content.js';
import { getSitePages } from './src/site/pages.js';

const EMPTY_CONTENT: PublicContent = { version: 1, news: [], posts: [], authors: [] };

function loadLocalSnapshot(): PublicContent {
  const snapshotPath = resolve(import.meta.dirname, '.site-content/public.json');
  if (!existsSync(snapshotPath)) return EMPTY_CONTENT;
  try {
    return parsePublicContent(JSON.parse(readFileSync(snapshotPath, 'utf8')));
  } catch {
    return EMPTY_CONTENT;
  }
}

function staticSiteDevMiddleware(): Plugin {
  return {
    name: 'static-site-dev',
    configureServer(server) {
      const templatePath = resolve(import.meta.dirname, 'static-site/index.html');
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || req.method !== 'GET') return next();
        const [rawPath] = req.url.split('?');
        if (
          rawPath.startsWith('/@') ||
          rawPath.startsWith('/src/') ||
          rawPath.startsWith('/node_modules/') ||
          rawPath.includes('.')
        ) {
          return next();
        }

        const normalizedPath = rawPath.endsWith('/') ? rawPath : `${rawPath}/`;
        const content = loadLocalSnapshot();
        const pages = getSitePages(content);
        const matched = pages.find((p) => p.pathname === normalizedPath)
          ?? pages.find((p) => p.pathname === '/404.html')!;

        // Rewrite relative static-site template entry to repo-root URL for Vite dev server.
        // 将模板中的相对入口路径改写为仓库根绝对路径，避免子路由或根目录解析不到 client.tsx。
        const rawHtml = readFileSync(templatePath, 'utf8').replace(
          'src="../src/site/client.tsx"',
          'src="/src/site/client.tsx"',
        );
        const transformed = await server.transformIndexHtml(req.url, rawHtml);
        const json = JSON.stringify(matched.state).replace(/</g, '\\u003c');
        const html = transformed
          .replace(/<title>.*?<\/title>/s, `<title>${matched.title}</title>`)
          .replace('<!--site-html-->', '')
          .replace('<!--site-data-->', `<script type="application/json" id="site-data">${json}</script>`);

        res.statusCode = matched.pathname === '/404.html' ? 404 : 200;
        res.setHeader('Content-Type', 'text/html; charset=UTF-8');
        res.end(html);
      });
    },
  };
}

export default defineConfig({
  publicDir: 'public',
  plugins: [react(), staticSiteDevMiddleware()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  ssr: { noExternal: ['@arco-design/web-react'] },
});
