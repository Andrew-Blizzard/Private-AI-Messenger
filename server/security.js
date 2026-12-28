import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'chat_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const LOOPBACK_CIDRS = ['127.0.0.0/8'];
const LAN_CIDRS = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];
const TAILSCALE_CIDRS = ['100.64.0.0/10'];

function ipv4ToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    value = ((value << 8) + n) >>> 0;
  }
  return value;
}

function parseCidr(cidr) {
  const [ipStr, prefixStr] = String(cidr).trim().split('/');
  const base = ipv4ToInt(ipStr);
  if (base === null) return null;
  const prefix = prefixStr === undefined ? 32 : Number(prefixStr);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return { network: (base & mask) >>> 0, mask };
}

export function normalizeIp(rawIp) {
  let ip = String(rawIp || '').trim();
  if (!ip) return '';
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (ip === '::1') return '127.0.0.1';
  // Strip IPv6 zone id if present
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);
  return ip;
}

export function createSecurity({
  authPin = '',
  allowedSubnetsEnabled = true,
  allowLan = true,
  allowTailscale = true,
  extraAllowedCidrs = [],
  sessionSecret,
  sessionTtlMs = SESSION_TTL_MS,
  initialRevokedSessions = {},
  onRevokedSessionsChange = null,
}) {
  const cidrStrings = [
    ...LOOPBACK_CIDRS,
    ...(allowLan ? LAN_CIDRS : []),
    ...(allowTailscale ? TAILSCALE_CIDRS : []),
    ...extraAllowedCidrs,
  ];
  const allowedCidrs = cidrStrings.map(parseCidr).filter(Boolean);

  const pinEnabled = Boolean(authPin && String(authPin).length > 0);
  const pinHash = pinEnabled
    ? crypto.createHash('sha256').update(String(authPin), 'utf8').digest()
    : null;

  const loginAttempts = new Map();
  const MAX_ATTEMPTS = 10;
  const WINDOW_MS = 15 * 60 * 1000;
  const MAX_CLOCK_SKEW_MS = 60 * 1000;

  const effectiveSessionTtlMs =
    Number.isFinite(Number(sessionTtlMs)) && Number(sessionTtlMs) > 0
      ? Number(sessionTtlMs)
      : SESSION_TTL_MS;

  const revokedSessions = new Map();
  if (initialRevokedSessions && typeof initialRevokedSessions === 'object') {
    const now = Date.now();
    for (const [hash, exp] of Object.entries(initialRevokedSessions)) {
      const expiresAt = Number(exp);
      if (hash && Number.isFinite(expiresAt) && expiresAt > now) {
        revokedSessions.set(hash, expiresAt);
      }
    }
  }

  function hashToken(token) {
    return crypto.createHash('sha256').update(String(token), 'utf8').digest('hex');
  }

  function pruneRevokedSessions(now = Date.now()) {
    let changed = false;
    for (const [hash, expiresAt] of revokedSessions.entries()) {
      if (!Number.isFinite(expiresAt) || expiresAt <= now) {
        revokedSessions.delete(hash);
        changed = true;
      }
    }
    return changed;
  }

  function persistRevokedSessions() {
    if (typeof onRevokedSessionsChange === 'function') {
      onRevokedSessionsChange(Object.fromEntries(revokedSessions));
    }
  }

  function isIpAllowed(rawIp) {
    if (!allowedSubnetsEnabled) return true;
    const ip = normalizeIp(rawIp);
    if (!ip) return false;
    if (ip === '127.0.0.1') return true;
    const lower = ip.toLowerCase();
    // Tailscale IPv6 ULA range: fd7a:115c:a1e0::/48
    if (lower.startsWith('fd7a:115c:a1e0:')) {
      return Boolean(allowTailscale);
    }
    // LAN IPv6 unique local / link-local ranges
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
      return Boolean(allowLan);
    }
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return false;
    return allowedCidrs.some(({ network, mask }) => ((ipInt & mask) >>> 0) === network);
  }

  function parseCookies(cookieHeader) {
    const out = {};
    if (!cookieHeader) return out;
    for (const part of String(cookieHeader).split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) {
        try {
          out[key] = decodeURIComponent(val);
        } catch {
          out[key] = val;
        }
      }
    }
    return out;
  }

  function signPayload(payload) {
    return crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
  }

  function createSessionToken() {
    const nonce = crypto.randomBytes(12).toString('base64url');
    const ts = Date.now().toString(36);
    const payload = `${ts}.${nonce}`;
    return `${payload}.${signPayload(payload)}`;
  }

  function verifySessionToken(token) {
    if (!pinEnabled) return true;
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = `${parts[0]}.${parts[1]}`;
    const sig = parts[2];
    const expected = signPayload(payload);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    if (!crypto.timingSafeEqual(a, b)) return false;

    const issuedAt = Number.parseInt(parts[0], 36);
    if (!Number.isFinite(issuedAt) || issuedAt <= 0) return false;
    const now = Date.now();
    if (issuedAt > now + MAX_CLOCK_SKEW_MS) return false;
    if (now - issuedAt > effectiveSessionTtlMs) return false;

    if (pruneRevokedSessions(now)) {
      persistRevokedSessions();
    }
    if (revokedSessions.has(hashToken(token))) return false;
    return true;
  }

  function revokeSessionToken(token) {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    const issuedAt = parts.length === 3 ? Number.parseInt(parts[0], 36) : NaN;
    const now = Date.now();
    const expiresAt = Number.isFinite(issuedAt) && issuedAt > 0
      ? issuedAt + effectiveSessionTtlMs
      : now + effectiveSessionTtlMs;

    const pruned = pruneRevokedSessions(now);
    let added = false;
    if (expiresAt > now) {
      revokedSessions.set(hashToken(token), expiresAt);
      added = true;
    }
    if (added || pruned) {
      persistRevokedSessions();
    }
    return added;
  }

  function revokeRequestSession(req) {
    const cookies = parseCookies(req.headers?.cookie);
    return revokeSessionToken(cookies[SESSION_COOKIE_NAME]);
  }

  function verifyPin(input) {
    if (!pinEnabled) return true;
    const candidateHash = crypto.createHash('sha256').update(String(input ?? ''), 'utf8').digest();
    return crypto.timingSafeEqual(candidateHash, pinHash);
  }

  function checkRateLimit(rawIp) {
    const ip = normalizeIp(rawIp) || 'unknown';
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now - record.firstAt > WINDOW_MS) {
      return { allowed: true, remaining: MAX_ATTEMPTS };
    }
    if (record.count >= MAX_ATTEMPTS) {
      const retryAfterSec = Math.ceil((WINDOW_MS - (now - record.firstAt)) / 1000);
      return { allowed: false, retryAfterSec };
    }
    return { allowed: true, remaining: MAX_ATTEMPTS - record.count };
  }

  function recordFailedAttempt(rawIp) {
    const ip = normalizeIp(rawIp) || 'unknown';
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now - record.firstAt > WINDOW_MS) {
      loginAttempts.set(ip, { count: 1, firstAt: now });
    } else {
      record.count += 1;
    }
  }

  function clearAttempts(rawIp) {
    const ip = normalizeIp(rawIp) || 'unknown';
    loginAttempts.delete(ip);
  }

  function getClientIp(req) {
    return req.socket?.remoteAddress || req.connection?.remoteAddress || req.ip || '';
  }

  function isRequestAuthenticated(req) {
    if (!pinEnabled) return true;
    const cookies = parseCookies(req.headers?.cookie);
    return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  }

  function subnetMiddleware(req, res, next) {
    const ip = getClientIp(req);
    if (!isIpAllowed(ip)) {
      if (req.path.startsWith('/api/')) {
        return res.status(403).json({ error: 'Доступ с вашего IP-адреса запрещён' });
      }
      return res.status(403).type('text/plain; charset=utf-8').send('Доступ с вашего IP-адреса запрещён.');
    }
    return next();
  }

  function authMiddleware(req, res, next) {
    if (!pinEnabled) return next();
    if (
      req.path === '/health' ||
      req.path === '/auth/status' ||
      req.path === '/auth/login' ||
      req.path === '/auth/logout'
    ) {
      return next();
    }
    if (!isRequestAuthenticated(req)) {
      return res.status(401).json({ error: 'Требуется вход по PIN-коду' });
    }
    return next();
  }

  function isWsAuthorized(req) {
    if (!isIpAllowed(getClientIp(req))) return false;
    return isRequestAuthenticated(req);
  }

  return {
    pinEnabled,
    sessionTtlMs: effectiveSessionTtlMs,
    isIpAllowed,
    verifyPin,
    createSessionToken,
    verifySessionToken,
    revokeSessionToken,
    revokeRequestSession,
    checkRateLimit,
    recordFailedAttempt,
    clearAttempts,
    isRequestAuthenticated,
    subnetMiddleware,
    authMiddleware,
    isWsAuthorized,
  };
}
