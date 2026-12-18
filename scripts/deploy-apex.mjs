import { readFile } from 'node:fs/promises';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GITHUB_SHA: sha } = process.env;
if (!account || !token || !sha || process.env.GITHUB_REF !== 'refs/heads/main') {
  throw new Error('Expected a main release with Cloudflare credentials');
}

const worker = 'liyuanstudio-apex-redirect';
const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/workers/scripts/${worker}`;
const config = await readFile('workers-redirect/wrangler.toml', 'utf8');
const date = config.match(/^compatibility_date = "(\d{4}-\d{2}-\d{2})"/m)?.[1];
if (!date || !config.includes(`name = "${worker}"`)) throw new Error('Unexpected Worker configuration');

async function post(path, body, headers = {}) {
  const response = await fetch(endpoint + path, {
    method: 'POST',
    headers: { ...headers, Authorization: `Bearer ${token}` },
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
    body,
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    const codes = data.errors?.map(error => error.code).join(', ');
    throw new Error(`Cloudflare ${path} HTTP ${response.status} (codes: ${codes})`);
  }
  return data.result;
}

// Deploy a script version without touching custom domains. 仅发布脚本版本，不改域名绑定。
const metadata = {
  main_module: 'index.js',
  compatibility_date: date,
  annotations: { 'workers/message': `Apex redirect ${sha}` },
};
const form = new FormData();
form.set('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
const source = await readFile('workers-redirect/index.js');
form.set('index.js', new Blob([source], { type: 'application/javascript+module' }), 'index.js');
const version = await post('/versions', form);
if (!version.id) throw new Error('Missing Worker version ID');
const deployment = await post('/deployments', JSON.stringify({
  strategy: 'percentage',
  versions: [{ version_id: version.id, percentage: 100 }],
}), { 'Content-Type': 'application/json' });
console.log(worker, 'version', version.id, 'deployment', deployment.id);
