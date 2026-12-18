import { request } from 'node:https';
import { createSecureContext } from 'node:tls';

const hybrid = 'X25519MLKEM768';
const apex = 'liyuanstudio.com';
const www = 'www.liyuanstudio.com';
createSecureContext({ ecdhCurve: hybrid });

function check(host, strict) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: host,
      method: 'HEAD',
      agent: false,
      rejectUnauthorized: true,
      signal: AbortSignal.timeout(15_000),
      ...(strict && { minVersion: 'TLSv1.3', ecdhCurve: hybrid }),
    }, (res) => {
      const socket = res.socket;
      const group = socket.getEphemeralKeyInfo()?.name;
      const protocol = socket.getProtocol();
      const key = socket.getPeerX509Certificate()?.publicKey.asymmetricKeyType;
      const hsts = res.headers['strict-transport-security'];
      const maxAge = Number(hsts?.match(/(?:^|;)\s*max-age=(\d+)/i)?.[1] ?? 0);
      res.resume();
      console.log(host, strict ? 'hybrid-only' : 'default', protocol, group,
        'certificate:', key, 'HTTP', res.statusCode, 'HSTS:', hsts ?? 'missing');
      if (protocol !== 'TLSv1.3' || group !== hybrid) {
        reject(new Error('Expected TLS 1.3 with ' + hybrid));
      } else if (host === apex && (res.statusCode !== 301 || res.headers.location !== 'https://' + www + '/')) {
        reject(new Error('Unexpected apex redirect'));
      } else if (host === www && (res.statusCode !== 200 || maxAge < 31536000)) {
        reject(new Error('Expected homepage HTTP 200 and at least one year of HSTS'));
      } else if (host === apex && process.argv.includes('--require-apex-hsts') && maxAge < 31536000) {
        reject(new Error('Expected at least one year of apex HSTS'));
      } else {
        resolve();
      }
    });
    req.on('error', reject);
    req.end();
  });
}

for (const host of [apex, www]) {
  for (const strict of [false, true]) {
    try {
      await check(host, strict);
    } catch (error) {
      console.error(host, strict ? 'hybrid-only' : 'default', error.message);
      process.exitCode = 1;
    }
  }
}
