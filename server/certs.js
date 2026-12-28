import fs from 'node:fs';
import path from 'node:path';
import selfsigned from 'selfsigned';
import { getNetworkAddresses } from './config.js';

export async function loadOrGenerateCerts(config, { forceRegenerate = false } = {}) {
  if (!forceRegenerate && config.httpsCertPath && config.httpsKeyPath) {
    const certPath = path.resolve(config.httpsCertPath);
    const keyPath = path.resolve(config.httpsKeyPath);
    if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
      return {
        cert: fs.readFileSync(certPath, 'utf8'),
        key: fs.readFileSync(keyPath, 'utf8'),
        certPath,
        keyPath,
        source: 'custom',
        altNames: [],
      };
    }
    console.warn(
      `[HTTPS] Указанные сертификаты не найдены (${certPath} / ${keyPath}), будет использован самоподписанный.`
    );
  }

  const certDir = config.certsDir;
  const certPath = path.join(certDir, 'server.crt');
  const keyPath = path.join(certDir, 'server.key');

  if (!forceRegenerate && fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    return {
      cert: fs.readFileSync(certPath, 'utf8'),
      key: fs.readFileSync(keyPath, 'utf8'),
      certPath,
      keyPath,
      source: 'self-signed',
      altNames: [],
    };
  }

  fs.mkdirSync(certDir, { recursive: true });
  const { lan, tailscale } = getNetworkAddresses();
  const ips = Array.from(
    new Set(['127.0.0.1', ...lan.map((x) => x.ip), ...tailscale.map((x) => x.ip)])
  );

  const altNames = [
    { type: 2, value: 'localhost' },
    ...ips.map((ip) => ({ type: 7, ip })),
  ];

  const attrs = [{ name: 'commonName', value: 'localhost' }];
  const options = {
    days: 365,
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: true },
      { name: 'subjectAltName', altNames },
    ],
  };

  const pems = await selfsigned.generate(attrs, options);
  const cert = pems.cert;
  const key = pems.private;

  fs.writeFileSync(certPath, cert, 'utf8');
  fs.writeFileSync(keyPath, key, 'utf8');

  return {
    cert,
    key,
    certPath,
    keyPath,
    source: 'self-signed',
    altNames: ['localhost', ...ips],
  };
}
