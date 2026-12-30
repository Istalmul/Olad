// The tools that normally run in the user's page, for when no page is open or the phone has paused it: drawing with code, running code and
// making files. Without this, a task would wait until the user comes back.
import { mark } from '../public/mark.js';
import { keepMade, ready } from '../public/made.js';
const NAMES = /^(draw_picture|run_code|make_file)$/, FORMATS = { word: 'word', presentation: 'slides', presentation_pdf: 'deck' }, KINDS = { pdf: 'PDF file', word: 'Word file', slides: 'PowerPoint file', deck: 'PDF presentation' };
const LOOKS = /^(modern|executive|editorial|fresh|bold|sunset|plain)$/, MOST = 6e6; // bytes that go into one job
export const canAlone = calls => calls.length > 0 && calls.every(c => NAMES.test(c.function.name));

/* x: { msg, kit: files of the skills in use, bring: { from, loose, pics, folder }, sees, picture, note, state,
        files(op, x), bytes(path) from the user's folders, old(file) from the chat, browse(job) runs it in Cloudflare's browser }
   Gives { text, small }. Throws "page" when only the user's page can do it. */
export async function alone(call, x) {
  const { msg, bring = {} } = x, name = call.function.name; let a; try { a = JSON.parse(call.function.arguments || '{}') || {}; } catch { return { text: 'The request was not valid JSON.' }; }
  if (name === 'make_file') {
    const fmt = FORMATS[a.format] || 'pdf', text = typeof a.content === 'string' && a.content.trim(), designed = text && fmt !== 'word' && mark(text, fmt !== 'pdf'), own = designed || text, { from } = bring;
    if (!own && !from) return { text: 'There is no text in this chat yet. Call the tool again with the complete text in "content".' };
    msg.doc = own ? { fmt, title: String(a.title || 'Document').slice(0, 80), md: own, own: true, ...(designed ? {} : { seed: 1 + Math.floor(Math.random() * 4e9) }) } : { ...from, fmt: fmt === 'pdf' && /^(slides|deck)$/.test(from.fmt) ? 'deck' : fmt };
    if (LOOKS.test(a.look)) msg.doc.look = a.look;
    return { text: ready(KINDS[msg.doc.fmt]) };
  }
  const draw = name === 'draw_picture', code = String(a.code || ''), files = []; let room = MOST;
  if (draw && (x.state.drawn = (x.state.drawn || 0) + 1) > 5) return { text: 'This tool cannot be used again in this reply. Answer with what you have.' };
  const add = (f, b) => { if (!b || (room -= b.length) < 0) throw 'page'; files.push({ ...f, data: Buffer.from(b).toString('base64') }); };
  x.note(draw ? 'Drawing your picture' : 'Running the code');
  if (draw) { if (!/^svg$/i.test(a.language)) for (const f of bring.pics || []) add({ name: f.name, type: f.type }, await x.old(f)); }
  else {
    for (const f of bring.loose || []) if (code.includes(f.name)) add({ name: f.name }, await x.old(f));
    for (const p of (Array.isArray(a.files) ? a.files : []).slice(0, 20)) { const l = await x.files('list', { folder: p, max: 60 }); if (l.error) return { text: `There is no file or folder "${p}".` }; for (const f of l.list) add({ name: f.path }, await x.bytes(f.path)); }
  }
  const got = await x.browse({ draw, lang: a.language, code, width: a.width, height: a.height, files, kit: x.kit || [] }); if (got.shown) throw 'page';
  const bad = draw ? 'The picture was not made. ' : 'The code stopped with an error:\n'; if ('error' in got) return { text: bad + (got.error || 'Something went wrong in the app.') };
  for (const p of got.pictures.slice(0, 6)) if (/^image\/(png|jpeg|webp|gif)$/.test(p.type)) x.picture(`data:${p.type};base64,${p.data}`);
  if (draw) return { text: `The picture is finished and the user can see it. Make another one only if the user asked for several in their last message.${got.text ? ' The code printed: ' + got.text.slice(0, 2000) : ''}`, small: x.sees && got.small ? 'data:image/jpeg;base64,' + got.small : '' };
  return { text: await keepMade({ ...got, files: got.files.slice(0, 20).map(f => ({ name: String(f.name), bytes: Buffer.from(f.data, 'base64') })) }, { have: files.map(f => f.name), folder: String(a.save_to || bring.folder || 'results'), drive: x.files, msg }) };
}

// Opens /work in Cloudflare's browser and waits for what it sends back. Free accounts get 10 minutes of this browser a day.
export class Work {
  constructor(browser) { this.browser = browser; this.jobs = new Map; }
  take(token) { return this.jobs.get(token)?.job; }
  give(token, out) { const j = this.jobs.get(token); if (!j) return false; j.ok(out && typeof out === 'object' && ('error' in out || Array.isArray(out.pictures) && Array.isArray(out.files)) ? out : { error: '' }); return true; }
  async run(job, reply, origin, signal) {
    if (!this.browser) throw 'page'; const token = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
    let ok; const came = new Promise(r => { ok = r; }); this.jobs.set(token, { job, ok }); const no = () => ok(null); signal.addEventListener('abort', no);
    const ask = () => this.browser.quickAction('content', { url: `${origin}/work#${encodeURIComponent(reply + '|' + token)}`, gotoOptions: { waitUntil: 'domcontentloaded', timeout: 30000 }, waitForSelector: { selector: 'html[data-done]', timeout: 115000 }, actionTimeout: 118000, cacheTTL: 0 });
    (async () => { let r = await ask(); if (r.status === 429) { await r.body?.cancel(); await new Promise(o => setTimeout(o, 11e3)); if (!signal.aborted) r = await ask(); } if (!r.ok) console.error('work', r.status, (await r.text().catch(() => '')).slice(0, 300)); else await r.body?.cancel(); setTimeout(no, 1000); })().catch(e => { console.error(e); no(); });
    const out = await came; this.jobs.delete(token); signal.removeEventListener('abort', no); signal.throwIfAborted(); if (!out) throw 'page'; return out;
  }
}
