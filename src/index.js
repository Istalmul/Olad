// Accounts for Olad: sign up, log in and log out with an email and a password.
// Each account also keeps its API keys, model, instructions, memory, chats and files, so they follow the user to every device.
// They are encrypted with a data key that is itself stored only locked: once with the user's password,
// and once per login with that login's cookie. The database alone cannot open them.
import { DurableObject } from 'cloudflare:workers';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import * as web from './web.js';
import { Shared, SHARE, may } from './shared.js';
import { Bridge } from './bridge.js';
import { write } from './write.js';
import { spoken, hear, forPage, goodId } from './voice.js';
import { Work } from './alone.js';
import * as apps from './connect.js';
import { read } from '../public/web.js';
import { Run } from './run.js';
import { picks } from './picks.js';
import { SERVICES, goodKey, known, send, can } from './services.js';
import { baseOf, namesIn, newId, probe } from './apis.js';
import { seal, unseal } from './seal.js';
import * as goog from './google.js';
import { Drive } from './drive.js';
import { Tasks } from './tasks.js';
import { getSkills, fromFiles } from './getskill.js';
import * as phone from './push.js';

const COOKIE = '__Host-olad', GOING = '__Host-olad-google', DAY = 86400e3, SESSION = 60 * DAY, MIN = 60e3;
const SCRYPT = { N: 16384, r: 8, p: 5, maxmem: 64 << 20 };
const MAX_PART = 1.6e6, MAX_PARTS = 20, MAX_FILES = 150e6, MAX_RELAY = 45e6, MAX_RUN = 16e6, MAX_DRIVE = 8e6;
const MAX_ITEM = 1.8e6, MAX_USER = 30e6, MAX_ITEMS = 3000, MAX_REPLY = 4e6;
const sha = s => createHash('sha256').update(s).digest('hex');
// The first half of the result is stored to check the password; the second half unlocks the data key.
const stretch = (password, salt) => { const k = scryptSync(password, salt, 64, SCRYPT); return [k.subarray(0, 32), k.subarray(32)]; };
const lockOf = token => createHash('sha256').update('data key ' + token).digest();

// The name of that object ends up in the address of a preview, so it does not show who the user is.
const boxOf = s => ({ name: createHash('sha256').update('drive ' + s.user).digest('hex'), key: createHash('sha256').update('drive').update(s.dek).digest() });
const boxAt = (env, name) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('drive ' + name));

export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // Objects that only write a reply or read websites keep no tables.
    if (/^(run|web|drive|bridge|tasks) /.test(ctx.id.name || '')) return;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, created TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tries(k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS items(user TEXT NOT NULL, id TEXT NOT NULL, t INTEGER NOT NULL, data BLOB, PRIMARY KEY(user, id));
      CREATE TABLE IF NOT EXISTS files(id TEXT NOT NULL, part INTEGER NOT NULL, parts INTEGER NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(id, part));
      CREATE TABLE IF NOT EXISTS push(endpoint TEXT PRIMARY KEY, user TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, t INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS google(sub TEXT PRIMARY KEY, user TEXT UNIQUE NOT NULL, dek BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS phones(code TEXT PRIMARY KEY, user TEXT NOT NULL);`);
    // Accounts made before data was kept here get their data key at the next login.
    if (!this.sql.exec('PRAGMA table_info(users)').toArray().some(c => c.name === 'dek')) {
      this.sql.exec('ALTER TABLE users ADD COLUMN dek BLOB; ALTER TABLE sessions ADD COLUMN dek BLOB; DELETE FROM sessions;');
    }
  }
  /* ---- What the owner sets for everyone (src/shared.js) ---- */
  get shared() { return this.common ??= new Shared(this.sql); }
  admin(id) { return !!id && this.shared.owner(this.env.ADMIN_EMAIL) === id; }
  who(token) { const u = this.me(token), admin = !!u && this.admin(u.id); return u ? { user: { ...u, admin }, setup: this.shared.setup(admin) } : { user: null, google: this.door() }; }
  // May visitors log in with Google?
  door() { const g = this.shared.get('google'); return !!(g.id && g.secret); }
  limit(k, x) { this.shared.limit(k, x); }
  broke(p, id) { this.shared.broke(p, id); }
  pace(p, id, ms) { this.shared.pace(p, id, ms); }
  skill(id) { return this.shared.skill(id); }
  // The names of the skills that everyone has, for the list in the chat.
  skillNames() { return this.shared.skills().filter(s => s.on).map(s => ({ id: s.id, name: s.name, when: s.when.slice(0, 160) })); }
  config(id) { return this.shared.forRun(this.admin(id)); }
  // For calls that the page makes itself. A limit an hour keeps one user from using up everything.
  relayed(token, chat) {
    const u = this.me(token); if (!u) return { error: 'session' };
    return chat && !this.allow('relay ' + u.id, this.admin(u.id) ? 1000 : 150, 60 * MIN) ? { error: 'many' } : { cfg: this.config(u.id) };
  }
  manage(token, op, x) {
    const u = this.me(token); if (!u) return { error: 'session' }; if (!this.admin(u.id)) return { error: 'owner' };
    let r = {};
    if (op === 'skill') return this.shared.skill(x.id) || { error: 'request' };
    if (op === 'set') r = this.shared.set(x);
    else if (op === 'key') r = Object.hasOwn(SERVICES, x.p) && x.p !== 'cloudflare' && x.p !== 'classic' && goodKey(x.key) && x.key !== SHARE ? this.shared.addKey(x.p, x.key) : { error: 'request' };
    else if (op === 'api') r = x.url ? this.shared.putApi(x) : this.shared.addKey(x.id, x.key);
    else if (op === 'unkey') r = this.shared.dropKey(String(x.p), x.i);
    if (r.error) return r;
    const n = q => this.one(q, Date.now());
    return { ...this.shared.show(), setup: this.shared.setup(true), stats: { users: this.one('SELECT COUNT(*) AS n FROM users').n, week: this.one('SELECT COUNT(*) AS n FROM users WHERE created>?', new Date(Date.now() - 7 * DAY).toISOString()).n, today: n("SELECT COUNT(*) AS n FROM tries WHERE k LIKE 'day %' AND until>?").n, messages: n("SELECT COALESCE(SUM(n),0) AS n FROM tries WHERE k LIKE 'day %' AND until>?").n, spent: Math.min(1, this.spent() / 9500) } };
  }
  // Whose phone this is, known since the user connected it or used it in a chat. Only a hash of its code is kept.
  phone(code, user) { this.sql.exec('INSERT INTO phones VALUES(?,?) ON CONFLICT(code) DO UPDATE SET user=excluded.user', code, user); this.sql.exec('DELETE FROM phones WHERE user=? AND rowid NOT IN (SELECT rowid FROM phones WHERE user=? ORDER BY rowid DESC LIMIT 5)', user, user); }
  // Writing help on that phone. It has a limit of its own, so that it does not use up the user's messages.
  writing(code) {
    const u = this.one('SELECT user FROM phones WHERE code=?', code)?.user; if (!u || !this.one('SELECT 1 FROM users WHERE id=?', u)) return { error: 'link' };
    const all = this.admin(u); return this.allow('write ' + u, all ? 400 : 120, 60 * MIN) && this.allow('writes ' + u, all ? 3000 : 500, DAY) ? this.shared.forWriting() : { error: 'many' };
  }
  // Words that the user said to that phone. A task counts like a message in a chat. Recordings have a limit of their own.
  speaking(code, what) {
    const u = this.one('SELECT user FROM phones WHERE code=?', code)?.user; if (!u || !this.one('SELECT 1 FROM users WHERE id=?', u)) return { error: 'link' };
    const left = (Math.floor(Date.now() / DAY) + 1) * DAY - Date.now(), admin = this.admin(u);
    if (what === 'hear') return this.allow('hear ' + u, admin ? 600 : 300, 60 * MIN) && this.allow('hears ' + u, admin ? 2000 : 800, left) ? {} : { error: 'many' };
    if (what === 'say') { if (!this.allow('run ' + u, 600, 60 * MIN)) return { error: 'many' }; const all = this.allow('runs ' + u, this.shared.get('daily') * 5, left), day = this.allow('day ' + u, this.shared.get('daily'), left); if (!(all && day) && !admin) return { error: 'daily' }; }
    return { user: u, cfg: this.shared.forWriting() };
  }
  leave(id, x) { return this.line.leave(id, x); }
  take(id) { return this.line.take(id); }
  // A program on the user's computer or phone (src/bridge.js).
  get line() { return this.wire ??= new Bridge; }
  look() { return this.line.state(); }
  tell(code) { return this.line.ask(code); }
  polled(x) { return this.line.poll(x); }
  finished(x) { return this.line.done(x); }

  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0]; }

  // Counts one use of k and says whether it is still within the limit.
  allow(k, max, ms) {
    const now = Date.now();
    this.sql.exec('DELETE FROM tries WHERE until<?', now);
    const { n } = this.one('INSERT INTO tries VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n', k, now + ms);
    return n <= max;
  }
  // How much of today's free Workers AI amount is used, by everyone together. It starts again at midnight UTC.
  spent() { return this.one("SELECT n FROM tries WHERE k='neurons' AND until>?", Date.now())?.n || 0; }
  spend(n) {
    this.sql.exec('DELETE FROM tries WHERE until<?', Date.now());
    this.sql.exec("INSERT INTO tries VALUES('neurons',?,?) ON CONFLICT(k) DO UPDATE SET n=n+excluded.n", n, (Math.floor(Date.now() / DAY) + 1) * DAY);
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
    const u = this.one('SELECT hash FROM users WHERE email=?', email); return { exists: !!u, google: !!u && !u.hash };
  }
  signup(email, password, ip) {
    if (this.one('SELECT 1 FROM users WHERE email=?', email)) return { error: 'exists' };
    if (!this.allow('signup ' + ip, 20, 60 * MIN)) return { error: 'slow' };
    const salt = randomBytes(16).toString('hex'), user = { id: crypto.randomUUID(), email };
    const [hash, lock] = stretch(password, salt), dek = randomBytes(32);
    this.sql.exec('INSERT INTO users VALUES(?,?,?,?,?,?)', user.id, email, salt, hash.toString('hex'), new Date().toISOString(), seal(lock, user.id, dek));
    return this.open(user, dek);
  }
  login(email, password, ip, ticket) {
    const user = this.one('SELECT * FROM users WHERE email=?', email);
    if (!user) return { error: 'unknown' }; if (!user.hash) return { error: 'nopass' };
    const who = ticket && goog.opened(this.lockbox, ticket); if (ticket && who?.email !== email) return { error: 'google' };
    // Only wrong passwords count: a right one is forgiven below.
    const byIp = 'login ' + ip, byEmail = 'login ' + email;
    if (!this.allow(byIp, 30, 15 * MIN) || !this.allow(byEmail, 50, 15 * MIN)) return { error: 'slow' };
    const [hash, lock] = stretch(password, user.salt);
    if (!timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) return { error: 'wrong' };
    this.forgive(byIp, byEmail);
    const dek = user.dek ? unseal(lock, user.id, user.dek) : randomBytes(32);
    if (!user.dek) this.sql.exec('UPDATE users SET dek=? WHERE id=?', seal(lock, user.id, dek), user.id);
    if (who) this.join(who.sub, user.id, dek);
    return this.open(user, dek);
  }
  // Google gives no secret that could lock the data key, so accounts with Google have it locked with a secret of this
  // Olad and Google's number for the account. That number is stored only as a hash.
  get lockbox() { let k = this.shared.get('lockbox'); if (!k) { k = randomBytes(32).toString('hex'); this.shared.put('lockbox', k); } return Buffer.from(k, 'hex'); }
  subLock(sub) { return createHash('sha256').update(this.lockbox).update('google lock ' + sub).digest(); }
  join(sub, user, dek) { this.sql.exec('DELETE FROM google WHERE user=? OR sub=?', user, sha('google ' + sub)); this.sql.exec('INSERT INTO google VALUES(?,?,?)', sha('google ' + sub), user, seal(this.subLock(sub), user, dek)); }
  // The owner's client, for a visitor who begins or finishes a login with Google.
  client(ip) { return !this.door() ? { error: 'nogoogle' } : !this.allow('google ' + ip, 60, 15 * MIN) ? { error: 'slow' } : this.shared.get('google'); }
  // Google said who this is. An account that has a password is joined only after that password, because the email of
  // such an account was never checked, and because only the password opens its data.
  enter({ sub, email }, ip) {
    const g = this.one('SELECT users.id, users.email, google.dek FROM google JOIN users ON users.id=google.user WHERE sub=?', sha('google ' + sub));
    if (g) return this.open(g, unseal(this.subLock(sub), g.id, g.dek));
    const old = this.one('SELECT hash FROM users WHERE email=?', email);
    if (old) return old.hash ? { join: { email, ticket: goog.ticket(this.lockbox, { sub, email }) } } : { error: 'othergoogle' };
    if (!this.allow('signup ' + ip, 20, 60 * MIN)) return { error: 'slow' };
    const user = { id: crypto.randomUUID(), email }, dek = randomBytes(32);
    this.sql.exec('INSERT INTO users(id, email, salt, hash, created) VALUES(?,?,?,?,?)', user.id, email, '', '', new Date().toISOString());
    this.join(sub, user.id, dek); return this.open(user, dek);
  }
  setGoogle(token, g) { const u = this.me(token); if (!u || !this.admin(u.id)) return { error: 'owner' }; this.shared.put('google', { ...this.shared.get('google'), ...g }); return { ...this.shared.show(), setup: this.shared.setup(true) }; }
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

  // Files are too big for the shared object, so each user's files sit in an object of their own (same class,
  // named after the user). The login is checked here, and the key it returns opens only that user's files.
  fileKey(token, claimed) {
    const s = this.session(token, claimed);
    return s && { user: s.user, key: createHash('sha256').update('files').update(s.dek).digest() };
  }
  // The same for replies that are written on the server. Each reply has an object of its own.
  // A message can need several runs ("more"), and counts once. The coding agent needs one for each command it runs.
  runKey(token, claimed, fresh, more) {
    const s = this.session(token, claimed);
    if (!s) return { error: 'session' };
    if (fresh && !this.allow('run ' + s.user, 600, 60 * MIN)) return { error: 'many' };
    if (fresh) {
      const max = this.shared.get('daily'), left = (Math.floor(Date.now() / DAY) + 1) * DAY - Date.now(), all = this.allow('runs ' + s.user, max * 15, left), ok = more || this.allow('day ' + s.user, max, left);
      if (!(all && ok) && !this.admin(s.user)) return { error: 'daily' };
    }
    return { user: s.user, key: createHash('sha256').update('replies').update(s.dek).digest(), box: boxOf(s), files: this.fileKey(token, claimed).key };
  }
  // A scheduled task counts like a message.
  taskKey(token, claimed) { const s = this.session(token, claimed); return !s ? { error: 'session' } : !this.allow('tasks ' + s.user, 300, 60 * MIN) ? { error: 'many' } : { user: s.user, key: createHash('sha256').update('replies').update(s.dek).digest(), box: boxOf(s) }; }
  taskRun(user) {
    if (!this.one('SELECT 1 FROM users WHERE id=?', user)) return 'gone'; const left = (Math.floor(Date.now() / DAY) + 1) * DAY - Date.now();
    return this.allow('day ' + user, this.shared.get('daily'), left) || this.admin(user) ? 'ok' : 'daily';
  }
  get plan() {
    return this.tasks ??= new Tasks(this.ctx.storage, u => this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).taskRun(u), async ({ user, id, key, locked, job, reach, site }) => {
      const r = await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName(`run ${user} ${id}`)).fetch('https://run/start', { method: 'POST', body: JSON.stringify(job), headers: { 'X-Key': key.toString('base64'), 'X-Lock': locked, 'X-Site': site, 'X-Drive': reach } });
      await r.body?.cancel(); if (!r.ok) throw new Error('The task did not start: ' + r.status);
    });
  }
  async schedule(op, x, me) { return this.plan.ask(op, x, me); }
  // The user's files and folders (src/drive.js): which object holds them, and the key that opens them.
  driveKey(token, claimed, what) { const s = this.session(token, claimed); return !s ? s : what && !this.allow(what + ' ' + s.user, 400, 60 * MIN) ? { error: 'many' } : boxOf(s); }
  google() { return { ...this.shared.get('google'), github: this.shared.get('github') }; }
  // GitHub gave this Olad an app of its own (public/admin.js), so users connect by signing in.
  hub(token, app) { const u = this.me(token); if (!u || !this.admin(u.id)) return { error: 'owner' }; this.shared.put('github', app); return { ...this.shared.show(), setup: this.shared.setup(true) }; }
  // The devices of a user that want notifications (src/push.js).
  async device(token, op, x) {
    const u = this.me(token); if (!u) return { error: 'session' }; const s = x?.device;
    if (op === 'on') {
      if (!phone.good(s)) return { error: 'request' };
      this.sql.exec('INSERT INTO push VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user=excluded.user, p256dh=excluded.p256dh, auth=excluded.auth, t=excluded.t', s.endpoint, u.id, s.p256dh, s.auth, Date.now());
      this.sql.exec('DELETE FROM push WHERE user=? AND endpoint NOT IN (SELECT endpoint FROM push WHERE user=? ORDER BY t DESC LIMIT 8)', u.id, u.id);
    }
    if (op === 'off') this.sql.exec('DELETE FROM push WHERE user=? AND endpoint=?', u.id, String(s?.endpoint));
    return { key: (await this.shared.vapid()).pub, on: !!s && !!this.one('SELECT 1 FROM push WHERE user=? AND endpoint=?', u.id, String(s.endpoint)) };
  }
  async tellUser(user, x, site) {
    const l = this.sql.exec('SELECT * FROM push WHERE user=?', user).toArray(); if (!l.length) return; const keys = await this.shared.vapid();
    await Promise.all(l.map(async s => { try { if (!await phone.push(keys, site, s, x)) this.sql.exec('DELETE FROM push WHERE endpoint=?', s.endpoint); } catch (e) { console.error(e); } }));
  }
  get box() { return this.drive ??= new Drive(this.ctx.storage, this.site); }
  async files(op, key, x, site) { this.site ||= site; this.box.self ||= site; return this.box.ask(op, key, x); }
  get run() {
    return this.reply ??= new Run(this.env, this.ctx.storage, (url, o) => this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('web ' + this.ctx.id.name.split(' ')[1])).readSite(url, o, this.site), (w, x) => this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).tellUser(w.user, x, w.site));
  }
  async fetch(req) {
    const at = new URL(req.url), what = at.pathname.slice(1), key = Buffer.from(req.headers.get('X-Key') || '', 'base64');
    if (/^drive /.test(this.ctx.id.name)) {
      this.site ||= req.headers.get('X-Site');
      if (what === 'send') return this.box.send(key, at.searchParams.get('path') || '', at.searchParams.get('fmt') || '') || new Response(null, { status: 404 });
      const r = await this.box.see(req.headers.get('X-Token') || '', at.searchParams.get('path') || '', req.headers.get('Range'));
      return !r ? new Response(null, { status: 404 }) : r.go ? new Response(null, { status: 302, headers: { Location: r.go } }) : new Response(r.bytes, { status: r.status, headers: r.headers });
    }
    if (what === 'stop') { await this.run.stop(); return json({}); }
    if (what === 'here') { this.run.claim?.(true); return json({}); }
    if (what === 'work') { // Cloudflare's browser asks for a job of this reply, or brings the result
      const x = await req.json(), job = this.work?.take(x.token); if (!job) return fail('lost'); return json(x.out ? { ok: this.work.give(x.token, x.out) } : job);
    }
    let r;
    if (what === 'start') {
      if (req.headers.get('X-Said') && (this.run.live || this.run.over)) return json({}); // the phone sends its words again when no answer came
      this.site = req.headers.get('X-Site');
      const [name, open] = (req.headers.get('X-Drive') || '').split(' ');
      const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')), cfg = await accounts.config(this.ctx.id.name.split(' ')[1]);
      this.run.locked = req.headers.get('X-Lock') || '';
      this.run.shared = { cfg, skill: id => accounts.skill(id), picks: cfg.paid && !cfg.admin ? await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('web picks')).picks() : null };
      const whose = this.ctx.id.name.split(' ')[1]; this.run.told = x => accounts.tellUser(whose, x, this.site); this.run.skill = getSkills; this.run.limit = (k, x) => accounts.limit(k, x); this.run.broke = (p, id) => accounts.broke(p, id); this.run.pace = (p, id, ms) => accounts.pace(p, id, ms);
      this.run.who = { user: whose, site: this.site };
      const mine = req.headers.get('X-Files'), origin = req.headers.get('X-Origin') || `https://${this.site}`; this.work ??= new Work(this.env.BROWSER);
      // A file of the chat or a skill of the user, once the page has saved it to the account.
      const stored = this.run.stored = async id => {
        if (!mine || !/^[\w-]{1,40}$/.test(id || '')) return null; const box = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('files ' + whose)), all = [];
        for (let n = 1, i = 0; i < n && i < MAX_PARTS; i++) { const p = await box.getPart(Buffer.from(mine, 'base64'), id, i); if (p.error) return null; n = p.parts; all.push(Buffer.from(p.data)); } return Buffer.concat(all);
      };
      if (open) this.run.alone = {
        browse: job => this.work.run(job, this.ctx.id.name.slice(4), origin, this.run.ctl.signal),
        bytes: async path => { const r = await boxAt(this.env, name).fetch('https://drive/send?' + new URLSearchParams({ path, fmt: 'file' }), { headers: { 'X-Key': open } }); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; },
        old: f => stored(f?.id),
      };
      this.run.self = this.site; this.run.bridge = code => bridgeAt(this.env, code);
      if (this.env.BROWSER && open) this.run.look = async ({ folder, page, phone, steps }) => {
        const r = await this.run.files('see', { folder, probe: true }); if (r.error) return r;
        return web.look(this.env.BROWSER, `https://${this.site}/see/${name}/${r.token}/${String(page || r.home).split('/').map(encodeURIComponent).join('/')}`, phone, steps);
      };
      if (open) this.run.files = (op, x) => boxAt(this.env, name).files(op, Buffer.from(open, 'base64'), x, this.site);
      const raw = await req.arrayBuffer(); if (raw.byteLength > MAX_RUN) return fail('heavy');
      let job; try { job = JSON.parse(new TextDecoder().decode(raw)); } catch { return fail('request'); }
      { const l = Array.isArray(job?.apps) && job.apps.find(l => l?.k === 'phone' && typeof l.token === 'string'); if (l) accounts.phone(sha('phone ' + l.token), whose).catch(() => {}); }
      r = await this.run.start(key, job); if (!r) return fail('request');
    } else r = await this.run.watch(key);
    return r || fail('lost');
  }
  alarm() { return Tasks.in(this.sql) ? this.plan.alarm() : Drive.in(this.sql) ? this.box.alarm() : this.run.alarm(); }
  picks() { return this.sorting ??= picks(this.ctx.storage).finally(() => { this.sorting = null; }); }
  // Reads one website for a reply. This is an object of its own, so that big pages do not slow the reply down.
  async readSite(url, options, site) {
    const open = async r => { if (!r.ok) throw (await r.json().catch(() => null))?.error || 'The website could not be opened.'; return r; };
    try {
      const { DOMParser } = await import('./vendor/linkedom.js');
      return await read(url, options, {
        get: async u => open(await web.get(u, site)), shot: async u => open(await web.shot(u, site, this.env.BROWSER)),
        parse: h => new DOMParser().parseFromString(/<body[\s>]/i.test(h) ? h : `<!doctype html><html><head></head><body>${h}</body></html>`, 'text/html'),
        pdf: async bytes => { const { extractText } = await import('./vendor/unpdf.js'); return (await extractText(new Uint8Array(bytes), { mergePages: true })).text; },
      });
    } catch (e) { if (typeof e !== 'string') console.error(e); return { error: typeof e === 'string' ? e : 'The website could not be read.' }; }
  }

  putPart(key, id, part, parts, data) {
    const used = this.one('SELECT COALESCE(SUM(size),0) AS size FROM files WHERE NOT (id=? AND part=?)', id, part).size;
    if (used + data.byteLength > MAX_FILES) return { error: 'files' };
    this.sql.exec('INSERT OR REPLACE INTO files VALUES(?,?,?,?,?)', id, part, parts, data.byteLength, seal(key, id + ' ' + part, data));
    return {};
  }
  getPart(key, id, part) {
    const f = this.one('SELECT parts, data FROM files WHERE id=? AND part=?', id, part);
    return f ? { parts: f.parts, data: unseal(key, id + ' ' + part, f.data) } : { error: 'gone' };
  }
  dropFiles(ids) { for (const id of ids) this.sql.exec('DELETE FROM files WHERE id=?', id); }

  logout(token) { this.sql.exec('DELETE FROM sessions WHERE token=?', sha(token)); }
}

const ERRORS = {
  slow: [429, 'Too many tries. Wait 15 minutes and try again.'],
  exists: [409, 'This email already has an account.'],
  unknown: [404, 'There is no account with this email yet.'],
  wrong: [401, 'That password is not right. Try again.'],
  nopass: [401, 'This account has no password. Log in with Google.'],
  nogoogle: [400, 'Logging in with Google is not set up here. Use your email.'],
  google: [502, 'Google did not confirm your account. Try again.'],
  gmail: [400, 'Google has not checked the email of this account. Use another account, or your email and a password.'],
  gkey: [502, 'Google does not accept the client ID or the secret of this Olad. The owner has to check them on the admin page.'],
  othergoogle: [409, 'This email already belongs to an Olad account with another Google login.'],
  gnew: [400, 'Google does not know this client ID and secret. Check that you copied all of both. If you made them just now, wait five minutes and save again.'],
  gid: [400, 'This is not a Google client ID. It ends with .apps.googleusercontent.com'],
  gsecret: [400, 'Paste the client secret too.'],
  email: [400, 'Enter a full email address, like name@example.com.'],
  password: [400, 'Use a password of 8 to 200 characters.'],
  session: [401, 'You are logged out. Log in again.'],
  big: [413, 'This chat is too long to save to your account. It stays in this browser only.'],
  full: [507, 'Your account is full, so new chats stay in this browser only. Delete some old chats.'],
  files: [507, 'Your account has no room for more files, so this one stays in this browser only. Delete some old chats with files.'],
  gone: [404, 'This file is no longer in your account.'],
  heavy: [413, 'These files are too big to send together.'],
  many: [429, 'You have sent many messages this hour. Try again later.'],
  lost: [404, 'This reply is no longer on the server. Try again.'],
  daily: [429, 'You have reached today’s limit of messages. It starts again at midnight UTC.'],
  owner: [403, 'Only the owner of this Olad can do this.'],
  url: [400, 'This is not a base URL that Olad can use. It looks like https://api.example.com/v1 and is in the API documents of the service.'],
  http: [400, 'The base URL has to start with https://, so that your key is sent safely.'],
  name: [400, 'Give this API a name of up to 40 letters.'],
  badkey: [400, 'This service did not accept the key. Check that you copied all of it, and that the base URL belongs to the same service.'],
  reach: [400, 'Nothing answered at this base URL. Check it for typing mistakes.'],
  list: [400, 'This service gave no list of its models. If the base URL is right, type the names of the models below.'],
  chat: [400, 'The service did not answer a test message. Check the base URL and the names of the models.'],
  same: [400, 'You already added this key.'],
  apis: [400, 'You can add 30 APIs. Remove one first.'],
  skills: [400, 'This Olad has 1,000 added skills, which is the most it can hold. Delete one first.'],
  tasks: [400, 'You can have 10 scheduled tasks. Delete one first.'],
  past: [400, 'That time has already passed. Pick a later one.'],
  long: [413, 'This task is too long.'],
  failed: [502, 'The task did not start. Try again.'],
  service: [502, 'Olad could not reach this AI service. Try again.'],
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

// Other AI services a user can add a key for. Most of them refuse calls straight from a web page, so
// the page sends those here and they are passed on. Nothing about the call is kept.
// With the word SHARE in place of a key, the owner's keys are used, for what the owner allows.
async function relay(req, env, service, what, cfg) {
  let key = req.headers.get('X-Service-Key') || ''; const shared = key === SHARE;
  if ((service === 'openrouter' && !shared) || !known(service, cfg.apis) || !can(service, what) || !goodKey(key)) return fail('request');
  let r;
  try {
    if (what === 'models' || what === 'key') { const k = shared ? cfg.keys[service]?.[0] : key; if (k) r = await send(env, service, what, k, { apis: cfg.apis }); }
    else {
      if (+(req.headers.get('Content-Length') || 0) > MAX_RELAY) return fail('heavy');
      const body = await req.arrayBuffer();
      if (body.byteLength > MAX_RELAY) return fail('heavy');
      if (shared && !cfg.admin) {
        let x; try { x = JSON.parse(new TextDecoder().decode(body)); } catch { return fail('request'); }
        if (!may(cfg, cfg.paid ? await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('web picks')).picks() : null, service, what, x)) return fail('owner');
      }
      for (const k of shared ? cfg.keys[service] || [] : [key]) { await r?.body?.cancel(); r = await send(env, service, what, k, { body, signal: req.signal, apis: cfg.apis }); if (![401, 402, 403, 429].includes(r.status)) break; }
    }
    if (!r) return fail('service');
  } catch { return fail('service'); }
  // Marked, so the page can tell the service's own errors from Olad's.
  return new Response(r.body, { status: r.status < 300 || r.status > 399 ? r.status : 502, headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Service': service } });
}

// Each program that is joined to Olad has an object of its own, found with its secret code.
const bridgeAt = (env, code) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('bridge ' + sha('bridge ' + code)));
// Asked by the add-on in Blender and by the Olad Phone app, which have no login: the code is what lets it in.
async function bridge(req, env, what) {
  const code = req.headers.get('X-Olad-Code') || ''; if (!/^[a-z0-9]{24,64}$/.test(code) || +(req.headers.get('Content-Length') || 0) > 8e6) return fail('request');
  const x = await req.json().catch(() => null); if (!x) return fail('request');
  if (what === 'write') { const cfg = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts')).writing(sha('phone ' + code)); return json(cfg.error ? cfg : await write(env, cfg, x)); }
  if (/^(say|hear|hush)$/.test(what)) {
    const s = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts')).speaking(sha('phone ' + code), what); if (s.error) return json({ code: s.error, error: s.error === 'link' ? 'Connect this phone to your Olad account again.' : ERRORS[s.error][1] });
    if (what === 'hear') return json(await hear(env, x));
    if (!goodId(x.id)) return fail('request'); const run = env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`run ${s.user} ${x.id}`)), site = new URL(req.url).hostname;
    if (what === 'hush') { await run.fetch('https://run/stop', { method: 'POST' }); return json({}); }
    const words = typeof x.words === 'string' ? x.words.trim().slice(0, 2000) : ''; if (!words) return fail('request');
    if (forPage(words)) { await bridgeAt(env, code).leave(x.id, { words, aloud: x.aloud === true }); return json({ page: x.id }); }
    const r = await run.fetch('https://run/start', { method: 'POST', body: JSON.stringify(spoken(x, code, s.cfg)), headers: { 'X-Key': Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'), 'X-Said': '1', 'X-Site': site } });
    await r.body?.cancel(); return r.ok ? json({ ok: true }) : fail('request');
  }
  return json(what === 'poll' ? await bridgeAt(env, code).polled({ about: x.about, wait: x.wait === true, off: x.off === true, v: x.v }) : await bridgeAt(env, code).finished(x));
}
// Connections of the user to other systems (src/connect.js). The tokens in them are used and not kept.
async function link(op, x, env, url, s, db) {
  const google = /^(login|finish|renew)$/.test(op) ? (await db.google()) : null, self = url.hostname, c = { self, bridge: code => bridgeAt(env, code), zone: x.zone, files: (o, y) => boxAt(env, s.name).files(o, s.key, y, self) };
  try {
    if (op === 'said') return json(typeof x.link?.token === 'string' && goodId(x.id) && await c.bridge(x.link.token).take(x.id) || {}); // what the user told their phone, for a chat
    if (op === 'repo') return json(await apps.repoOf(x.link, x));
    if (op === 'check' && x.link?.k === 'phone' && typeof x.link.token === 'string') await db.phone(sha('phone ' + x.link.token), url.searchParams.get('user')); // the session was checked for this user
    if (op === 'check') return json(await apps.check(x.link, c));
    if (op === 'login') return json(await apps.login(x, url.origin + '/', google, self));
    if (op === 'finish') return json({ link: await apps.finish(x.pending, x.code, google, self) });
    if (op === 'skill') return json({ skills: /^files:/.test(x.link) ? await fromFiles(x.link.slice(6), c.files) : await getSkills(x.link) });
    if (op === 'renew') return json(await apps.renew(x.link, google, self));
    // The user tapped "Allow" for exactly this.
    const a = apps.connect([x.link], c), r = a.has(x.name) ? await a.run(x.name, x.args) : 'This connection is no longer there.';
    return json({ ...(typeof r === 'string' ? { text: r } : r), stranger: a.stranger(x.name) });
  } catch (e) {
    if (e?.login) return json({ code: 'login', error: e.text || 'This service did not accept the login. Connect it again.' }, 400);
    if (typeof e === 'string' || e instanceof String) return json({ code: 'link', error: String(e) }, 400);
    console.error(e); return json({ code: 'link', error: 'This connection did not work. Try again.' }, 502);
  }
}

// Shows a folder of the user's files as a website. The AI or a stranger made these pages, so they run in a sandbox:
// no cookies, no access to the account or the chats. The secret in the address opens only this folder, for some hours.
async function see(req, env, url) {
  const m = url.pathname.match(/^\/see\/([0-9a-f]{64})\/([0-9a-f]{48})\/(.*)$/s);
  const r = m && /^(GET|HEAD)$/.test(req.method) && await boxAt(env, m[1]).fetch('https://drive/see?' + new URLSearchParams({ path: m[3] }), { headers: { 'X-Token': m[2], ...(req.headers.get('Range') ? { Range: req.headers.get('Range') } : {}) } });
  const h = new Headers(r ? r.headers : {});
  h.set('Content-Security-Policy', "sandbox allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock; frame-ancestors 'self'"); h.set('Access-Control-Allow-Origin', '*'); // the sandbox counts as another site
  h.set('X-Content-Type-Options', 'nosniff'); h.set('Referrer-Policy', 'no-referrer'); h.set('X-Robots-Tag', 'noindex'); h.set('Cache-Control', r && r.ok ? 'private, max-age=600' : 'no-store');
  if (!r || r.status === 404) { h.set('Content-Type', 'text/html; charset=utf-8'); return new Response('<!doctype html><meta name=viewport content="width=device-width"><p style="font:16px system-ui;padding:24px">This page is not in the folder, or the preview has ended. Open it again from the chat.</p>', { status: 404, headers: h }); }
  return new Response(r.body, { status: r.status, headers: h });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (path.startsWith('/see/')) return see(req, env, url);
    if (path === '/admin' || path === '/admin/') return env.ASSETS ? env.ASSETS.fetch(new Request(url.origin + '/', req)) : Response.redirect(url.origin + '/?admin', 302); // the same page; it asks who you are
    if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });
    const db = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'));
    const token = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)__Host-olad=([0-9a-f]{64})(?:;|$)/)?.[1];

    if (path === '/api/me' && req.method === 'GET') return json(token ? await db.who(token) : { user: null, google: await db.door() });
    if (path === '/api/drive/get' && req.method === 'GET') { // a link, so that the browser saves big archives while they arrive
      const s = token && await db.driveKey(token, url.searchParams.get('user')); if (!s) return fail('session');
      const r = await boxAt(env, s.name).fetch('https://drive/send?' + url.searchParams, { headers: { 'X-Key': Buffer.from(s.key).toString('base64') } });
      if (!r.ok) return fail('gone');
      const h = new Headers(r.headers); h.set('Cache-Control', 'no-store'); h.set('X-Content-Type-Options', 'nosniff'); h.set('Content-Security-Policy', "sandbox; default-src 'none'"); return new Response(r.body, { headers: h });
    }
    if (req.method !== 'POST') return json({ error: 'Not found' }, 404);
    const wire = path.match(/^\/api\/bridge\/(poll|done|write|say|hear|hush)$/)?.[1]; if (wire) return bridge(req, env, wire);
    // Other sites cannot send these requests in a visitor's name.
    if (req.headers.get('Origin') !== url.origin) return fail('request');

    if (/^\/api\/work\/(get|done)$/.test(path)) { // public/work.js, with the secret of one job
      if (+(req.headers.get('Content-Length') || 0) > MAX_RUN * 2) return fail('heavy'); const x = await req.json().catch(() => null);
      if (!/^[\w-]{1,60} [\w-]{8,40}$/.test(x?.reply || '') || !/^[0-9a-f]{48}$/.test(x?.token || '')) return fail('request');
      return env.ACCOUNTS.get(env.ACCOUNTS.idFromName('run ' + x.reply)).fetch('https://run/work', { method: 'POST', body: JSON.stringify({ token: x.token, ...(path.endsWith('done') ? { out: x.out || {} } : {}) }) });
    }
    if (path === '/api/logout') {
      if (token) await db.logout(token);
      return json({}, 200, cookie('', 0));
    }
    if (path === '/api/google/start') { // the page then goes to Google, which sends the visitor back to it with a code
      const g = await db.client(address(req)); if (g.error) return fail(g.error); const x = await req.json().catch(() => null), hint = typeof x?.email === 'string' && x.email.length < 255 ? x.email : '';
      const { go, keep } = goog.begin(g.id, url.origin + '/', hint); return json({ go }, 200, { 'Set-Cookie': `${GOING}=${keep}; Path=/; Max-Age=900; HttpOnly; Secure; SameSite=Lax` });
    }
    if (path === '/api/google/finish') {
      const [, state, verifier] = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)__Host-olad-google=(in-[\w-]+)\.([\w-]+)(?:;|$)/) || [], x = await req.json().catch(() => null);
      if (!state || x?.state !== state || typeof x.code !== 'string' || !x.code || x.code.length > 2000) return fail('google');
      const ip = address(req), g = await db.client(ip); if (g.error) return fail(g.error);
      const who = await goog.finish(g, x.code, verifier, url.origin + '/'), r = who.error ? who : await db.enter(who, ip); if (r.error) return fail(r.error);
      const h = new Headers({ 'Cache-Control': 'no-store' }); h.append('Set-Cookie', `${GOING}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`); if (r.token) h.append('Set-Cookie', cookie(r.token, SESSION / 1000)['Set-Cookie']);
      return Response.json(r.join ? { join: r.join } : { user: r.user }, { headers: h });
    }
    if (path === '/api/admin/google') { // { id, secret, apps }: the owner's Google client. Without a new secret, the old one stays.
      const x = await req.json().catch(() => null), me = token && await db.me(token); if (!me) return fail('session'); if (!(await db.config(me.id)).admin) return fail('owner'); if (typeof x?.id !== 'string') return fail('request');
      const old = await db.google(), id = x.id.trim(), secret = String(x.secret || '').trim() || (id === old.id ? old.secret : ''); let why = !id ? '' : !goog.ID.test(id) ? 'gid' : !secret || secret.length > 300 ? 'gsecret' : await goog.works(id, secret);
      if (why === 'gkey') why = 'gnew'; if (why) return fail(why); const r = await db.setGoogle(token, { id, secret: id && secret, apps: x.apps === true }); return r.error ? fail(r.error) : json(r);
    }
    if (path === '/api/skills') return token && await db.me(token) ? json({ skills: await db.skillNames() }) : fail('session');
    if (path === '/api/picks') return token && await db.me(token) ? json({ picks: await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('web picks')).picks() }) : fail('session');
    const relayed = path.match(/^\/api\/relay\/([a-z]+)\/(models|chat|key|images|edits)$/);
    if (relayed) { const r = token ? await db.relayed(token, !/^(models|key)$/.test(relayed[2])) : { error: 'session' }; return r.error ? fail(r.error) : relay(req, env, relayed[1], relayed[2], r.cfg); }
    const manage = path.match(/^\/api\/admin\/(show|set|key|unkey|skill)$/)?.[1];
    if (manage) {
      if (+(req.headers.get('Content-Length') || 0) > 5e6) return fail('request');
      const x = await req.json().catch(() => null); if (!x) return fail('request');
      const r = token ? await db.manage(token, manage, x) : { error: 'session' }; return r.error ? fail(r.error) : json(r);
    }
    if (path === '/api/admin/api') { // a service with a base URL: { name, url, key, models }, a change to one: { id, name, url, models }, or one more key: { id, key }
      const x = await req.json().catch(() => null), me = token && await db.me(token); if (!me) return fail('session'); if (!x || typeof x !== 'object') return fail('request');
      const cfg = await db.config(me.id); if (!cfg.admin) return fail('owner');
      const old = x.id ? cfg.apis.find(a => a.id === x.id) : null, key = old && x.url ? cfg.keys[old.id]?.[0] : x.key; if (x.id && !old || !goodKey(key) || key === SHARE) return fail('request');
      if (old && !x.url) { if (cfg.keys[old.id]?.includes(key)) return fail('same'); const p = await probe(old.url, key, old.models || []); if (p.error) return fail(p.error); }
      let api = { id: old?.id, key };
      if (!old || x.url) {
        const name = String(x.name || '').trim(), at = baseOf(String(x.url || '').trim(), url.hostname), models = namesIn(x.models); if (!name || name.length > 40) return fail('name'); if (at.error) return fail(at.error);
        const p = await probe(at.url, key, models); if (p.error) return fail(p.error); api = { id: old?.id || newId(), name, url: p.url, models, key };
      }
      const r = await db.manage(token, 'api', api); return r.error ? fail(r.error) : json({ ...r, added: api.id });
    }
    const linked = path.match(/^\/api\/link\/(check|login|finish|renew|call|repo|skill|said)$/)?.[1];
    if (linked) {
      if (+(req.headers.get('Content-Length') || 0) > 3e6) return fail('request');
      const s = token && await db.driveKey(token, url.searchParams.get('user'), 'link'); if (!s) return fail('session'); if (s.error) return fail(s.error);
      const x = await req.json().catch(() => null); return x && typeof x === 'object' ? link(linked, x, env, url, s, db) : fail('request');
    }
    if (path === '/api/admin/github') { // the code that GitHub gives after the owner made the app
      const x = await req.json().catch(() => null), me = token && await db.me(token); if (!me) return fail('session'); if (!(await db.config(me.id)).admin) return fail('owner'); if (!/^[\w-]{10,200}$/.test(x?.code || '')) return fail('request');
      const app = await apps.newApp(x.code).catch(() => null); return app ? json(await db.hub(token, app)) : json({ error: 'GitHub did not give the app. Try again.' }, 502);
    }
    const device = path.match(/^\/api\/push\/(state|on|off)$/)?.[1];
    if (device) { const x = await req.json().catch(() => null), r = token ? await db.device(token, device, x) : { error: 'session' }; return r.error ? fail(r.error) : json(r); }
    const planned = path.match(/^\/api\/tasks\/(list|put|drop|now)$/)?.[1];
    if (planned) {
      if (+(req.headers.get('Content-Length') || 0) > 1e6) return fail('long');
      const s = token ? await db.taskKey(token, url.searchParams.get('user')) : { error: 'session' }; if (s.error) return fail(s.error);
      const x = await req.json().catch(() => null); if (!x || typeof x !== 'object') return fail('request');
      const r = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('tasks ' + s.user)).schedule(planned, x, { ...s, site: url.hostname }); return r.error ? fail(r.error) : json(r);
    }
    const op = path.match(/^\/api\/drive\/(tops|list|info|read|write|put|move|delete|crawl|wait|stop|see|unpack|dump|save)$/)?.[1];
    if (op) {
      if (+(req.headers.get('Content-Length') || 0) > MAX_DRIVE) return fail('heavy');
      const s = token && await db.driveKey(token, url.searchParams.get('user')); if (!s) return fail('session');
      const raw = await req.arrayBuffer(); if (raw.byteLength > MAX_DRIVE) return fail('heavy');
      let x; try { x = JSON.parse(new TextDecoder().decode(raw)); } catch { return fail('request'); }
      if (/^(put|unpack)$/.test(op)) { if (typeof x?.bytes !== 'string') return fail('request'); x.bytes = Buffer.from(x.bytes, 'base64'); }
      const r = await boxAt(env, s.name).files(op, s.key, x, url.hostname);
      return json(op === 'see' && r.token ? { ...r, token: undefined, url: `/see/${s.name}/${r.token}/` } : r);
    }
    const reply = path.match(/^\/api\/run\/(start|watch|stop|here)$/)?.[1];
    if (reply) {
      const ids = (url.searchParams.get('id') || '').split(',').filter(x => /^[\w-]{8,40}$/.test(x)).slice(0, reply === 'stop' ? 40 : 1);
      if (!ids.length) return fail('request');
      if (+(req.headers.get('Content-Length') || 0) > MAX_RUN) return fail('heavy');
      const s = token ? await db.runKey(token, url.searchParams.get('user'), reply === 'start', url.searchParams.has('more')) : { error: 'session' };
      if (s.error) return fail(s.error);
      const tell = (id, body) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`run ${s.user} ${id}`)).fetch(`https://run/${reply}`, { method: 'POST', body, headers: { 'X-Key': Buffer.from(s.key).toString('base64'), 'X-Site': url.hostname, 'X-Origin': url.origin, 'X-Files': Buffer.from(s.files).toString('base64'), 'X-Drive': `${s.box.name} ${Buffer.from(s.box.key).toString('base64')}` } });
      if (reply === 'stop') { await Promise.all(ids.map(id => tell(id))); return json({}); }
      return tell(ids[0], reply === 'start' ? req.body : undefined);
    }
    if (path.startsWith('/api/file/')) {
      const q = url.searchParams, id = q.get('id') || '', part = +q.get('part'), parts = +q.get('parts');
      const s = token && await db.fileKey(token, q.get('user'));
      if (!s) return fail('session');
      const box = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('files ' + s.user));
      if (path === '/api/file/delete') {
        const ids = id.split(',').filter(x => /^[\w-]{1,40}$/.test(x)).slice(0, 200);
        await box.dropFiles(ids);
        return json({});
      }
      if (!/^[\w-]{1,40}$/.test(id) || !Number.isInteger(part) || part < 0 || part >= MAX_PARTS) return fail('request');
      if (path === '/api/file/get') {
        const f = await box.getPart(s.key, id, part);
        return f.error ? fail(f.error) : new Response(f.data, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Parts': String(f.parts) } });
      }
      if (path === '/api/file/put') {
        if (!Number.isInteger(parts) || parts <= part || parts > MAX_PARTS || +(req.headers.get('Content-Length') || 0) > MAX_PART) return fail('request');
        const data = await req.arrayBuffer();
        if (data.byteLength > MAX_PART) return fail('request');
        const f = await box.putPart(s.key, id, part, parts, data);
        return f.error ? fail(f.error) : json({});
      }
      return json({ error: 'Not found' }, 404);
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
    const r = await (path === '/api/signup' ? db.signup(email, password, ip) : db.login(email, password, ip, typeof body.ticket === 'string' ? body.ticket : ''));
    return r.error ? fail(r.error) : json({ user: r.user }, 200, cookie(r.token, SESSION / 1000));
  },
};
