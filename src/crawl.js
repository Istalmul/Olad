// Downloads a whole website into the user's files: its pages, and the styles, scripts, pictures and fonts they need.
// Then every address inside them is changed to point at the downloaded copy, so that the site opens from a folder.
// Cloudflare's free plan allows 50 requests to the internet for each run, so the work is cut into short runs, one
// after the other. Between them everything is saved, and the user's key stays in memory only.
import { publicUrl, resolves, AGENT } from './web.js';
import { rewrite, kindOf, named, relative } from './links.js';
import { tidy } from './drive.js';

export const LIMITS = { files: 1500, bytes: 150e6, pages: 500, each: 20e6 };
const BUDGET = 44, WIDE = 5, BIG = 3e6, HOPS = 6, QUEUE = 4000, LINKING = 40;
const EXT = { 'text/html': 'html', 'application/xhtml+xml': 'html', 'text/css': 'css', 'text/javascript': 'js', 'application/javascript': 'js', 'application/x-javascript': 'js', 'application/json': 'json', 'application/ld+json': 'json', 'application/manifest+json': 'webmanifest', 'application/xml': 'xml', 'text/xml': 'xml', 'text/plain': 'txt', 'application/pdf': 'pdf',
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'font/woff2': 'woff2', 'font/woff': 'woff', 'font/ttf': 'ttf', 'font/otf': 'otf', 'application/font-woff2': 'woff2', 'application/font-woff': 'woff', 'application/x-font-ttf': 'ttf', 'application/vnd.ms-fontobject': 'eot',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg', 'application/zip': 'zip', 'application/wasm': 'wasm' };
const KNOWN = /\.(html?|xhtml|php|aspx?|jsp|css|m?js|json|webmanifest|xml|txt|pdf|png|jpe?g|webp|avif|gif|svg|ico|bmp|woff2?|ttf|otf|eot|mp4|webm|mov|mp3|wav|ogg|zip|wasm|glb|gltf|map|csv|docx?|xlsx?|pptx?)$/i;
const PAGE = /^(html?|xhtml|php|aspx?|jsp)$/;
const SORT = [['css', /^css$/], ['js', /^m?js$/], ['images', /^(png|jpe?g|webp|avif|gif|svg|ico|bmp)$/], ['fonts', /^(woff2?|ttf|otf|eot)$/], ['media', /^(mp4|webm|mov|mp3|wav|ogg)$/]];
const extOf = u => (KNOWN.exec(u.pathname)?.[1] || '').toLowerCase(), site = h => h.replace(/^www\./, '');
// The same page often has several addresses.
function same(u) {
  const x = new URL(u); x.hash = ''; x.pathname = x.pathname.replace(/\/index\.(html?|php)$/i, '/').replace(/(.)\/$/, '$1');
  for (const k of [...x.searchParams.keys()]) if (TRACK.test(k)) x.searchParams.delete(k);
  return site(x.host) + x.pathname + x.search;
}
const TRACK = /^(utm_\w+|fbclid|gclid)$/;
const words = { 401: 'needs a login', 403: 'the website refused', 404: 'not found', 410: 'not found', 429: 'too many requests' };

export function plan({ url, pages, layout }, folder, self) {
  const u = publicUrl(url, self); if (!u) return null;
  return { id: crypto.randomUUID(), url: u.href, folder, layout: layout === 'original' ? 'original' : 'by_type', pages: Math.min(LIMITS.pages, Math.max(1, Math.round(+pages) || LIMITS.pages)), state: 'run', step: 'get',
    queue: [[u.href, 'page', 0]], map: { [same(u)]: '' }, asked: 1, links: [], home: '', site: site(u.host), n: 0, bytes: 0, got: 0, failed: 0, errs: [], note: '' };
}
// What others get to know about a download.
export const about = j => j && { id: j.id, url: j.url, folder: j.folder, state: j.state, step: j.step, files: j.n, bytes: j.bytes, pages: j.got, left: j.queue.length + j.links.length, failed: j.failed, errs: j.errs.slice(0, 12), note: j.note, home: j.home };

// One run. "drive" keeps the files. Returns how many milliseconds to wait before the next one.
export async function step(job, drive, self) { return job.step === 'get' ? collect(job, drive, self) : link(job, drive); }

async function collect(job, drive, self) {
  let left = BUDGET, wait = 0, lock = Promise.resolve(); const hosts = new Map;
  const ok = host => { if (!hosts.has(host)) { left -= 2; hosts.set(host, resolves(host, AbortSignal.timeout(10000))); } return hosts.get(host); };
  const full = why => { job.note ||= why; job.queue = []; };
  function add(address, base, use, quiet) {
    let u; try { u = publicUrl(new URL(address, base).href, self); } catch {} if (!u) return;
    const page = use === 'page', key = same(u); if (key in job.map || job.queue.length > QUEUE) return;
    if (page && site(u.host) !== job.site) return;
    if (page && (!extOf(u) || PAGE.test(extOf(u)))) { if (job.asked >= job.pages) { job.note ||= `Only the first ${job.pages} pages were taken.`; return; } job.asked++; }
    job.map[key] = ''; job.queue.push([u.href, use, 0, ...(quiet ? [1] : [])]);
  }
  async function one(item) {
    if (job.map[same(item[0])]) return; // a redirect already led here
    const [href, use, tries, quiet] = item, stop = AbortSignal.timeout(40000);
    const again = ms => { if (tries > 1) return false; job.queue.push([href, use, tries + 1, quiet]); wait = Math.max(wait, Math.min(ms, 30000)); return true; };
    const bad = why => { if (quiet) return; job.failed++; if (job.errs.length < 40) job.errs.push({ url: href.slice(0, 300), why }); };
    let r, u = publicUrl(href, self), free = () => {};
    try {
      for (let i = 0; ; i++) {
        if (!u || i > HOPS) return bad(i > HOPS ? 'too many redirects' : 'goes to an address that cannot be opened');
        if (left < 3) { job.queue.unshift(item); return; }
        left--; if (!await ok(u.hostname)) return bad('no such public website'); // counted before waiting, because others run beside this
        r = await fetch(u.href, { redirect: 'manual', signal: stop, headers: { 'User-Agent': AGENT, Accept: use === 'page' ? 'text/html,application/xhtml+xml,*/*;q=0.8' : '*/*', 'Accept-Language': 'en;q=0.9,*;q=0.5' } });
        const to = r.status >= 300 && r.status < 400 && r.headers.get('Location'); if (!to) break;
        await r.body?.cancel(); try { u = publicUrl(new URL(to, u).href, self); } catch { u = null; }
      }
      if (!r.ok) { await r.body?.cancel(); if ((r.status === 429 || r.status >= 500) && again((+r.headers.get('Retry-After') || 3 * (tries + 1)) * 1000)) return; return bad(words[r.status] || `error ${r.status}`); }
      const key = same(u), first = !job.home && use === 'page' && !job.n;
      if (first) job.site = site(u.host); else if (use === 'page' && site(u.host) !== job.site) { await r.body?.cancel(); return; } // it moved to another website
      if (job.map[key]) { await r.body?.cancel(); job.map[same(href)] = job.map[key]; return; }
      const type = (r.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase(), wants = extOf(u);
      let ext = /^(text\/plain|application\/octet-stream|binary\/octet-stream|)$/.test(type) && wants || EXT[type] || wants || 'bin'; if (PAGE.test(ext)) ext = 'html'; if (ext === 'mjs') ext = 'js';
      if (ext === 'html' && use !== 'page') { await r.body?.cancel(); return bad('the website sent a page instead of the file'); }
      // Only one big file at a time is held in memory.
      const parts = []; let size = 0, held = false;
      for await (const c of r.body || []) {
        size += c.byteLength; if (size > LIMITS.each) return bad(`bigger than ${LIMITS.each / 1e6} MB`); parts.push(c);
        if (size > BIG && !held) { held = true; const before = lock; lock = new Promise(done => { free = done; }); await before; }
      }
      const bytes = Buffer.concat(parts); parts.length = 0;
      if (job.n >= LIMITS.files) return full(`It stopped at ${LIMITS.files} files, the most for one download.`);
      if (job.bytes + size > LIMITS.bytes) return full(`It stopped at ${LIMITS.bytes / 1e6} MB, the most for one download.`);
      if (job.map[key]) { job.map[same(href)] = job.map[key]; return; } // another address led here at the same moment
      const path = drive.free(place(job, u, ext)), kept = drive.put(path, bytes); if (kept.error) return full(kept.error);
      job.map[key] = job.map[same(href)] = path; job.n++; job.bytes += size; if (ext === 'html') job.got++; if (first) job.home = path;
      const kind = kindOf(path); if (!kind) return;
      job.links.push([path, u.href]); let base = u.href; const text = bytes.toString('latin1');
      const found = (s, how) => { if (how === 'base') try { base = new URL(s, u).href; } catch {} else if (how !== 'other') add(s, base, how); };
      rewrite[kind](text, found);
      if (kind === 'js') for (const s of named(text)) { const from = /^(\.{0,2}\/|https?:)/.test(s) ? s : '/' + s; try { if (site(new URL(from, u).host) === job.site) add(from, u.href, 'asset', true); } catch {} }
    } catch (e) { if (typeof e?.message !== 'string') throw e; if (!again(2000)) bad('did not answer'); }
    finally { free(); }
  }
  const next = () => { if (left < 3 || !job.queue.length) return null; const i = job.queue.findIndex(x => !x[0].includes('?') || x[1] !== 'page'); return job.queue.splice(Math.max(0, i), 1)[0]; };
  await Promise.all(Array.from({ length: WIDE }, async () => { for (let x; !wait && (x = next());) { await one(x); drive.news(); if (job.state !== 'run') return; } }));
  if (!job.queue.length) { job.step = 'link'; if (!job.n) { job.state = 'done'; } }
  return wait;
}

// Where a file goes. "by_type": pages where they were, everything else in css, js, images, fonts, media and files.
function place(job, u, ext) {
  let path = u.pathname; try { path = decodeURIComponent(path); } catch {}
  const parts = path.split('/').map(tidy).filter(Boolean), own = site(u.host) === job.site; let last = (parts.pop() || 'index').replace(KNOWN, '').slice(0, 70) || 'file';
  const q = [...u.searchParams].filter(([k]) => !TRACK.test(k)).flat().filter(Boolean).join('-'); if (ext === 'html' && q) last += '-' + tidy(q).slice(0, 40);
  const dir = ext === 'html' ? parts : job.layout === 'original' ? own ? parts : ['other sites', tidy(u.host), ...parts] : [SORT.find(([, r]) => r.test(ext))?.[0] || 'files'];
  return [job.folder, ...dir.slice(0, 8), `${last}.${ext}`].join('/');
}

function link(job, drive) {
  for (const [path, at] of job.links.splice(0, LINKING)) {
    const old = drive.text(path); if (old === null) continue; let base = at;
    const kind = kindOf(path), now = rewrite[kind](old, (s, how) => {
      if (how === 'base') { try { base = new URL(s, at).href; } catch {} return './'; } // the real one would lead back to the website
      let u; try { u = new URL(s, base); } catch { return; }
      const to = /^https?:$/.test(u.protocol) && how !== 'other' && job.map[same(u)];
      return to ? (kind === 'js' ? './' : '') + relative(path, to) + u.hash : u.href;
    });
    if (now !== old) { const r = drive.put(path, Buffer.from(now, 'latin1')); if (r.error) { job.note ||= r.error; job.links = []; } }
  }
  if (!job.links.length) { job.state = 'done'; job.map = {}; }
  drive.keepJob(); // together with the changed files, because changing them twice would break them
  return 0;
}
