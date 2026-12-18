import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './index.js';

for (const [source, path] of [
  ['http://liyuanstudio.com:8080/products/?a=1&b=2', '/products/?a=1&b=2'],
  ['https://liyuanstudio.com//example.org/a%2Fb', '//example.org/a%2Fb'],
  ['https://liyuanstudio.com/', '/'],
]) {
  test(source, async () => {
    const response = await worker.fetch(new Request(source));
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://www.liyuanstudio.com' + path);
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
  });
}
