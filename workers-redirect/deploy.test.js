import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('publish only the tested apex module and stop on upload failure', async (t) => {
  Object.assign(process.env, {
    GITHUB_REF: 'refs/heads/main', GITHUB_SHA: 'test',
    CLOUDFLARE_ACCOUNT_ID: 'account', CLOUDFLARE_API_TOKEN: 'placeholder',
  });
  const path = 'https://api.cloudflare.com/client/v4/accounts/account/workers/scripts/liyuanstudio-apex-redirect';
  const source = await readFile('workers-redirect/index.js', 'utf8');
  const calls = [];
  let deny = true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url);
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    if (url === path + '/versions') {
      assert.equal(await options.body.get('index.js').text(), source);
      if (deny) return Response.json({ success: false }, { status: 403 });
      return Response.json({ success: true, result: { id: 'uploaded' } });
    }
    assert.equal(url, path + '/deployments');
    assert.deepEqual(JSON.parse(options.body).versions, [{ version_id: 'uploaded', percentage: 100 }]);
    return Response.json({ success: true, result: { id: 'published' } });
  });
  await assert.rejects(import('../scripts/deploy-apex.mjs?denied'), /HTTP 403/);
  assert.equal(calls.length, 1);
  deny = false;
  await import('../scripts/deploy-apex.mjs?success');
  assert.equal(calls.length, 3);
  process.env.GITHUB_REF = 'refs/heads/other';
  await assert.rejects(import('../scripts/deploy-apex.mjs?other'), /main release/);
  assert.equal(calls.length, 3);
});
