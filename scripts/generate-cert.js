import { config } from '../server/config.js';
import { loadOrGenerateCerts } from '../server/certs.js';

const result = await loadOrGenerateCerts(config, { forceRegenerate: true });
console.log('Сертификат готов:', result.source);
console.log('  CRT:', result.certPath);
console.log('  KEY:', result.keyPath);
if (result.altNames?.length) {
  console.log('  SAN:', result.altNames.join(', '));
}
