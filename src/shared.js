// What the owner of this Olad sets for everyone on the admin page: API keys, the model, the overall instructions,
// skills and limits. Users never get to see any of it. It sits in the accounts object, apart from the users' own data.
import { SKILLS } from './skills.js';
import { plain, SPARE, isSpare } from '../public/pick.js';
import { okFiles } from './getskill.js';
import { newKeys } from './push.js';
import { SERVICES, known } from './services.js';
import { OWN } from './apis.js';

// The page sends this word in place of a key when the owner's key should be used.
export const SHARE = 'olad-shared';
const START = { instructions: '', coder: null, codeText: '', keys: {}, main: { p: 'auto', id: 'auto', name: 'Automatic' }, paid: false, search: false, paint: false, daily: 100, off: [], skills: [], google: { id: '', secret: '' }, github: null, vapid: null, limits: {}, spare: [], apis: [], works: {} };
const FREE = /^[^:]+:free$|^openrouter\/free$/, CHEAP = /^(google\/gemini-[\d.]+-flash-lite|openai\/gpt-[\d.]+-nano|mistralai\/mistral-small[\w.-]*)$/;
const str = (v, max) => typeof v === 'string' && v.length <= max;

export class Shared {
  constructor(sql) { this.sql = sql; sql.exec('CREATE TABLE IF NOT EXISTS shared(k TEXT PRIMARY KEY, v TEXT NOT NULL)'); }
  get(k) { const r = this.sql.exec('SELECT v FROM shared WHERE k=?', k).toArray()[0]; return r ? JSON.parse(r.v) : START[k]; }
  put(k, v) { this.sql.exec('INSERT INTO shared VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); }
  has(k) { return this.sql.exec('SELECT 1 FROM shared WHERE k=?', k).toArray().length > 0; }

  // The owner is the first account of this Olad. A secret named ADMIN_EMAIL in Cloudflare can name another one.
  owner(email) {
    const id = q => this.sql.exec(...q).toArray()[0]?.id;
    if (email) return id(['SELECT id FROM users WHERE email=?', email.trim().toLowerCase()]) || null;
    let o = this.get('owner'); if (!o) { o = id(['SELECT id FROM users ORDER BY created LIMIT 1']); if (o) this.put('owner', o); }
    return o || null;
  }
  skills() { const off = new Set(this.get('off')), own = this.get('skills'); return [...SKILLS.filter(s => !own.some(o => o.id === s.id)).map(s => ({ ...s, own: false })), ...own.map(s => ({ ...s, own: true, built: SKILLS.some(b => b.id === s.id) }))].map(s => ({ ...s, on: !off.has(s.id) })); }

  // The services with a key whose free models may help out.
  spare() { const keys = this.get('keys'), on = this.get('spare'); return Object.keys(SPARE).filter(p => keys[p]?.length && (SPARE[p].always || on.includes(p))); }
  // The models that answered a test (public/admin.js), and of these the ones that users may choose: { service: { t, full, list } }.
  // full: every model of the service was tested. pay: may cost credit. down: the service took it away since.
  open() { const keys = this.get('keys'), w = this.get('works'); return Object.keys(w).filter(p => p === 'cloudflare' || keys[p]?.length).flatMap(p => w[p].list.filter(m => m.on && !m.down).map(({ on, down, ...m }) => ({ ...m, p, makes: ['text'] }))); }
  putWorks({ p, full, list }) {
    if (!known(p, this.get('apis')) || !Array.isArray(list) || list.length > 200 || !list.every(m => m && str(m.id, 200) && m.id && str(m.name, 200))) return { error: 'request' };
    const all = { ...this.get('works'), [p]: { t: Date.now(), full: full === true, list: list.map(m => ({ id: m.id, name: m.name || m.id, sees: ['text', 'image', 'video'].filter(k => k === 'text' || m.sees?.includes?.(k)), tools: m.tools !== false, quick: !!m.quick, ...(m.ms > 0 && m.ms < 1e6 ? { ms: Math.round(m.ms) } : {}), pay: !!m.pay, on: !!m.on })) } };
    if (JSON.stringify(all).length > 4e5) return { error: 'request' };
    this.put('works', all); return {};
  }
  // Shows models to users or hides them: one with an id, or all of a service.
  putOpen({ p, id, on }) { const w = this.get('works'); if (Object.hasOwn(w, String(p))) this.put('works', { ...w, [p]: { ...w[p], list: w[p].list.map(m => id === undefined || m.id === id ? { ...m, on: on === true } : m) } }); }
  broke(p, id) { const w = this.get('works'); if (Object.hasOwn(w, p) && w[p].list.some(m => m.id === id && !m.down)) this.put('works', { ...w, [p]: { ...w[p], list: w[p].list.map(m => m.id === id ? { ...m, down: Date.now() } : m) } }); }
  // How long a model really took for a step on the phone. Automatic asks the quick ones first.
  pace(p, id, ms) { const w = this.get('works'), m = Object.hasOwn(w, p) && w[p].list.find(m => m.id === id); if (!m || !(ms > 0 && ms < 1e6)) return; const now = Math.round(m.ms ? (m.ms + ms) / 2 : ms); if (m.ms && Math.abs(now - m.ms) < m.ms * .2) return; this.put('works', { ...w, [p]: { ...w[p], list: w[p].list.map(x => x === m ? { ...x, ms: now } : x) } }); }
  // What every page may know. Users see the names of the models that they may choose, and no keys.
  setup(admin) {
    const keys = this.get('keys'), main = this.get('main'), coder = this.get('coder'), paid = this.get('paid'), paint = this.get('paint');
    const spare = this.spare(), models = this.open(), w = this.get('works'), has = Object.keys(keys).filter(p => keys[p].length && (admin || models.some(m => m.p === p) || spare.includes(p) || p === 'openrouter' || p === main.p || p === coder?.p || (p === 'pollinations' ? paint : paid)));
    const apis = this.get('apis').filter(a => has.includes(a.id)).map(a => admin ? { id: a.id, name: a.name } : { id: a.id });
    return { admin, has, apis, models, spare, main, coder, paid, search: this.get('search') && has.includes('openrouter'), google: !!this.get('google').id, github: this.get('github')?.slug || '', ...(admin ? { fresh: !this.has('instructions'), works: Object.fromEntries(Object.keys(w).filter(p => w[p].full && w[p].list.length).map(p => [p, w[p].list.filter(m => !m.down).map(m => m.id)])) } : {}) };
  }
  // The last time a service refused the owner's key or had no more to give: { "openrouter chat": { status, day, why, t } }.
  limit(k, x) { const { [k]: old, ...rest } = this.get('limits'); if (x || old) this.put('limits', x ? { ...rest, [k]: x } : rest); }
  // What the server needs to write a reply.
  forRun(admin) { return { admin, open: this.open().map(({ p, id }) => ({ p, id })), spare: this.spare(), limits: Object.keys(this.get('limits')), instructions: this.get('instructions'), codeText: this.get('codeText'), keys: this.get('keys'), apis: this.get('apis'), main: this.get('main'), coder: this.get('coder'), paid: this.get('paid'), search: this.get('search'), paint: this.get('paint'), skills: this.skills().filter(s => s.on).map(({ id, name, when, text, files }) => ({ id, name, when, text, files })) }; }
  async vapid() { let k = this.get('vapid'); if (!k) { k = await newKeys(); const was = this.get('vapid'); if (was) return was; this.put('vapid', k); } return k; }
  // The same for the admin page, where keys show only their last letters.
  show() {
    const g = this.get('google');
    return { apis: this.get('apis'), works: this.get('works'), bases: SERVICES, spare: this.spare(), limits: this.get('limits'), instructions: this.get('instructions'), codeText: this.get('codeText'), coder: this.get('coder'), keys: Object.fromEntries(Object.entries(this.get('keys')).map(([p, l]) => [p, l.map(k => k.slice(-4))])), main: this.get('main'), paid: this.get('paid'), search: this.get('search'), paint: this.get('paint'), daily: this.get('daily'), skills: this.skills().map(({ files, ...s }) => ({ ...s, files: files?.length || 0 })), github: this.get('github')?.slug || '', google: { id: g.id, secret: !!g.secret } };
  }
  set(x) {
    if (str(x.instructions, 40000) && !(x.first && this.has('instructions'))) this.put('instructions', x.instructions);
    if (str(x.codeText, 20000)) this.put('codeText', x.codeText);
    for (const k of ['paid', 'search', 'paint']) if (typeof x[k] === 'boolean') this.put(k, x[k]);
    if (Object.hasOwn(SPARE, x.spare?.p || '')) this.put('spare', [...this.get('spare').filter(p => p !== x.spare.p), ...(x.spare.on === true ? [x.spare.p] : [])]);
    if (Number.isInteger(x.daily) && x.daily > 0 && x.daily <= 10000) this.put('daily', x.daily);
    // coder: another model for the coding agent, or null for the same one.
    if (x.coder === null) this.put('coder', null);
    for (const k of ['main', 'coder']) if (x[k] && str(x[k].p, 20) && str(x[k].id, 200) && str(x[k].name, 200)) { const { p, id, name, sees, makes, tools, quick } = x[k]; this.put(k, { p, id, name, ...(sees ? { sees, makes, tools, quick } : {}) }); }
    if (x.google && str(x.google.id, 300)) this.put('google', { id: x.google.id.trim(), secret: str(x.google.secret, 300) && x.google.secret ? x.google.secret.trim() : x.google.id ? this.get('google').secret : '' });
    if (x.open && typeof x.open === 'object') this.putOpen(x.open);
    if (x.works && typeof x.works === 'object') { const r = this.putWorks(x.works); if (r.error) return r; }
    if (x.github === null) this.put('github', null);
    if (x.skill && str(x.skill.id, 40) && /^[\w-]+$/.test(x.skill.id)) {
      const { id, name, when, text, on, gone, from } = x.skill, files = okFiles(x.skill.files) && x.skill.files || this.get('skills').find(s => s.id === id)?.files, own = this.get('skills').filter(s => s.id !== id), off = this.get('off').filter(i => i !== id);
      if (gone) { this.put('skills', own); this.put('off', off); }
      else {
        if (str(name, 80) && name.trim() && str(when, 400) && str(text, 60000)) { const l = [...own, { id, name: name.trim(), when: when.trim(), text, ...(files?.length ? { files } : {}), ...(str(from, 300) ? { from } : {}) }]; if (l.length > 60 || JSON.stringify(l).length > 1.2e6) return { error: 'skills' }; this.put('skills', l); }
        if (typeof on === 'boolean') this.put('off', on ? off : [...off, id]);
      }
    }
    return {};
  }
  addKey(p, key) { const keys = this.get('keys'), l = keys[p] || []; if (l.includes(key) || l.length > 9) return { error: 'request' }; this.put('keys', { ...keys, [p]: [...l, key] }); return {}; }
  dropKey(p, i) { const keys = this.get('keys'), l = (keys[p] || []).filter((k, n) => n !== i); const rest = { ...keys, [p]: l }; if (!l.length) delete rest[p]; this.put('keys', rest);
    if (!l.length) { const { [p]: gone, ...w } = this.get('works'); this.put('works', w); }
    if (!l.length && OWN.test(p)) { // without a key, a service that the owner added is gone
      this.put('apis', this.get('apis').filter(a => a.id !== p)); this.limit(p + ' chat');
      if (this.get('main').p === p) this.put('main', START.main);
      if (this.get('coder')?.p === p) this.put('coder', null);
    }
    return {};
  }
  // A service with a base URL: a new one with its first key, or a change to one that is there.
  putApi({ id, name, url, models, key }) {
    const all = this.get('apis'), old = all.some(a => a.id === id), a = { id, name, url, ...(models.length ? { models } : {}) };
    if (!old && all.length >= 30) return { error: 'apis' };
    this.put('apis', old ? all.map(x => x.id === id ? a : x) : [...all, a]); return old ? {} : this.addKey(id, key);
  }
}

// May this call use the owner's key? Users could change what their page sends, so the server decides it for every call.
// picks: from src/picks.js, the paid models that Automatic knows.
export function may(cfg, picks, p, what, body) {
  if (cfg.admin || what === 'models') return true;
  if (what !== 'chat') return !!cfg.paint && p === 'pollinations';
  const id = body?.model; if (typeof id !== 'string' || body.models) return false;
  if (body.plugins) return p === 'openrouter' && !!cfg.search && CHEAP.test(id) && body.max_tokens <= 64;
  if ([cfg.main, cfg.coder].some(m => m?.p === p && m.id === id) || (p === 'openrouter' && FREE.test(id))) return true;
  if (cfg.open?.some(m => m.p === p && m.id === id)) return true; // the owner lets users choose it
  if (cfg.spare?.includes(p) && isSpare(p, id)) return true;
  const paid = Object.values(picks?.paid || {}).flat();
  return !!cfg.paid && (p === 'openrouter' ? paid.some(m => m.id === id) : paid.some(m => plain(m.id) === plain(id)));
}
