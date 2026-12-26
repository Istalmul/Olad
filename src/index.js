// Accounts for Olad: sign up, log in and log out with an email and a password.
// Chats and OpenRouter keys never come here; they stay in the user's browser.
import { DurableObject } from 'cloudflare:workers';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const COOKIE = '__Host-olad', DAY = 86400e3, SESSION = 60 * DAY, MIN = 60e3;
const SCRYPT = { N: 16384, r: 8, p: 5, maxmem: 64 << 20 };
const sha = s => createHash('sha256').update(s).digest('hex');

export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, created TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tries(k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);`);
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

  open(user) {
    const token = randomBytes(32).toString('hex');
    this.sql.exec('DELETE FROM sessions WHERE expires<?', Date.now());
    this.sql.exec('INSERT INTO sessions VALUES(?,?,?)', sha(token), user.id, Date.now() + SESSION);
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
    this.sql.exec('INSERT INTO users VALUES(?,?,?,?,?)', user.id, email, salt, scryptSync(password, salt, 32, SCRYPT).toString('hex'), new Date().toISOString());
    return this.open(user);
  }
  login(email, password, ip) {
    const user = this.one('SELECT * FROM users WHERE email=?', email);
    if (!user) return { error: 'unknown' };
    // Only wrong passwords count: a right one is forgiven below.
    const byIp = 'login ' + ip, byEmail = 'login ' + email;
    if (!this.allow(byIp, 30, 15 * MIN) || !this.allow(byEmail, 50, 15 * MIN)) return { error: 'slow' };
    if (!timingSafeEqual(scryptSync(password, user.salt, 32, SCRYPT), Buffer.from(user.hash, 'hex'))) return { error: 'wrong' };
    this.forgive(byIp, byEmail);
    return this.open(user);
  }
  me(token) {
    return this.one('SELECT users.id, users.email FROM sessions JOIN users ON users.id=sessions.user WHERE token=? AND expires>?', sha(token), Date.now()) || null;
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
