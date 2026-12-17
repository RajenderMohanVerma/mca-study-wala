// Database layer.
// Production: Neon / Vercel Postgres via DATABASE_URL (pg).
// Local dev fallback (no DATABASE_URL): JSON file at LOCAL_DB_FILE or /tmp/mca-study-db.json.
// The fallback is for local testing only; production must set DATABASE_URL.
const fs = require('fs');
const path = require('path');

const usePg = !!process.env.DATABASE_URL;
let pool = null;
let pgReady = null;

function getPool() {
  if (!pool) {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
      max: 3,
    });
  }
  return pool;
}

async function ensurePg() {
  if (!pgReady) {
    pgReady = (async () => {
      const db = getPool();
      await db.query(`CREATE TABLE IF NOT EXISTS users(
        id SERIAL PRIMARY KEY, name TEXT NOT NULL, username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE, phone TEXT UNIQUE, password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now())`);
      await db.query(`CREATE TABLE IF NOT EXISTS sessions(
        token_hash TEXT PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ DEFAULT now())`);
      await db.query(`CREATE TABLE IF NOT EXISTS attempts(
        id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        subject_code TEXT NOT NULL, total INT NOT NULL, correct INT NOT NULL, wrong INT NOT NULL,
        skipped INT NOT NULL, score REAL NOT NULL, accuracy REAL NOT NULL,
        unit_stats JSONB, question_ids JSONB, created_at TIMESTAMPTZ DEFAULT now())`);
      await db.query(`CREATE TABLE IF NOT EXISTS progress(
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_key TEXT NOT NULL, kind TEXT NOT NULL, value JSONB,
        updated_at TIMESTAMPTZ DEFAULT now(), PRIMARY KEY(user_id,item_key))`);
    })();
  }
  return pgReady;
}

// ---- local JSON fallback ----
const localFile = process.env.LOCAL_DB_FILE || path.join('/tmp', 'mca-study-db.json');
function readLocal() {
  try { return JSON.parse(fs.readFileSync(localFile, 'utf8')); }
  catch { return { users: [], sessions: [], attempts: [], progress: [], seq: 1 }; }
}
function writeLocal(data) {
  fs.mkdirSync(path.dirname(localFile), { recursive: true });
  fs.writeFileSync(localFile, JSON.stringify(data));
}

async function createUser({ name, username, email, phone, passwordHash }) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query(
      'INSERT INTO users(name,username,email,phone,password_hash) VALUES($1,$2,$3,$4,$5) RETURNING id,name,username,email,phone',
      [name, username, email, phone, passwordHash]);
    return r.rows[0];
  }
  const d = readLocal();
  const user = { id: d.seq++, name, username, email, phone, password_hash: passwordHash, created_at: new Date().toISOString() };
  d.users.push(user); writeLocal(d);
  const { password_hash, ...pub } = user; return pub;
}

async function findUserByLogin(login) {
  const v = String(login || '').trim().toLowerCase();
  if (usePg) {
    await ensurePg();
    const r = await getPool().query(
      'SELECT * FROM users WHERE lower(username)=$1 OR lower(email)=$1 OR phone=$2 LIMIT 1', [v, String(login).trim()]);
    return r.rows[0] || null;
  }
  const d = readLocal();
  return d.users.find(u => u.username.toLowerCase() === v || (u.email && u.email.toLowerCase() === v) || u.phone === String(login).trim()) || null;
}

async function usernameExists(username) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query('SELECT 1 FROM users WHERE lower(username)=lower($1)', [username]);
    return r.rowCount > 0;
  }
  return readLocal().users.some(u => u.username.toLowerCase() === username.toLowerCase());
}

async function identifierExists(email, phone) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query('SELECT 1 FROM users WHERE ($1::text IS NOT NULL AND lower(email)=lower($1)) OR ($2::text IS NOT NULL AND phone=$2)', [email, phone]);
    return r.rowCount > 0;
  }
  return readLocal().users.some(u => (email && u.email && u.email.toLowerCase() === email.toLowerCase()) || (phone && u.phone === phone));
}

async function createSession(tokenHash, userId, expiresAt) {
  if (usePg) {
    await ensurePg();
    await getPool().query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)', [tokenHash, userId, expiresAt]);
    return;
  }
  const d = readLocal();
  d.sessions.push({ token_hash: tokenHash, user_id: userId, expires_at: expiresAt.toISOString() });
  writeLocal(d);
}

async function getSessionUser(tokenHash) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query(
      `SELECT u.id,u.name,u.username,u.email,u.phone FROM sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=$1 AND s.expires_at>now()`, [tokenHash]);
    return r.rows[0] || null;
  }
  const d = readLocal();
  const s = d.sessions.find(x => x.token_hash === tokenHash && new Date(x.expires_at) > new Date());
  if (!s) return null;
  const u = d.users.find(x => x.id === s.user_id);
  if (!u) return null;
  const { password_hash, ...pub } = u; return pub;
}

async function deleteSession(tokenHash) {
  if (usePg) {
    await ensurePg();
    await getPool().query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash]);
    return;
  }
  const d = readLocal();
  d.sessions = d.sessions.filter(x => x.token_hash !== tokenHash);
  writeLocal(d);
}

async function saveAttempt(userId, a) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query(
      `INSERT INTO attempts(user_id,subject_code,total,correct,wrong,skipped,score,accuracy,unit_stats,question_ids)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,created_at`,
      [userId, a.subjectCode, a.total, a.correct, a.wrong, a.skipped, a.score, a.accuracy,
       JSON.stringify(a.unitStats || {}), JSON.stringify(a.questionIds || [])]);
    return r.rows[0];
  }
  const d = readLocal();
  const row = { id: d.seq++, user_id: userId, subject_code: a.subjectCode, total: a.total, correct: a.correct,
    wrong: a.wrong, skipped: a.skipped, score: a.score, accuracy: a.accuracy,
    unit_stats: a.unitStats || {}, question_ids: a.questionIds || [], created_at: new Date().toISOString() };
  d.attempts.push(row); writeLocal(d);
  return { id: row.id, created_at: row.created_at };
}

async function listAttempts(userId) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query(
      'SELECT id,subject_code,total,correct,wrong,skipped,score,accuracy,unit_stats,question_ids,created_at FROM attempts WHERE user_id=$1 ORDER BY created_at DESC LIMIT 500', [userId]);
    return r.rows;
  }
  return readLocal().attempts.filter(a => a.user_id === userId).slice().reverse().slice(0, 500);
}

async function saveProgress(userId, itemKey, kind, value) {
  if (usePg) {
    await ensurePg();
    await getPool().query(
      `INSERT INTO progress(user_id,item_key,kind,value,updated_at) VALUES($1,$2,$3,$4,now())
       ON CONFLICT(user_id,item_key) DO UPDATE SET kind=EXCLUDED.kind,value=EXCLUDED.value,updated_at=now()`,
      [userId, itemKey, kind, JSON.stringify(value ?? true)]);
    return;
  }
  const d = readLocal();
  const ex = d.progress.find(p => p.user_id === userId && p.item_key === itemKey);
  if (ex) { ex.kind = kind; ex.value = value ?? true; ex.updated_at = new Date().toISOString(); }
  else d.progress.push({ user_id: userId, item_key: itemKey, kind, value: value ?? true, updated_at: new Date().toISOString() });
  writeLocal(d);
}

async function deleteProgress(userId, itemKey) {
  if (usePg) {
    await ensurePg();
    await getPool().query('DELETE FROM progress WHERE user_id=$1 AND item_key=$2', [userId, itemKey]);
    return;
  }
  const d = readLocal();
  d.progress = d.progress.filter(p => !(p.user_id === userId && p.item_key === itemKey));
  writeLocal(d);
}

async function listProgress(userId) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query('SELECT item_key,kind,value,updated_at FROM progress WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 500', [userId]);
    return r.rows;
  }
  return readLocal().progress.filter(p => p.user_id === userId);
}

async function updateUserName(userId, name) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query(
      'UPDATE users SET name=$2 WHERE id=$1 RETURNING id,name,username,email,phone', [userId, name]);
    return r.rows[0] || null;
  }
  const d = readLocal();
  const u = d.users.find(x => x.id === userId);
  if (!u) return null;
  u.name = name; writeLocal(d);
  const { password_hash, ...pub } = u; return pub;
}

async function updateUserPassword(userId, passwordHash) {
  if (usePg) {
    await ensurePg();
    await getPool().query('UPDATE users SET password_hash=$2 WHERE id=$1', [userId, passwordHash]);
    return;
  }
  const d = readLocal();
  const u = d.users.find(x => x.id === userId);
  if (u) { u.password_hash = passwordHash; writeLocal(d); }
}

async function findUserById(userId) {
  if (usePg) {
    await ensurePg();
    const r = await getPool().query('SELECT * FROM users WHERE id=$1', [userId]);
    return r.rows[0] || null;
  }
  return readLocal().users.find(x => x.id === userId) || null;
}

module.exports = { usePg, createUser, findUserByLogin, usernameExists, identifierExists,
  createSession, getSessionUser, deleteSession, saveAttempt, listAttempts,
  saveProgress, deleteProgress, listProgress,
  updateUserName, updateUserPassword, findUserById };
