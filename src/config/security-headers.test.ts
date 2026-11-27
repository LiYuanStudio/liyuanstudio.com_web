import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function readContentSecurityPolicy(): Map<string, string[]> {
  const headers = readFileSync(resolve(process.cwd(), 'static-site/headers.txt'), 'utf8');
  const cspHeader = headers
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith('Content-Security-Policy:'));

  if (!cspHeader) {
    throw new Error('Content-Security-Policy header is missing');
  }

  const policy = cspHeader.slice('Content-Security-Policy:'.length).trim();
  return new Map(
    policy.split(';').map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }),
  );
}

describe('Cloudflare static site & API security config', () => {
  it('enforces strict CSP on the static site without unsafe script sources', () => {
    const directives = readContentSecurityPolicy();

    expect(directives.get('img-src')).toEqual(["'self'", 'data:', 'blob:', 'https:']);
    expect(directives.get('connect-src')).toEqual([
      "'self'",
      'https://cloudflareinsights.com',
      'https://api.github.com',
    ]);
    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('base-uri')).toEqual(["'none'"]);
    expect(directives.get('object-src')).toEqual(["'none'"]);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('form-action')).toEqual(["'self'"]);
  });

  it('keeps root Cloudflare Pages config purely static with zero Vercel upstream references', () => {
    const raw = readFileSync(resolve(process.cwd(), 'wrangler.jsonc'), 'utf8');
    expect(raw).not.toMatch(/vercel|API_UPSTREAM_ORIGIN|WORKSPACE_UPSTREAM_ORIGIN/i);
    const config = JSON.parse(raw) as { name: string; pages_build_output_dir: string };
    expect(config.name).toBe('liyuanstudiocom');
    expect(config.pages_build_output_dir).toBe('dist');
  });

  it('configures cf-api with D1 binding and full Workers observability (logs + traces)', () => {
    const raw = readFileSync(resolve(process.cwd(), 'cf-api/wrangler.jsonc'), 'utf8');
    expect(raw).not.toMatch(/vercel|mongodb/i);
    const config = JSON.parse(raw) as {
      d1_databases?: Array<{ binding: string; database_name: string }>;
      observability?: { enabled?: boolean; logs?: { enabled?: boolean }; traces?: { enabled?: boolean } };
    };
    expect(config.d1_databases?.[0]?.binding).toBe('DB');
    expect(config.d1_databases?.[0]?.database_name).toBe('liyuanstudio-db');
    expect(config.observability?.enabled).toBe(true);
    expect(config.observability?.logs?.enabled).toBe(true);
    expect(config.observability?.traces?.enabled).toBe(true);
  });
});
