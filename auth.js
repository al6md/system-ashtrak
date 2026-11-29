import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

export const SESSION_COOKIE_NAME = 'cardval_session';
export const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const RATE_LIMIT_MAX_ENTRIES = 500;
const RATE_LIMIT_MAX_FAILURES = 10;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

const loginFailures = new Map();

/**
 * Normalize a username for case-insensitive matching and storage.
 */
export function normalizeUsername(val) {
  return String(val || '').trim().toLowerCase();
}

/**
 * Normalize an email address, returning null when blank.
 */
export function normalizeEmail(val) {
  const trimmed = String(val || '').trim().toLowerCase();
  return trimmed ? trimmed : null;
}

/**
 * Validate username format (2-50 Unicode letters/digits or ._-).
 */
export function isValidUsername(val) {
  return /^[\p{L}\p{N}._-]{2,50}$/u.test(normalizeUsername(val));
}

/**
 * Validate optional email format (empty/null is allowed).
 */
export function isValidEmail(val) {
  if (val === null || val === undefined) return true;
  const trimmed = String(val).trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Hash a password using scrypt with a 16-byte random salt.
 */
export async function hashPassword(password) {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(String(password ?? ''), saltHex, 64);
  return `scrypt$${saltHex}$${Buffer.from(derived).toString('hex')}`;
}

/**
 * Verify a plaintext password against a stored scrypt$<salt>$<hash> string.
 */
export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, saltHex, hashHex] = parts;
  if (
    !saltHex ||
    !hashHex ||
    hashHex.length % 2 !== 0 ||
    !/^[0-9a-f]+$/i.test(saltHex) ||
    !/^[0-9a-f]+$/i.test(hashHex)
  ) {
    return false;
  }

  try {
    const expectedBuf = Buffer.from(hashHex, 'hex');
    if (expectedBuf.length === 0) return false;
    const derived = await scryptAsync(String(password ?? ''), saltHex, 64);
    const derivedBuf = Buffer.from(derived);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch (_) {
    return false;
  }
}

/**
 * Hash a session token using SHA-256 hex digest.
 */
export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

/**
 * Safely parse and decode a single cookie value from an HTTP request.
 */
export function parseCookie(req, name) {
  const rawCookie = String(req?.headers?.cookie || '');
  if (!rawCookie || !name) return null;

  const parts = rawCookie.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    } catch (_) {
      return null;
    }
  }
  return null;
}

/**
 * Extract the session token from the request's session cookie.
 */
export function getSessionTokenFromRequest(req) {
  return parseCookie(req, SESSION_COOKIE_NAME);
}

/**
 * Determine whether the incoming request arrived over HTTPS.
 */
export function isSecureRequest(req) {
  return Boolean(
    req?.secure ||
      String(req?.headers?.['x-forwarded-proto'] || '')
        .split(',')[0]
        .trim() === 'https'
  );
}

/**
 * Build a Set-Cookie header value for an active session token.
 */
export function buildSessionCookieHeader(token, { maxAgeSec, secure = false } = {}) {
  const safeMaxAge = Math.max(0, Math.floor(Number(maxAgeSec) || 0));
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(String(token || ''))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${safeMaxAge}${secure ? '; Secure' : ''}`;
}

/**
 * Build a Set-Cookie header value that immediately clears the session cookie.
 */
export function buildClearSessionCookieHeader({ secure = false } = {}) {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

/**
 * Format a Date as a UTC 'YYYY-MM-DD HH:MM:SS' timestamp string.
 */
export function formatUtcTimestamp(date = new Date()) {
  return date.toISOString().replace('T', ' ').substring(0, 19);
}

/**
 * Convert a database user row into a safe, normalized user object without password_hash.
 */
export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: String(row.username || ''),
    email: String(row.email || ''),
    name: String(row.name || ''),
    role: row.role === 'admin' ? 'admin' : 'staff',
    can_restore_deleted: Number(row.can_restore_deleted) === 1,
    can_permanent_delete: Number(row.can_permanent_delete) === 1,
    is_active: Number(row.is_active) === 1,
    is_default_password: Number(row.is_default_password) === 1,
    created_at: row.created_at || '',
    updated_at: row.updated_at || '',
  };
}

/**
 * Derive effective permission flags for a sanitized user.
 */
export function getUserPermissions(user) {
  if (!user || !user.is_active) {
    return {
      isAdmin: false,
      canRestoreDeleted: false,
      canPermanentDelete: false,
    };
  }
  const isAdmin = user.role === 'admin';
  return {
    isAdmin,
    canRestoreDeleted: isAdmin || Boolean(user.can_restore_deleted),
    canPermanentDelete: isAdmin || Boolean(user.can_permanent_delete),
  };
}

/**
 * Create and persist a new session for a user, cleaning up expired sessions.
 */
export async function createSession(db, userId, { remember = false } = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const ttlMs = remember ? REMEMBER_SESSION_TTL_MS : DEFAULT_SESSION_TTL_MS;
  const now = new Date();
  const createdAt = formatUtcTimestamp(now);
  const expiresAt = formatUtcTimestamp(new Date(now.getTime() + ttlMs));
  const maxAgeSec = Math.floor(ttlMs / 1000);

  await db.run(
    'INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    tokenHash,
    Number(userId),
    expiresAt,
    createdAt
  );

  try {
    await db.run('DELETE FROM user_sessions WHERE expires_at <= ?', createdAt);
  } catch (_) {}

  return { token, tokenHash, maxAgeSec, expiresAt };
}

/**
 * Look up an active user by raw session token.
 */
export async function getSessionUser(db, token) {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const nowStr = formatUtcTimestamp();
  const row = await db.get(
    `SELECT u.*, s.token_hash AS _session_token_hash
     FROM user_sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_active = 1
     LIMIT 1`,
    tokenHash,
    nowStr
  );
  if (!row) return null;
  return {
    user: sanitizeUser(row),
    tokenHash: row._session_token_hash,
  };
}

/**
 * Delete a single session by its raw token.
 */
export async function deleteSessionByToken(db, token) {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  await db.run('DELETE FROM user_sessions WHERE token_hash = ?', tokenHash);
}

/**
 * Delete all sessions belonging to a user, optionally preserving one session tokenHash.
 */
export async function deleteAllUserSessions(db, userId, exceptTokenHash = null) {
  if (exceptTokenHash) {
    await db.run(
      'DELETE FROM user_sessions WHERE user_id = ? AND token_hash != ?',
      Number(userId),
      exceptTokenHash
    );
    return;
  }
  await db.run('DELETE FROM user_sessions WHERE user_id = ?', Number(userId));
}

/**
 * Ensure auth tables and indexes exist, seed default admin if users table is empty,
 * and remove expired sessions on startup.
 */
export async function ensureAuthTablesAndDefaultAdmin(sqliteClient) {
  await sqliteClient.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
      can_restore_deleted INTEGER NOT NULL DEFAULT 0,
      can_permanent_delete INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_default_password INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await sqliteClient.execute(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await sqliteClient.execute(
    'CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id)'
  );
  await sqliteClient.execute(
    'CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions(expires_at)'
  );

  const countRes = await sqliteClient.execute('SELECT COUNT(*) AS cnt FROM users');
  const cnt = countRes.rows?.[0]?.cnt ?? 0;

  if (Number(cnt) === 0) {
    const username = normalizeUsername(process.env.DEFAULT_ADMIN_USERNAME || 'admin') || 'admin';
    const password = process.env.DEFAULT_ADMIN_PASSWORD || 'admin123';
    const name = String(process.env.DEFAULT_ADMIN_NAME || 'مدير النظام').trim() || 'مدير النظام';
    const email = normalizeEmail(process.env.DEFAULT_ADMIN_EMAIL || 'admin@k-coc.org');
    const isDefaultPassword = process.env.DEFAULT_ADMIN_PASSWORD ? 0 : 1;
    const passwordHash = await hashPassword(password);
    const now = formatUtcTimestamp();

    try {
      await sqliteClient.execute({
        sql: `
          INSERT INTO users (
            username, email, name, password_hash, role,
            can_restore_deleted, can_permanent_delete, is_active,
            is_default_password, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'admin', 1, 1, 1, ?, ?, ?)
        `,
        args: [username, email, name, passwordHash, isDefaultPassword, now, now],
      });
    } catch (err) {
      if (!/UNIQUE/i.test(String(err?.message || ''))) {
        throw err;
      }
    }
  }

  await sqliteClient.execute({
    sql: 'DELETE FROM user_sessions WHERE expires_at <= ?',
    args: [formatUtcTimestamp()],
  });
}

function normalizeRateLimitIp(ip) {
  return String(ip || 'unknown').trim() || 'unknown';
}

/**
 * Check whether an IP address is currently allowed to attempt login.
 */
export function checkLoginRateLimit(ip) {
  const key = normalizeRateLimitIp(ip);
  const entry = loginFailures.get(key);
  if (!entry) return { allowed: true };

  const now = Date.now();
  if (entry.resetAt <= now) {
    loginFailures.delete(key);
    return { allowed: true };
  }

  if (entry.count >= RATE_LIMIT_MAX_FAILURES) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  return { allowed: true };
}

/**
 * Record a failed login attempt for an IP address inside the bounded failure map.
 */
export function recordFailedLogin(ip) {
  const key = normalizeRateLimitIp(ip);
  const now = Date.now();
  const existing = loginFailures.get(key);

  let nextEntry;
  if (!existing || existing.resetAt <= now) {
    nextEntry = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS };
  } else {
    nextEntry = { count: existing.count + 1, resetAt: existing.resetAt };
  }

  if (loginFailures.has(key)) {
    loginFailures.delete(key);
  } else if (loginFailures.size >= RATE_LIMIT_MAX_ENTRIES) {
    for (const [k, v] of loginFailures.entries()) {
      if (v.resetAt <= now) {
        loginFailures.delete(k);
      }
    }
    if (loginFailures.size >= RATE_LIMIT_MAX_ENTRIES) {
      const oldestKey = loginFailures.keys().next().value;
      if (oldestKey !== undefined) {
        loginFailures.delete(oldestKey);
      }
    }
  }

  loginFailures.set(key, nextEntry);
}

/**
 * Clear recorded login failures for an IP address after a successful login.
 */
export function clearLoginFailures(ip) {
  const key = normalizeRateLimitIp(ip);
  loginFailures.delete(key);
}

/**
 * Return true if the request targets a public unauthenticated route.
 */
export function isPublicPath(req) {
  const pathname = String(req?.path || '');
  if (pathname === '/login' || pathname === '/logout') return true;
  if (/^\/(?:(?:traders|brokers|companies)\/)?language\/[^/]+$/i.test(pathname)) return true;
  if (/^\/traders\/validate\/[^/]+$/i.test(pathname)) return true;
  if (/^\/uploads\/[^/]+$/i.test(pathname)) return true;
  return false;
}

function defaultEscapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Build Express authentication and authorization middlewares wired to app helpers.
 */
export function createAuthMiddlewares({
  db,
  wantsJsonRequest = () => false,
  sanitizeRedirectPath = (raw) => String(raw || ''),
  escapeHtml = defaultEscapeHtml,
}) {
  async function attachSessionUser(req, res, next) {
    req.user = null;
    req.sessionTokenHash = null;
    res.locals.currentUser = null;
    res.locals.permissions = getUserPermissions(null);

    const token = getSessionTokenFromRequest(req);
    if (!token) {
      return next();
    }

    try {
      const sessionData = await getSessionUser(db, token);
      if (sessionData && sessionData.user) {
        req.user = sessionData.user;
        req.sessionTokenHash = sessionData.tokenHash;
        res.locals.currentUser = sessionData.user;
        res.locals.permissions = getUserPermissions(sessionData.user);
      } else {
        res.append('Set-Cookie', buildClearSessionCookieHeader({ secure: isSecureRequest(req) }));
      }
      return next();
    } catch (err) {
      return next(err);
    }
  }

  function requireAuth(req, res, next) {
    if (isPublicPath(req) || req.user) {
      return next();
    }

    const t = typeof res.locals?.t === 'function' ? res.locals.t : (k) => k;
    if (wantsJsonRequest(req) || String(req.path || '').startsWith('/api/')) {
      return res.status(401).json({
        success: false,
        code: 'UNAUTHENTICATED',
        error: t('auth.unauthenticated'),
        loginUrl: '/login',
      });
    }

    const target = sanitizeRedirectPath(req.originalUrl || '', req.headers?.host || '', '');
    const loginUrl =
      target && target !== '/' && target !== '/login'
        ? `/login?redirect=${encodeURIComponent(target)}`
        : '/login';
    return res.redirect(loginUrl);
  }

  function verifySameOriginMutation(req, res, next) {
    const method = String(req.method || 'GET').toUpperCase();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return next();
    }
    if (!req.user || req.path === '/login') {
      return next();
    }

    const host = String(req.headers?.host || '');
    const originHeader = req.headers?.origin;
    const refererHeader = req.headers?.referer;
    const checkHeader = originHeader || refererHeader;

    if (!checkHeader) {
      return next();
    }

    let valid = false;
    try {
      valid = Boolean(host) && new URL(String(checkHeader)).host === host;
    } catch (_) {
      valid = false;
    }

    if (!valid) {
      if (wantsJsonRequest(req) || String(req.path || '').startsWith('/api/')) {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          error: 'Forbidden (Invalid Origin)',
        });
      }
      return res.status(403).send('Forbidden (Invalid Origin)');
    }

    return next();
  }

  function renderForbidden(req, res, messageKey) {
    const t = typeof res.locals?.t === 'function' ? res.locals.t : (k) => k;
    const msg = t(messageKey || 'auth.forbidden_title');

    if (wantsJsonRequest(req) || String(req.path || '').startsWith('/api/')) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: msg,
      });
    }

    const lang = res.locals?.lang === 'en' ? 'en' : 'ar';
    const isAr = typeof res.locals?.isAr === 'boolean' ? res.locals.isAr : lang === 'ar';
    const title = t('auth.forbidden_title');
    const backLabel = t('auth.back_to_list');
    const dir = isAr ? 'rtl' : 'ltr';

    return res.status(403).send(`<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} - Cardval</title>
  <link rel="stylesheet" href="/build/assets/app-514d3f3f.css" />
</head>
<body class="font-sans antialiased bg-gray-100 min-h-screen flex items-center justify-center p-4">
  <div class="max-w-md w-full bg-white shadow-md rounded-lg p-6 text-center">
    <div class="text-4xl font-bold text-red-600 mb-2">403</div>
    <h1 class="text-xl font-semibold text-gray-800 mb-3">${escapeHtml(title)}</h1>
    <p class="text-sm text-gray-600 mb-6">${escapeHtml(msg)}</p>
    <a href="/traders" class="inline-flex items-center justify-center px-4 py-2 bg-gray-800 text-white text-sm font-medium rounded-md hover:bg-gray-700">
      ${escapeHtml(backLabel)}
    </a>
  </div>
</body>
</html>`);
  }

  function requireAdmin(req, res, next) {
    const perms = getUserPermissions(req.user);
    if (perms.isAdmin) {
      return next();
    }
    return renderForbidden(req, res, 'auth.forbidden_admin');
  }

  function requirePermission(perm) {
    return (req, res, next) => {
      const perms = getUserPermissions(req.user);
      if (perm === 'restore_deleted') {
        if (perms.canRestoreDeleted) return next();
        return renderForbidden(req, res, 'auth.forbidden_restore');
      }
      if (perm === 'permanent_delete') {
        if (perms.canPermanentDelete) return next();
        return renderForbidden(req, res, 'auth.forbidden_permanent_delete');
      }
      if (perms.isAdmin) {
        return next();
      }
      return renderForbidden(req, res, 'auth.forbidden_title');
    };
  }

  return {
    attachSessionUser,
    requireAuth,
    verifySameOriginMutation,
    renderForbidden,
    requireAdmin,
    requirePermission,
  };
}
