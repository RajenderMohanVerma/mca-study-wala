const crypto = require('crypto');
const db = require('./db');

const COOKIE = 'mca_session';
const THIRTY_DAYS = 30 * 24 * 60 * 60;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  try {
    const [, salt, hash] = String(stored).split(':');
    const calc = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(calc, Buffer.from(hash, 'hex'));
  } catch { return false; }
}
function tokenHash(token) {
  const secret = process.env.SESSION_SECRET || 'local-dev-only-secret-change-in-production';
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}
function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${THIRTY_DAYS}; SameSite=Lax${secure}`);
}
function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure}`);
}
async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + THIRTY_DAYS * 1000);
  await db.createSession(tokenHash(token), userId, expires);
  setSessionCookie(res, token);
}
async function currentUser(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  return db.getSessionUser(tokenHash(token));
}
async function endSession(req, res) {
  const token = parseCookies(req)[COOKIE];
  if (token) await db.deleteSession(tokenHash(token));
  clearSessionCookie(res);
}
async function generateUsername(name) {
  const base = String(name || 'student').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'student';
  for (let i = 0; i < 50; i++) {
    const candidate = base + Math.floor(1000 + Math.random() * 9000);
    if (!(await db.usernameExists(candidate))) return candidate;
  }
  return base + crypto.randomBytes(4).toString('hex');
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body && typeof req.body === 'object') return resolve(req.body);
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(obj));
}
function publicUser(u) {
  return u ? { id: u.id, name: u.name, username: u.username, email: u.email || null, phone: u.phone || null } : null;
}
module.exports = { hashPassword, verifyPassword, startSession, currentUser, endSession,
  generateUsername, readBody, json, publicUser };
