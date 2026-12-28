import dotenv from 'dotenv';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

function parseBool(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function parsePort(value, defaultValue) {
  const n = Number.parseInt(String(value ?? ''), 10);
  if (Number.isFinite(n) && n >= 1 && n <= 65535) return n;
  return defaultValue;
}

function parseCsv(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function loadConfig({ reloadEnv = false } = {}) {
  dotenv.config({ path: path.join(ROOT_DIR, '.env'), override: reloadEnv });
  const dbPath = path.resolve(ROOT_DIR, process.env.DB_PATH || './data/chat.db');
  return {
    host: (process.env.HOST || '127.0.0.1').trim(),
    port: parsePort(process.env.PORT, 3000),
    llmProvider: String(process.env.LLM_PROVIDER || 'koboldcpp').trim().toLowerCase(),
    llmBaseUrl: String(process.env.LLM_BASE_URL || '').trim().replace(/\/+$/, ''),
    llmApiKey: String(process.env.LLM_API_KEY ?? '').trim(),
    llmModel: String(process.env.LLM_MODEL ?? '').trim(),
    authPin: String(process.env.AUTH_PIN ?? ''),
    allowedSubnetsEnabled: parseBool(process.env.ALLOWED_SUBNETS_ENABLED, true),
    allowLan: parseBool(process.env.ALLOW_LAN, false),
    allowTailscale: parseBool(process.env.ALLOW_TAILSCALE, true),
    extraAllowedCidrs: parseCsv(process.env.EXTRA_ALLOWED_CIDRS),
    httpsEnabled: parseBool(process.env.HTTPS_ENABLED, false),
    httpsPort: parsePort(process.env.HTTPS_PORT, 3443),
    httpsOnly: parseBool(process.env.HTTPS_ONLY, false),
    httpsCertPath: String(process.env.HTTPS_CERT_PATH ?? '').trim(),
    httpsKeyPath: String(process.env.HTTPS_KEY_PATH ?? '').trim(),
    dbPath,
    uploadsDir: path.join(path.dirname(dbPath), 'uploads'),
    certsDir: path.join(ROOT_DIR, 'data', 'certs'),
    publicDir: path.join(ROOT_DIR, 'public'),
  };
}

export const config = loadConfig({ reloadEnv: false });

function isTailscaleIp(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function isRfc1918Ip(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  if (parts[0] === 10) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

export function getNetworkAddresses() {
  const interfaces = os.networkInterfaces();
  const lan = [];
  const tailscale = [];
  const seen = new Set();

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.internal) continue;
      const isV4 = entry.family === 'IPv4' || entry.family === 4;
      if (!isV4) continue;
      const ip = entry.address;
      if (!ip || seen.has(ip) || ip.startsWith('169.254.')) continue;
      seen.add(ip);

      if (isTailscaleIp(ip)) {
        tailscale.push({ interface: name, ip });
      } else if (isRfc1918Ip(ip)) {
        lan.push({ interface: name, ip });
      }
    }
  }

  return { lan, tailscale };
}
