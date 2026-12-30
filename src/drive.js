// Each user's own files and folders, which the AI can fill, sort and pack. They sit in a Durable Object of their own.
// Names and contents are encrypted with a key that only the user's login can open, so nothing here can be read without it.
import { isUtf8 } from 'node:buffer';
import { createHash, randomBytes } from 'node:crypto';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { seal, unseal } from './seal.js';
import { rewrite, kindOf, relative } from './links.js';
import { pack, whole, TYPES } from './pack.js';
import { plan, step, about } from './crawl.js';

const PART = 1.5e6, MAX = 250e6, MAX_FILES = 6000, CRAWLS = 30, DAY = 86400e3, SEE = 12 * 3600e3;
const TEXT = /\.(html?|xhtml|css|m?js|jsx?|tsx?|json|webmanifest|xml|svg|txt|md|csv|py|php|java|c|cpp|h|sh|sql|ya?ml|toml|ini|map|vue|svelte|env)$/i, PACKED = /\.(png|jpe?g|webp|avif|gif|woff2?|mp4|webm|mov|mp3|ogg|zip|gz|docx|xlsx|pptx)$/i;
const MIME = { html: 'text/html', htm: 'text/html', xhtml: 'application/xhtml+xml', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', webmanifest: 'application/manifest+json', xml: 'application/xml', svg: 'image/svg+xml', txt: 'text/plain', md: 'text/plain', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', pdf: 'application/pdf', wasm: 'application/wasm' };
const typeOf = path => MIME[path.split('.').pop().toLowerCase()] || 'application/octet-stream';
const lockOf = token => createHash('sha256').update('preview ' + token).digest(), sha = s => createHash('sha256').update(s).digest('hex');

// One name that works on every computer. Nothing can climb out of a folder with it.
// A name may start with one dot, as in ".gitignore".
export const tidy = s => { const dot = /^\.\w/.test(s) ? '.' : '', t = dot + String(s).normalize('NFC').replace(/[\\/:*?"<>|%#\u0000-\u001f\u007f]+/g, '-').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80); return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(t) ? '_' + t : t; };
export const clean = p => String(p ?? '').split('/').map(tidy).filter(Boolean).slice(0, 12).join('/');
const inside = (path, folder) => !folder || path === folder || path.startsWith(folder + '/');
const top = path => path.split('/')[0];

export class Drive {
  constructor(storage, self) {
    this.storage = storage; this.sql = storage.sql; this.self = self; this.key = null; this.wakers = new Set; this.stamp = 0;
    this.sql.exec('CREATE TABLE IF NOT EXISTS nodes(id INTEGER PRIMARY KEY, meta BLOB NOT NULL); CREATE TABLE IF NOT EXISTS parts(id INTEGER PRIMARY KEY, data BLOB NOT NULL); CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, data BLOB NOT NULL); CREATE TABLE IF NOT EXISTS seen(id TEXT PRIMARY KEY, until INTEGER NOT NULL, data BLOB NOT NULL);');
  }
  // Is this object somebody's files? Asked before an alarm is given to the code for replies, which clears its object.
  static in(sql) { return sql.exec("SELECT 1 FROM sqlite_master WHERE name='nodes'").toArray().length > 0; }

  open(key) {
    key = Buffer.from(key); if (this.key) return this.key.equals(key);
    const files = new Map; let next = 1, used = 0;
    for (const { id, meta } of this.sql.exec('SELECT id, meta FROM nodes ORDER BY id')) { const f = { id, ...JSON.parse(unseal(key, 'meta ' + id, meta).toString()) }; files.set(f.path, f); used += f.z; next = id + 1; }
    const j = this.sql.exec('SELECT data FROM state WHERE id=1').toArray()[0];
    this.files = files; this.next = next; this.used = used; this.job = j ? JSON.parse(inflateRawSync(unseal(key, 'job', j.data)).toString()) : null; this.key = key;
    if (this.job?.state === 'run') { // this object was restarted in the middle of a run: what that run saved is fetched again
      for (const f of [...files.values()]) if (this.job.step === 'get' && f.id >= this.job.next && inside(f.path, this.job.folder)) this.drop(f);
      this.storage.setAlarm(Date.now());
    }
    return true;
  }
  news() { this.stamp++; for (const go of this.wakers) go(); this.wakers.clear(); }

  /* ---- Files ---- */
  keepMeta(f) { const { id, ...m } = f; this.sql.exec('INSERT INTO nodes VALUES(?,?) ON CONFLICT(id) DO UPDATE SET meta=excluded.meta', id, seal(this.key, 'meta ' + id, JSON.stringify(m))); }
  put(path, bytes) {
    const old = this.files.get(path), crc = crc32(bytes) >>> 0; let data = bytes, deflated = false;
    if (bytes.length > 200 && !PACKED.test(path)) { const d = deflateRawSync(bytes, { level: 6 }); if (d.length < bytes.length * 0.95) { data = d; deflated = true; } }
    if (!old && this.files.size >= MAX_FILES) return { error: `Your files are full: ${MAX_FILES} files is the most. Delete a folder first.` };
    if (this.used - (old?.z || 0) + data.length > MAX) return { error: `Your files are full: ${MAX / 1e6} MB is the most. Delete a folder first.` };
    const f = { id: old?.id ?? this.next++, path, size: bytes.length, z: data.length, crc, deflated, n: Math.ceil(data.length / PART), t: Date.now() };
    try {
      this.storage.transactionSync(() => {
        for (let i = 0; i < f.n; i++) this.sql.exec('INSERT OR REPLACE INTO parts VALUES(?,?)', f.id * 100 + i, seal(this.key, `part ${f.id} ${i}`, data.subarray(i * PART, (i + 1) * PART)));
        if (old && old.n > f.n) this.sql.exec('DELETE FROM parts WHERE id>=? AND id<?', f.id * 100 + f.n, f.id * 100 + 100);
        this.keepMeta(f);
      });
    } catch (e) { console.error(e); return { error: 'There is no room left on this Olad for more files.' }; }
    this.used += f.z - (old?.z || 0); this.files.set(path, f); return { f };
  }
  *read(f) { for (let i = 0; i < f.n; i++) yield unseal(this.key, `part ${f.id} ${i}`, this.sql.exec('SELECT data FROM parts WHERE id=?', f.id * 100 + i).one().data); }
  bytes(f) { const b = Buffer.concat([...this.read(f)]); return f.deflated ? inflateRawSync(b) : b; }
  text(path) { const f = this.files.get(path); return f ? this.bytes(f).toString('latin1') : null; }
  drop(f) { this.sql.exec('DELETE FROM parts WHERE id>=? AND id<?', f.id * 100, f.id * 100 + 100); this.sql.exec('DELETE FROM nodes WHERE id=?', f.id); this.files.delete(f.path); this.files.low = null; this.used -= f.z; }
  // A name nobody has yet. Some computers see "A" and "a" as the same.
  free(path, among = this.files) {
    const names = among.low?.size === among.size ? among.low.set : (among.low = { size: among.size, set: new Set([...among.keys()].map(p => p.toLowerCase())) }).set, dot = path.lastIndexOf('.'), at = dot > path.lastIndexOf('/') ? dot : path.length;
    let p = path; for (let i = 2; names.has(p.toLowerCase()); i++) p = `${path.slice(0, at)}-${i}${path.slice(at)}`;
    names.add(p.toLowerCase()); among.low.size++; return p; // the caller puts it there next
  }
  under(folder) { return [...this.files.values()].filter(f => inside(f.path, folder)).sort((a, b) => a.path < b.path ? -1 : 1); }
  busy(path) { return this.job?.state === 'run' && inside(path, this.job.folder); }
  tops() { const m = new Map; for (const f of this.files.values()) { const k = top(f.path), x = m.get(k) || { folder: k, files: 0, bytes: 0, t: 0, site: false }; x.files++; x.bytes += f.size; x.t = Math.max(x.t, f.t); x.site ||= /\.html?$/i.test(f.path); m.set(k, x); } return [...m.values()].sort((a, b) => b.t - a.t); }
  // "*.png", "site/**/*.css" or a folder. Gives the files and the folder that they are counted from.
  match(pattern) {
    const raw = String(pattern || '').replace(/^\.?\/+|\/+$/g, '').slice(0, 300);
    if (!/[*?]/.test(raw)) { const p = clean(raw); return p ? this.under(p) : []; }
    const p = raw.replace(/\*{3,}/g, '**'); if ((p.match(/\*+/g) || []).length > 4) return [];
    const r = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/|\*\*|\*|\?/g, x => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[x]) + '$', 'i');
    return this.under('').filter(f => r.test(p.includes('/') ? f.path : f.path.split('/').pop()));
  }

  /* ---- What the AI and the page can ask for. Each answer is plain data, with "error" when it did not work. ---- */
  async ask(op, key, x = {}) {
    if (!this.open(key)) return { error: 'These files could not be opened. Log in again.' };
    if (!Object.hasOwn(OPS, op)) return { error: 'There is no such action.' };
    try { return await OPS[op].call(this, x || {}); } catch (e) { console.error(e); return { error: 'Something went wrong with your files. Try again.' }; }
  }
  // Moves files and changes the addresses in every page, style and script that points at them.
  shift(moves) {
    const back = new Map([...moves].map(([a, b]) => [b, a])), tops = new Set([...moves].flat().map(top)); let fixed = 0;
    this.files.low = null;
    for (const [a, b] of moves) { const f = this.files.get(a); this.files.delete(a); f.path = b; this.files.set(b, f); this.keepMeta(f); }
    for (const f of [...this.files.values()]) {
      const kind = kindOf(f.path); if (!kind || !tops.has(top(f.path))) continue;
      const was = back.get(f.path) || f.path, old = this.text(f.path);
      const now = rewrite[kind](old, (s, how) => {
        if (how === 'base' || /^([a-z][a-z0-9+.-]*:|\/)/i.test(s)) return;
        const [, p, tail] = /^([^?#]*)(.*)$/s.exec(s); let u; try { u = decodeURIComponent(new URL(p, 'https://x/' + was.split('/').map(encodeURIComponent).join('/')).pathname.slice(1)); } catch { return; }
        const to = moves.get(u) || (this.files.has(u) && !back.has(u) ? u : ''); if (!to || (to === u && was === f.path)) return;
        return (kind === 'js' ? './' : '') + relative(f.path, to) + tail;
      });
      if (now !== old && !this.put(f.path, Buffer.from(now, 'latin1')).error) fixed++;
    }
    return fixed;
  }

  /* ---- Downloading a website ---- */
  keepJob() { const j = this.job; j.next = this.next; this.sql.exec('INSERT OR REPLACE INTO state VALUES(1,?)', seal(this.key, 'job', deflateRawSync(Buffer.from(JSON.stringify(j))))); }
  async alarm() {
    const job = this.job; if (!this.key || job?.state !== 'run' || this.stepping) return; // without the key it goes on when the user is back
    this.stepping = true; let wait = 0;
    try { wait = await step(job, this, this.self); job.trouble = 0; }
    catch (e) { console.error(e); wait = 2000; if ((job.trouble = (job.trouble || 0) + 1) > 2) { job.state = 'done'; job.note ||= 'The download stopped early because of a problem.'; } }
    finally { this.stepping = false; }
    this.keepJob(); this.news(); if (job.state === 'run') await this.storage.setAlarm(Date.now() + wait);
  }

  /* ---- Sending ---- */
  // A preview has an address with a secret in it, because its pages run in a sandbox that sends no cookies.
  async see(token, path, range) {
    const row = this.sql.exec('SELECT data FROM seen WHERE id=? AND until>?', sha(token), Date.now()).toArray()[0]; if (!row) return null;
    const { key, folder, watch } = JSON.parse(unseal(lockOf(token), 'preview', row.data).toString()); if (!this.open(Buffer.from(key, 'base64'))) return null;
    let p; try { p = clean(decodeURIComponent(path)); } catch { return null; }
    const at = [folder, p].filter(Boolean).join('/'), f = this.files.get(at) || this.files.get(at + '/index.html') || this.files.get(at + '.html'); if (!f) return null;
    if (/\/index\.html$/.test(f.path) && f.path !== at && path && !path.endsWith('/')) return { go: path.split('/').pop() + '/' };
    let bytes = this.bytes(f); const type = typeOf(f.path);
    if (type === 'text/html') bytes = Buffer.from(setUp(bytes.toString('latin1'), watch), 'latin1');
    const headers = { 'Content-Type': type + (/^text|javascript|json|xml/.test(type) && isUtf8(bytes) ? '; charset=utf-8' : ''), 'Accept-Ranges': 'bytes' }, m = /^bytes=(\d*)-(\d*)$/.exec(range || '');
    if (m && (m[1] || m[2])) { const n = bytes.length, a = m[1] ? +m[1] : Math.max(0, n - m[2]), b = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; if (a > b) return { status: 416, headers: { 'Content-Range': `bytes */${n}` }, bytes: null }; return { status: 206, headers: { ...headers, 'Content-Range': `bytes ${a}-${b}/${n}` }, bytes: bytes.subarray(a, b + 1) }; }
    return { status: 200, headers, bytes };
  }
  // The file for a download: one file as it is, or a whole folder as an archive.
  send(key, path, fmt) {
    if (!this.open(key)) return null;
    const p = clean(path), name = p.split('/').pop() || 'My files', disp = n => ({ 'Content-Disposition': `attachment; filename="${n.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(n).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16))}` });
    if (fmt === 'file') { const f = this.files.get(p); return f && new Response(this.bytes(f), { headers: { 'Content-Type': 'application/octet-stream', ...disp(name) } }); }
    if (!Object.hasOwn(TYPES, fmt)) return null; const list = this.under(p); if (!list.length) return null;
    const cut = p.includes('/') ? p.lastIndexOf('/') + 1 : 0; // the archive holds the folder itself, not the ones around it
    return new Response(pack(fmt, list.map(f => ({ ...f, path: f.path.slice(cut) })), f => this.read(f)), { headers: { 'Content-Type': TYPES[fmt][1], ...disp(`${name}.${TYPES[fmt][0]}`) } });
  }
}
// The sandbox has no storage, so pages that expect it get one that lasts until the preview closes. "watch" reports errors to Olad.
const PROBE = `const l=[],s=t=>{t=String(t).slice(0,200);if(l.length<12&&!l.includes(t)){l.push(t);document.documentElement.setAttribute('data-olad-errors',JSON.stringify(l))}};addEventListener('error',e=>{const t=e.target;if(t&&t!==window&&t.tagName)s('Did not load: '+(t.currentSrc||t.src||t.href||t.tagName).replace(/^.*\\/see\\/[0-9a-f]+\\/[0-9a-f]+\\//,''));else if(e.message)s(e.message+(e.lineno?' (line '+e.lineno+')':''))},true);addEventListener('unhandledrejection',e=>s(e.reason&&e.reason.message||e.reason));addEventListener('load',async()=>{const d=document.documentElement,h=innerHeight;for(let y=0;y<Math.min(d.scrollHeight,12000);y+=h*.7){scrollTo(0,y);await new Promise(o=>setTimeout(o,110))}scrollTo(0,0);if(d.scrollWidth>innerWidth+2)s('The page is '+d.scrollWidth+' pixels wide on a screen of '+innerWidth+', so it scrolls sideways');const w=[...document.querySelectorAll('h1,h2,h3,p,li,a,button,label')].filter(e=>{if(!e.checkVisibility||!e.checkVisibility()||!e.textContent.trim()||e.closest('[aria-hidden=true]'))return;const r=document.createRange();r.selectNodeContents(e);const b=r.getBoundingClientRect();return b.width>40&&b.right>0&&b.left<innerWidth&&(b.left>-2&&b.left<4||b.right>innerWidth+2&&b.right<innerWidth+80)});const n=e=>'"'+e.textContent.trim().slice(0,40)+'"';if(w.length)s('Text touches the edge of the screen: '+w.slice(0,3).map(n).join(', '));const c=t=>{const m=/^rgba?\\(([\\d., ]+)\\)$/.exec(t);return m&&m[1].split(',').map(Number)},u=q=>{const[r,g,b]=q.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return.2126*r+.7152*g+.0722*b},k=[...document.querySelectorAll('a,button')].filter(e=>{if(!e.checkVisibility||!e.checkVisibility()||!e.textContent.trim()||e.children.length||e.disabled)return;const y=getComputedStyle(e),f=c(y.color),g=c(y.backgroundColor);if(!f||!g||g[3]<1||f[3]<1||y.backgroundImage!=='none')return;const p=u(f),q=u(g);return(Math.max(p,q)+.05)/(Math.min(p,q)+.05)<2.5});if(k.length)s('The text on these buttons can hardly be read, its colour is too close to the button: '+k.slice(0,3).map(n).join(', '));const h1=document.querySelector('h1');if(h1&&h1.checkVisibility&&h1.checkVisibility()){const r=document.createRange();r.selectNodeContents(h1);const b=r.getBoundingClientRect(),o=[...document.querySelectorAll('header,nav')].find(e=>!e.contains(h1)&&/fixed|sticky/.test(getComputedStyle(e).position)&&(a=>a.top<b.bottom-4&&a.bottom>b.top+4&&a.left<b.right&&a.right>b.left)(e.getBoundingClientRect()));if(o)s('The bar at the top covers the headline '+n(h1))}const W=d.clientWidth,seen=e=>!e.checkVisibility||e.checkVisibility(),slides=e=>{for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement)if(/auto|scroll/.test(getComputedStyle(a).overflowX))return true};const cut=[...document.querySelectorAll('img,video,canvas')].filter(e=>{const b=e.getBoundingClientRect();return b.width>80&&b.height>80&&b.left>0&&b.left<W-40&&b.right>W+24&&seen(e)&&!e.closest('[aria-hidden=true]')&&!slides(e)});if(cut.length)s('A picture is cut off at the right edge of the screen: '+cut.slice(0,3).map(e=>(e.currentSrc||e.src||e.tagName).split('/').pop().slice(0,50)).join(', ')+'. Repair this, unless it is a row that slides');if(W>1000)for(const e of document.querySelectorAll('section')){const b=e.getBoundingClientRect();if(b.width<W*.9||b.height<350||!seen(e)||getComputedStyle(e).backgroundImage!=='none')continue;let x=W,y=0;for(const c of e.querySelectorAll('h1,h2,h3,h4,p,li,a,button,img,svg,video,canvas,iframe,table,form,input')){if(!seen(c))continue;const r=document.createRange();if(c.childNodes.length)r.selectNodeContents(c);const q=c.childNodes.length&&!/^(svg|form|table)$/i.test(c.tagName)?r.getBoundingClientRect():c.getBoundingClientRect();if(q.width>2){x=Math.min(x,q.left);y=Math.max(y,q.right)}}if(y&&x<W*.25&&y<W*.56){const h=e.querySelector('h1,h2,h3');s('On this wide screen the right half is empty in the section '+(h?n(h):e.id||e.className))}}});`;
const SETUP = watch => `<script>(()=>{const m=()=>{const m=new Map;return{getItem:k=>m.get(String(k))??null,setItem:(k,v)=>void m.set(String(k),String(v)),removeItem:k=>void m.delete(String(k)),clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}};for(const k of['localStorage','sessionStorage'])try{Object.defineProperty(window,k,{value:m(),configurable:true})}catch{}${watch === 'probe' ? PROBE : watch ? `const s=t=>parent.postMessage({oladError:String(t)},'*');addEventListener('error',e=>{if(e.message)s(e.message+(e.lineno?' (line '+e.lineno+')':''))});addEventListener('unhandledrejection',e=>s(e.reason&&e.reason.message||e.reason));` : ''}document.currentScript.remove()})()</script>`;
function setUp(h, watch) { for (const r of [/<head(\s[^>]{0,2000})?>/i, /<html(\s[^>]{0,2000})?>/i, /<!doctype[^>]{0,500}>/i]) if (r.test(h)) return h.replace(r, m => m + SETUP(watch)); return SETUP(watch) + h; }

const card = (d, folder) => { const l = d.under(folder), html = l.filter(f => /\.html?$/i.test(f.path)), first = html.find(f => f.path === folder + '/index.html') || html.toSorted((a, b) => a.path.split('/').length - b.path.split('/').length)[0]; return { folder, files: l.length, bytes: l.reduce((n, f) => n + f.size, 0), site: !!first, home: first ? first.path.slice(folder.length + 1) : '' }; };
const OPS = {
  tops() { return { folders: this.tops(), used: this.used, max: MAX, job: about(this.job) }; },
  list({ folder, max = 300 }) {
    const p = clean(folder), l = this.under(p); if (p && !l.length) return { error: `There is no folder "${p}".`, folders: this.tops().map(x => x.folder) };
    return { folder: p, files: l.length, bytes: l.reduce((n, f) => n + f.size, 0), list: l.slice(0, Math.min(+max || 300, MAX_FILES)).map(f => ({ path: f.path, size: f.size })), free: MAX - this.used };
  },
  info({ folder }) { const p = clean(folder), c = card(this, p); return !p || !c.files ? { error: `There is no folder "${p}".` } : { ...c, busy: this.busy(p) }; },
  read({ path, from = 0, max = 12000 }) {
    const f = this.files.get(clean(path)); if (!f) return { error: `There is no file "${clean(path)}".` };
    if (!TEXT.test(f.path) && f.path.includes('.')) return { path: f.path, size: f.size, kind: typeOf(f.path), error: 'This is not a text file, so it cannot be read here.' };
    const t = this.bytes(f).toString('utf8'), a = Math.max(0, Math.round(+from) || 0); return { path: f.path, size: f.size, length: t.length, from: a, text: t.slice(a, a + Math.min(Math.max(1, +max || 12000), 400000)) };
  },
  write({ path, content, fresh }) {
    let p = clean(path); if (!p || typeof content !== 'string') return { error: 'Give a path and the content.' };
    if (!p.includes('/')) p = 'files/' + p; if (this.busy(p)) return { error: 'This folder is still being downloaded.' };
    if (this.files.has(p) ? fresh : [...this.files.keys()].some(k => k.startsWith(p + '/') || p.startsWith(k + '/'))) return { error: `"${p}" already exists. Use another name.` };
    // "/style.css" would only work on a server of its own. As a path from this file, it works in a folder too.
    const kind = kindOf(p), root = top(p), bytes = Buffer.from(content), done = !kind ? bytes : Buffer.from(rewrite[kind](bytes.toString('latin1'), s => { const m = /^\/(?!\/)([^?#]*)(.*)$/s.exec(s); if (!m) return; const to = clean(m[1]) || 'index.html'; return (kind === 'js' ? './' : '') + relative(p, `${root}/${to}`) + m[2]; }), 'latin1');
    const r = this.put(p, done); return r.error ? r : { path: p, size: r.f.size };
  },
  // Changes parts of a text file. Each "find" has to be in the file exactly once, so that nothing else changes by accident.
  edit({ path, edits }) {
    const p = clean(path), f = this.files.get(p); if (!f) return { error: `There is no file "${p}".` };
    if (!TEXT.test(f.path) && f.path.split('/').pop().includes('.', 1)) return { error: 'This is not a text file.' };
    let t = this.bytes(f).toString('utf8'), n = 0;
    for (const [i, e] of (Array.isArray(edits) ? edits.slice(0, 50) : []).entries()) {
      if (typeof e?.find !== 'string' || !e.find || typeof e.replace !== 'string') return { error: 'Each edit needs "find" and "replace".' };
      let find = e.find, parts = t.split(find);
      if (parts.length < 2) { // the same lines, but with other spaces at their ends or starts
        const loose = find.trim().split(/\s*\n\s*/).map(l => l.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*\\n\\s*'), hit = loose && find.length < 20000 ? t.match(new RegExp(loose)) : null;
        if (hit) { find = hit[0]; parts = t.split(find); }
      }
      if (parts.length < 2) return { error: `Nothing was changed: the text of edit ${i + 1} is not in ${p}. Read the file and copy the text exactly.` };
      if (parts.length > 2 && !e.all) return { error: `Nothing was changed: the text of edit ${i + 1} is ${parts.length - 1} times in ${p}. Add more of the lines around it, or set "all" to true.` };
      t = parts.join(e.replace); n += parts.length - 1;
    }
    if (!n) return { error: 'Give a list of edits.' }; const r = OPS.write.call(this, { path: p, content: t }); return r.error ? r : { ...r, changed: n };
  },
  search({ folder, text }) {
    const q = String(text || '').toLowerCase(), list = []; let n = 0, room = 30e6; if (!q) return { error: 'Say what to search for.' };
    for (const f of this.under(clean(folder))) {
      if (!TEXT.test(f.path) || (room -= f.size) < 0) continue;
      for (const [i, l] of this.bytes(f).toString('utf8').split('\n').entries()) if (l.toLowerCase().includes(q)) { n++; if (list.length < 60) { const at = Math.max(0, l.toLowerCase().indexOf(q) - 80); list.push(`${f.path}:${i + 1}: ${l.slice(at, at + 220).trim()}`); } }
    }
    return { n, list };
  },
  // Files that the pages, styles and scripts of a folder ask for, but that are not there.
  missing({ folder }) {
    const root = clean(folder), out = new Set;
    for (const f of this.under(root)) {
      const kind = kindOf(f.path); if (!kind || f.size > 2e6 || out.size > 30) continue;
      rewrite[kind](this.text(f.path), s => {
        if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(s) || /[{}$<>]/.test(s)) return; let p; try { p = decodeURIComponent(new URL(s.replace(/^\//, 'https://x/' + encodeURIComponent(top(f.path)) + '/'), 'https://x/' + f.path.split('/').map(encodeURIComponent).join('/')).pathname.slice(1)).replace(/\/$/, ''); } catch { return; }
        if (kind === 'js' && !/^\.{0,2}\//.test(s)) return;
        if (!this.files.has(p) && !this.files.has(p + '/index.html') && !this.files.has(p + '.html') && p !== root) out.add(`${p} (asked for by ${f.path})`);
      });
    }
    return { missing: [...out].slice(0, 30) };
  },
  // All files of a folder at once, to save them somewhere else. Files with passwords (.env) stay here.
  dump({ folder, all }) {
    const p = clean(folder), l = this.under(p).filter(f => all || !/(^|\/)\.env(\.|$)/.test(f.path)); if (!p || !l.length) return { error: `There is no folder "${p}".` }; if (this.busy(p)) return { error: 'This folder is still being downloaded.' };
    if (l.length > 1500 || l.reduce((n, f) => n + f.size, 0) > 18e6) return { error: 'This folder is too big to send at once: 1500 files and 18 MB is the most.' };
    return { list: l.map(f => ({ path: this.files.has(p) ? f.path.split('/').pop() : f.path.slice(p.length + 1), b64: this.bytes(f).toString('base64') })) };
  },
  // What a program in the coding workspace made, changed and deleted. Unlike put, this replaces files.
  save({ folder, files = [], gone = [] }) {
    const root = clean(folder); if (!root || !Array.isArray(files) || !Array.isArray(gone)) return { error: 'Say which folder.' }; if (this.busy(root)) return { error: 'This folder is still being downloaded.' }; const saved = [];
    for (const n of gone.slice(0, 1500)) { const f = this.files.get(`${root}/${clean(n)}`); if (f) this.drop(f); }
    for (const x of files.slice(0, 400)) { const n = clean(x?.path), p = `${root}/${n}`; if (!n || [...this.files.keys()].some(k => k.startsWith(p + '/') || p.startsWith(k + '/'))) return { error: `"${n}" cannot be saved: a file and a folder have the same name.`, saved }; const r = this.put(p, Buffer.from(String(x.b64 || ''), 'base64')); if (r.error) return { ...r, saved }; saved.push({ path: p, size: r.f.size }); }
    return { saved };
  },
  // Puts what is in a .zip into a new folder. strip: leaves out the one folder that is around everything.
  unpack({ bytes, folder, strip }) {
    const b = Buffer.from(bytes), end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (end < 0) return { error: 'This is not a zip file.' };
    const name = tidy(folder) || 'files', has = n => [...this.files.keys()].some(k => top(k).toLowerCase() === n.toLowerCase()); let to = name; for (let i = 2; has(to); i++) to = `${name}-${i}`;
    let at = b.readUInt32LE(end + 16), files = 0, skipped = 0, room = 60e6, note = '';
    for (let i = b.readUInt16LE(end + 10); i > 0 && at + 46 <= b.length && b.readUInt32LE(at) === 0x02014b50; i--) {
      const how = b.readUInt16LE(at + 10), z = b.readUInt32LE(at + 20), full = b.readUInt32LE(at + 24), n = b.readUInt16LE(at + 28), head = b.readUInt32LE(at + 42), path = b.toString('utf8', at + 46, at + 46 + n); at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
      if (path.endsWith('/')) continue; const p = clean(strip ? path.split('/').slice(1).join('/') : path), from = head + 30 + b.readUInt16LE(head + 26) + b.readUInt16LE(head + 28);
      if (!p || full > 12e6 || (how && how !== 8) || (room -= full) < 0) { skipped++; continue; }
      let data; try { data = b.subarray(from, from + z); if (how) data = inflateRawSync(data, { maxOutputLength: 12e6 }); } catch { skipped++; continue; }
      const r = this.put(`${to}/${p}`, Buffer.from(data)); if (r.error) { if (!files) return r; note = r.error; skipped += i; break; } files++;
    }
    return files ? { folder: to, files, skipped, note } : { error: 'There are no files in it that can be used.' };
  },
  put({ path, bytes }) { const p = clean(path), r = this.put(this.free(p.includes('/') ? p : 'files/' + p), Buffer.from(bytes)); return r.error ? r : { path: r.f.path, size: r.f.size }; },
  move({ moves }) {
    if (!Array.isArray(moves) || !moves.length) return { error: 'Give a list of moves, each with "from" and "to".' };
    const all = new Map, taken = new Map(this.files), missed = [];
    for (const m of moves.slice(0, 200)) {
      const from = String(m?.from || ''), many = /[*?]/.test(from), src = clean(from), list = this.match(from).filter(f => !all.has(f.path)), to = clean(m?.to);
      if (!list.length || !to) { missed.push(from); continue; }
      const one = !many && this.files.has(src), into = many || /\/$/.test(m.to) || (one && [...taken.keys()].some(k => k.startsWith(to + '/')));
      for (const f of list) {
        if (this.busy(f.path)) return { error: 'This folder is still being downloaded.' };
        // One file gets the new name. A folder keeps what is in it. Files found by a pattern go straight into the new folder.
        let p = one ? into ? `${to}/${f.path.split('/').pop()}` : to : many ? `${to}/${f.path.split('/').pop()}` : `${into ? `${to}/${src.split('/').pop()}` : to}/${f.path.slice(src.length + 1)}`;
        if (!p.includes('/')) p = 'files/' + p; if (p === f.path) continue;
        taken.delete(f.path); taken.low = null; p = this.free(p, taken); taken.set(p, f); taken.low = null; all.set(f.path, p);
      }
    }
    const fixed = all.size ? this.shift(all) : 0; return { moved: all.size, fixed, missed, list: [...all].slice(0, 60).map(([from, to]) => ({ from, to })) };
  },
  delete({ paths }) {
    const l = [...new Set((Array.isArray(paths) ? paths : [paths]).slice(0, 200).flatMap(p => this.match(p)))]; if (l.some(f => this.busy(f.path))) return { error: 'This folder is still being downloaded.' };
    this.storage.transactionSync(() => l.forEach(f => this.drop(f))); return { deleted: l.length };
  },
  async crawl(x) {
    if (this.job?.state === 'run') return { error: `Another website is being downloaded now: ${this.job.url}`, job: about(this.job) };
    const now = Date.now(), log = ((await this.storage.get('crawls')) || []).filter(t => now - t < DAY); if (log.length >= CRAWLS) return { error: `${CRAWLS} websites a day is the most.` };
    let name = clean(x.folder).split('/')[0]; try { name ||= tidy(new URL(x.url).hostname.replace(/^www\./, '')); } catch {}
    const has = n => [...this.files.keys()].some(k => top(k).toLowerCase() === n.toLowerCase()); let folder = name; for (let i = 2; has(folder); i++) folder = `${name}-${i}`;
    const job = plan(x, folder, this.self); if (!job) return { error: 'This address cannot be opened. It may be wrong, private, or not on the public internet.' };
    this.job = job; this.keepJob(); await this.storage.put('crawls', [...log, now]); await this.storage.setAlarm(now); return { job: about(job) };
  },
  // Answers when there is something new, or after some seconds.
  async wait({ stamp }) {
    if (stamp === this.stamp && this.job?.state === 'run') { const [p, go] = (() => { let go; const p = new Promise(ok => { go = ok; }); return [p, go]; })(); this.wakers.add(go); const t = setTimeout(go, 8000); await p; clearTimeout(t); await new Promise(ok => setTimeout(ok, 1200)); }
    return { stamp: this.stamp, job: about(this.job) };
  },
  stop() { if (this.job?.state === 'run') { this.job.state = 'done'; this.job.note = 'The download was stopped.'; this.keepJob(); this.news(); } return { job: about(this.job) }; },
  // watch: a page in Olad gets the errors. probe: they are written into the page itself, for a picture of it (src/web.js).
  see({ folder, watch, probe }) {
    const c = card(this, clean(folder)); if (!c.files) return { error: 'This folder is no longer in your files.' };
    const token = randomBytes(24).toString('hex'); this.sql.exec('DELETE FROM seen WHERE until<?', Date.now());
    this.sql.exec('INSERT INTO seen VALUES(?,?,?)', sha(token), Date.now() + SEE, seal(lockOf(token), 'preview', JSON.stringify({ key: this.key.toString('base64'), folder: c.folder, watch: probe ? 'probe' : !!watch }))); return { ...c, token };
  },
};
