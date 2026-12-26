// Accounts for Olad: sign up, log in and log out with an email and a password.
// Each account also keeps its OpenRouter key, model and chats, so they follow the user to every device.
// They are encrypted with a data key that is itself stored only locked: once with the user's password,
// and once per login with that login's cookie. The database alone cannot open them.
import { DurableObject } from 'cloudflare:workers';
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const COOKIE = '__Host-olad', DAY = 86400e3, SESSION = 60 * DAY, MIN = 60e3;
const SCRYPT = { N: 16384, r: 8, p: 5, maxmem: 64 << 20 };
const MAX_ITEM = 1.8e6, MAX_USER = 30e6, MAX_ITEMS = 3000, MAX_REPLY = 4e6;
const sha = s => createHash('sha256').update(s).digest('hex');
// The first half of the result is stored to check the password; the second half unlocks the data key.
const stretch = (password, salt) => { const k = scryptSync(password, salt, 64, SCRYPT); return [k.subarray(0, 32), k.subarray(32)]; };
const lockOf = token => createHash('sha256').update('data key ' + token).digest();
// AES-256-GCM. "label" ties each sealed value to its place, so values cannot be swapped around.
function seal(key, label, data) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(label));
  const body = Buffer.concat([c.update(Buffer.from(data)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
function unseal(key, label, sealed) {
  const b = Buffer.from(sealed), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)).setAAD(Buffer.from(label)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}

export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, created TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tries(k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS items(user TEXT NOT NULL, id TEXT NOT NULL, t INTEGER NOT NULL, data BLOB, PRIMARY KEY(user, id));`);
    // Accounts made before data was kept here get their data key at the next login.
    if (!this.sql.exec('PRAGMA table_info(users)').toArray().some(c => c.name === 'dek')) {
      this.sql.exec('ALTER TABLE users ADD COLUMN dek BLOB; ALTER TABLE sessions ADD COLUMN dek BLOB; DELETE FROM sessions;');
    }
  }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0]; }

  // Counts one use of k and says whether it is still within the limit.
  allow(k, max, ms) {
    const now = Date.now();
    this.sql.exec('DELETE FROM tries WHERE until<?', now);
    const { n } = this.one('INSERT INTO tries VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n', k, now + ms);
    return n <= max;
  }
  forgive(...keys) { for (const k of keys) this.sql.exec('UPDATE tries SET n=n-1 WHERE k=?', k); }

  open(user, dek) {
    const token = randomBytes(32).toString('hex');
    this.sql.exec('DELETE FROM sessions WHERE expires<?', Date.now());
    this.sql.exec('INSERT INTO sessions VALUES(?,?,?,?)', sha(token), user.id, Date.now() + SESSION, seal(lockOf(token), user.id, dek));
    return { token, user: { id: user.id, email: user.email } };
  }

  check(email, ip) {
    if (!this.allow('check ' + ip, 100, 15 * MIN)) return { error: 'slow' };
    return { exists: !!this.one('SELECT 1 FROM users WHERE email=?', email) };
  }
  signup(email, password, ip) {
    if (this.one('SELECT 1 FROM users WHERE email=?', email)) return { error: 'exists' };
    if (!this.allow('signup ' + ip, 20, 60 * MIN)) return { error: 'slow' };
    const salt = randomBytes(16).toString('hex'), user = { id: crypto.randomUUID(), email };
    const [hash, lock] = stretch(password, salt), dek = randomBytes(32);
    this.sql.exec('INSERT INTO users VALUES(?,?,?,?,?,?)', user.id, email, salt, hash.toString('hex'), new Date().toISOString(), seal(lock, user.id, dek));
    return this.open(user, dek);
  }
  login(email, password, ip) {
    const user = this.one('SELECT * FROM users WHERE email=?', email);
    if (!user) return { error: 'unknown' };
    // Only wrong passwords count: a right one is forgiven below.
    const byIp = 'login ' + ip, byEmail = 'login ' + email;
    if (!this.allow(byIp, 30, 15 * MIN) || !this.allow(byEmail, 50, 15 * MIN)) return { error: 'slow' };
    const [hash, lock] = stretch(password, user.salt);
    if (!timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) return { error: 'wrong' };
    this.forgive(byIp, byEmail);
    const dek = user.dek ? unseal(lock, user.id, user.dek) : randomBytes(32);
    if (!user.dek) this.sql.exec('UPDATE users SET dek=? WHERE id=?', seal(lock, user.id, dek), user.id);
    return this.open(user, dek);
  }
  me(token) {
    return this.one('SELECT users.id, users.email FROM sessions JOIN users ON users.id=sessions.user WHERE token=? AND expires>?', sha(token), Date.now()) || null;
  }

  // Finds the login behind a request. "claimed" is the account the page thinks it is showing.
  session(token, claimed) {
    const s = token && this.one('SELECT user, dek FROM sessions WHERE token=? AND expires>?', sha(token), Date.now());
    return s && s.user === claimed ? { user: s.user, dek: unseal(lockOf(token), s.user, s.dek) } : null;
  }
  // The page says which items it has and how new they are. The reply holds the items that are newer
  // here, and the ids ("want") that are newer there. An item without data was deleted.
  sync(token, text) {
    let b; try { b = JSON.parse(text); } catch {}
    if (!b?.have || typeof b.have !== 'object') return { error: 'request' };
    const s = this.session(token, b.user);
    if (!s) return { error: 'session' };
    const have = new Map(Object.entries(b.have)), want = [], items = [];
    let size = 0, more = false;
    for (const { id, t, gone } of this.sql.exec('SELECT id, t, data IS NULL AS gone FROM items WHERE user=? ORDER BY id DESC', s.user).toArray()) {
      const mine = have.get(id);
      have.delete(id);
      if (mine > t) want.push(id);
      else if (mine === t || (gone && mine === undefined)) continue;
      else if (size > MAX_REPLY) more = true;
      else {
        const v = gone ? 'null' : unseal(s.dek, s.user + ' ' + id, this.one('SELECT data FROM items WHERE user=? AND id=?', s.user, id).data).toString();
        size += v.length;
        items.push(`{"id":${JSON.stringify(id)},"t":${t},"v":${v}}`);
      }
    }
    want.push(...have.keys());
    return { text: `{"items":[${items.join()}],"want":${JSON.stringify(want)},"more":${more}}` };
  }
  save(token, text) {
    let b; try { b = JSON.parse(text); } catch {}
    if (!b || typeof b.id !== 'string' || !/^[\w-]{1,40}$/.test(b.id) || !Number.isSafeInteger(b.t) || b.t < 1 || b.v === undefined) return { error: 'request' };
    const s = this.session(token, b.user);
    if (!s) return { error: 'session' };
    const old = this.one('SELECT t FROM items WHERE user=? AND id=?', s.user, b.id);
    if (old ? old.t >= b.t : b.v === null) return { text: '{}' };
    const data = b.v === null ? null : seal(s.dek, s.user + ' ' + b.id, JSON.stringify(b.v));
    if (data) {
      const used = this.one('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)),0) AS size FROM items WHERE user=? AND id<>?', s.user, b.id);
      if (used.n >= MAX_ITEMS || used.size + data.length > MAX_USER) return { error: 'full' };
    }
    this.sql.exec('INSERT INTO items VALUES(?,?,?,?) ON CONFLICT(user,id) DO UPDATE SET t=excluded.t, data=excluded.data', s.user, b.id, b.t, data);
    return { text: '{}' };
  }
  logout(token) { this.sql.exec('DELETE FROM sessions WHERE token=?', sha(token)); }
}

const ERRORS = {
  slow: [429, 'Too many tries. Wait 15 minutes and try again.'],
  exists: [409, 'This email already has an account.'],
  unknown: [404, 'There is no account with this email yet.'],
  wrong: [401, 'That password is not right. Try again.'],
  email: [400, 'Enter a full email address, like name@example.com.'],
  password: [400, 'Use a password of 8 to 200 characters.'],
  session: [401, 'You are logged out. Log in again.'],
  big: [413, 'This chat is too long to save to your account. It stays in this browser only.'],
  full: [507, 'Your account is full, so new chats stay in this browser only. Delete some old chats.'],
  request: [400, 'That request was not understood.'],
};
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const fail = code => json({ code, error: ERRORS[code][1] }, ERRORS[code][0]);
const cookie = (value, age) => ({ 'Set-Cookie': `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax` });
// One home or phone usually holds a whole IPv6 /64, so count that as one address.
const address = req => {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.split('::'), head = a.split(':');
  if (b !== undefined) { const tail = b ? b.split(':') : []; while (head.length + tail.length < 8) head.push('0'); head.push(...tail); }
  return head.slice(0, 4).join(':');
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });
    const db = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'));
    const token = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)__Host-olad=([0-9a-f]{64})(?:;|$)/)?.[1];

    if (path === '/api/me' && req.method === 'GET') return json({ user: token ? await db.me(token) : null });
    if (req.method !== 'POST') return json({ error: 'Not found' }, 404);
    // Other sites cannot send these requests in a visitor's name.
    if (req.headers.get('Origin') !== url.origin) return fail('request');

    if (path === '/api/logout') {
      if (token) await db.logout(token);
      return json({}, 200, cookie('', 0));
    }
    if (path === '/api/sync' || path === '/api/save') {
      const raw = await req.arrayBuffer();
      if (raw.byteLength > MAX_ITEM) return fail('big');
      const text = new TextDecoder().decode(raw);
      const r = await (path === '/api/sync' ? db.sync(token, text) : db.save(token, text));
      return r.error ? fail(r.error) : new Response(r.text, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    if (!['/api/check', '/api/signup', '/api/login'].includes(path)) return json({ error: 'Not found' }, 404);

    if (+(req.headers.get('Content-Length') || 0) > 4096) return fail('request');
    const body = await req.json().catch(() => null);
    if (typeof body?.email !== 'string') return fail('request');
    const email = body.email.trim().toLowerCase(), ip = address(req);
    if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) return fail('email');
    if (path === '/api/check') {
      const r = await db.check(email, ip);
      return r.error ? fail(r.error) : json(r);
    }
    const { password } = body;
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) return fail(path === '/api/login' ? 'wrong' : 'password');
    const r = await (path === '/api/signup' ? db.signup(email, password, ip) : db.login(email, password, ip));
    return r.error ? fail(r.error) : json({ user: r.user }, 200, cookie(r.token, SESSION / 1000));
  },
};
