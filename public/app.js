import { parse, html, esc } from './md.js';
import * as files from './files.js';
import * as docs from './docs.js';
import * as web from './web.js';
import * as art from './draw.js';
import * as video from './video.js';
import * as conv from './convert.js';

const $ = id => document.getElementById(id);
const P = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  send: P('<path d="M12 19V5M6 11l6-6 6 6"/>'), stop: P('<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>'),
  x: P('<path d="M6 6l12 12M18 6L6 18"/>'), plus: P('<path d="M12 5v14M5 12h14"/>'), menu: P('<path d="M4 8h16M4 16h11"/>'),
  chat: P('<path d="M12 20H5l1.6-3A8 8 0 1 1 12 20zM12 9v6M9 12h6"/>'), lib: P('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
  set: P('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'), down: P('<path d="M7 10l5 5 5-5"/>'),
  copy: P('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15"/>'), ok: P('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  edit: P('<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>'), again: P('<path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/>'), save: P('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  pic: P('<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="M5 17l5-4 3 2 3-3 4 4"/>'), vid: P('<rect x="3.5" y="6" width="12" height="12" rx="2.5"/><path d="M15.5 11l5-3v8l-5-3"/>'),
  doc: P('<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V4.5a1 1 0 0 1 1-1zM14 3.5V8h4M9 12h6M9 16h4"/>'), web: P('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 9.5h17M6.5 7.300h.01M9 7.300h.01"/>'),
  globe: P('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>'), dig: P('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8.5 11h5M11 8.5v5"/>'),
  phone: P('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'), mind: P('<path d="M12 4v16M12 6a3 3 0 0 0-5.5 1.5A3.5 3.5 0 0 0 5 14a3.5 3.5 0 0 0 7 3M12 6a3 3 0 0 1 5.5 1.5A3.5 3.5 0 0 1 19 14a3.5 3.5 0 0 1-7 3"/>'), go: P('<path d="M9 6l6 6-6 6"/>'),
};
const MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3a13 13 0 1 1-7 24l-6 2 2-6A13 13 0 0 1 16 3z"/><circle cx="16" cy="16" r="5"/></svg>';
for (const [id, i] of Object.entries({ menu: 'menu', new2: 'chat', plus: 'plus', viewX: 'x', viewSize: 'phone', viewAgain: 'again', viewCopy: 'copy' })) $(id).innerHTML = ICON[i];
$('new').innerHTML = ICON.chat + 'New chat'; $('libBtn').innerHTML = ICON.lib + 'Library'; $('viewSave').innerHTML = ICON.save + '<span>Download</span>';
document.querySelectorAll('[data-close]').forEach(b => { b.innerHTML = ICON.x; b.onclick = () => b.closest('dialog').close(); });

/* ---- What this browser remembers for each account. sync() keeps it and the account the same. ---- */
let user = null;
const at = k => 'olad.' + user.id + '.' + k;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(at(k))) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(at(k), JSON.stringify(v)); return true; } catch { return false; } }
};
const FREE = { id: 'openrouter/free', name: 'Free models (automatic)' };
// Settings that follow the account. "key" and "keys" hold the first key of each service, "more" the rest.
// "model" answers every message, and the models in "team" answer beside it.
const DEFAULTS = { key: '', keys: {}, more: {}, model: FREE, team: [], persona: { name: '', text: '' }, memory: { on: true, list: [] }, web: 'on' };
let S = structuredClone(DEFAULTS), chats = [], chat = null, run = null, tray = [], times = {}, gone = {};
let deep = false; // deep research is chosen for one message at a time
let todo = [], trash = []; // files still to upload, and files still to delete from the account
const stamp = t => Math.max(Date.now(), (t || 0) + 1); // a change is always newer than what it replaces, even if this clock is behind
function change(k, v) { S[k] = v; times[k] = stamp(times[k]); keep(); queueSync(); }
function drop(c) { chats = chats.filter(x => x !== c); gone[c.id] = stamp(c.t); sweep(c.msgs); keep(); queueSync(); }
function keep() {
  for (const k in DEFAULTS) store.set(k, S[k]);
  store.set('times', times); store.set('gone', gone); store.set('todo', todo); store.set('trash', trash);
  return store.set('chats', chats);
}
const blank = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: '', msgs: [] });
// A message can be answered by several models. The reply on screen is in the chat, and it holds the others.
const replies = m => [m, ...(m.others || [])];
const filesIn = msgs => msgs.flatMap(replies).flatMap(m => m.files || []);
const inUse = () => new Set([...chats, chat].filter(Boolean).flatMap(c => filesIn(c.msgs)).concat(tray).map(f => f.id));
// Deletes the files of removed messages, unless something else still shows them.
function sweep(msgs) {
  const used = inUse(), ids = filesIn(msgs).map(f => f.id).filter(id => !used.has(id));
  if (!ids.length) return;
  files.drop(ids); trash.push(...ids.filter(id => !todo.includes(id))); todo = todo.filter(id => !ids.includes(id));
  keep(); queueSync();
}
function save(c = chat) {
  if (c.msgs.length && !chats.includes(c)) chats.unshift(c);
  c.t = stamp(Math.max(c.t || 0, gone[c.id] || 0)); delete gone[c.id];
  if (!keep()) toast('This browser is out of storage, so new messages are kept only in your account. Delete some old chats.');
  queueSync();
}

/* ---- Small helpers for the page ---- */
let toastTimer;
function toast(t) { const el = $('toast'); el.textContent = t; try { el.hidePopover(); el.showPopover(); } catch {} clearTimeout(toastTimer); toastTimer = setTimeout(() => { try { el.hidePopover(); } catch {} }, t.length < 30 ? 2000 : 5000); }
async function copy(text, b) {
  try { await navigator.clipboard.writeText(text); } catch { return toast('This browser did not allow copying.'); }
  const was = b.innerHTML, icon = b.classList.contains('icon');
  b.innerHTML = icon ? ICON.ok : 'Copied'; b.classList.add('ok'); if (icon) toast('Copied');
  setTimeout(() => { b.innerHTML = was; b.classList.remove('ok'); }, 1500);
}
// Every dialog adds a step to the browser history, so the phone's Back button closes it.
const layers = []; let skip = 0;
function show(d) { if (d.open) return; d.showModal(); layers.push(d); history.pushState(null, ''); }
document.querySelectorAll('dialog').forEach(d => {
  d.addEventListener('close', () => { const i = layers.indexOf(d); if (i < 0) return; layers.splice(i, 1); skip++; history.back(); });
  d.addEventListener('click', e => { if (e.target === d && d.id !== 'view') { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
});
addEventListener('popstate', () => { if (skip) { skip--; return; } layers.pop()?.close(); });
function menu(anchor, items) {
  const d = $('pop');
  d.innerHTML = items.map(([icon, text, , sub], i) => `<button data-i="${i}">${ICON[icon]}<span>${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`).join('');
  d.onclick = e => { const b = e.target.closest('button'); if (b) { d.close(); items[b.dataset.i][2](); } };
  show(d);
  const a = anchor.getBoundingClientRect(), r = d.getBoundingClientRect();
  d.style.left = Math.max(8, Math.min(a.left, innerWidth - r.width - 8)) + 'px';
  d.style.top = (a.bottom + r.height + 8 < innerHeight ? a.bottom + 6 : Math.max(8, a.top - r.height - 6)) + 'px';
}
const nav = on => document.body.classList.toggle('nav', on);
const size = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
const slug = s => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'olad';
const bare = n => n.replace(/\.\w{1,5}$/, '');

/* ---- AI services ---- */
const OR = 'https://openrouter.ai/api/v1';
// "sees" is what may be sent to the service's models. OpenRouter tells it for each model instead.
const SERVICES = {
  openrouter: { name: 'OpenRouter', link: 'https://openrouter.ai/settings/keys', like: /^sk-or-/ },
  openai: { name: 'OpenAI', link: 'https://platform.openai.com/api-keys', like: /^sk-(proj|svcacct)-/, sees: ['image', 'file'] },
  anthropic: { name: 'Anthropic', link: 'https://platform.claude.com/settings/keys', like: /^sk-ant-/, sees: ['image'] },
  google: { name: 'Google Gemini', link: 'https://aistudio.google.com/apikey', like: /^AIza/, sees: ['image'] },
  groq: { name: 'Groq', link: 'https://console.groq.com/keys', like: /^gsk_/, sees: ['image'] },
  mistral: { name: 'Mistral', link: 'https://console.mistral.ai/api-keys', sees: ['image'] },
  deepseek: { name: 'DeepSeek', link: 'https://platform.deepseek.com/api_keys', sees: [] },
  xai: { name: 'xAI', link: 'https://console.x.ai', like: /^xai-/, sees: ['image'] },
};
const svcOf = m => m.p || 'openrouter', svc = () => svcOf(S.model), TEAM = 3;
const keyOf = p => p === 'openrouter' ? S.key : S.keys[p] || '';
const keysOf = p => [keyOf(p), ...(S.more[p] || [])].filter(Boolean);
const sameModel = (a, b) => a.id === b.id && svcOf(a) === svcOf(b);
// Every chosen model that has a key, the main one first.
const chosen = () => [S.model, ...S.team].filter((m, i, all) => keyOf(svcOf(m)) && all.findIndex(x => sameModel(x, m)) === i).slice(0, TEAM);
function explain(p, status, msg) {
  const n = SERVICES[p].name, or = p === 'openrouter';
  const why = {
    401: `${n} did not accept your key. Check it in Settings, under API keys.`, 403: `${n} did not allow this with your key.`,
    402: `Your ${n} account is out of credit for this model. Add credit, or pick ${or ? 'a free' : 'another'} model.`,
    404: 'This model is not available with your key. Pick another model.', 413: 'The files in this chat are too big for this model. Start a new chat, or send a smaller file.',
    429: `Too many requests, or your ${n} limit is used up. Wait a little, or pick another model.`,
    502: 'This model is down right now. Try again, or pick another model.', 503: 'This model is busy right now. Try again, or pick another model.' }[status];
  return [why, msg && `${n} says: ${msg}`].filter(Boolean).join(' ') || `${n} returned error ${status}.`;
}
// Calls a service. OpenRouter is called directly, the others through Olad's own server.
// With several keys for a service, the next one is tried when a key is refused, out of credit or over its limit.
const works = {}; // the key that worked last
async function call(p, what, { key, ...o } = {}) {
  const all = key !== undefined ? [key] : keysOf(p), at = all.indexOf(works[p]);
  if (at > 0) all.unshift(...all.splice(at, 1));
  let first;
  for (const k of all.length ? all : ['']) {
    try { const r = await callWith(p, what, k, o); if (key === undefined) works[p] = k; return r; }
    catch (e) { if (![401, 402, 403, 429].includes(e?.status)) throw e; first ??= e; }
  }
  throw first;
}
async function callWith(p, what, key, { body, signal }) {
  const direct = { models: '/models?output_modalities=all', chat: '/chat/completions', key: '/key', images: '/images' };
  const init = p === 'openrouter'
    ? { method: body ? 'POST' : 'GET', headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) } }
    : { method: 'POST', headers: { 'X-Service-Key': key, 'Content-Type': 'application/json' } };
  let r;
  try { r = await fetch(p === 'openrouter' ? OR + direct[what] : `/api/relay/${p}/${what}`, { ...init, signal, body: body && JSON.stringify(body) }); }
  catch (e) { if (e.name === 'AbortError') throw e; throw { shown: `Could not reach ${SERVICES[p].name}. Check your internet connection and try again.` }; }
  if (r.ok) return r;
  let j = await r.json().catch(() => null); if (Array.isArray(j)) j = j[0];
  if (p !== 'openrouter' && !r.headers.get('X-Service')) throw { shown: typeof j?.error === 'string' ? j.error : 'Olad could not pass this on. Try again.' };
  throw { status: r.status, shown: explain(p, r.status, typeof j?.error === 'string' ? j.error : j?.error?.message || j?.message) };
}
const lists = {}, NOT_CHAT = /embed|tts|whisper|audio|realtime|moderation|dall-e|image|imagen|veo|sora|transcri|search|guard|aqa|lyria|babbage|davinci|instruct|ocr|robotics|computer-use/i;
function loadList(p) {
  return lists[p] ??= (async () => {
    const j = await (await call(p, 'models')).json(), all = Array.isArray(j) ? j : j.data;
    if (!Array.isArray(all)) throw 0;
    if (p !== 'openrouter') return all.map(m => ({ p, id: String(m.id).replace(/^models\//, ''), name: m.display_name || String(m.id).replace(/^models\//, ''), sees: SERVICES[p].sees, makes: ['text'] })).filter(m => !NOT_CHAT.test(m.id));
    const price = m => { const a = +m.pricing?.prompt, b = +m.pricing?.completion; return a === 0 && b === 0 ? 'Free' : a >= 0 && b >= 0 ? `$${+(a * 1e6).toFixed(3)} in, $${+(b * 1e6).toFixed(3)} out per million tokens` : 'Price varies'; };
    const out = all.map(m => ({ p, id: m.id, name: m.name || m.id, sees: m.architecture?.input_modalities || ['text'], makes: m.architecture?.output_modalities || ['text'], note: price(m), cost: +m.pricing?.prompt, tools: m.supported_parameters?.includes('tools') ?? true })).filter(m => m.makes.includes('text') || m.makes.includes('image'));
    for (const m of out) if (!m.makes.includes('text') && m.note === 'Free') m.note = 'Price on OpenRouter';
    const auto = (id, name, note) => { const i = out.findIndex(m => m.id === id), m = i < 0 ? { p, id, sees: ['text', 'image'], makes: ['text'] } : out.splice(i, 1)[0]; return { ...m, makes: ['text'], tools: true, name, note }; };
    return [auto(FREE.id, FREE.name, 'OpenRouter picks a free model for you'), auto('openrouter/auto', 'Best model (automatic)', 'OpenRouter picks a model; uses credit'), ...out];
  })().catch(e => { delete lists[p]; throw e; });
}
async function abilities(model = S.model) {
  const p = svcOf(model), m = await loadList(p).then(l => l.find(m => m.id === model.id), () => null);
  return m || { sees: SERVICES[p].sees || ['text', 'image'], makes: ['text'] };
}

/* ---- Artifacts: web pages and documents found in replies ---- */
const blocksOf = (() => { const seen = new WeakMap(); return m => { const c = seen.get(m); if (c?.src === m.content) return c.blocks; const blocks = parse(m.content); seen.set(m, { src: m.content, blocks }); return blocks; }; })();
const isPage = b => b.t === 'code' && (/^(html?|xhtml|svg)$/.test(b.lang) || /^\s*<(!doctype html|html|svg)\b/i.test(b.text)) && (/<(!doctype|html|body|svg|script|style|canvas|main|section)\b/i.test(b.text) || b.text.split('\n').length > 11);
const isJs = b => b.t === 'code' && /^(js|javascript|mjs)$/.test(b.lang);
const pagesOf = m => m.role === 'assistant' ? blocksOf(m).filter(isPage) : [];
const pageName = b => (b.text.match(/<title[^>]*>([^<]{1,80})/i)?.[1] || (/^\s*<svg/i.test(b.text) || b.lang === 'svg' ? 'Drawing' : 'Web page')).replace(/&amp;/g, '&').trim();
// One file that runs: loose CSS and JavaScript blocks from the same reply are put inside the page.
function pageHtml(m, b) {
  const t = b.text, all = blocksOf(m);
  if (isJs(b)) return `<!doctype html><meta name=viewport content="width=device-width"><style>body{font:15px/1.6 ui-monospace,monospace;padding:16px;white-space:pre-wrap;overflow-wrap:anywhere}</style><body><script>for(const k of['log','info','warn','error']){const f=console[k];console[k]=(...a)=>{f(...a);document.body.append(a.map(x=>{try{return typeof x==='object'?JSON.stringify(x,null,2):String(x)}catch{return String(x)}}).join(' ')+'\\n')}}</script><script>${t.replace(/<\/script/gi, '<\\/script')}</script>`;
  if (b.lang === 'svg' || /^\s*(<\?xml[^>]*>\s*)?<svg/i.test(t)) return `<!doctype html><meta name=viewport content="width=device-width"><style>html,body{height:100%;margin:0}body{display:grid;place-items:center}svg{max-width:96vw;max-height:96vh}</style>${t}`;
  const css = all.filter(x => x.t === 'code' && x.lang === 'css').map(x => `<style>\n${x.text}\n</style>`).join('\n'), js = all.filter(isJs).map(x => `<script>\n${x.text.replace(/<\/script/gi, '<\\/script')}\n</script>`).join('\n');
  let h = t;
  if (css) h = /<\/head>/i.test(h) ? h.replace(/<\/head>/i, () => css + '</head>') : css + h;
  if (js) h = /<\/body>/i.test(h) ? h.replace(/<\/body>/i, () => js + '</body>') : h + js;
  return h;
}
const WATCH = `<script>addEventListener('error',e=>{if(e.message)parent.postMessage({oladError:String(e.message)+(e.lineno?' (line '+e.lineno+')':'')},'*')});addEventListener('unhandledrejection',e=>parent.postMessage({oladError:String(e.reason&&e.reason.message||e.reason)},'*'))</script>`;
const watched = h => { let hit = false; const put = r => { h = h.replace(r, m => { hit = true; return m + WATCH; }); }; put(/<head(\s[^>]*)?>/i); if (!hit) put(/<html(\s[^>]*)?>/i); if (!hit) put(/<!doctype[^>]*>/i); return hit ? h : '<!doctype html>' + WATCH + h; };

const FMT = { pdf: ['PDF', 'pdf'], word: ['Word document', 'docx'] };
const docOf = m => ({ kind: 'doc', fmt: m.doc.fmt, title: m.doc.title, md: m.doc.md ?? m.content });

/* ---- Drawing the chat ---- */
const artHTML = (a, icon, title, sub, busy, thumb) => `<button class="art${busy ? ' busy' : ''}" ${a}><i ${thumb || ''}>${ICON[icon]}</i><span><b>${esc(title)}</b><small>${esc(sub)}</small></span>${busy ? '' : ICON.go}</button>`;
const kindName = f => ({ image: 'Picture', video: 'Video', frames: 'Still frames of a video', pdf: 'PDF', word: 'Word document' }[f.kind] || 'Text file');
const fileHTML = f => f.kind === 'image' ? `<button class="pic" data-a="file" data-f="${esc(f.id)}" aria-label="Open ${esc(f.name)}"><img data-src="${esc(f.id)}" alt="${esc(f.name)}"></button>`
  : f.kind === 'video' ? `<button class="pic play" data-a="file" data-f="${esc(f.id)}" aria-label="Play ${esc(f.name)}"><video data-src="${esc(f.id)}" muted playsinline preload="metadata"></video></button>`
  : artHTML(`data-a="file" data-f="${esc(f.id)}"`, f.kind === 'frames' ? 'vid' : 'doc', f.name, `${kindName(f)} · ${size(f.size)}`);
const act = (a, icon, label, more = '') => `<button class="icon" data-a="${a}" aria-label="${label}" title="${label}" ${more}>${ICON[icon]}</button>`;
function msgHTML(m, i) {
  const busy = !!run?.live.has(m), last = i === chat.msgs.length - 1, media = m.files?.length ? `<div class="media">${m.files.map(fileHTML).join('')}</div>` : '';
  if (m.role === 'user') return media + (m.content ? `<div class="txt">${esc(m.content)}</div>` : '') + `<div class="acts">${last && !run ? act('retry', 'again', 'Send again') : ''}${act('edit', 'edit', 'Edit', run ? 'disabled' : '')}${m.content ? act('copy', 'copy', 'Copy') : ''}</div>`;
  const card = !!m.doc?.card, blocks = card ? [] : blocksOf(m), pages = blocks.filter(isPage); // a document that was asked for shows as a file, not as text in the chat
  const code = b => {
    const p = pages.indexOf(b), writing = busy && b.open;
    if (p >= 0) return artHTML(`data-a="page" data-n="${p}" ${writing ? 'disabled' : ''}`, 'web', pageName(b), writing ? `Writing… ${b.text.split('\n').length} lines` : 'Tap to open full screen', writing);
    // Loose CSS and JavaScript already run inside the page, and its Code tab shows them.
    if (pages.length && blocks.includes(b) && (b.lang === 'css' || isJs(b))) return `<p class="hint">${b.lang === 'css' ? 'Styles' : 'JavaScript'}${writing ? ': writing…' : ' included in the page.'}</p>`;
    return `<div class="code"><div class="bar"><span>${esc(b.lang || 'text')}</span>${!run && art.drawsIn(b) === 'python' ? `<button data-a="sketch" data-n="${blocks.indexOf(b)}">Draw it</button>` : ''}${isJs(b) && !pages.length && !writing ? `<button data-a="run" data-n="${blocks.indexOf(b)}">Run</button>` : ''}<button data-a="code">Copy</button></div><pre tabindex="0"><code>${esc(b.text)}</code></pre></div>`;
  };
  const all = replies(m).sort((a, b) => a.n - b.n);
  const tabs = all.length > 1 ? `<div class="alts" role="group" aria-label="Answers from ${all.length} models">${all.map(x => `<button data-a="alt" data-n="${x.n}" aria-pressed="${x === m}" class="${run?.live.has(x) ? 'live' : x.err ? 'bad' : ''}">${esc(x.by)}</button>`).join('')}</div>` : '';
  return tabs + webHTML(m, busy) + (m.think ? `<details ${m.open ? 'open' : ''}><summary>${busy && !m.content ? 'Thinking…' : 'Thoughts'}</summary><div>${esc(m.think)}</div></details>` : '')
    + (card ? busy ? '' : `<div class="txt"><p>Here is your ${FMT[m.doc.fmt][0]}.</p></div>` : m.content ? `<div class="txt">${html(blocks, code)}</div>` : '')
    + (card && busy && m.content ? artHTML('aria-disabled="true"', 'doc', docs.titleOf(m.content, `Your ${FMT[m.doc.fmt][0]}`), `Writing… ${count(m.content.split(/\s+/).length, 'word', 'words')}`, true) : '')
    + (media && m.content ? media.replace('"media"', '"media after"') : media)
    + (m.doc && !busy ? artHTML('data-a="doc"', 'doc', m.doc.title, `${FMT[m.doc.fmt][0]} · Tap to preview or download`) : '')
    + (busy && m.drawing ? `<div class="wait" role="status">${MARK}${esc(m.drawing)}</div>` : '')
    + (busy && !m.drawing && !m.content && !m.think && !m.web?.steps.length ? `<div class="wait" role="status">${MARK}${esc(run.live.get(m) || 'Thinking')}</div>` : '')
    + (m.err ? `<p class="err" role="alert">${esc(m.err)}</p>` : '')
    + (m.learned?.length ? `<button class="learned" data-a="learned">${ICON.mind}<span>Remembered: ${esc(m.learned.join(' '))}</span></button>` : '')
    + (busy ? '' : `<div class="acts">${m.content ? act('copy', 'copy', 'Copy') + act('export', 'save', 'Save as PDF or Word') : ''}${last && !run ? act('retry', 'again', 'Try again') : ''}${m.model ? `<span>${esc(m.model)}</span>` : ''}</div>${tabs && last && !run ? '<p class="hint">The chat continues from the answer you have open.</p>' : ''}`);
}
const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// What was searched and read for this reply, and what it cost.
function webHTML(m, busy) {
  const w = m.web; if (!w?.steps.length) return '';
  const s = w.steps.filter(x => x.k === 'search').length, o = w.steps.length - s;
  const sum = busy && run.live.get(m) ? run.live.get(m) + '…' : [s && count(s, 'search', 'searches'), o && count(o, 'page opened', 'pages opened'), w.cost > 0 && `$${w.cost < 0.01 ? w.cost.toFixed(4) : w.cost.toFixed(2)} in total`].filter(Boolean).join(' · ');
  const row = x => x.k === 'search' ? `<li>${ICON.dig}<span>${esc(x.q)}<small>${esc(x.err || count(x.n ?? 0, 'result', 'results'))}</small></span></li>`
    : `<li>${ICON.web}<span><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title || host(x.url))}</a><small>${esc(x.err || host(x.url))}</small></span></li>`;
  return `<details class="web" ${w.open ? 'open' : ''}><summary>${ICON.globe}<span>${esc(sum)}</span></summary><ul>${w.steps.map(row).join('')}</ul></details>` + (w.note ? `<p class="err">${esc(w.note)}</p>` : '');
}
const findFile = id => { for (const c of [chat, ...chats]) { const f = c && filesIn(c.msgs).find(f => f.id === id); if (f) return f; } };
function hydrate(root) {
  for (const el of root.querySelectorAll('[data-src]')) {
    const f = findFile(el.dataset.src) || tray.find(f => f.id === el.dataset.src); el.removeAttribute('data-src');
    if (f) files.url(f).then(u => el.src = f.kind === 'video' ? u + '#t=0.1' : u, () => { const s = document.createElement('div'); s.className = 'pic lost'; s.textContent = `${f.name} is not on this device, and your account does not have it yet.`; (el.closest('.pic') || el).replaceWith(s); });
  }
}
function hello() {
  const h = new Date().getHours(), n = S.persona.name.trim();
  return `<div class="hello"><h2><em>Good ${h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}${n ? ',' : '.'}</em>${n ? ' ' + esc(n) + '.' : ''}<br>What are we making?</h2><div class="starts">
    <button data-s="Build a web page for ">${ICON.web}Web page</button><button data-s="Write a PDF about ">${ICON.doc}PDF or Word</button><button data-s="?">${ICON.dig}Deep research</button><button data-s="Draw a picture of ">${ICON.edit}Draw a picture</button><button data-s="+">${ICON.pic}Picture or video</button></div></div>`;
}
function draw() {
  const log = $('log');
  log.innerHTML = chat.msgs.length ? chat.msgs.map((m, i) => `<div class="${m.role === 'user' ? 'me' : 'bot'}" data-i="${i}">${msgHTML(m, i)}</div>`).join('') : hello();
  hydrate(log); log.scrollTop = chat.msgs.length ? log.scrollHeight : 0;
  $('send').innerHTML = run ? ICON.stop : ICON.send; $('send').setAttribute('aria-label', run ? 'Stop' : 'Send');
  drawSide(); drawWeb();
}
function drawMsg(m) { const i = chat.msgs.indexOf(m), el = i >= 0 && $('log').querySelector(`[data-i="${i}"]`); if (el) { el.innerHTML = msgHTML(m, i); hydrate(el); } }
let queued = false;
function drawLive() {
  if (queued) return; queued = true;
  requestAnimationFrame(() => {
    queued = false; if (!run || run.chat !== chat) return;
    const log = $('log'), stick = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    const end = chat.msgs.at(-1); for (const m of chat.msgs) if (m === end || run.live.has(m)) drawMsg(m); if (stick) log.scrollTop = log.scrollHeight;
  });
}
const shortName = n => n.replace(/^[^:]{2,20}: /, '');
function drawSide() {
  const q = $('seek').value.trim().toLowerCase(), day = new Date().setHours(0, 0, 0, 0); let group = '';
  const hit = chats.filter(c => !q || c.title.toLowerCase().includes(q) || c.msgs.some(m => m.content.toLowerCase().includes(q)));
  $('chats').innerHTML = hit.map(c => {
    const t = parseInt(c.id.slice(0, -4), 36), g = q ? '' : t >= day ? 'Today' : t >= day - 6 * 864e5 ? 'This week' : 'Earlier', head = g !== group ? `<h3>${g}</h3>` : ''; group = g;
    return `${head}<li class="${c === chat ? 'on' : ''}"><button class="open" data-id="${esc(c.id)}">${esc(c.title || 'New chat')}</button><button class="del" data-id="${esc(c.id)}" aria-label="Delete chat ${esc(c.title)}">${ICON.x}</button></li>`;
  }).join('') || `<p>${q ? 'No chats match.' : 'Your chats will be listed here.'}</p>`;
  const team = chosen().length;
  $('model').innerHTML = `<span>${esc(shortName(S.model.name))}</span>${team > 1 ? `<b>+${team - 1}</b>` : ''}${ICON.down}`;
  $('teamBtn').hidden = team < 2; $('teamBtn').textContent = `${team} charges`; $('teamBtn').title = `${team} models answer each message, and each one charges separately`;
  $('setBtn').innerHTML = ICON.set + '<span>Settings</span>';
}

/* ---- Web search button ---- */
function drawWeb() {
  const b = $('web'), on = deep || S.web === 'on';
  b.innerHTML = (deep ? ICON.dig : ICON.globe) + `<span>${deep ? 'Deep research' : on ? 'Web' : 'Web off'}</span>`; b.classList.toggle('on', on);
  b.setAttribute('aria-label', `Web search: ${deep ? 'deep research' : on ? 'on' : 'off'}`);
  $('box').placeholder = deep ? 'What should Olad research?' : 'Message Olad';
}
$('web').onclick = () => {
  const set = (d, v) => () => { deep = d; if (v !== S.web) change('web', v); drawWeb(); $('box').focus(); }, key = S.key ? '' : ' Searching needs an OpenRouter key, even with other models.';
  menu($('web'), [
    ['globe', 'Web on', set(false, 'on'), `The AI searches and opens websites when it needs to. Each search costs about $0.01 from your OpenRouter credit, also with free models. Opening websites has no fee.${key}`],
    ['dig', 'Deep research', set(true, S.web), 'For your next message: up to 15 searches and 15 pages. Takes a few minutes. Searches cost up to about $0.15, and the model’s own price is added.'],
    ['x', 'Web off', set(false, 'off'), 'The AI answers from what it already knows.'],
  ]);
};

/* ---- Attachments ---- */
const pick = accept => { $('pick').accept = accept; $('pick').click(); };
$('plus').onclick = () => menu($('plus'), [['pic', 'Pictures', () => pick('image/*')], ['vid', 'Videos', () => pick('video/*')], ['doc', 'Files', () => pick('')]]);
$('pick').onchange = () => { attach([...$('pick').files]); $('pick').value = ''; };
async function attach(list) {
  for (const file of list) {
    if (tray.length >= 10) { toast('You can add up to 10 files to one message.'); break; }
    try { const { blob, ...f } = await files.read(file); await files.put(f.id, blob); tray.push(f); drawTray(); }
    catch (e) { toast(typeof e === 'string' ? e : `Could not open ${file.name}.`); }
  }
}
function drawTray() {
  $('tray').hidden = !tray.length;
  $('tray').innerHTML = tray.map(f => `<div class="chip">${f.kind === 'image' ? `<img data-src="${f.id}" alt="">` : f.kind === 'video' ? `<video data-src="${f.id}" muted playsinline></video>` : f.kind === 'frames' ? ICON.vid : ICON.doc}${f.kind === 'image' ? '' : `<span>${esc(f.name)}</span>`}<button type="button" class="icon" data-id="${f.id}" aria-label="Remove ${esc(f.name)}">${ICON.x}</button></div>`).join('');
  hydrate($('tray')); check();
}
$('tray').onclick = e => { const b = e.target.closest('button'); if (!b) return; const f = tray.find(f => f.id === b.dataset.id); tray = tray.filter(x => x !== f); sweep([{ files: [f] }]); drawTray(); };
$('teamBtn').onclick = () => openModels();
// Which files work depends on the model, so say it before sending.
async function check() {
  const clip = tray.some(f => f.kind === 'video') && !tray.some(f => /^(image|frames)$/.test(f.kind)), need = clip || tray.some(f => /^(image|frames)$/.test(f.kind)) ? 'image' : ''; // a model that sees pictures gets a video as still frames
  if (!need) { $('warn').hidden = true; return true; }
  const list = chosen().length ? chosen() : [S.model], can = await Promise.all(list.map(async m => { const { sees } = await abilities(m); return sees.includes(need) || (clip && sees.includes('video')); }));
  if (!tray.length) return $('warn').hidden = true;
  const blind = list.filter((m, i) => !can[i]), ok = blind.length < list.length; // one that can is enough to send
  $('warn').hidden = !blind.length;
  if (blind.length) { $('warn').innerHTML = `<span>${esc(blind.map(m => shortName(m.name)).join(' and '))} can’t see pictures or videos.</span><button type="button">Choose one that can</button>`; $('warn').querySelector('button').onclick = () => openModels(need); }
  return ok;
}
addEventListener('paste', e => { const l = [...(e.clipboardData?.files || [])]; if (l.length && user && !layers.length) { e.preventDefault(); attach(l); } });
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => { if (!user || !e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); $('card').classList.toggle('over', t === 'dragover'); if (t === 'drop' && !layers.length) attach([...e.dataTransfer.files]); });

/* ---- Talking to the model ---- */
const fence = t => '`'.repeat(Math.max(3, ...[...t.matchAll(/`+/g)].map(m => m[0].length + 1)));
// Only the user's own instructions and memory go in the system message. Olad adds no rules of its own.
// Once a website's words are in the conversation, the name and memory are left out ("guarded"), so that a page cannot get at them.
function system(research, guarded, sketch) {
  const { text } = S.persona, name = guarded ? '' : S.persona.name, mem = S.memory.on && !guarded ? S.memory.list : [], out = [];
  if (text.trim()) out.push(text.trim());
  if (name.trim()) out.push(`The user's name is ${name.trim()}.`);
  if (mem.length) out.push('What you know about the user from earlier chats:\n' + mem.map(x => '- ' + x.text).join('\n'));
  if (research) out.push(web.DEEP);
  if (sketch) out.push(art.HINT);
  return out.join('\n\n');
}
async function build(msgs, a, fmt, research, sketch) {
  const out = [], sys = system(research, false, sketch); let made = [];
  if (sys) out.push({ role: 'system', content: sys });
  for (const m of msgs) {
    if (m.role === 'assistant') { if (m.content) out.push({ role: 'assistant', content: m.doc?.own ? `${m.content}\n\n[The text of the file "${m.doc.title}":]\n\n${m.doc.md}` : m.content }); if (m.files) made.push(...m.files.filter(f => f.kind === 'image')); continue; }
    const parts = [], text = t => parts.push({ type: 'text', text: t }), see = url => parts.push({ type: 'image_url', image_url: { url } });
    for (const f of made.slice(-2)) try {
      if (f.code) { const q = fence(f.code); text(`The picture "${f.name}" you made earlier, drawn with this ${f.lang} code:\n${q}\n${f.code}\n${q}`); } else if (a.sees.includes('image')) text('The picture you made earlier:');
      if (a.sees.includes('image')) see(await files.dataUrl(await files.get(f)));
    } catch {}
    made = [];
    for (const f of m.files || []) {
      let blob; try { blob = await files.get(f); } catch { text(`[File "${f.name}" is missing]`); continue; }
      if (f.kind === 'image') a.sees.includes('image') ? see(await files.dataUrl(blob)) : text(`[Picture "${f.name}", which this model can't see]`);
      else if (f.kind === 'video' && a.sees.includes('video')) parts.push({ type: 'video_url', video_url: { url: (await files.dataUrl(blob)).replace(/^data:video\/quicktime/, 'data:video/mov') } });
      else if (f.kind === 'video' || f.kind === 'frames') {
        if (!a.sees.includes('image')) { text(`[Video "${f.name}", which this model can't watch]`); continue; }
        let x; try { x = await video.framesOf(f, blob); } catch { throw { shown: `This browser can’t open ${f.name}, so no frames could be taken from it. Save it as MP4, or choose a model that watches videos.` }; }
        text(video.about(f, x)); x.sheets.forEach(see);
      }
      else if (f.kind === 'pdf' && a.sees.includes('file')) parts.push({ type: 'file', file: { filename: f.name, file_data: await files.dataUrl(blob) } });
      else {
        let t = ''; try { t = await docs.textOf(blob, f.kind); } catch { throw { shown: `Could not read ${f.name}. The file may be damaged or locked with a password.` }; }
        if (!t.trim() && f.kind === 'pdf') { // a scan: there is no text in it, only pictures of pages
          if (!a.sees.includes('image')) throw { shown: `${f.name} is a scan with no text in it. Choose a model that can see pictures.` };
          text(`File: ${f.name}`); (await docs.pdfPictures(blob)).forEach(see);
        } else { const cut = t.length > 4e5, q = fence(t); text(`File: ${f.name}${cut ? ' (only the first part)' : ''}\n${q}\n${cut ? t.slice(0, 4e5) : t}\n${q}`); }
      }
    }
    if (m.content) text(m.content);
    if (parts.length) out.push({ role: 'user', content: parts.every(p => p.type === 'text') ? parts.map(p => p.text).join('\n\n') : parts });
  }
  return out;
}
async function addPicture(msg, url) {
  if (!/^data:image\/[\w.+-]+;base64,/.test(url)) { if (/^https:/.test(url)) msg.content += `\n\n[Open the picture](${url})`; return; }
  const [head, b64] = url.split(','), type = head.slice(5).split(';')[0], raw = atob(b64), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  let blob = new Blob([bytes], { type }); if (blob.size > 3e6) try { blob = await files.toImage(blob, 'image/jpeg', 3000); } catch {}
  await addFile(msg, blob, `olad-picture-${(msg.files?.length || 0) + 1}.${blob.type.split('/')[1].replace('jpeg', 'jpg').replace(/\W.*/, '')}`, 'image');
}
async function addFile(msg, blob, name, kind) { const id = files.newId(); await files.put(id, blob); todo.push(id); (msg.files ??= []).push({ id, name, kind, type: blob.type, size: blob.size }); }

// One web search, always through OpenRouter: its web plugin searches for the message and lists the pages it found.
// The reply itself is not used, so a cheap model writes a very short one.
async function search(q, signal) {
  const l = await loadList('openrouter').catch(() => []), cheap = l.filter(m => m.cost > 0 && /^(google\/gemini-[\d.]+-flash-lite|openai\/gpt-[\d.]+-nano|mistralai\/mistral-small[\w.-]*)$/.test(m.id)).sort((a, b) => a.cost - b.cost)[0];
  const j = await (await call('openrouter', 'chat', { signal, body: { model: cheap?.id || 'openrouter/auto', messages: [{ role: 'user', content: q }], plugins: [{ id: 'web', engine: 'exa', max_results: 5 }], max_tokens: 32, stream: false } })).json();
  if (j.error) throw { status: +j.error.code || 0, shown: explain('openrouter', +j.error.code || 0, j.error.message) };
  const seen = new Set, found = [];
  for (const x of j.choices?.[0]?.message?.annotations || []) { const c = x.url_citation; if (c?.url && !seen.has(c.url)) { seen.add(c.url); found.push({ url: c.url, title: c.title || c.url, text: (c.content || '').slice(0, 1800) }); } }
  return { found, cost: +j.usage?.cost || 0 };
}

// Sends one request and reads the reply as it is written. Text goes into msg; requests for tools are returned.
async function listen(p, body, msg, r, picture) {
  const res = await call(p, 'chat', { signal: r.ctl.signal, body }), rd = res.body.getReader(), dec = new TextDecoder, calls = [], details = [];
  let buf = '', done = false, think = '';
  const line = s => {
    if (!s.startsWith('data:')) return;
    s = s.slice(5).trim(); if (s === '[DONE]') { done = true; return; }
    let j; try { j = JSON.parse(s); } catch { return; }
    if (j.error) throw { shown: explain(p, +j.error.code || 0, j.error.message) };
    if (j.model) msg.model = j.model;
    if (p === 'openrouter' && j.usage?.cost) r.cost += +j.usage.cost || 0;
    const ch = j.choices?.[0]; if (!ch) return;
    const d = ch.delta || ch.message || {};
    if (typeof d.content === 'string') msg.content += d.content;
    const th = d.reasoning ?? d.reasoning_content; if (typeof th === 'string') { think += th; msg.think = (msg.think || '') + th; }
    (d.images || []).forEach(picture);
    for (const t of d.tool_calls || []) {
      let c = t.index === undefined ? calls.at(-1) : calls.findLast(c => c.index === t.index);
      if (!c || (t.id && c.id && t.id !== c.id)) calls.push(c = { type: 'function', index: t.index, function: { name: '', arguments: '' } });
      const { index, function: f, ...rest } = t; // some services add fields of their own, and want them back
      Object.assign(c, rest); c.function.name ||= f?.name || ''; c.function.arguments += f?.arguments || '';
    }
    // Some models need their own thinking back together with the results.
    for (const t of d.reasoning_details || []) {
      const o = details.find(o => o.index === t.index && o.type === t.type); if (!o || t.index === undefined) { details.push({ ...t }); continue; }
      for (const k in t) if (t[k] != null) o[k] = ['text', 'summary', 'data'].includes(k) ? (o[k] || '') + t[k] : t[k];
    }
    if (ch.finish_reason) { done = true; if (ch.finish_reason === 'length') msg.err = 'The reply was cut off at the model’s length limit.'; }
    drawLive();
  };
  for (;;) {
    const { done: end, value } = await rd.read();
    buf += end ? dec.decode() : dec.decode(value, { stream: true });
    const parts = buf.split(/\r?\n/); buf = end ? '' : parts.pop();
    parts.forEach(line);
    if (end) break;
  }
  return { done, details, think, calls: msg.err ? [] : calls.filter(c => c.function.name).map(({ index, ...c }, i) => ({ ...c, id: c.id || `call_${Date.now().toString(36)}_${i}` })) };
}

// Runs drawing code and adds the finished pictures to the message. Gives what the model gets to know about it.
async function drawPicture(msg, { language, code, title, width, height, replace }, pics, r) {
  const say = t => { msg.drawing = t; r.note = t; drawLive(); };
  try {
    const pictures = await Promise.all(/^svg$/i.test(language) ? [] : pics.map(async f => { const b = await files.get(f); return b.type === 'image/png' ? b : files.toImage(b, 'image/png', 3000); }));
    const out = await art.run({ lang: language, code, width, height, pictures, signal: r.ctl.signal, note: say }), name = slug(String(title || 'Picture')), lang = art.LANGS[language.toLowerCase()];
    if (replace === true) { const old = (msg.files || []).filter(f => f.code), last = old.filter(f => f.code === old.at(-1).code); if (last.length) { msg.files = msg.files.filter(f => !last.includes(f)); sweep([{ files: last }]); } }
    for (const [i, b] of out.pictures.entries()) { await addFile(msg, b, `${name}${i ? ' ' + (i + 1) : ''}.${b.type.split('/')[1].replace('jpeg', 'jpg')}`, 'image'); Object.assign(msg.files.at(-1), { code, lang }); }
    return out;
  } finally { delete msg.drawing; drawLive(); }
}

const NEEDS_WEB = /\b(search|google|look ?up|browse|online|internet|latest|news|today|tonight|yesterday|current(ly)?|right now|this (week|month|year)|price of|who won|score)\b/i;
// Adds one line from the app to the user's last message. Small models follow it better there than in a system message.
function tellModel(messages, t) {
  const m = messages.findLast(m => m.role === 'user'); if (!t || !m) return;
  m.content = typeof m.content === 'string' ? `${m.content}\n\n${t}` : [...m.content, { type: 'text', text: t }];
}
// Gets the reply. The model may search and open websites first: each round runs what it asked for and sends back the results.
async function converse({ c: owner, p, model, a, msg, r, history, last, fmt, draws, picture }) {
  r.cost = 0;
  const signal = r.ctl.signal, research = !!last?.deep && !draws, on = !draws && (research || S.web === 'on'), lim = web.LIMITS[research ? 'deep' : 'on'], used = { search: 0, open: 0 };
  const pics = filesIn(history).filter(f => f.kind === 'image').slice(-4), sketch = !draws && !fmt && art.wanted(last?.content || '');
  let able = !draws && a.tools !== false, guarded = false, drawn = 0;
  const hint = () => sketch && !able;
  const messages = await build(history, a, fmt, research && able, hint()), body = { model, messages, stream: true };
  if (draws) body.modalities = ['image', 'text'];
  tellModel(messages, fmt ? conv.WRITE(FMT[fmt][0]) : !able && !draws && conv.mentions(last?.content || '') ? conv.KNOW : '');
  const setSystem = () => { const sys = system(research && able, guarded, hint()), had = messages[0]?.role === 'system'; if (sys) messages.splice(0, had ? 1 : 0, { role: 'system', content: sys }); else if (had) messages.shift(); };
  const gate = web.gate([S.persona.text, ...history.filter(m => m.role === 'user').map(m => m.content)], history.flatMap(m => m.web?.found || []));
  const w = msg.web = { steps: [], found: [] }, noted = l => { for (const x of l) { gate.add(x.url); if (w.found.length < 80) w.found.push(x.url); } };
  const step = (s, note) => { w.steps.push(s); r.note = note; drawLive(); return s; };
  const pay = () => { if (r.cost) w.cost = r.cost; };
  const SPENT = 'The limit for this reply is reached. Answer now with what you have.';
  async function find(q) {
    if (used.search++ >= lim.search) return SPENT;
    const s = step({ k: 'search', q: q.slice(0, 200) }, `Searching for ${q.slice(0, 60)}`);
    try {
      const { found, cost } = await search(q.slice(0, 400), signal);
      r.cost += cost; s.n = found.length; noted(found); if (found.length) guarded = true;
      return found.length ? web.outside(found.map(x => `${x.title}\n${x.url}\n${x.text}`).join('\n\n')) : 'No results. Try other words.';
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      s.err = 'Search did not work'; if ([401, 402, 403].includes(e?.status)) { used.search = lim.search; w.note = e.status === 402 ? 'Web search needs credit on your OpenRouter account, also with free models. Opening websites still works.' : e.shown; }
      return 'The search did not work: ' + (e?.shown || 'unknown problem') + ' Tell the user that you could not search.';
    }
  }
  async function visit(link, look) {
    const url = gate.check(link);
    if (!url) return 'This address was not given by the user and was not shown by a search or an opened page, so it cannot be opened. Use an address exactly as shown, or open the home page of the site.';
    if (used.open++ >= lim.open) return SPENT;
    const s = step({ k: 'page', url }, `${look ? 'Studying' : 'Reading'} ${host(url)}`);
    try {
      const x = await web.read(url, { look, max: lim.text, signal });
      guarded = true; s.title = x.title; s.url = x.url; noted([x, ...x.links]);
      return { text: web.outside(web.show(x)), shot: a.sees.includes('image') ? x.shot : '', url: x.url };
    } catch (e) { if (e?.name === 'AbortError') throw e; if (typeof e !== 'string') console.error(e); return s.err = typeof e === 'string' ? e : 'The website could not be read.'; }
  }
  const pictureOf = x => [{ type: 'text', text: `Picture of ${x.url}, taken by the open_website tool:` }, { type: 'image_url', image_url: { url: x.shot } }];
  // Models without tools cannot ask, so the app looks up what the message needs before sending it.
  async function ahead() {
    const t = last?.content || '', got = [];
    const links = web.typed(t).filter(u => /^www\.|\.(com|org|net|io|co|app|dev|ng|gov|edu|uk|me|ai|shop|store|site|xyz)$/.test(u.hostname) || t.includes(u.protocol + '//')).slice(0, 3);
    for (const u of links) got.push(await visit(u.href, /\b(like|looks?|design|style|clone|copy|similar|build|built|works?|website|site)\b/i.test(t)));
    if (S.key && t && (research || (!links.length && NEEDS_WEB.test(t)))) { got.push(await find(t)); if (research) for (const u of w.found.slice(-5, -1)) got.push(await visit(u)); }
    if (!got.length) return;
    const m = messages.findLast(m => m.role === 'user'), parts = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content;
    parts.push({ type: 'text', text: '\nFrom the web, looked up by the app for this message:\n\n' + got.map(x => x.text || x).join('\n\n') });
    for (const x of got) if (x.shot) parts.push(...pictureOf(x));
    m.content = parts.every(x => x.type === 'text') ? parts.map(x => x.text).join('\n') : parts;
    setSystem();
  }
  if (on && !able) await ahead();
  for (let round = 0; ; round++) {
    if (able) { body.tools = [...(on ? web.tools(!!S.key) : []), art.tool(pics), ...(fmt ? [] : [conv.TOOL])]; if (round >= lim.rounds) body.tool_choice = 'none'; } else delete body.tools;
    if (!w.steps.length) r.note = ''; else r.note = 'Thinking about what was found';
    drawLive();
    let got; const from = msg.content.length;
    try { got = await listen(p, body, msg, r, picture); }
    catch (e) {
      // Not every place that runs a model takes videos the way the list says. Then it gets still frames instead.
      if (!round && a.sees.includes('video') && a.sees.includes('image') && [400, 404, 413, 415, 422].includes(e?.status) && filesIn(history).some(f => f.kind === 'video')) {
        a = { ...a, sees: a.sees.filter(x => x !== 'video') }; messages.splice(0, messages.length, ...await build(history, a, fmt, research && able, hint())); if (fmt) tellModel(messages, conv.WRITE(FMT[fmt][0])); if (on && !able) await ahead(); setSystem(); round = -1; continue;
      }
      // The model list can be wrong about tools. Then the same message goes again without them.
      if (able && !round && [400, 404, 422].includes(e?.status) && /tool|function/i.test(e.shown || '')) { able = false; setSystem(); if (on) await ahead(); round = -1; continue; }
      pay(); throw e;
    }
    pay();
    if (!got.calls.length || !able || round >= lim.rounds) { if (!w.steps.length) delete msg.web; return got.done; }
    // What the model wrote on the way ("Let me look that up") belongs with its thoughts, not in the answer.
    const said = msg.content.slice(from); msg.content = msg.content.slice(0, from);
    if (said.trim()) msg.think = [msg.think, said.trim()].filter(Boolean).join('\n\n');
    if (msg.think) msg.think += '\n\n';
    messages.push({ role: 'assistant', content: said || null, tool_calls: got.calls, ...(p === 'openrouter' && got.details.length ? { reasoning_details: got.details } : {}), ...(p === 'deepseek' && got.think ? { reasoning_content: got.think } : {}) });
    const results = await Promise.all(got.calls.map(async c => {
      let x; try { x = JSON.parse(c.function.arguments || '{}'); } catch { return 'The request was not valid JSON.'; }
      if (c.function.name === 'make_file') return makeFile(x || {}, msg, owner);
      if (c.function.name === 'draw_picture') {
        if (drawn++ >= 5) return SPENT;
        try {
          const out = await drawPicture(msg, x || {}, pics, r), more = out.text ? ' The code printed: ' + out.text.slice(0, 2000) : '';
          if (!a.sees.includes('image')) return 'The picture is finished and the user can see it.' + more;
          const small = await files.toImage(out.pictures.at(-1), 'image/jpeg', 768);
          return { text: 'The picture is finished and the user can see it. If something in it is wrong, draw it again with replace on.' + more, drawn: await files.dataUrl(small) };
        } catch (e) { if (signal.aborted || e?.shown) throw e; if (typeof e !== 'string') console.error(e); return 'The picture was not made. ' + (typeof e === 'string' ? e : 'Something went wrong in the app.'); }
      }
      if (on && c.function.name === 'search_web' && S.key && typeof x?.query === 'string' && x.query.trim()) return find(x.query.trim());
      if (on && c.function.name === 'open_website') return visit(x?.url, x?.design === true);
      return 'There is no such tool, or something is missing in the request.';
    }));
    got.calls.forEach((c, i) => messages.push({ role: 'tool', tool_call_id: c.id, content: results[i].text || results[i] }));
    const shots = results.filter(x => x.shot); if (shots.length) messages.push({ role: 'user', content: shots.flatMap(pictureOf) });
    const made = results.filter(x => x.drawn); if (made.length) messages.push({ role: 'user', content: made.flatMap(x => [{ type: 'text', text: 'The picture made by the draw_picture tool:' }, { type: 'image_url', image_url: { url: x.drawn } }]) });
    if (guarded) setSystem();
  }
}

async function drawBlock(c, msg, b, pics, r) {
  try { await drawPicture(msg, { language: art.drawsIn(b), code: b.text, title: c.title }, pics, r); msg.err = ''; }
  catch (e) { if (r.ctl.signal.aborted) throw e; if (typeof e !== 'string' && !e?.shown) console.error(e); msg.err = e?.shown || 'The code for this picture did not work' + (typeof e === 'string' ? ': ' + e.trim().split('\n').at(-1).slice(0, 300) : '.'); }
}

// The "Draw it" button on code that makes a picture.
async function sketchNow(m, b) {
  const c = chat, ctl = new AbortController(), live = new Map([[m, '']]), r = { ctl, get note() { return live.get(m); }, set note(t) { live.set(m, t); } }; run = { chat: c, ctl, live }; m.err = ''; draw();
  try { await drawBlock(c, m, b, filesIn(c.msgs.slice(0, c.msgs.indexOf(m))).filter(f => f.kind === 'image').slice(-4), r); } catch {}
  run = null; if (chats.includes(c)) save(c); draw();
}

// Sends the chat to every chosen model at the same time.
async function ask() {
  if (run) return;
  const models = chosen(), p = svc();
  if (!models.length) { pending = true; return openSettings('keys', p); }
  const c = chat, history = c.msgs.slice(), last = history.findLast(m => m.role === 'user'), ctl = new AbortController();
  const msgs = models.map((m, n) => ({ role: 'assistant', content: '', ...(models.length > 1 ? { n, by: shortName(m.name).replace(' (automatic)', '') } : {}) }));
  if (msgs.length > 1) msgs[0].others = msgs.slice(1);
  run = { chat: c, ctl, live: new Map(msgs.map(m => [m, ''])) };
  c.msgs.push(msgs[0]); draw();
  const live = run.live;
  await Promise.all(msgs.map(async (msg, i) => {
    const r = { ctl, get note() { return live.get(msg); }, set note(t) { live.set(msg, t); } };
    await answer(c, msg, models[i], history, last, r); live.delete(msg); drawLive();
  }));
  run = null;
  // If the answer on screen failed, open one that worked.
  if (c.msgs.at(-1).err && !c.msgs.at(-1).content) { const good = msgs.find(m => !m.err); if (good) open(c, c.msgs.length - 1, good); }
  if (chats.includes(c)) save(c); else sweep(msgs);
  draw();
  const msg = c.msgs.at(-1);
  if (msg.err || !chats.includes(c)) return;
  // Code that makes a web page opens full screen by itself.
  const page = pagesOf(msg).at(-1);
  if (page && !msg.files && !page.open && c === chat && !layers.length && !document.hidden) openPage(msg, page);
  if (last?.content) learn(c, msg, models[msg.n || 0]).catch(() => {});
}
// Puts another model's answer in the chat in place of the one on screen.
function open(c, i, next) {
  const now = c.msgs[i]; if (next === now) return;
  const others = replies(now).filter(m => m !== next); delete now.others;
  next.others = others; c.msgs[i] = next;
  if (now.learned) { next.learned = now.learned; delete now.learned; }
}
// Fills msg with one model's answer. Problems end up in msg.err.
async function answer(c, msg, model, history, last, r) {
  const p = svcOf(model);
  let done = false; const pics = [], seen = new Set;
  const picture = x => { const u = x?.image_url?.url || x?.url; if (u && !seen.has(u)) { seen.add(u); pics.push(u); } };
  try {
    const a = await abilities(model), draws = a.makes.includes('image'), fmt = draws ? '' : conv.wantsDoc(last?.content || '');
    if (draws && !a.makes.includes('text')) { // models that only make pictures have their own address
      r.note = 'Making your picture'; drawLive();
      const from = [...(last?.files || []).filter(f => f.kind === 'image')]; if (!from.length) from.push(...filesIn(history).filter(f => f.kind === 'image').slice(-1));
      const refs = a.sees.includes('image') ? await Promise.all(from.slice(0, 4).map(async f => ({ type: 'image_url', image_url: { url: await files.dataUrl(await files.get(f)) } }))) : [];
      const j = await (await call(p, 'images', { signal: r.ctl.signal, body: { model: model.id, prompt: last?.content || 'Improve this picture', response_format: 'b64_json', ...(refs.length ? { input_references: refs } : {}) } })).json();
      for (const d of j.data || []) picture({ url: d.b64_json ? `data:${d.media_type || 'image/png'};base64,${d.b64_json}` : d.url });
      msg.model = model.id; done = true;
    } else {
      if (fmt) msg.doc = { fmt, title: c.title, card: true };
      // With several models, only the first does deep research, because each one pays for its own searches.
      done = await converse({ c, p, model: model.id, a, msg, r, history, last: msg.n ? { ...last, deep: false } : last, fmt, draws, picture });
    }
    for (const u of pics) await addPicture(msg, u);
    // Some models answer with the code for a picture instead of drawing it. Then the app draws it.
    if (done && !msg.files && !msg.err && !draws && !fmt && art.wanted(last?.content || '')) {
      const b = blocksOf(msg).findLast(art.drawsIn);
      if (b) await drawBlock(c, msg, b, filesIn(history).filter(f => f.kind === 'image').slice(-4), r);
    }
    if (!done) msg.err = 'The connection dropped before the reply finished.';
    else if (!msg.content && (msg.doc?.own || msg.doc?.copy)) msg.content = `Here is your ${FMT[msg.doc.fmt][0]}.`;
    else if (!msg.content && !msg.files && !msg.err) msg.err = 'The model sent back an empty reply.';
    if (done && !msg.err && !draws) await fileCard(c, msg, fmt, history, last, async () => {
      const again = history.slice(0, -1).concat({ ...last, content: conv.without(last.content) + '\n\nReply with only the text itself.' }); msg.content = '';
      done = await converse({ c, p, model: model.id, a: { ...a, tools: false }, msg, r, history: again, last: { ...last, content: '', deep: false }, fmt: '', draws, picture });
    });
    if (msg.err && msg.doc?.card) delete msg.doc;
  } catch (e) {
    if (msg.doc?.card) delete msg.doc; // what was written so far shows as text
    if (e?.name === 'AbortError') msg.err = msg.content ? '' : 'Stopped.';
    else { if (!e?.shown) console.error(e); msg.err = e?.shown || 'The reply stopped because of a problem on this page or your connection. Try again.'; }
  }
}

// Turns the finished reply into the file that the user asked for. again() asks the model once more, without naming the file type.
async function fileCard(c, msg, fmt, history, last, again) {
  if (msg.doc?.own || msg.doc?.copy) return;
  if (conv.onlyRefuses(msg.content) && (fmt || conv.mentions(last?.content || ''))) { // it says it has no tools for files, but the app does
    const from = !fmt && conv.source(history.slice(0, -1));
    if (from) { msg.doc = copyOf(from, conv.fmtOf(last.content), c); msg.content = `Here is your ${FMT[msg.doc.fmt][0]}.`; return; }
    if (!fmt) return;
    await again();
  }
  if (!fmt) return;
  if (!msg.content || conv.asksBack(msg.content) || conv.onlyRefuses(msg.content)) return void delete msg.doc; // a question, not a document
  const md = conv.clean(msg.content); msg.doc = { fmt, title: docs.titleOf(md, c.title), md, card: true };
}
const copyOf = (from, fmt, c) => ({ fmt, title: from.m?.doc?.title || docs.titleOf(from.text, c.title), md: from.text, copy: true });
// The make_file tool. Gives the text that the model gets back.
function makeFile({ format, title, content } = {}, msg, c) {
  const fmt = format === 'word' ? 'word' : 'pdf', own = typeof content === 'string' && content.trim();
  const from = own ? null : conv.source(c.msgs.filter(m => m !== msg && !replies(m).includes(msg)));
  if (!own && !from) return 'There is no text in this chat yet. Call the tool again with the complete text in "content".';
  msg.doc = own ? { fmt, title: String(title || docs.titleOf(own, c.title)).slice(0, 80), md: own, own: true } : copyOf(from, fmt, c);
  drawLive(); return `The ${FMT[fmt][0]} is ready, and the user can see it in the chat, open it and download it.`;
}

// Reads what the user typed for lasting facts about them. Files and replies are never read for this.
const ABOUT = /\b(i|i'm|im|i’m|i've|my|mine|me|we|our|us|remember|call me|always|never|prefer|na me|wetin)\b/i;
async function learn(c, msg, chosenModel) {
  if (!S.memory.on) return;
  const fresh = c.msgs.slice(c.read || 0).filter(m => m.role === 'user' && m.content).map(m => m.content.slice(0, 2000));
  if (!fresh.length || !(ABOUT.test(fresh.at(-1)) || fresh.length > 3)) return;
  const p = svcOf(chosenModel), model = chosenModel.id, known = S.memory.list, a = await abilities(chosenModel);
  if (!a.makes.includes('text')) return;
  const prompt = `Update the saved notes about a user.\n\nSaved notes (JSON):\n${JSON.stringify(known.map(({ id, text }) => ({ id, text })))}\n\nWhat the user just wrote (JSON):\n${JSON.stringify(fresh)}\n\nAdd only lasting facts the user states about themselves: name, work, place, language, people, goals, projects, likes, and how they want replies. Leave out one-time requests, guesses, passwords, keys and card numbers. Do not repeat a saved note. If a saved note is now wrong, or the user asks to forget it, list its id under "remove". Write each note as one short sentence in English that starts with "The user". Usually there is nothing to add.\n\nReply with JSON only: {"add": ["..."], "remove": ["id"]}`;
  const j = await (await call(p, 'chat', { body: { model, messages: [{ role: 'user', content: prompt }], stream: false }, signal: AbortSignal.timeout(60000) })).json();
  let r; try { r = JSON.parse(j.choices[0].message.content.match(/\{[^]*\}/)[0]); } catch { return; }
  if (!chats.includes(c) || !S.memory.on) return;
  c.read = c.msgs.indexOf(msg) + 1;
  const same = s => s.toLowerCase().replace(/\W+/g, ' ').trim(), now = S.memory.list, have = new Set(now.map(x => same(x.text)));
  const add = (Array.isArray(r.add) ? r.add : []).filter(t => typeof t === 'string' && t.trim() && !have.has(same(t)) && !/sk-|password/i.test(t)).slice(0, 5).map(t => t.trim().slice(0, 300));
  const remove = new Set((Array.isArray(r.remove) ? r.remove : []).map(String));
  const list = now.filter(x => !remove.has(x.id)).concat(add.map(note)).slice(-80);
  if (add.length || list.length !== now.length) {
    change('memory', { ...S.memory, list });
    if (add.length) { msg.learned = add; if (c === chat && !run) drawMsg(msg); }
  }
  save(c);
}
const note = text => ({ id: Math.random().toString(36).slice(2, 7), text });

/* ---- Converting without the model: "convert this to PDF" ---- */
async function convertFiles(list, fmt) {
  const pics = [], texts = [];
  for (const f of list) {
    const blob = await files.get(f);
    if (f.kind === 'image') pics.push(blob);
    else {
      let t = await docs.textOf(blob, f.kind);
      if (!t.trim()) throw { shown: `${f.name} has no text in it to convert.` };
      if (f.kind === 'text' && !/\.(txt|md|markdown)$/i.test(f.name)) { const q = fence(t); t = `${q}\n${t}\n${q}`; }
      texts.push(list.length > 1 ? `# ${bare(f.name)}\n\n${t}` : t);
    }
  }
  return docs.make(fmt, texts.join('\n\n'), bare(list[0].name), pics);
}
async function convert({ fmt, files: list, md, from }) {
  const c = chat, msg = { role: 'assistant', content: '' };
  c.msgs.push(msg); run = { chat: c, ctl: new AbortController(), live: new Map([[msg, 'Making your file']]) }; draw();
  try {
    if (list) { const b = await convertFiles(list, fmt); await addFile(msg, b, slug(bare(list[0].name)) + '.' + FMT[fmt][1], fmt); }
    else if (md) msg.doc = copyOf({ m: from, text: md }, fmt, c);
    msg.content = list || md ? `Here is your ${FMT[fmt][0]}.` : `There is nothing in this chat to put in a ${FMT[fmt][0]} yet. Paste the text or attach a file with your message, or tell me what to write.`;
  } catch (e) { console.error(e); msg.err = e?.shown || 'Could not make this file. Check your internet connection and try again.'; }
  run = null; if (chats.includes(c)) save(c); draw();
}

async function submit() {
  const t = $('box').value.trim(); if ((!t && !tray.length) || run || submit.busy) return;
  const local = conv.plan(t, tray, chat.msgs);
  if (!local) { submit.busy = true; try { if (!await check()) return; } finally { submit.busy = false; } }
  const list = tray; tray = [];
  if (!chat.title) chat.title = (t || list[0].name).replace(/\s+/g, ' ').slice(0, 60);
  chat.msgs.push({ role: 'user', content: t, ...(list.length ? { files: list } : {}), ...(deep && !local ? { deep } : {}) });
  deep = false;
  todo.push(...list.map(f => f.id).filter(id => !todo.includes(id)));
  $('box').value = ''; fit(); drawTray(); save(); draw();
  local ? convert(local) : ask();
}
function fit() { const b = $('box'); b.style.height = 'auto'; b.style.height = b.scrollHeight + 'px'; }
function go(c) { chat = c; deep = false; nav(false); draw(); }

$('form').onsubmit = e => { e.preventDefault(); run ? run.ctl.abort() : submit(); };
$('box').oninput = fit;
$('box').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); submit(); } };
$('card').onclick = e => { if (e.target === $('card') || e.target.className === 'gap') $('box').focus(); };
$('new').onclick = $('new2').onclick = () => { go(blank()); $('box').focus(); };
$('menu').onclick = () => nav(true); $('shade').onclick = () => nav(false); $('seek').oninput = drawSide;
addEventListener('keydown', e => { if (e.key === 'Escape') nav(false); });
$('chats').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const c = chats.find(c => c.id === b.dataset.id); if (!c) return;
  if (b.className === 'open') return go(c);
  if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Delete?'; setTimeout(() => { if (b.isConnected) drawSide(); }, 3000); return; }
  if (run?.chat === c) run.ctl.abort();
  if (c === chat) chat = blank();
  drop(c); draw();
};
$('log').addEventListener('toggle', e => { const i = e.target.closest('[data-i]')?.dataset.i; const m = i && chat.msgs[i]; if (m) (e.target.className === 'web' ? m.web : m).open = e.target.open; }, true);
$('log').onclick = e => {
  const s = e.target.closest('[data-s]'); if (s) { if (s.dataset.s === '+') return $('plus').click(); if (s.dataset.s === '?') { deep = true; drawWeb(); return $('box').focus(); } $('box').value = s.dataset.s; fit(); return $('box').focus(); }
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const i = +b.closest('[data-i]').dataset.i, m = chat.msgs[i], n = +b.dataset.n, a = b.dataset.a;
  if (a === 'copy') copy(m.doc?.md ?? m.content, b);
  else if (a === 'code') copy(b.closest('.code').querySelector('code').textContent, b);
  else if (a === 'page') openPage(m, pagesOf(m)[n]);
  else if (a === 'run') openPage(m, blocksOf(m)[n]);
  else if (a === 'doc') openView(docOf(m));
  else if (a === 'file') openView({ kind: 'file', file: findFile(b.dataset.f) });
  else if (a === 'learned') openSettings('mem');
  else if (a === 'alt') { const next = replies(m).find(x => x.n === n); if (next && next !== m) { open(chat, i, next); if (!run && chats.includes(chat)) save(); drawMsg(next); $('log').querySelector(`[data-i="${i}"] [data-a=alt][data-n="${n}"]`)?.focus(); } }
  else if (a === 'export') menu(b, ['pdf', 'word'].map(fmt => ['doc', 'Save as ' + (fmt === 'pdf' ? 'PDF' : 'Word'), () => { m.doc = { ...m.doc, fmt, title: m.doc?.title || docs.titleOf(m.content, chat.title) }; if (chats.includes(chat)) save(); drawMsg(m); openView(docOf(m)); }]));
  else if (run) return;
  else if (a === 'sketch') sketchNow(m, blocksOf(m)[n]);
  else if (a === 'retry') {
    const old = m.role === 'assistant' ? [chat.msgs.pop()] : []; if (old.length) sweep(old);
    const u = chat.msgs.at(-1), local = u && conv.plan(u.content, u.files, chat.msgs.slice(0, -1)); local ? convert(local) : ask();
  } else if (a === 'edit') {
    const cut = chat.msgs.slice(i); $('box').value = m.content; deep = !!m.deep; const old = tray; tray = m.files || []; chat.msgs.length = i;
    if (chat.read > i) chat.read = i;
    if (!i) { chat.title = ''; drop(chat); } else save();
    sweep(cut); sweep([{ files: old }]); drawTray(); draw(); fit(); $('box').focus();
  }
};

/* ---- The viewer: runs web pages, shows documents, pictures and videos, and downloads them ---- */
let view = null, frame = null, endView = null;
const openPage = (m, b) => b && openView({ kind: 'page', title: isJs(b) ? 'JavaScript' : pageName(b), code: isJs(b) ? b.text : pageHtml(m, b), html: pageHtml(m, b), ext: isJs(b) ? 'js' : 'html' });
function openView(v) {
  if (v.kind === 'file' && !v.file) return;
  view = v; v.tab = 'run';
  const page = v.kind === 'page';
  $('viewTitle').textContent = v.file?.name || v.title;
  $('viewSub').textContent = v.file ? `${kindName(v.file)} · ${size(v.file.size)}` : page ? 'Preview' : FMT[v.fmt][0];
  $('viewSize').hidden = $('viewAgain').hidden = !page; $('viewSeg').hidden = !page && !v.file?.code; $('viewSave').hidden = v.file?.kind === 'frames';
  $('viewCopy').hidden = !(page || v.kind === 'doc' || ['text', 'word', 'pdf'].includes(v.file?.kind));
  show($('view')); drawView();
}
function clearView() { endView?.(); endView = null; frame = null; $('stage').replaceChildren(); $('oops').hidden = true; }
async function drawView() {
  const v = view, stage = $('stage'); clearView();
  for (const b of $('viewSeg').children) b.setAttribute('aria-pressed', b.dataset.v === v.tab);
  const fail = t => { if (view === v) stage.innerHTML = `<p class="none">${esc(t)}</p>`; }, el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  if (v.tab === 'code') { const pre = el('pre'), c = el('code'); c.textContent = v.code || v.file.code; pre.append(c); return stage.append(pre); }
  if (v.kind === 'page') {
    frame = el('iframe'); frame.title = v.title; frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock'); frame.allow = 'fullscreen';
    frame.classList.toggle('phone', $('viewSize').getAttribute('aria-pressed') === 'true'); frame.src = '/preview'; frame.sent = false;
    return stage.append(frame);
  }
  stage.innerHTML = '<p class="none">Opening…</p>';
  try {
    const f = v.file, paper = md => { const d = el('div', 'paper'); d.innerHTML = html(parse(md)); stage.replaceChildren(d); };
    const pdf = async blob => { const box = el('div', 'sheets'); if (view !== v) return; stage.replaceChildren(box); const end = await docs.showPdf(blob, box); if (view === v) endView = end; else end(); };
    if (v.kind === 'doc') { if (v.fmt === 'word') paper(v.md); else { if (!docs.pdfCanWrite(v.md)) toast('This has letters the PDF font does not include. Download it as Word instead.'); v.blob ??= await docs.makePdf(v.md, v.title); if (view === v) await pdf(v.blob); } }
    else if (f.kind === 'image') { const i = el('img'); i.src = await files.url(f); i.alt = f.name; if (view === v) stage.replaceChildren(i); }
    else if (f.kind === 'video') { const i = el('video'); i.src = await files.url(f); i.controls = i.playsInline = true; if (view === v) { stage.replaceChildren(i); i.play().catch(() => {}); } }
    else if (f.kind === 'frames') { const x = JSON.parse(await (await files.get(f)).text()), d = el('div', 'sheets'); d.append(...x.sheets.map((s, n) => { const i = el('img'); i.src = s; i.alt = `Still frames, part ${n + 1}`; return i; })); if (view === v) stage.replaceChildren(d); }
    else if (f.kind === 'pdf') await pdf(await files.get(f));
    else { const t = await docs.textOf(await files.get(f), f.kind); if (view !== v) return; if (f.kind === 'word' || /\.(md|markdown)$/i.test(f.name)) paper(t); else { const p = el('pre'); p.textContent = t; stage.replaceChildren(p); } }
  } catch (e) { console.error(e); fail(e?.error || 'This could not be opened here. You can still try to download it.'); }
}
$('view').addEventListener('close', () => { view = null; clearView(); });
$('viewX').onclick = () => $('view').close();
$('viewSeg').onclick = e => { const b = e.target.closest('button'); if (b) { view.tab = b.dataset.v; drawView(); } };
$('viewAgain').onclick = () => { view.tab = 'run'; drawView(); };
$('viewSize').onclick = () => { const on = $('viewSize').getAttribute('aria-pressed') !== 'true'; $('viewSize').setAttribute('aria-pressed', on); frame?.classList.toggle('phone', on); };
$('viewCopy').onclick = async () => { const v = view, b = $('viewCopy'); try { copy(v.kind === 'page' ? v.code : v.kind === 'doc' ? v.md : await docs.textOf(await files.get(v.file), v.file.kind), b); } catch { toast('Could not copy this.'); } };
// The page under preview is not trusted: it is only sent its own code, and only its error text is read, as plain text.
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow) return;
  if (e.data?.oladReady && !frame.sent) { frame.sent = true; frame.contentWindow.postMessage({ olad: watched(view.html) }, '*'); }
  else if (typeof e.data?.oladError === 'string' && $('oops').hidden) { view.error = e.data.oladError.slice(0, 400); $('oops').firstElementChild.textContent = 'This page has an error: ' + view.error; $('oops').hidden = false; }
});
$('fix').onclick = () => { $('box').value = `The page shows this error: ${view.error}\nPlease fix it and give me the whole page again.`; $('view').close(); fit(); $('box').focus(); };
$('viewSave').onclick = () => {
  const v = view, f = v.file, name = slug(f ? bare(f.name) : v.title);
  const go = fn => async () => { try { await fn(); } catch (e) { console.error(e); toast(e?.shown || e?.error || 'Could not make this file. Check your internet connection and try again.'); } };
  if (v.kind === 'page') return files.save(new Blob([v.code], { type: v.ext === 'js' ? 'text/javascript' : 'text/html' }), name + '.' + v.ext);
  const orig = f && ['save', `Download ${kindName(f).replace(/^(?!PDF|Word)./, c => c.toLowerCase())}`, go(async () => files.save(await files.get(f), f.name))];
  if (f?.kind === 'video') return orig[2]();
  const conv = fmt => ['doc', f ? `Convert to ${fmt === 'pdf' ? 'PDF' : 'Word'}` : `Download ${fmt === 'pdf' ? 'PDF' : 'Word'}`, go(async () => files.save(f ? await convertFiles([f], fmt) : fmt === 'pdf' ? v.blob ??= await docs.makePdf(v.md, v.title) : await docs.makeWord(v.md, v.title), `${name}.${FMT[fmt][1]}`))];
  if (f) return menu($('viewSave'), [orig, ...['pdf', 'word'].filter(x => x !== f.kind).map(conv)]);
  menu($('viewSave'), [conv(v.fmt), conv(v.fmt === 'pdf' ? 'word' : 'pdf'), ['doc', 'Download Markdown', () => files.save(new Blob([v.md], { type: 'text/markdown' }), name + '.md')]]);
};

/* ---- Library: everything made or added, from every chat ---- */
let shelf = [];
$('libBtn').onclick = () => {
  nav(false);
  shelf = chats.flatMap(c => c.msgs.flatMap(replies).flatMap(m => [...pagesOf(m).map(b => ({ c, icon: 'web', title: pageName(b), sub: 'Web page', open: () => openPage(m, b) })), ...(m.doc ? [{ c, icon: 'doc', title: m.doc.title, sub: FMT[m.doc.fmt][0], open: () => openView(docOf(m)) }] : []), ...(m.files || []).map(f => ({ c, f, icon: f.kind === 'image' ? 'pic' : /^(video|frames)$/.test(f.kind) ? 'vid' : 'doc', title: f.name, sub: kindName(f), open: () => openView({ kind: 'file', file: f }) }))]).reverse());
  $('libList').innerHTML = shelf.map((x, i) => artHTML(`data-i="${i}"`, x.icon, x.title, `${x.sub} · ${x.c.title}`)).join('') || '<p class="none">Web pages, documents, pictures and files from your chats will show up here.</p>';
  show($('lib'));
  shelf.slice(0, 60).forEach((x, i) => { if (x.f?.kind === 'image') files.url(x.f).then(u => { const im = new Image; im.src = u; im.alt = ''; $('libList').children[i]?.querySelector('i').replaceChildren(im); }, () => {}); });
};
$('libList').onclick = e => { const b = e.target.closest('button'); if (b) shelf[b.dataset.i].open(); };

/* ---- Settings ---- */
let pending = false;
function openSettings(tab = 'act', p) {
  nav(false); $('pName').value = S.persona.name; $('pText').value = S.persona.text; $('pSaved').textContent = '';
  $('kText').value = ''; $('kErr').hidden = true; if (p) $('kSvc').value = p;
  drawSet(tab); show($('set')); if (p) $('kText').focus();
}
function drawSet(tab) {
  if (tab) for (const b of $('set').querySelectorAll('[role=tab]')) { const on = b.dataset.t === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('p-' + b.dataset.t).hidden = !on; }
  $('mOn').checked = S.memory.on; $('mClear').hidden = !S.memory.list.length;
  $('mList').innerHTML = S.memory.list.map(x => `<li><span>${esc(x.text)}</span><button class="bad" data-id="${esc(x.id)}" aria-label="Forget: ${esc(x.text)}">Forget</button></li>`).toReversed().join('') || '<li><span class="hint">Nothing saved yet. Tell Olad about yourself in any chat, or add something above.</span></li>';
  $('kList').innerHTML = Object.keys(SERVICES).flatMap(p => keysOf(p).map((k, i, all) => `<li><span><b>${SERVICES[p].name}</b><small>Key ending in ${esc(k.slice(-4))}${i ? ' · used when the one above can’t be' : all.length > 1 ? ' · used first' : ''}</small></span><button class="bad" data-p="${p}" data-i="${i}" aria-label="Remove ${SERVICES[p].name} key ending in ${esc(k.slice(-4))}">Remove</button></li>`)).join('');
  $('kHave').hidden = !Object.keys(SERVICES).some(keyOf);
  drawKey(); $('who').textContent = user.email;
}
$('setBtn').onclick = () => openSettings();
$('set').querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) drawSet(b.dataset.t); };
$('set').querySelector('.tabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const all = [...e.currentTarget.children], b = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; b.focus(); drawSet(b.dataset.t); };
let personaTimer;
const savePersona = () => { clearTimeout(personaTimer); personaTimer = 0; const v = { name: $('pName').value.trim(), text: $('pText').value }; if (v.name !== S.persona.name || v.text !== S.persona.text) { change('persona', v); $('pSaved').textContent = 'Saved.'; } };
$('pName').oninput = $('pText').oninput = () => { $('pSaved').textContent = ''; clearTimeout(personaTimer); personaTimer = setTimeout(savePersona, 700); };
$('set').addEventListener('close', () => { if (personaTimer) savePersona(); pending = false; if (!chat.msgs.length) draw(); });
$('mOn').onchange = () => change('memory', { ...S.memory, on: $('mOn').checked });
$('mAdd').onsubmit = e => { e.preventDefault(); const t = $('mText').value.trim(); if (!t) return; change('memory', { ...S.memory, list: [...S.memory.list, note(t)] }); $('mText').value = ''; drawSet(); };
$('mList').onclick = e => { const b = e.target.closest('button'); if (b) { change('memory', { ...S.memory, list: S.memory.list.filter(x => x.id !== b.dataset.id) }); drawSet(); } };
$('mClear').onclick = () => { const b = $('mClear'); if (b.dataset.sure) { change('memory', { ...S.memory, list: [] }); drawSet(); } else { b.dataset.sure = 1; b.textContent = 'Tap again to forget everything'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Forget everything'; }, 3000); } };
$('kSvc').innerHTML = Object.entries(SERVICES).map(([p, s]) => `<option value="${p}">${s.name}</option>`).join('');
function drawKey() { const p = $('kSvc').value, s = SERVICES[p]; $('kLink').href = s.link; $('kLink').textContent = `Get a key from ${s.name}`; }
$('kSvc').onchange = drawKey;
$('kText').oninput = () => { const p = Object.keys(SERVICES).find(p => SERVICES[p].like?.test($('kText').value.trim())); if (p) { $('kSvc').value = p; drawKey(); } };
function setKeys(p, list) {
  const [first = '', ...rest] = list;
  if (first !== keyOf(p)) { if (p === 'openrouter') change('key', first); else { const keys = { ...S.keys }; if (first) keys[p] = first; else delete keys[p]; change('keys', keys); } }
  const more = { ...S.more }; if (rest.length) more[p] = rest; else delete more[p]; change('more', more);
  delete lists[p]; delete works[p];
}
$('kList').onclick = e => { const b = e.target.closest('button'); if (b) { setKeys(b.dataset.p, keysOf(b.dataset.p).filter((k, i) => i !== +b.dataset.i)); drawSet(); drawSide(); } };
$('kAdd').onsubmit = async e => {
  e.preventDefault(); const k = $('kText').value.trim(), p = $('kSvc').value, bad = t => { $('kErr').textContent = t; $('kErr').hidden = false; };
  $('kErr').hidden = true;
  if (!/^[\x21-\x7e]{8,400}$/.test(k)) return bad('Paste your whole key first.');
  if (keysOf(p).includes(k)) return bad('You already added this key.');
  if (keysOf(p).length > 9) return bad(`You can keep up to 10 keys for ${SERVICES[p].name}.`);
  $('kOk').disabled = true;
  try { await call(p, p === 'openrouter' ? 'key' : 'models', { key: k }); }
  catch (x) { return bad([400, 401, 403].includes(x.status) ? `${SERVICES[p].name} did not accept this key. Check the service, and that you copied all of the key.` : x.shown || 'Could not check this key. Try again.'); }
  finally { $('kOk').disabled = false; }
  const extra = keysOf(p).length; setKeys(p, [...keysOf(p), k]); $('kText').value = ''; drawSet();
  if (pending && chosen().length) { $('set').close(); ask(); }
  else if (!extra && !chosen().some(m => svcOf(m) === p)) { const again = pending; $('set').close(); openModels('', p); toast(`${SERVICES[p].name} is added. Your other keys still work. Choose a model${again ? ', then send your message again' : ''}.`); }
  else toast(extra ? `Added. You now have ${extra + 1} ${SERVICES[p].name} keys.` : `${SERVICES[p].name} is added.`);
};

/* ---- Model picker ---- */
let need = '', ready = {}, only = '', several = false;
async function openModels(n = '', p = '') {
  need = n; only = p; several = S.team.length > 0; $('find').value = ''; show($('modDlg')); ready = {}; drawModels();
  const all = Object.keys(SERVICES).filter(p => keyOf(p) || p === 'openrouter');
  await Promise.all(all.map(async p => { try { ready[p] = await loadList(p); } catch (e) { ready[p] = e?.shown || 'Could not load the models. Close this and open it again.'; } drawModels(); }));
}
const FITS = { free: m => m.note === 'Free' || m.id === FREE.id, image: m => m.sees.includes('image'), video: m => m.sees.includes('video'), draw: m => m.makes.includes('image') };
function drawModels() {
  const picked = [S.model, ...S.team], on = m => picked.some(x => sameModel(x, m));
  $('several').checked = several; $('modDone').hidden = !several;
  $('modDone').textContent = picked.length > 1 ? `Use these ${picked.length} models` : 'Use this model';
  $('chosen').hidden = !several;
  $('chosen').innerHTML = picked.map((m, i) => `<li><span><b>${esc(shortName(m.name))}</b><small>${SERVICES[svcOf(m)].name}${keyOf(svcOf(m)) ? '' : ' · no key, so it is skipped'}</small></span>${picked.length > 1 ? `<button class="icon" data-i="${i}" aria-label="Remove ${esc(m.name)}">${ICON.x}</button>` : ''}</li>`).join('');
  for (const b of $('need').children) b.setAttribute('aria-pressed', b.dataset.n === need);
  const q = $('find').value.toLowerCase().split(/\s+/).filter(Boolean), order = Object.keys(SERVICES).filter(p => keyOf(p) || p === 'openrouter').sort((a, b) => (b === only) - (a === only));
  $('models').innerHTML = order.map(p => {
    const l = ready[p], head = `<h3>${SERVICES[p].name}</h3>`;
    if (!l) return head + '<p class="none">Loading models…</p>';
    if (typeof l === 'string') return head + `<p class="err">${esc(l)}</p>`;
    const hit = l.filter(m => (!need || FITS[need](m)) && q.every(w => (m.name + ' ' + m.id).toLowerCase().includes(w)));
    if (!hit.length) return order.length > 1 && (q.length || need) ? '' : head + '<p class="none">No models match.</p>';
    const can = m => [m.note, m.sees.includes('video') ? 'pictures and video' : m.sees.includes('image') && p === 'openrouter' ? 'pictures' : '', m.makes.includes('image') ? 'makes pictures' : ''].filter(Boolean).join(' · ');
    return head + hit.slice(0, 120).map(m => `<button data-p="${p}" data-id="${esc(m.id)}" data-name="${esc(m.name)}" ${several ? `aria-pressed="${on(m)}"` : `aria-current="${sameModel(m, S.model)}"`}>${esc(m.name)}<small>${esc(can(m) || m.id)}</small></button>`).join('') + (hit.length > 120 ? '<p class="none">Search to see more.</p>' : '');
  }).join('') || '<p class="none">No models match. Try a shorter search.</p>';
}
$('model').onclick = () => openModels(); $('find').oninput = drawModels;
$('need').onclick = e => { const b = e.target.closest('button'); if (b) { need = need === b.dataset.n ? '' : b.dataset.n; drawModels(); } };
function setModels([first, ...rest]) { change('model', first); change('team', rest); drawSide(); check(); }
$('models').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const m = { p: b.dataset.p, id: b.dataset.id, name: b.dataset.name }, now = [S.model, ...S.team];
  if (!several) { setModels([m]); return $('modDlg').close(); }
  const rest = now.filter(x => !sameModel(x, m));
  if (rest.length < now.length) { if (rest.length) setModels(rest); }
  else if (now.length >= TEAM) return toast(`You can use up to ${TEAM} models at once. Remove one first.`);
  else setModels([...now, m]);
  drawModels();
};
$('several').onchange = () => { several = $('several').checked; if (!several) setModels([S.model]); drawModels(); };
$('chosen').onclick = e => { const b = e.target.closest('button'); if (b) { setModels([S.model, ...S.team].filter((m, i) => i !== +b.dataset.i)); drawModels(); } };
$('modDone').onclick = () => $('modDlg').close();
$('modKeys').onclick = () => { $('modDlg').close(); openSettings('keys'); };

/* ---- Download as an app: the browser installs it, from public/manifest.webmanifest ---- */
let installer = null;
const asApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const getButtons = document.querySelectorAll('[data-get]');
for (const b of getButtons) { b.innerHTML = ICON.save + 'Download the app'; b.hidden = asApp; b.onclick = getApp; }
// Browsers that can install straight away hand over this event. It works once.
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
addEventListener('appinstalled', () => { installer = null; for (const b of getButtons) b.hidden = true; if ($('getDlg').open) $('getDlg').close(); toast('Olad is installed. Open it from your apps.'); });
function getApp() {
  nav(false);
  if (installer) { const e = installer; installer = null; e.prompt(); return; }
  const ua = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const [text, steps] = apple ? ['Add Olad to your Home Screen from Safari.', ['Open this page in Safari.', 'Tap the Share button.', 'Tap <b>Add to Home Screen</b>, then <b>Add</b>.']]
    : /Android/.test(ua) ? ['Install Olad from Chrome. If you already did, open it from your apps.', ['Open this page in Chrome.', 'Tap the three dots at the top right.', 'Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.']]
    : ['Install Olad from Chrome or Edge. If you already did, open it from your apps.', ['Open this page in Chrome or Edge.', 'Click the install button at the right end of the address bar.', 'Click <b>Install</b>.']];
  $('getText').textContent = text; $('getSteps').innerHTML = steps.map(s => `<li>${s}</li>`).join(''); show($('getDlg'));
}
$('getLink').onclick = () => copy(location.origin, $('getLink'));

/* ---- Accounts: ask for the email first, then sign up or log in ---- */
let step = 'email';
async function api(path, body) {
  let r, j;
  try { r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) } : { cache: 'no-store', signal: AbortSignal.timeout(30000) }); j = await r.json(); }
  catch { throw { error: 'Could not reach Olad. Check your internet connection and try again.' }; }
  if (!r.ok) throw j;
  return j;
}
const STEPS = {
  email: ['Welcome to Olad', 'Enter your email to log in or get an account.', 'Continue'],
  login: ['Log in to your email', 'Welcome back. Enter your password.', 'Log in'],
  signup: ['Create your account', 'Choose a password with at least 8 characters.', 'Create account'],
  offline: ['Olad is not loading', '', 'Try again']
};
function showAuth(to, err = '') {
  step = to; const [t, p, b] = STEPS[to], pw = to === 'login' || to === 'signup';
  $('authTitle').textContent = t; $('authText').textContent = p; $('authOk').textContent = b;
  $('email').readOnly = pw; $('email').hidden = document.querySelector('label[for=email]').hidden = to === 'offline';
  $('passRow').hidden = $('authBack').hidden = !pw; $('pass').value = '';
  $('pass').autocomplete = to === 'signup' ? 'new-password' : 'current-password';
  authErr(err); $('authForm').hidden = false;
  if (to !== 'offline') $(pw ? 'pass' : 'email').focus();
}
function authErr(t) { $('authErr').textContent = t; $('authErr').hidden = !t; }
$('authBack').onclick = () => showAuth('email');
$('authForm').onsubmit = async e => {
  e.preventDefault(); if ($('authOk').disabled) return;
  if (step === 'offline') return boot();
  const email = $('email').value.trim(), password = $('pass').value; authErr('');
  if (step !== 'email' && !password) return authErr('Enter your password.');
  if (step === 'signup' && password.length < 8) return authErr('Use at least 8 characters.');
  $('authOk').disabled = true;
  try {
    if (step === 'email') showAuth((await api('check', { email })).exists ? 'login' : 'signup');
    else { const u = (await api(step, { email, password })).user; signal(); await start(u); }
  } catch (x) {
    if (x.code === 'exists') showAuth('login', x.error);
    else if (x.code === 'unknown') showAuth('signup', x.error);
    else { authErr(x.error || 'Something went wrong. Try again.'); if (x.code === 'wrong') $('pass').select(); }
  } finally { $('authOk').disabled = false; }
};
$('outBtn').onclick = async () => {
  const b = $('outBtn'); b.disabled = true; b.textContent = 'Saving your chats and logging out…';
  // Once everything is safely in the account, this browser forgets it.
  try { const safe = await sync().catch(() => false); await api('logout', {}); if (safe) await forget(); signal(); location.reload(); }
  catch (x) { b.disabled = false; b.textContent = 'Log out'; toast('You are still logged in. ' + (x.error || 'Try again.')); }
};
// Other open tabs follow a login or a logout.
const signal = () => { try { localStorage.setItem('olad.changed', Date.now()); } catch {} };
addEventListener('storage', e => { if (e.key === 'olad.changed') location.reload(); });
const forget = async () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith(at(''))) localStorage.removeItem(k); } catch {} await files.forget(); };

/* ---- Keeping this browser and the account the same: the newest version of each item wins ---- */
const stuck = new Set(); let syncing = null, again = false, timer = 0;
function mine(id) {
  if (id in DEFAULTS) return times[id] && { t: times[id], v: S[id] };
  const c = chats.find(c => c.id === id);
  return c ? { t: c.t, v: { title: c.title, msgs: c.msgs, read: c.read } } : gone[id] && { t: gone[id], v: null };
}
function take({ id, t, v }) {
  if ((mine(id)?.t || 0) >= t || run?.chat.id === id) return false;
  if (id in DEFAULTS) { S[id] = v ?? structuredClone(DEFAULTS[id]); times[id] = t; if (id === 'key' || id === 'keys' || id === 'more') for (const p in lists) delete lists[p]; }
  else {
    if (v && !Array.isArray(v.msgs)) return false;
    const i = chats.findIndex(c => c.id === id), old = chats[i], c = v && { id, t, title: v.title || '', msgs: v.msgs, read: v.read };
    if (i >= 0) chats.splice(i, 1);
    if (c) { chats.push(c); chats.sort((a, b) => a.id < b.id ? 1 : -1); delete gone[id]; } else gone[id] = t;
    if (old && old === chat) chat = c || blank();
    if (old && !c) { const used = inUse(); files.drop(filesIn(old.msgs).map(f => f.id).filter(id => !used.has(id))); }
  }
  return true;
}
async function pass() {
  let safe = true;
  for (;;) {
    const have = { ...gone, ...times }; for (const c of chats) have[c.id] = c.t;
    const r = await api('sync', { user: user.id, have }), took = r.items.filter(take).length;
    if (took) { keep(); if (document.body.classList.contains('in') && !run) { draw(); if ($('set').open && !personaTimer) drawSet(); } }
    for (const id of r.want) {
      const m = mine(id); if (!m) continue;
      if (stuck.has(id) || run?.chat.id === id) { safe = false; continue; }
      try { await api('save', { user: user.id, id, ...m }); if (m.v === null && gone[id] === m.t) { delete gone[id]; keep(); } }
      catch (x) { if (x.code !== 'big' && x.code !== 'full') throw x; stuck.add(id); safe = false; toast(x.error); }
    }
    if (!r.more || !took) { safe = safe && !r.more; break; }
  }
  for (const id of [...todo]) {
    if (stuck.has(id)) { safe = false; continue; }
    try { await files.upload(id); todo = todo.filter(x => x !== id); if (!inUse().has(id)) trash.push(id); keep(); }
    catch (x) { if (x.code !== 'files') throw x; stuck.add(id); safe = false; toast(x.error); }
  }
  while (trash.length) { const ids = trash.slice(0, 100); await files.dropRemote(ids); trash = trash.filter(x => !ids.includes(x)); keep(); }
  return safe;
}
// Runs one pass at a time; a call during a pass gets one more pass after it.
function sync() {
  clearTimeout(timer);
  if (syncing) { again = true; return syncing; }
  return syncing = (async () => { try { let ok; do { again = false; ok = await pass(); } while (again); return ok; } finally { syncing = null; } })();
}
function trySync() { return sync().catch(x => { if (x.code === 'session' && !run && !$('box').value) location.reload(); }); }
function queueSync() { clearTimeout(timer); timer = setTimeout(trySync, 700); }
document.addEventListener('visibilitychange', () => { if (user && !document.hidden) trySync(); });
addEventListener('online', () => { if (user) trySync(); });

async function start(u) {
  user = u; files.use(u.id);
  // Chats and the key saved before accounts existed go to the first account used in this browser.
  try { for (const k of ['key', 'model', 'chats']) { const v = localStorage.getItem('olad.' + k); if (v !== null) { if (localStorage.getItem(at(k)) === null) localStorage.setItem(at(k), v); localStorage.removeItem('olad.' + k); } } } catch {}
  for (const k in DEFAULTS) S[k] = store.get(k, structuredClone(DEFAULTS[k]));
  chats = store.get('chats', []).filter(c => Array.isArray(c.msgs)); times = store.get('times', {}); gone = store.get('gone', {}); todo = store.get('todo', []); trash = store.get('trash', []); stuck.clear();
  // Items from before accounts kept data count as old, so they never replace what the account has.
  if (S.key) times.key ??= 1; if (store.get('model', null) && S.model.id !== FREE.id) times.model ??= 1;
  for (const c of chats) c.t ??= 1;
  // Without a key here, wait for the account's own key before asking for one.
  const first = chosen().length ? trySync() : sync();
  if (!chosen().length) await first;
  $('pass').value = ''; document.body.classList.add('in');
  chat = blank(); draw();
  if (!Object.keys(SERVICES).some(keyOf)) openSettings('keys', 'openrouter');
  // Files left behind by an unfinished message.
  first.then(async () => { const used = inUse(), left = (await files.localIds()).filter(id => !used.has(id) && !todo.includes(id)); if (left.length) files.drop(left); });
}
async function boot() {
  $('authOk').disabled = true;
  try { const u = (await api('me')).user; if (u) await start(u); else showAuth('email'); }
  catch (x) { showAuth('offline', x.error || 'Something went wrong. Try again.'); }
  finally { $('authOk').disabled = false; }
}
boot();
