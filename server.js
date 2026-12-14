#!/usr/bin/env node
/**
 * Jodi – Matrimony API Lab
 * A zero-dependency REST API (Node 18+) built for teaching API automation testing.
 *
 *   node server.js            → http://localhost:3000
 *
 * Everything lives in memory and resets on restart (or POST /api/admin/reset).
 * Every request is logged and streamed live (Server-Sent Events) to the web UI,
 * so students can SEE what their REST Assured tests send and receive.
 *
 * FOR LOCAL CLASSROOM USE ONLY – the admin/debug endpoints are intentionally open.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DEMO_PASSWORD = 'Test@1234';
// Hosting on the public internet (Render, etc.): set PUBLIC_MODE=1 and ADMIN_KEY=<secret>.
const PUBLIC_MODE = process.env.PUBLIC_MODE === '1';
const ADMIN_KEY = process.env.ADMIN_KEY || '';
// Teacher-adjustable at runtime (PUT /api/admin/settings). Defaults can come from the environment.
const settings = {
  requireToken: process.env.REQUIRE_TOKEN !== '0',
  tokenTtlSeconds: Math.min(Math.max(parseInt(process.env.TOKEN_TTL_SECONDS, 10) || 600, 5), 86400),
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

// ───────────────────────────── Domain rules ─────────────────────────────
const GENDERS = ['Male', 'Female', 'Other'];
const MARITAL = ['Never Married', 'Divorced', 'Widowed'];
const RELIGIONS = ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Jain', 'Buddhist', 'Other'];
const SORTS = ['id', '-id', 'age', '-age', 'name', '-name'];

const PROFILE_RULES = {
  name: { type: 'string', min: 2, max: 60, required: true },
  age: { type: 'integer', min: 18, max: 70, required: true },
  gender: { type: 'string', enum: GENDERS, required: true },
  maritalStatus: { type: 'string', enum: MARITAL, required: true },
  religion: { type: 'string', enum: RELIGIONS, required: true },
  city: { type: 'string', min: 2, max: 40, required: true },
  education: { type: 'string', min: 2, max: 60, required: true },
  profession: { type: 'string', min: 2, max: 60, required: true },
  heightCm: { type: 'integer', min: 120, max: 220 },
  about: { type: 'string', max: 300 },
};
const REGISTER_RULES = {
  name: { type: 'string', min: 2, max: 60, required: true },
  email: { type: 'string', max: 100, required: true, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, patternMsg: 'must be a valid email address' },
  password: { type: 'string', min: 8, max: 64, required: true, pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, patternMsg: 'must contain at least one letter and one digit' },
};
const LOGIN_RULES = {
  email: { type: 'string', required: true },
  password: { type: 'string', required: true },
};

// ───────────────────────────── Errors & helpers ─────────────────────────────
class ApiError extends Error {
  constructor(status, code, message, details, headers) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }
}
const R = (status, body, headers) => ({ status, body, headers });

function hashPassword(pw) {
  const salt = crypto.randomBytes(8).toString('hex');
  const h = crypto.scryptSync(pw, salt, 24, { N: 1024 }).toString('hex');
  return `scrypt$${salt}$${h}`;
}
function verifyPassword(pw, stored) {
  const [, salt, h] = stored.split('$');
  const candidate = crypto.scryptSync(pw, salt, 24, { N: 1024 });
  return crypto.timingSafeEqual(candidate, Buffer.from(h, 'hex'));
}

// ───────────────────────────── In-memory "database" ─────────────────────────────
const SEED = [
  ['Priya Sharma', 'priya.sharma@example.com', 27, 'Female', 'Never Married', 'Hindu', 'Chennai', 'M.Tech', 'Software Engineer', 162, 'Loves classical music and weekend treks.'],
  ['Arjun Menon', 'arjun.menon@example.com', 30, 'Male', 'Never Married', 'Hindu', 'Kochi', 'MBA', 'Product Manager', 176, 'Foodie, cyclist, terrible at chess.'],
  ['Fatima Khan', 'fatima.khan@example.com', 26, 'Female', 'Never Married', 'Muslim', 'Hyderabad', 'MBBS', 'Doctor', 160, 'Paediatric resident. Biryani is a love language.'],
  ['Joseph Thomas', 'joseph.thomas@example.com', 29, 'Male', 'Never Married', 'Christian', 'Bengaluru', 'B.E.', 'Data Analyst', 178, 'Guitar on weekends, spreadsheets on weekdays.'],
  ['Harpreet Kaur', 'harpreet.kaur@example.com', 28, 'Female', 'Never Married', 'Sikh', 'Chandigarh', 'M.A.', 'Journalist', 165, 'Writes about cities and the people who live in them.'],
  ['Rohan Mehta', 'rohan.mehta@example.com', 32, 'Male', 'Divorced', 'Jain', 'Mumbai', 'CA', 'Chartered Accountant', 174, 'Calm, punctual, plays badminton every morning.'],
  ['Ananya Iyer', 'ananya.iyer@example.com', 25, 'Female', 'Never Married', 'Hindu', 'Coimbatore', 'B.Arch', 'Architect', 158, 'Sketches old temples and drinks too much filter coffee.'],
  ['Imran Sheikh', 'imran.sheikh@example.com', 31, 'Male', 'Never Married', 'Muslim', 'Pune', 'M.S.', 'Civil Engineer', 177, 'Builds bridges, reads history.'],
  ['Meera Nair', 'meera.nair@example.com', 34, 'Female', 'Widowed', 'Hindu', 'Thiruvananthapuram', 'Ph.D.', 'Professor', 163, 'Teaches literature; looking for a kind companion.'],
  ['Sanjay Patel', 'sanjay.patel@example.com', 35, 'Male', 'Never Married', 'Hindu', 'Ahmedabad', 'B.Com', 'Business Owner', 172, 'Runs a family textile business.'],
  ['Deepa Rao', 'deepa.rao@example.com', 29, 'Female', 'Never Married', 'Hindu', 'Mysuru', 'M.Sc.', 'Research Scientist', 161, 'Studies soil microbes. Yes, really.'],
  ['Daniel Fernandes', 'daniel.fernandes@example.com', 33, 'Male', 'Divorced', 'Christian', 'Goa', 'B.Sc.', 'Chef', 180, 'Cooks seafood, surfs badly.'],
  ['Karthik Raja', 'karthik.raja@example.com', 28, 'Male', 'Never Married', 'Hindu', 'Chennai', 'B.E.', 'QA Engineer', 175, 'Breaks software for a living and finds it relaxing.'],
];

let db;
const sessions = new Map(); // token -> { userId, expiresAt }
function issueToken(userId) {
  const token = crypto.randomBytes(16).toString('hex');
  sessions.set(token, { userId, expiresAt: Date.now() + settings.tokenTtlSeconds * 1000 });
  return token;
}
// Forget tokens that expired more than an hour ago (recent ones stay so we can answer TOKEN_EXPIRED).
setInterval(() => { const cut = Date.now() - 3600_000; for (const [t, x] of sessions) if (x.expiresAt < cut) sessions.delete(t); }, 60_000).unref();

function freshDb() {
  const t = nowIso();
  const d = { users: [], profiles: [], interests: [], seq: { user: 1, profile: 1, interest: 1 } };
  for (const [name, email, age, gender, maritalStatus, religion, city, education, profession, heightCm, about] of SEED) {
    const userId = d.seq.user++;
    d.users.push({ id: userId, name, email, passwordHash: hashPassword(DEMO_PASSWORD), createdAt: t });
    d.profiles.push({ id: d.seq.profile++, userId, name, age, gender, maritalStatus, religion, city, education, profession, heightCm, about, createdAt: t, updatedAt: t });
  }
  // A user with NO profile yet – handy for "create profile" demos.
  d.users.push({ id: d.seq.user++, name: 'Demo Teacher', email: 'demo@example.com', passwordHash: hashPassword(DEMO_PASSWORD), createdAt: t });
  const seedInterest = (from, to, status, message) =>
    d.interests.push({ id: d.seq.interest++, fromProfileId: from, toProfileId: to, message, status, createdAt: t, respondedAt: status === 'pending' ? null : t });
  seedInterest(2, 1, 'pending', 'Hi Priya, your profile caught my eye!');
  seedInterest(13, 7, 'pending', 'Hello Ananya, shall we talk?');
  seedInterest(12, 9, 'accepted', 'Would love to get to know you.');
  return d;
}
// ── Persistence ─────────────────────────────────────────────────────────────
// Users, profiles and interests are saved to a JSON file after every change, so they survive a
// restart. DATA_FILE=off keeps everything in memory only. Tokens are not saved: log in again.
const DATA_FILE = (process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json'));
const PERSIST = DATA_FILE.toLowerCase() !== 'off';
function loadDb() {
  if (PERSIST) {
    try {
      const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (d && Array.isArray(d.users) && Array.isArray(d.profiles) && Array.isArray(d.interests) && d.seq) return d;
    } catch (e) { if (e.code !== 'ENOENT') console.warn('  Could not read ' + DATA_FILE + ' (' + e.message + '), starting from seed data'); }
  }
  return freshDb();
}
let saveTimer = null;
function saveDb() {
  if (!PERSIST || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(db));
      fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
    } catch (e) { console.warn('  Could not save data: ' + e.message); }
  }, 200);
}
db = loadDb();

const publicProfile = (p) => ({
  id: p.id, name: p.name, age: p.age, gender: p.gender, maritalStatus: p.maritalStatus, religion: p.religion,
  city: p.city, education: p.education, profession: p.profession,
  ...(p.heightCm !== undefined ? { heightCm: p.heightCm } : {}),
  ...(p.about !== undefined ? { about: p.about } : {}),
  createdAt: p.createdAt, updatedAt: p.updatedAt,
});
const brief = (p) => (p ? { id: p.id, name: p.name, age: p.age, city: p.city, profession: p.profession } : null);
const publicInterest = (i) => ({
  id: i.id, status: i.status, message: i.message, createdAt: i.createdAt, respondedAt: i.respondedAt,
  from: brief(db.profiles.find((p) => p.id === i.fromProfileId)),
  to: brief(db.profiles.find((p) => p.id === i.toProfileId)),
});
function snapshot() {
  return {
    users: db.users.map((u) => ({ ...u, passwordHash: u.passwordHash.slice(0, 16) + '…' })),
    profiles: db.profiles.map((p) => ({ ...p })),
    interests: db.interests.map((i) => ({ ...i })),
    sessions: [...sessions].map(([token, x]) => ({ token: token.slice(0, 8) + '…', userId: x.userId, expiresAt: new Date(x.expiresAt).toISOString() })),
  };
}

// ───────────────────────────── Live event stream (SSE) ─────────────────────────────
const clients = new Set();
const logs = [];
const MAX_LOGS = 300;
function emit(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) c.write(msg);
}
function openEventStream(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  res.write(`event: hello\ndata: ${JSON.stringify({ time: nowIso() })}\n\n`);
  clients.add(res);
  const hb = setInterval(() => res.write(': ping\n\n'), 15000);
  req.on('close', () => { clearInterval(hb); clients.delete(res); });
}

function detectSource(headers) {
  const xc = String(headers['x-client'] || '').toLowerCase();
  if (xc === 'matrimony-ui') return 'ui';
  if (xc === 'playground') return 'playground';
  const ua = String(headers['user-agent'] || '');
  if (/Apache-HttpClient/i.test(ua)) return 'rest-assured';
  if (/curl/i.test(ua)) return 'curl';
  if (/Postman/i.test(ua)) return 'postman';
  if (/python|node|undici|axios|okhttp|java/i.test(ua)) return 'script';
  return 'external';
}
function redact(v) {
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, val] of Object.entries(v)) o[k] = /password/i.test(k) ? '********' : redact(val);
    return o;
  }
  return v;
}

const maskToken = (t) => (typeof t === 'string' && t.length > 8 ? t.slice(0, 6) + '…(masked)' : t);
function maskTokens(v) {
  if (Array.isArray(v)) return v.map(maskTokens);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, (k === 'token' || k === 'access_token') ? maskToken(x) : maskTokens(x)]));
  return v;
}
// On a shared public server the Inspector must never leak other people's tokens.
function logHeaders(h) {
  if (!PUBLIC_MODE) return h;
  const o = { ...h };
  if (o.authorization) o.authorization = 'Bearer ********';
  return o;
}

// ───────────────────────────── Router ─────────────────────────────
const routes = [];
function route(method, pattern, doc, handler) {
  const keys = [];
  const rx = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, pattern, rx, keys, doc, handler });
}

// ───────────────────────────── Request pipeline helpers ─────────────────────────────
async function pathId(ctx, name = 'id') {
  const raw = ctx.params[name];
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    await ctx.step('validate', `Path parameter ${name}="${raw}" is not a positive integer`, { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', `Path parameter '${name}' must be a positive integer`, [{ field: name, message: 'must be a positive integer' }]);
  }
  await ctx.step('validate', `Path parameter ${name}=${raw} is valid`);
  return Number(raw);
}

async function validate(ctx, body, rules, { partial = false } = {}) {
  const errors = [];
  const out = {};
  if (body === undefined || body === null || typeof body !== 'object' || Array.isArray(body)) {
    await ctx.step('validate', 'Request body is missing or not a JSON object', { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object', [{ field: 'body', message: 'a JSON object is required' }]);
  }
  for (const key of Object.keys(body)) if (!(key in rules)) errors.push({ field: key, message: 'unknown field' });
  for (const [key, rule] of Object.entries(rules)) {
    let v = body[key];
    if (v === undefined) {
      if (rule.required && !partial) errors.push({ field: key, message: 'is required' });
      continue;
    }
    if (v === null) { errors.push({ field: key, message: 'must not be null' }); continue; }
    if (rule.type === 'boolean') {
      if (typeof v !== 'boolean') { errors.push({ field: key, message: 'must be true or false' }); continue; }
    } else if (rule.type === 'integer') {
      if (typeof v !== 'number' || !Number.isInteger(v)) { errors.push({ field: key, message: 'must be an integer' }); continue; }
      if (rule.min !== undefined && v < rule.min) { errors.push({ field: key, message: `must be at least ${rule.min}` }); continue; }
      if (rule.max !== undefined && v > rule.max) { errors.push({ field: key, message: `must be at most ${rule.max}` }); continue; }
    } else {
      if (typeof v !== 'string') { errors.push({ field: key, message: 'must be a string' }); continue; }
      v = v.trim();
      if (rule.min !== undefined && v.length < rule.min) { errors.push({ field: key, message: v.length === 0 ? 'must not be empty' : `must be at least ${rule.min} characters` }); continue; }
      if (rule.max !== undefined && v.length > rule.max) { errors.push({ field: key, message: `must be at most ${rule.max} characters` }); continue; }
      if (rule.enum && !rule.enum.includes(v)) { errors.push({ field: key, message: `must be one of: ${rule.enum.join(', ')}` }); continue; }
      if (rule.pattern && !rule.pattern.test(v)) { errors.push({ field: key, message: rule.patternMsg || 'has an invalid format' }); continue; }
    }
    out[key] = v;
  }
  if (errors.length) {
    await ctx.step('validate', `${errors.length} validation error(s): ${errors.map((e) => e.field).join(', ')}`, { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', errors);
  }
  await ctx.step('validate', `Body is valid (${Object.keys(out).length} field${Object.keys(out).length === 1 ? '' : 's'})`);
  return out;
}

async function requireAuth(ctx) {
  const h = ctx.req.headers.authorization || '';
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (!m) {
    await ctx.step('auth', 'No "Authorization: Bearer <token>" header → rejected', { ok: false });
    throw new ApiError(401, 'UNAUTHORIZED', 'Missing or malformed Authorization header. Expected: Bearer <token>');
  }
  const sess = sessions.get(m[1]);
  if (sess && sess.expiresAt <= Date.now()) {
    await ctx.step('auth', 'Token has expired → rejected', { ok: false });
    throw new ApiError(401, 'TOKEN_EXPIRED', 'Token has expired. Get a new one with POST /api/auth/token (or /api/auth/login).');
  }
  const user = sess && db.users.find((u) => u.id === sess.userId);
  if (!user) {
    await ctx.step('auth', 'Token not recognised → rejected', { ok: false });
    throw new ApiError(401, 'INVALID_TOKEN', 'Token is invalid or expired. Please log in again.');
  }
  ctx.user = user;
  ctx.token = m[1];
  await ctx.step('auth', `Token valid → user #${user.id} (${user.name}), expires in ${Math.round((sess.expiresAt - Date.now()) / 1000)} s`);
}

async function adminCheck(ctx) {
  if (ADMIN_KEY && ctx.req.headers['x-admin-key'] !== ADMIN_KEY) {
    await ctx.step('auth', 'Missing or wrong X-Admin-Key header → rejected', { ok: false });
    throw new ApiError(403, 'ADMIN_KEY_REQUIRED', 'Only the teacher can do this. Send the X-Admin-Key header.');
  }
  await ctx.step('auth', ADMIN_KEY ? 'Admin key accepted' : 'No ADMIN_KEY configured – teacher calls are open', { skipped: !ADMIN_KEY });
}

async function ownedProfile(ctx, id) {
  const p = db.profiles.find((x) => x.id === id);
  if (!p) {
    await ctx.step('db', `SELECT * FROM profiles WHERE id=${id} → 0 rows`, { ok: false });
    throw new ApiError(404, 'NOT_FOUND', `Profile ${id} not found`);
  }
  if (p.userId !== ctx.user.id) {
    await ctx.step('auth', `Profile #${id} belongs to another user → forbidden`, { ok: false });
    throw new ApiError(403, 'FORBIDDEN', 'You can only modify your own profile');
  }
  await ctx.step('db', `SELECT * FROM profiles WHERE id=${id} → 1 row (owner check passed)`);
  return p;
}

// ───────────────────────────── Routes: teaching helpers ─────────────────────────────
route('GET', '/api', { quiet: true, summary: 'Endpoint catalogue' }, async () => {
  const lanUrls = PUBLIC_MODE ? [] : Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => `http://${i.address}:${PORT}`);
  return R(200, {
    data: {
      name: 'Jodi Matrimony API Lab', version: '1.1.0', demoPassword: DEMO_PASSWORD, lanUrls, settings: { ...settings },
      endpoints: routes.filter((r) => !r.doc.hidden).map((r) => ({
        method: r.method, path: r.pattern, auth: r.doc.auth ? true : r.doc.gated ? 'when token mode is on' : false, summary: r.doc.summary, success: r.doc.ok, errors: r.doc.errors || [],
      })),
    },
  });
});
route('GET', '/api/health', { summary: 'Health check', ok: 200 }, async (ctx) => {
  await ctx.step('validate', 'Nothing to validate');
  return R(200, { status: 'UP', uptimeSeconds: Math.round(process.uptime()), time: nowIso() });
});
route('POST', '/api/admin/reset', { summary: 'Reset all data to the seed data (needs X-Admin-Key when ADMIN_KEY is set)', ok: 200, errors: [403] }, async (ctx) => {
  await adminCheck(ctx);
  await ctx.step('validate', 'Nothing to validate');
  db = freshDb();
  sessions.clear();
  await ctx.step('db', 'Database re-created from seed data; all tokens revoked');
  emit('reset', {});
  return R(200, { data: { message: 'Database reset to seed data', users: db.users.length, profiles: db.profiles.length, interests: db.interests.length } });
});
route('GET', '/api/settings', { summary: 'Current lab settings: token mode and token lifetime', ok: 200 }, async (ctx) => {
  await ctx.step('validate', 'Nothing to validate');
  return R(200, { data: { ...settings, tokenEndpoint: '/api/auth/token', loginEndpoint: '/api/auth/login' } });
});
route('PUT', '/api/admin/settings', { summary: 'Teacher: change requireToken and/or tokenTtlSeconds (needs X-Admin-Key when ADMIN_KEY is set)', ok: 200, errors: [400, 403, 415] }, async (ctx) => {
  await adminCheck(ctx);
  const data = await validate(ctx, ctx.body, { requireToken: { type: 'boolean' }, tokenTtlSeconds: { type: 'integer', min: 5, max: 86400 } }, { partial: true });
  if (Object.keys(data).length === 0) {
    await ctx.step('validate', 'Body has no settings', { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'Send requireToken and/or tokenTtlSeconds', [{ field: 'body', message: 'at least one setting is required' }]);
  }
  Object.assign(settings, data);
  await ctx.step('db', `Settings now: requireToken=${settings.requireToken}, tokenTtlSeconds=${settings.tokenTtlSeconds} (applies to tokens issued from now on)`);
  emit('settings', { ...settings });
  return R(200, { data: { ...settings } });
});
route('GET', '/api/debug/db', { quiet: true, hidden: true, summary: 'Snapshot of the in-memory database' }, async () => R(200, { data: snapshot() }));
route('GET', '/api/logs', { quiet: true, hidden: true, summary: 'Recent request log' }, async () => R(200, { data: logs }));
route('DELETE', '/api/logs', { quiet: true, hidden: true, summary: 'Clear the request log' }, async () => { logs.length = 0; return R(204); });
route('GET', '/api/debug/status/:code', { summary: 'Reply with any HTTP status code you ask for', ok: 200, errors: [400] }, async (ctx) => {
  const code = Number(ctx.params.code);
  if (!Number.isInteger(code) || code < 200 || code > 599) {
    await ctx.step('validate', 'Status code must be between 200 and 599', { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'code must be an integer between 200 and 599', [{ field: 'code', message: 'must be between 200 and 599' }]);
  }
  await ctx.step('validate', `Status code ${code} accepted`);
  return R(code, [204, 304].includes(code) ? undefined : { data: { code, message: http.STATUS_CODES[code] || 'Custom status' } });
});
route('GET', '/api/debug/delay/:ms', { summary: 'Reply after a delay (for timeout tests, max 10000 ms)', ok: 200, errors: [400] }, async (ctx) => {
  const ms = Number(ctx.params.ms);
  if (!Number.isInteger(ms) || ms < 0 || ms > 10000) {
    await ctx.step('validate', 'ms must be between 0 and 10000', { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'ms must be an integer between 0 and 10000', [{ field: 'ms', message: 'must be between 0 and 10000' }]);
  }
  await ctx.step('validate', `Delay ${ms} ms accepted`);
  await sleep(ms);
  await ctx.step('db', `Waited ${ms} ms`);
  return R(200, { data: { delayedMs: ms } });
});

// ───────────────────────────── Routes: auth ─────────────────────────────
route('POST', '/api/auth/register', { summary: 'Create a user account', ok: 201, errors: [400, 409, 415] }, async (ctx) => {
  const data = await validate(ctx, ctx.body, REGISTER_RULES);
  const email = data.email.toLowerCase();
  if (db.users.some((u) => u.email === email)) {
    await ctx.step('db', `SELECT * FROM users WHERE email='${email}' → 1 row (duplicate)`, { ok: false });
    throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }
  const user = { id: db.seq.user++, name: data.name, email, passwordHash: hashPassword(data.password), createdAt: nowIso() };
  db.users.push(user);
  await ctx.step('db', `INSERT INTO users → id=${user.id} (password stored as scrypt hash)`);
  return R(201, { data: { id: user.id, name: user.name, email: user.email } }, { Location: `/api/auth/me` });
});
route('POST', '/api/auth/login', { summary: 'Log in and receive a bearer token', ok: 200, errors: [400, 401] }, async (ctx) => {
  const data = await validate(ctx, ctx.body, LOGIN_RULES);
  const user = db.users.find((u) => u.email === data.email.toLowerCase());
  if (!user || !verifyPassword(data.password, user.passwordHash)) {
    await ctx.step('db', 'Email/password check failed', { ok: false });
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  const token = issueToken(user.id);
  await ctx.step('db', `Password verified → token issued for user #${user.id}, valid ${settings.tokenTtlSeconds} s`);
  return R(200, { data: { token, expiresIn: settings.tokenTtlSeconds, user: { id: user.id, name: user.name, email: user.email } } });
});
route('POST', '/api/auth/token', { allowForm: true, summary: 'OAuth-style token request. JSON {email,password} or form grant_type=password&username=…&password=…', ok: 200, errors: [400, 401] }, async (ctx) => {
  let input = ctx.body;
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    input = { ...input };
    if (input.username !== undefined && input.email === undefined) { input.email = input.username; delete input.username; }
    if (input.grant_type !== undefined) {
      if (input.grant_type !== 'password') {
        await ctx.step('validate', `grant_type "${input.grant_type}" is not supported`, { ok: false });
        throw new ApiError(400, 'UNSUPPORTED_GRANT_TYPE', 'Only grant_type=password is supported', [{ field: 'grant_type', message: 'must be "password"' }]);
      }
      delete input.grant_type;
    }
  }
  const data = await validate(ctx, input, LOGIN_RULES);
  const user = db.users.find((u) => u.email === data.email.toLowerCase());
  if (!user || !verifyPassword(data.password, user.passwordHash)) {
    await ctx.step('db', 'Email/password check failed', { ok: false });
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  const token = issueToken(user.id);
  await ctx.step('db', `Password verified → access token issued for user #${user.id}, valid ${settings.tokenTtlSeconds} s`);
  return R(200, { access_token: token, token_type: 'Bearer', expires_in: settings.tokenTtlSeconds });
});
route('GET', '/api/auth/me', { auth: true, summary: 'Who am I? (and which profile is mine)', ok: 200, errors: [401] }, async (ctx) => {
  await ctx.step('validate', 'Nothing to validate');
  const p = db.profiles.find((x) => x.userId === ctx.user.id);
  await ctx.step('db', `SELECT id FROM profiles WHERE userId=${ctx.user.id} → ${p ? 'profile #' + p.id : '0 rows'}`);
  return R(200, { data: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, profileId: p ? p.id : null } });
});
route('POST', '/api/auth/logout', { auth: true, summary: 'Invalidate the current token', ok: 204, errors: [401] }, async (ctx) => {
  await ctx.step('validate', 'Nothing to validate');
  sessions.delete(ctx.token);
  await ctx.step('db', 'Session deleted');
  return R(204);
});

// ───────────────────────────── Routes: profiles ─────────────────────────────
route('GET', '/api/profiles', { gated: true, summary: 'Search profiles: gender, religion, maritalStatus, city, q, minAge, maxAge, sort, page, limit', ok: 200, errors: [400, 401] }, async (ctx) => {
  const q = ctx.query;
  const errors = [];
  const int = (name, min, max, def) => {
    if (q[name] === undefined || q[name] === '') return def;
    if (!/^-?\d+$/.test(q[name])) { errors.push({ field: name, message: 'must be an integer' }); return def; }
    const n = Number(q[name]);
    if (n < min || n > max) { errors.push({ field: name, message: `must be between ${min} and ${max}` }); return def; }
    return n;
  };
  const oneOf = (name, list) => {
    if (!q[name]) return undefined;
    const m = list.find((x) => x.toLowerCase() === q[name].toLowerCase());
    if (!m) errors.push({ field: name, message: `must be one of: ${list.join(', ')}` });
    return m;
  };
  const minAge = int('minAge', 18, 70);
  const maxAge = int('maxAge', 18, 70);
  const page = int('page', 1, 100000, 1);
  const limit = int('limit', 1, 50, 10);
  const gender = oneOf('gender', GENDERS);
  const religion = oneOf('religion', RELIGIONS);
  const maritalStatus = oneOf('maritalStatus', MARITAL);
  const sort = q.sort === undefined || q.sort === '' ? 'id' : q.sort;
  if (!SORTS.includes(sort)) errors.push({ field: 'sort', message: `must be one of: ${SORTS.join(', ')}` });
  if (minAge !== undefined && maxAge !== undefined && minAge > maxAge) errors.push({ field: 'minAge', message: 'must not be greater than maxAge' });
  if (errors.length) {
    await ctx.step('validate', `${errors.length} invalid query parameter(s): ${errors.map((e) => e.field).join(', ')}`, { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid query parameters', errors);
  }
  await ctx.step('validate', 'Query parameters are valid');

  const cond = [];
  let rows = db.profiles;
  if (gender) { rows = rows.filter((p) => p.gender === gender); cond.push(`gender='${gender}'`); }
  if (religion) { rows = rows.filter((p) => p.religion === religion); cond.push(`religion='${religion}'`); }
  if (maritalStatus) { rows = rows.filter((p) => p.maritalStatus === maritalStatus); cond.push(`maritalStatus='${maritalStatus}'`); }
  if (q.city) { const c = q.city.toLowerCase(); rows = rows.filter((p) => p.city.toLowerCase() === c); cond.push(`city='${q.city}'`); }
  if (minAge !== undefined) { rows = rows.filter((p) => p.age >= minAge); cond.push(`age>=${minAge}`); }
  if (maxAge !== undefined) { rows = rows.filter((p) => p.age <= maxAge); cond.push(`age<=${maxAge}`); }
  if (q.q) {
    const s = q.q.toLowerCase();
    rows = rows.filter((p) => [p.name, p.profession, p.education, p.city].some((f) => f.toLowerCase().includes(s)));
    cond.push(`text LIKE '%${q.q}%'`);
  }
  const desc = sort.startsWith('-');
  const key = sort.replace('-', '');
  rows = [...rows].sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (desc ? -1 : 1));
  const total = rows.length;
  const items = rows.slice((page - 1) * limit, page * limit);
  await ctx.step('db', `SELECT * FROM profiles${cond.length ? ' WHERE ' + cond.join(' AND ') : ''} ORDER BY ${key} ${desc ? 'DESC' : 'ASC'} LIMIT ${limit} OFFSET ${(page - 1) * limit} → ${items.length} of ${total} rows`);
  return R(200, { data: items.map(publicProfile), meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) } }, { 'X-Total-Count': String(total) });
});

route('GET', '/api/profiles/:id', { gated: true, summary: 'Get one profile', ok: 200, errors: [400, 401, 404] }, async (ctx) => {
  const id = await pathId(ctx);
  const p = db.profiles.find((x) => x.id === id);
  await ctx.step('db', `SELECT * FROM profiles WHERE id=${id} → ${p ? '1 row' : '0 rows'}`, { ok: !!p });
  if (!p) throw new ApiError(404, 'NOT_FOUND', `Profile ${id} not found`);
  return R(200, { data: publicProfile(p) });
});

route('POST', '/api/profiles', { auth: true, summary: 'Create my profile (one per user)', ok: 201, errors: [400, 401, 409, 415] }, async (ctx) => {
  const data = await validate(ctx, ctx.body, PROFILE_RULES);
  if (db.profiles.some((p) => p.userId === ctx.user.id)) {
    await ctx.step('db', `User #${ctx.user.id} already has a profile`, { ok: false });
    throw new ApiError(409, 'PROFILE_EXISTS', 'You already have a profile. Use PUT or PATCH to change it.');
  }
  const t = nowIso();
  const p = { id: db.seq.profile++, userId: ctx.user.id, ...data, createdAt: t, updatedAt: t };
  db.profiles.push(p);
  await ctx.step('db', `INSERT INTO profiles → id=${p.id}`);
  return R(201, { data: publicProfile(p) }, { Location: `/api/profiles/${p.id}` });
});

route('PUT', '/api/profiles/:id', { auth: true, summary: 'Replace my profile (all required fields)', ok: 200, errors: [400, 401, 403, 404, 415] }, async (ctx) => {
  const id = await pathId(ctx);
  const p = await ownedProfile(ctx, id);
  const data = await validate(ctx, ctx.body, PROFILE_RULES);
  const idx = db.profiles.indexOf(p);
  db.profiles[idx] = { id: p.id, userId: p.userId, ...data, createdAt: p.createdAt, updatedAt: nowIso() };
  await ctx.step('db', `UPDATE profiles SET <all columns> WHERE id=${id}`);
  return R(200, { data: publicProfile(db.profiles[idx]) });
});

route('PATCH', '/api/profiles/:id', { auth: true, summary: 'Change some fields of my profile', ok: 200, errors: [400, 401, 403, 404, 415] }, async (ctx) => {
  const id = await pathId(ctx);
  const p = await ownedProfile(ctx, id);
  const data = await validate(ctx, ctx.body, PROFILE_RULES, { partial: true });
  if (Object.keys(data).length === 0) {
    await ctx.step('validate', 'PATCH body has no fields', { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'Send at least one field to update', [{ field: 'body', message: 'at least one field is required' }]);
  }
  Object.assign(p, data, { updatedAt: nowIso() });
  await ctx.step('db', `UPDATE profiles SET ${Object.keys(data).join(', ')} WHERE id=${id}`);
  return R(200, { data: publicProfile(p) });
});

route('DELETE', '/api/profiles/:id', { auth: true, summary: 'Delete my profile (and its interests)', ok: 204, errors: [400, 401, 403, 404] }, async (ctx) => {
  const id = await pathId(ctx);
  const p = await ownedProfile(ctx, id);
  db.profiles.splice(db.profiles.indexOf(p), 1);
  const before = db.interests.length;
  db.interests = db.interests.filter((i) => i.fromProfileId !== id && i.toProfileId !== id);
  await ctx.step('db', `DELETE FROM profiles WHERE id=${id}; removed ${before - db.interests.length} related interest(s)`);
  return R(204);
});

// ───────────────────────────── Routes: interests ─────────────────────────────
route('POST', '/api/profiles/:id/interests', { auth: true, summary: 'Send interest to a profile', ok: 201, errors: [400, 401, 403, 404, 409, 415, 422] }, async (ctx) => {
  const targetId = await pathId(ctx);
  const data = await validate(ctx, ctx.body ?? {}, { message: { type: 'string', max: 200 } });
  const target = db.profiles.find((p) => p.id === targetId);
  if (!target) {
    await ctx.step('db', `SELECT * FROM profiles WHERE id=${targetId} → 0 rows`, { ok: false });
    throw new ApiError(404, 'NOT_FOUND', `Profile ${targetId} not found`);
  }
  const me = db.profiles.find((p) => p.userId === ctx.user.id);
  if (!me) {
    await ctx.step('db', `User #${ctx.user.id} has no profile yet`, { ok: false });
    throw new ApiError(403, 'PROFILE_REQUIRED', 'Create your profile before sending interests');
  }
  if (me.id === target.id) {
    await ctx.step('db', 'Sender and receiver are the same profile', { ok: false });
    throw new ApiError(422, 'CANNOT_SELF_INTEREST', 'You cannot send an interest to yourself');
  }
  if (db.interests.some((i) => i.fromProfileId === me.id && i.toProfileId === target.id)) {
    await ctx.step('db', 'Interest already exists for this pair', { ok: false });
    throw new ApiError(409, 'ALREADY_SENT', 'You have already sent an interest to this profile');
  }
  const i = { id: db.seq.interest++, fromProfileId: me.id, toProfileId: target.id, message: data.message || '', status: 'pending', createdAt: nowIso(), respondedAt: null };
  db.interests.push(i);
  await ctx.step('db', `INSERT INTO interests → id=${i.id} (${me.name} → ${target.name}, pending)`);
  return R(201, { data: publicInterest(i) }, { Location: `/api/interests/${i.id}` });
});

route('GET', '/api/interests', { auth: true, summary: 'My interests: ?box=received (default) or sent', ok: 200, errors: [400, 401] }, async (ctx) => {
  const box = ctx.query.box === undefined || ctx.query.box === '' ? 'received' : ctx.query.box;
  if (!['sent', 'received'].includes(box)) {
    await ctx.step('validate', `box="${box}" is not sent|received`, { ok: false });
    throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid query parameters', [{ field: 'box', message: 'must be one of: sent, received' }]);
  }
  await ctx.step('validate', `box=${box} is valid`);
  const me = db.profiles.find((p) => p.userId === ctx.user.id);
  const rows = me ? db.interests.filter((i) => (box === 'sent' ? i.fromProfileId === me.id : i.toProfileId === me.id)) : [];
  await ctx.step('db', `SELECT * FROM interests WHERE ${box === 'sent' ? 'from' : 'to'}ProfileId=${me ? me.id : 'NULL'} → ${rows.length} rows`);
  return R(200, { data: rows.map(publicInterest), meta: { total: rows.length, box } });
});

route('PUT', '/api/interests/:id', { auth: true, summary: 'Accept or decline a received interest', ok: 200, errors: [400, 401, 403, 404, 409, 415] }, async (ctx) => {
  const id = await pathId(ctx);
  const data = await validate(ctx, ctx.body, { status: { type: 'string', required: true, enum: ['accepted', 'declined'] } });
  const i = db.interests.find((x) => x.id === id);
  if (!i) {
    await ctx.step('db', `SELECT * FROM interests WHERE id=${id} → 0 rows`, { ok: false });
    throw new ApiError(404, 'NOT_FOUND', `Interest ${id} not found`);
  }
  const receiver = db.profiles.find((p) => p.id === i.toProfileId);
  if (!receiver || receiver.userId !== ctx.user.id) {
    await ctx.step('auth', 'Only the receiver can respond → forbidden', { ok: false });
    throw new ApiError(403, 'FORBIDDEN', 'Only the receiver of an interest can accept or decline it');
  }
  if (i.status !== 'pending') {
    await ctx.step('db', `Interest #${id} is already ${i.status}`, { ok: false });
    throw new ApiError(409, 'ALREADY_DECIDED', `This interest was already ${i.status}`);
  }
  i.status = data.status;
  i.respondedAt = nowIso();
  await ctx.step('db', `UPDATE interests SET status='${i.status}' WHERE id=${id}`);
  return R(200, { data: publicInterest(i) });
});

route('DELETE', '/api/interests/:id', { auth: true, summary: 'Withdraw a pending interest I sent', ok: 204, errors: [400, 401, 403, 404, 409] }, async (ctx) => {
  const id = await pathId(ctx);
  const i = db.interests.find((x) => x.id === id);
  if (!i) {
    await ctx.step('db', `SELECT * FROM interests WHERE id=${id} → 0 rows`, { ok: false });
    throw new ApiError(404, 'NOT_FOUND', `Interest ${id} not found`);
  }
  const sender = db.profiles.find((p) => p.id === i.fromProfileId);
  if (!sender || sender.userId !== ctx.user.id) {
    await ctx.step('auth', 'Only the sender can withdraw → forbidden', { ok: false });
    throw new ApiError(403, 'FORBIDDEN', 'Only the sender can withdraw an interest');
  }
  if (i.status !== 'pending') {
    await ctx.step('db', `Interest #${id} is already ${i.status}`, { ok: false });
    throw new ApiError(409, 'ALREADY_DECIDED', `This interest was already ${i.status}; it cannot be withdrawn`);
  }
  db.interests.splice(db.interests.indexOf(i), 1);
  await ctx.step('db', `DELETE FROM interests WHERE id=${id}`);
  return R(204);
});

// ───────────────────────────── HTTP plumbing ─────────────────────────────
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1_000_000) { reject(new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large')); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

let callSeq = 0;
async function handleApi(req, res, url, pathname) {
  const method = req.method;
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  // match route
  let matched = null;
  let pathMatches = [];
  for (const r of routes) {
    const m = r.rx.exec(p);
    if (!m) continue;
    pathMatches.push(r);
    if (r.method === method && !matched) {
      matched = r;
      matched.params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    }
  }
  const quiet = !!(matched && matched.doc.quiet);
  const id = ++callSeq;
  const startedAt = Date.now();
  const startNs = process.hrtime.bigint();
  const slowMs = Math.min(Math.max(parseInt(req.headers['x-slow-mode'], 10) || 0, 0), 3000);
  const source = detectSource(req.headers);
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = (fwd || String(req.socket.remoteAddress || '')).replace('::ffff:', '').replace('::1', '127.0.0.1');
  const ctx = {
    id, req, method, path: p, query: Object.fromEntries(url.searchParams), params: matched ? matched.params : {},
    body: undefined, rawBody: '', user: null, token: null, trace: [],
    async step(stage, msg, { ok = true, skipped = false } = {}) {
      if (quiet) return;
      const entry = { stage, msg, ok, skipped, t: Date.now() - startedAt };
      ctx.trace.push(entry);
      emit('step', { id, ...entry });
      if (slowMs) await sleep(slowMs);
    },
  };

  let reply;
  try {
    ctx.rawBody = await readBody(req);
    if (!quiet) {
      emit('start', { id, method, url: p + url.search, source, ip, ts: new Date(startedAt).toISOString(), slowMs });
      await ctx.step('received', `Received ${method} ${p}${ctx.rawBody ? ` (${Buffer.byteLength(ctx.rawBody)} byte body)` : ''}`);
    }
    if (!matched) {
      if (pathMatches.length) {
        const allow = [...new Set(pathMatches.map((r) => r.method))].join(', ');
        await ctx.step('received', `${method} is not allowed here (allowed: ${allow})`, { ok: false });
        throw new ApiError(405, 'METHOD_NOT_ALLOWED', `${method} is not allowed on ${p}. Allowed: ${allow}`, undefined, { Allow: allow });
      }
      await ctx.step('received', `No route matches ${p}`, { ok: false });
      throw new ApiError(404, 'ROUTE_NOT_FOUND', `No endpoint at ${p}`);
    }
    if (['POST', 'PUT', 'PATCH'].includes(method) && ctx.rawBody.trim()) {
      const ct = req.headers['content-type'] || '';
      if (matched.doc.allowForm && /application\/x-www-form-urlencoded/i.test(ct)) {
        ctx.body = Object.fromEntries(new URLSearchParams(ctx.rawBody));
      } else {
        if (!/json/i.test(ct)) {
          await ctx.step('received', `Content-Type "${ct || 'none'}" is not application/json`, { ok: false });
          throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', matched.doc.allowForm ? 'Content-Type must be application/json or application/x-www-form-urlencoded' : 'Content-Type must be application/json');
        }
        try { ctx.body = JSON.parse(ctx.rawBody); } catch {
          await ctx.step('received', 'Body is not valid JSON', { ok: false });
          throw new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON');
        }
      }
    }
    if (matched.doc.auth || (matched.doc.gated && settings.requireToken)) await requireAuth(ctx);
    else await ctx.step('auth', matched.doc.gated ? 'Token mode is off – this read is public' : 'Public endpoint – no token needed', { skipped: true });
    reply = await matched.handler(ctx);
  } catch (err) {
    if (err instanceof ApiError) {
      reply = R(err.status, { error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } }, err.headers);
    } else {
      console.error(err);
      reply = R(500, { error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } });
    }
  }

  await ctx.step('response', `Sending ${reply.status} ${http.STATUS_CODES[reply.status] || ''}`.trim(), { ok: reply.status < 400 });
  const bodyStr = reply.body === undefined ? '' : JSON.stringify(reply.body);
  const durationMs = Math.round(Number(process.hrtime.bigint() - startNs) / 1e6);
  const headers = {
    ...(bodyStr ? { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': String(Buffer.byteLength(bodyStr)) } : {}),
    'Cache-Control': 'no-store', 'X-Request-Id': String(id), 'X-Response-Time': `${durationMs}ms`, ...(reply.headers || {}),
  };
  res.writeHead(reply.status, headers);
  res.end(bodyStr);

  if (quiet) return;
  const record = {
    id, ts: new Date(startedAt).toISOString(), method, path: p, query: url.search ? url.search.slice(1) : '', url: p + url.search,
    source, ip, slowMs, durationMs,
    request: { headers: logHeaders(req.headers), body: redact(ctx.body !== undefined ? ctx.body : ctx.rawBody || undefined) },
    response: { status: reply.status, statusText: http.STATUS_CODES[reply.status] || '', headers: { ...headers, Date: new Date().toUTCString() }, body: PUBLIC_MODE ? maskTokens(reply.body) : reply.body },
    trace: ctx.trace,
  };
  logs.push(record);
  if (logs.length > MAX_LOGS) logs.shift();
  emit('end', record);
  if (method !== 'GET') { emit('db', snapshot()); saveDb(); }
  console.log(`${String(reply.status).padEnd(3)} ${method.padEnd(6)} ${record.url}  ${durationMs}ms  [${source}${source === 'ui' || source === 'playground' ? '' : ' ' + ip}]`);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };
function serveStatic(pathname, res) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Client, X-Slow-Mode, X-Admin-Key');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'Location, X-Total-Count, X-Request-Id, X-Response-Time');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); return res.end('Bad request'); }
  const pathname = url.pathname;
  if (pathname === '/api/events' && req.method === 'GET') return openEventStream(req, res);
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return handleApi(req, res, url, pathname).catch((e) => {
      console.error(e);
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'application/json' }); }
      res.end(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } }));
    });
  }
  if (req.method !== 'GET') { res.writeHead(405); return res.end('Method not allowed'); }
  return serveStatic(pathname, res);
});

server.listen(PORT, HOST, () => {
  const lan = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => `http://${i.address}:${PORT}`);
  console.log('\n  Jodi · Matrimony API Lab is running' + (PUBLIC_MODE ? ' (public mode)' : ''));
  console.log(`  Web app + inspector : http://localhost:${PORT}`);
  if (lan.length) console.log(`  Students (same Wi-Fi): ${lan.join('  ')}`);
  console.log(`  Token mode          : ${settings.requireToken ? 'ON (profile calls need a Bearer token)' : 'off'}, tokens last ${settings.tokenTtlSeconds} s`);
  console.log(`  Data                : ${PERSIST ? 'saved to ' + path.relative(process.cwd(), DATA_FILE) + ' (survives restarts)' : 'memory only (lost on restart)'}`);
  console.log(`  Demo login          : priya.sharma@example.com / ${DEMO_PASSWORD}`);
  console.log('  Reset data          : POST /api/admin/reset\n');
});
