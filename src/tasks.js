// Scheduled tasks. Each user's tasks sit in an object of their own, whose alarm starts them, so they run while Olad is closed.
// The user's data opens only with their login, so a task keeps a copy of what it needs: its text, the user's instructions
// and, only if the user turned that on, the keys to their files and connected apps. This copy is not locked with the password.
// The answers are: each run has a random key, locked so that only the user's login opens it (lock and open below).
import { createHash, createECDH, randomBytes } from 'node:crypto';
import { seal, unseal } from './seal.js';
import { SHARE } from './shared.js';
import { next, good, clock } from '../public/when.js';

const DAY = 864e5, AWAY = 14 * DAY, MAX = 10, MAX_JOB = 6e5;
const priv = key => { const e = createECDH('prime256v1'); e.setPrivateKey(createHash('sha256').update('tasks').update(key).digest()); return e; };
const mix = s => createHash('sha256').update('task run').update(s).digest();
export const lockFor = key => priv(key).getPublicKey('base64');
export function lock(pub, key) { const e = createECDH('prime256v1'), mine = e.generateKeys(); return Buffer.concat([mine, seal(mix(e.computeSecret(Buffer.from(pub, 'base64'))), 'run key', key)]).toString('base64'); }
export function open(key, locked) { const b = Buffer.from(locked, 'base64'); return unseal(mix(priv(key).computeSecret(b.subarray(0, 65))), 'run key', b.subarray(65)); }
const str = (v, max) => typeof v === 'string' && v.trim() && v.length <= max;

export class Tasks {
  // allowed: counts a message of this user and says 'ok', 'daily' or 'gone'. begin: starts the reply (id, key, locked key, job, reach).
  constructor(storage, allowed, begin) {
    this.storage = storage; this.sql = storage.sql; this.allowed = allowed; this.begin = begin;
    this.sql.exec('CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, v TEXT NOT NULL, job TEXT NOT NULL, next INTEGER); CREATE TABLE IF NOT EXISTS done(id TEXT PRIMARY KEY, t INTEGER NOT NULL, v TEXT NOT NULL); CREATE TABLE IF NOT EXISTS facts(k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  }
  static in(sql) { return sql.exec("SELECT 1 FROM sqlite_master WHERE name='tasks'").toArray().length > 0; }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  fact(k, v) { if (v !== undefined) this.sql.exec('INSERT INTO facts VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); return this.all('SELECT v FROM facts WHERE k=?', k)[0]?.v; }
  row(id) { const r = this.all('SELECT * FROM tasks WHERE id=?', id)[0]; return r && { ...JSON.parse(r.v), next: r.next }; }
  write(t, job) {
    const { next: n, ...v } = t;
    this.sql.exec('INSERT INTO tasks VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET v=excluded.v, next=excluded.next' + (job ? ', job=excluded.job' : ''), t.id, JSON.stringify(v), job || '', n ?? null);
  }
  async wake() { const t = this.all('SELECT MIN(next) AS t FROM tasks')[0].t; if (t) await this.storage.setAlarm(Math.max(t, Date.now() + 100)); else await this.storage.deleteAlarm(); }
  list() { return { tasks: this.all('SELECT * FROM tasks ORDER BY id DESC').map(r => { const { reach, ...v } = JSON.parse(r.v); return { ...v, reach: !!reach, next: r.next }; }), runs: this.all('SELECT * FROM done ORDER BY t').map(r => ({ id: r.id, t: r.t, ...JSON.parse(r.v) })), now: Date.now() }; }

  // me: { user, key (opens replies), box, site }, from the login that asked.
  async ask(op, x, me) {
    this.fact('user', me.user); this.fact('pub', lockFor(Buffer.from(me.key))); this.fact('site', me.site); this.fact('seen', String(Date.now()));
    if (op === 'list') for (const id of Array.isArray(x.got) ? x.got.slice(0, 100) : []) this.sql.exec('DELETE FROM done WHERE id=?', String(id));
    if (op === 'drop') this.sql.exec('DELETE FROM tasks WHERE id=?', String(x.id));
    if (op === 'put') {
      const t = x.task, old = t && this.row(String(t.id)), j = x.job;
      if (!t || !/^[\w-]{4,40}$/.test(t.id) || !str(t.name, 80) || !str(t.text, 12000) || !good(t.when) || !j || typeof j !== 'object') return { error: 'request' };
      if (!old && this.all('SELECT COUNT(*) AS n FROM tasks')[0].n >= MAX) return { error: 'tasks' };
      // Only the owner's keys are used here. A key that the user typed stays in their locked account.
      const keys = Object.fromEntries(Object.entries(j.keys || {}).map(([p, l]) => [p, Array.isArray(l) ? l.filter(k => k === SHARE || p === 'cloudflare') : []]));
      const { state, ...rest } = j, job = JSON.stringify({ ...rest, keys, lab: false, ...(t.reach ? {} : { apps: [], drive: false, folders: [], got: [] }) });
      if (job.length > MAX_JOB) return { error: 'long' };
      const { every, at, day, date, zone } = t.when, n = { id: t.id, name: t.name.trim(), text: t.text.trim(), when: { every, at, day, date, zone }, project: str(t.project, 40) ? t.project : '', on: t.on !== false, made: Date.now(), last: old?.last || 0, why: '' };
      if (t.reach) n.reach = `${me.box.name} ${Buffer.from(me.box.key).toString('base64')}`;
      n.next = n.on ? next(n.when) : null; if (n.on && !n.next) { if (!x.renew) return { error: 'past' }; n.on = false; } this.write(n, job);
    }
    if (op === 'now') { const t = this.row(String(x.id)); if (!t) return { error: 'request' }; const why = await this.fire(t); if (why) return { error: why }; }
    await this.wake(); return this.list();
  }
  async fire(t) {
    const user = this.fact('user'), ok = await this.allowed(user); if (ok !== 'ok') return ok;
    const now = Date.now(), id = 'r' + now.toString(36) + randomBytes(6).toString('hex'), key = randomBytes(32), job = JSON.parse(this.all('SELECT job FROM tasks WHERE id=?', t.id)[0].job);
    // The model cannot know the date, or that nobody is there to answer.
    const m = job.messages?.findLast(m => m.role === 'user'), line = `[This is the scheduled task "${t.name}". It is now ${clock(t.when.zone, now)} (${t.when.zone}). The user is not here and reads the answer later, so do not wait for a reply.]`;
    if (m) { m.content = typeof m.content === 'string' ? `${m.content}\n\n${line}` : [...m.content, { type: 'text', text: line }]; }
    job.title = t.name; job.chat = now.toString(36) + id.slice(-4);
    await this.begin({ user, id, key, locked: lock(this.fact('pub'), key), job, reach: t.reach || '', site: this.fact('site') });
    this.sql.exec('INSERT INTO done VALUES(?,?,?)', id, now, JSON.stringify({ task: t.id, name: t.name, text: t.text, project: t.project, p: job.p, m: job.model }));
    this.sql.exec('DELETE FROM done WHERE id NOT IN (SELECT id FROM done ORDER BY t DESC LIMIT 60) OR t<?', now - AWAY);
    const c = this.row(t.id); if (c) this.write({ ...c, last: now, why: '' });
    return '';
  }
  async alarm() {
    const now = Date.now(), away = now - this.fact('seen') > AWAY;
    for (const { id } of this.all('SELECT id FROM tasks WHERE next<=?', now)) {
      const t = this.row(id); let why = '';
      // Set first, so that a problem in the middle cannot make a task run again and again.
      this.write({ ...t, next: away ? null : next(t.when, now), on: !away && t.when.every !== 'once', ...(away ? { why: 'away' } : {}) }); if (away) continue;
      try { why = await this.fire(t); } catch (e) { console.error(e); why = 'failed'; }
      if (why === 'gone') { await this.storage.deleteAlarm(); return this.storage.deleteAll(); }
      if (why) { const c = this.row(id); if (c) this.write({ ...c, why }); }
    }
    await this.wake();
  }
}
