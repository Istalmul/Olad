import { inApp, oldApp, android, EYE } from './inapp.js'; // first, because it cleans the address
import { parse, html, esc } from './md.js';
import * as files from './files.js';
import * as docs from './docs.js';
import * as web from './web.js';
import * as art from './draw.js';
import * as video from './video.js';
import * as conv from './convert.js';
import { wantsPicker, saveFolder } from './folder.js';
import { AUTO, kindOf, onPhone, instant, byEye, choose, best, spares, isSpare, blind } from './pick.js';
import { recall, PAST } from './recall.js';
import { caller, cheapest, NAMES, SPENT, CLOUD_PAINTER, learn as learnNames } from './talk.js';
import { connections } from './links.js';
import { adminPage } from './admin.js';
import { projects } from './projects.js';
import { schedule } from './tasks.js';
import { coding, extOf } from './code.js';
import { questions, asText } from './question.js';
import { device } from './device.js';
import { prefs } from './prefs.js';
import { notify } from './notify.js';
import { keepMade, ready as fileReady } from './made.js';
import { ownSkills } from './skills.js';
import { voice } from './voice.js';

const $ = id => document.getElementById(id);
const P = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  select: P('<rect x="4.500" y="4" width="15" height="16" rx="3"/><path d="M8.500 10h7M8.500 14h4.500"/>'), share: P('<circle cx="17" cy="6" r="2.500"/><circle cx="7" cy="12" r="2.500"/><circle cx="17" cy="18" r="2.500"/><path d="M9.200 10.700l5.600-3.400M9.200 13.300l5.600 3.400"/>'),
  back: P('<path d="M20 12H4.500M11 5l-7 7 7 7"/>'), find: P('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), sun: P('<circle cx="12" cy="12" r="4"/><path d="M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M18.400 5.600l-1.100 1.100M6.700 17.300l-1.100 1.100"/>'), moon: P('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>'),
  gear: P('<circle cx="12" cy="12" r="3"/><path d="M12 3.500l2 2.300 3-.4.7 3 2.800 1.300-1.300 2.300 1.300 2.700-2.800 1.200-.7 3-3-.5-2 2.100-2-2.100-3 .5-.7-3-2.800-1.200 1.300-2.700-1.300-2.300 2.800-1.300.7-3 3 .4z"/>'), bell: P('<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>'), spark: P('<path d="M12 3.500c.8 5 3.500 7.700 8.500 8.500-5 .8-7.700 3.500-8.500 8.500-.8-5-3.500-7.700-8.500-8.500 5-.8 7.700-3.500 8.500-8.500z"/>'),
  shield: P('<path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6zM9 12l2.200 2.200L15.200 10"/>'), book: P('<path d="M12 6.500C10 5 7 4.500 3.500 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13"/>'), face: P('<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14c1.800 2.300 5.200 2.300 7 0M9 9.500h.01M15 9.500h.01"/>'), brush: P('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>'),
  mic: P('<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>'),
  send: P('<path d="M12 19V5M6 11l6-6 6 6"/>'), stop: P('<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>'),
  x: P('<path d="M6 6l12 12M18 6L6 18"/>'), plus: P('<path d="M12 5v14M5 12h14"/>'), menu: P('<path d="M4 8h16M4 16h11"/>'),
  chat: P('<path d="M12 20H5l1.6-3A8 8 0 1 1 12 20zM12 9v6M9 12h6"/>'), lib: P('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
  set: P('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'), down: P('<path d="M7 10l5 5 5-5"/>'),
  copy: P('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15"/>'), ok: P('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  edit: P('<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>'), deck: P('<rect x="3.5" y="4.5" width="17" height="11.500" rx="2"/><path d="M12 16v4M8.500 20h7M8 12v-1.500M12 12V8M16 12v-2.500"/>'), look: P('<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.600-2.100-.5-1.400.3-2.600 1.900-2.600h1.800c2 0 3.200-1.400 3.200-3.400C20.500 7 16.700 3.500 12 3.500z"/><path d="M7.500 12h.01M9.500 8h.01M14 7.500h.01M17 11h.01"/>'), again: P('<path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/>'), save: P('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  pic: P('<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="M5 17l5-4 3 2 3-3 4 4"/>'), vid: P('<rect x="3.5" y="6" width="12" height="12" rx="2.5"/><path d="M15.5 11l5-3v8l-5-3"/>'),
  box: P('<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h4l2 2.5h7A1.5 1.5 0 0 1 20 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/>'),
  doc: P('<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V4.5a1 1 0 0 1 1-1zM14 3.5V8h4M9 12h6M9 16h4"/>'), web: P('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 9.5h17M6.5 7.300h.01M9 7.300h.01"/>'),
  globe: P('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>'), dig: P('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8.5 11h5M11 8.5v5"/>'),
  phone: P('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'), mind: P('<path d="M12 4v16M12 6a3 3 0 0 0-5.5 1.5A3.5 3.5 0 0 0 5 14a3.5 3.5 0 0 0 7 3M12 6a3 3 0 0 1 5.5 1.5A3.5 3.5 0 0 1 19 14a3.5 3.5 0 0 1-7 3"/>'), go: P('<path d="M9 6l6 6-6 6"/>'),
  clock: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'), plug: P('<path d="M9 3v5M15 3v5M6.5 8h11v3.500a5.500 5.500 0 0 1-11 0zM12 17v4"/>'), key: P('<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3"/>'), proj: P('<rect x="4" y="8" width="16" height="12" rx="2.500"/><path d="M6.500 5h11M9 13h6"/>'), cal: P('<rect x="4" y="5.500" width="16" height="14.5" rx="2.500"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>'), run: P('<path d="M8 6l-5 6 5 6M16 6l5 6-5 6"/>'), eye: P('<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.500"/>'), star: P('<path d="M12 4l2.200 5.300 5.800.5-4.400 3.800 1.300 5.600L12 16.200 7.100 19.200l1.300-5.600L4 9.800l5.800-.5z"/>'),
};
const MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3a13 13 0 1 1-7 24l-6 2 2-6A13 13 0 0 1 16 3z"/><circle cx="16" cy="16" r="5"/></svg>';
for (const [id, i] of Object.entries({ menu: 'menu', new2: 'chat', plus: 'plus', viewX: 'x', viewSize: 'phone', viewAgain: 'again', viewCopy: 'copy', viewLook: 'look' })) $(id).innerHTML = ICON[i];
$('new').innerHTML = ICON.edit + 'New chat'; $('seekBtn').innerHTML = ICON.find; $('custBtn').innerHTML = ICON.set + 'Customize'; $('libBtn').innerHTML = ICON.lib + 'Library'; $('viewSave').innerHTML = ICON.save + '<span>Download</span>';
document.querySelectorAll('[data-close]').forEach(b => { b.innerHTML = ICON.back; b.onclick = () => back(b.closest('dialog')); });

/* ---- What this browser remembers for each account. sync() keeps it and the account the same. ---- */
let user = null;
// What the owner has set up (src/shared.js), and whether this is the owner's page with the models and test chats.
let setup = { admin: false, has: [], main: AUTO, paid: false, search: false, google: false }, LAB = false;
const SHARE = 'olad-shared'; // stands in for the owner's keys, which never come to a page
const at = k => 'olad.' + user.id + '.' + k;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(at(k))) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(at(k), JSON.stringify(v)); return true; } catch { return false; } }
};
const FREE = { id: 'openrouter/free', name: 'Free models (automatic)' };
// Settings that follow the account. "key" and "keys" hold the first key of each service, "more" the rest.
// "pick" is the model that a user chose from the owner's list.
// "model" answers every message, and the models in "team" answer beside it. "paid" lets the automatic choice cost credit.
const DEFAULTS = { key: '', keys: {}, more: {}, model: AUTO, team: [], pick: null, persona: { name: '', text: '' }, memory: { on: true, list: [], who: '' }, web: 'on', quick: true, paid: false, painter: '', links: [], projects: [], skills: [], skillUse: 'best' };
let S = structuredClone(DEFAULTS), chats = [], chat = null, tray = [], times = {}, gone = {};
let deep = false; // deep research is chosen for one message at a time
let todo = [], trash = []; // files still to upload, and files still to delete from the account
let ended = []; // replies that are in the chat now, so the server can forget them
// Chats that are being answered: { ctl, live: the replies being written and what to say about each, here: true when this page does the work }.
const runs = new Map;
// Names this browser, so that only the device that gave full access answers for it (device.js).
const HERE = (() => { try { let v = localStorage.getItem('olad.device'); if (!v) localStorage.setItem('olad.device', v = Math.random().toString(36).slice(2)); return v; } catch { return 'here'; } })();
const stamp = t => Math.max(Date.now(), (t || 0) + 1); // a change is always newer than what it replaces, even if this clock is behind
function change(k, v) { S[k] = v; times[k] = stamp(times[k]); keep(); queueSync(); }
function drop(c) { chats = chats.filter(x => x !== c); gone[c.id] = stamp(c.t); sweep(c.msgs); keep(); queueSync(); }
function keep() {
  for (const k in DEFAULTS) store.set(k, S[k]);
  store.set('times', times); store.set('gone', gone); store.set('todo', todo); store.set('trash', trash); store.set('ended', ended);
  return store.set('chats', chats);
}
// code: { folder } makes it a session of the coding agent (code.js).
const blank = (project, code) => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: '', msgs: [], ...(LAB ? { lab: true } : {}), ...(project ? { project } : {}), ...(code ? { code } : {}) });
// Test chats of the owner stay on the admin page, and the others on the user page.
const mineHere = () => chats.filter(c => !!c.lab === LAB);
// A message can be answered by several models. The reply on screen is in the chat, and it holds the others.
const replies = m => [m, ...(m.others || [])];
const filesIn = msgs => msgs.flatMap(replies).flatMap(m => m.files || []);
const inUse = () => new Set([...chats, chat].filter(Boolean).flatMap(c => filesIn(c.msgs)).concat(tray).map(f => f.id).concat((S.skills || []).map(s => s.f).filter(Boolean)));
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
  d.addEventListener('close', () => { const i = layers.indexOf(d); if (i < 0) return; const n = layers.length; for (let k = n - 1; k >= 0; k--) if (layers[k] === d || layers[k].of === d) layers.splice(k, 1); skip++; history.go(layers.length - n); });
  d.addEventListener('click', e => { if (e.target === d && d.id !== 'view') { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
});
addEventListener('popstate', () => { if (skip) { skip--; return; } layers.pop()?.close(); });
// A step inside a dialog, such as from the list of settings to one of its pages. undo goes back up.
function step1(d, undo) { layers.push({ of: d, open: true, close: undo }); history.pushState(null, ''); }
const back = d => layers.at(-1)?.of === d ? history.back() : d.close();
// items: icon, text, what it does, a line below, whether it is chosen now, and an accent colour instead of the icon
// head: a line above them. With it, the menu floats at the right end of the anchor, also on a phone.
function menu(anchor, items, head) {
  const d = $('pop'); d.classList.toggle('near', head !== undefined);
  d.innerHTML = (head ? `<p>${esc(head)}</p>` : '') + items.map(([icon, text, , sub, now, dot], i) => `<button data-i="${i}" ${now === undefined ? '' : `aria-pressed="${now}"`}>${dot ? `<b class="dot" data-accent="${dot}"></b>` : ICON[icon] || ''}<span>${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${now ? ICON.ok : ''}</button>`).join('');
  d.onclick = e => { const b = e.target.closest('button'); if (b) { d.close(); items[b.dataset.i][2](); } };
  show(d);
  const a = anchor.getBoundingClientRect(), r = d.getBoundingClientRect();
  d.style.left = Math.max(8, Math.min(head === undefined ? a.left : a.right - r.width, innerWidth - r.width - 8)) + 'px';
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
  cloudflare: { name: 'Cloudflare, free', sees: ['image'] }, // needs no key
  openrouter: { name: NAMES.openrouter, link: 'https://openrouter.ai/settings/keys', like: /^sk-or-/ },
  openai: { name: NAMES.openai, link: 'https://platform.openai.com/api-keys', like: /^sk-(proj|svcacct)-/, sees: ['image', 'file'] },
  anthropic: { name: NAMES.anthropic, link: 'https://platform.claude.com/settings/keys', like: /^sk-ant-/, sees: ['image'] },
  google: { name: NAMES.google, link: 'https://aistudio.google.com/apikey', like: /^AIza/, sees: ['image'] },
  groq: { name: NAMES.groq, link: 'https://console.groq.com/keys', like: /^gsk_/, sees: ['image'] },
  mistral: { name: NAMES.mistral, link: 'https://console.mistral.ai/api-keys', sees: ['image'] },
  deepseek: { name: NAMES.deepseek, link: 'https://platform.deepseek.com/api_keys', sees: [] },
  xai: { name: NAMES.xai, link: 'https://console.x.ai', like: /^xai-/, sees: ['image'] },
  zai: { name: NAMES.zai, link: 'https://z.ai/manage-apikey/apikey-list', sees: [] },
  pollinations: { name: NAMES.pollinations, link: 'https://enter.pollinations.ai/keys', like: /^sk_/, sees: [] }, // only makes pictures
};
const svcOf = m => m.p || 'openrouter', svc = () => svcOf(model()), TEAM = 10;
// Cloudflare's models run on the account that Olad itself runs on. This word only stands in for a key.
// Writes a website's files much faster than the backups, and shows them while it writes, but cannot see pictures.
const BUILDER = { p: 'cloudflare', m: '@cf/zai-org/glm-4.7-flash' };
const CLOUD = 'workers-ai', BACKUP = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-4-scout-17b-16e-instruct'].map(m => ({ p: 'cloudflare', m })), KEYED = Object.keys(SERVICES).filter(p => p !== 'cloudflare');
// The services that the owner added with a base URL stand beside the others. What their models see is told by few of them, so the name decides.
const isOwn = p => /^own[a-z]{8}$/.test(p), SEES = /gpt-(4o|4\.1|[5-9])|chatgpt|\bo[34]\b|claude|gemini|gemma-[34]|grok-[4-9]|pixtral|mistral-(small|medium|large)-3|llama-4|llava|vision|[-\d]vl\b|\d(\.\d)?v\b|kimi-k[2-9]\.|omni/i;
const NO_CHAT = /embed|tts|whisper|speech|moderation|rerank|transcri|dall-e|gpt-image|imagen|flux|stable-diffusion|sdxl|seedream|veo-|sora|lyria|realtime|nvclip|nemoguard|safety|guard-|reward|-parse|translate|deplot|bge-|retriever|cosmos-(predict|transfer)/i;
function addOwn() {
  const l = setup.apis || []; learnNames(l);
  for (const p of KEYED.filter(p => isOwn(p) && !l.some(a => a.id === p))) { delete SERVICES[p]; KEYED.splice(KEYED.indexOf(p), 1); }
  for (const a of l) { SERVICES[a.id] = { name: NAMES[a.id], own: true, sees: [] }; if (!KEYED.includes(a.id)) KEYED.push(a.id); }
}
const ownKeys = p => [p === 'openrouter' ? S.key : S.keys[p], ...(S.more[p] || [])].filter(Boolean);
const keysOf = p => p === 'cloudflare' || p === 'classic' ? [CLOUD] : [...ownKeys(p), ...(setup.has.includes(p) ? [SHARE] : [])];
const keyOf = p => p === 'auto' ? CLOUD : keysOf(p)[0] || '';
const nameOf = p => SERVICES[p]?.name || 'Free models, unless you allow paid ones';
const sameModel = (a, b) => a.id === b.id && svcOf(a) === svcOf(b);
// Every chosen model that has a key, the main one first.
// Users get the model that the owner chose for everyone. The admin page can try any.
const picked = () => S.pick && (S.pick.p === 'auto' ? AUTO : (setup.models || []).find(m => sameModel(m, S.pick)));
// The coding agent can have a model of its own, unless the user picked one, and is always one model.
const model = c => { if (LAB) return S.model; const own = picked(); return c?.code && setup.coder && (own || AUTO).p === 'auto' ? setup.coder : own || setup.main; };
const chosen = c => !LAB || c?.code ? [model(c)] : [S.model, ...S.team].filter((m, i, all) => keyOf(svcOf(m)) && all.findIndex(x => sameModel(x, m)) === i).slice(0, TEAM);
// Calls a service. OpenRouter is called directly, the others through Olad's own server.
const call = caller(async (p, what, key, { body, signal } = {}) => {
  const direct = { models: '/models?output_modalities=all&limit=1000', chat: '/chat/completions', key: '/key', images: '/images' };
  const straight = p === 'openrouter' && key !== SHARE, init = straight
    ? { method: body ? 'POST' : 'GET', headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) } }
    : { method: 'POST', headers: { 'X-Service-Key': key, 'Content-Type': 'application/json' } };
  const r = await fetch(straight ? OR + direct[what] : `/api/relay/${p}/${what}`, { ...init, signal, body: body && JSON.stringify(body) });
  if (!r.ok && !straight && !r.headers.get('X-Service')) { const j = await r.json().catch(() => null); throw { code: j?.code, shown: j?.error || 'Olad could not pass this on. Try again.' }; }
  return r;
}, p => keysOf(p));
// The same with the owner's keys only, to test what they can do.
const shared = (p, body, signal) => call(p, 'chat', { key: p === 'cloudflare' ? CLOUD : SHARE, body, signal });
// Models that think first unless told otherwise, and can be asked to think less.
const quick = x => !!x && x.default_enabled !== false && (x.supported_efforts === null || !!x.supported_efforts?.includes('low'));
// Pollinations' list of picture models, cheapest first where the price is for a whole picture.
const FLUX = 'black-forest-labs/flux.1-schnell', EDITOR = 'black-forest-labs/flux.2-klein-4b';
function paintersIn(all) {
  return all.map(m => ({ ...m, id: m.id || m.name })).filter(m => typeof m.id === 'string' && (m.output_modalities || ['image']).includes('image') && !(m.output_modalities || []).includes('video') && !/vector|svg/i.test(m.id) && m.pricing?.completionImageTokens && !m.community).map(m => { // community models run on strangers' computers
    const each = m.flat_rate && !m.pricing_units ? +m.pricing?.completionImageTokens : NaN, note = [each >= 0 ? each ? `${m.pricing_variants || m.resolutions || +m.pricing.promptImageTokens ? 'from ' : ''}$${+each.toFixed(4)} a picture` : 'Free' : 'Price on Pollinations', m.paid_only ? 'needs bought credit' : ''].filter(Boolean).join(', ');
    return { p: 'pollinations', id: m.id, name: m.title || m.id.split('/').pop(), sees: (m.input_modalities || []).includes('image') ? ['text', 'image'] : ['text'], makes: ['image'], tools: false, note, each: each >= 0 ? each : 99, bought: !!m.paid_only };
  }).sort((a, b) => a.each - b.each);
}
// Which models make pictures in any chat: "model" for new ones, "edit" to change one.
function painter() {
  if (!keyOf('pollinations')) return { p: 'cloudflare', model: CLOUD_PAINTER, edit: '' }; // free, and only makes new ones
  const l = facts.lists?.pollinations || [], model = LAB && S.painter || FLUX, sees = x => l.find(m => m.id === x)?.sees.includes('image');
  return { p: 'pollinations', model, edit: sees(model) ? model : !l.length || sees(EDITOR) ? EDITOR : l.find(m => m.sees.includes('image') && !m.bought)?.id || EDITOR };
}
const lists = {}, NOT_CHAT = /embed|tts|whisper|audio|realtime|moderation|dall-e|image|imagen|veo|sora|transcri|search|guard|aqa|lyria|babbage|davinci|instruct|ocr|robotics|computer-use/i;
function loadList(p) {
  return lists[p] ??= (async () => {
    const j = await (await call(p, 'models')).json(), all = Array.isArray(j) ? j : j.data || j.models;
    if (!Array.isArray(all)) throw 0;
    if (p === 'pollinations') return paintersIn(all);
    if (p === 'cloudflare') return all.map(m => ({ ...m, p, makes: ['text'], note: 'Free', extra: `about ${m.day} messages a day` }));
    if (isOwn(p)) return all.map(m => { const id = String(m.id || m.name), sees = m.architecture?.input_modalities || m.input_modalities; return { p, id, name: m.display_name || m.name || id.split('/').pop(), sees: Array.isArray(sees) ? [...new Set(['text', ...sees])] : SEES.test(id) ? ['text', 'image'] : ['text'], makes: ['text'], tools: m.supported_parameters?.includes?.('tools') ?? true, type: m.type }; }).filter(m => !NO_CHAT.test(m.id) && !/^(image|embedding|audio|video|rerank|moderation|transcribe)$/.test(m.type)).map(({ type, ...m }) => m);
    if (p !== 'openrouter') return all.map(m => ({ p, id: String(m.id).replace(/^models\//, ''), name: m.display_name || String(m.id).replace(/^models\//, ''), sees: SERVICES[p].sees, makes: ['text'] })).filter(m => !NOT_CHAT.test(m.id));
    const price = m => { const a = +m.pricing?.prompt, b = +m.pricing?.completion; return a === 0 && b === 0 ? 'Free' : a >= 0 && b >= 0 ? `$${+(a * 1e6).toFixed(3)} in, $${+(b * 1e6).toFixed(3)} out per million tokens` : 'Price varies'; };
    const out = all.map(m => ({ p, id: m.id, name: m.name || m.id, sees: m.architecture?.input_modalities || ['text'], makes: m.architecture?.output_modalities || ['text'], note: price(m), cost: +m.pricing?.prompt, tools: m.supported_parameters?.includes('tools') ?? true, quick: quick(m.reasoning) })).filter(m => m.makes.includes('text') || m.makes.includes('image'));
    for (const m of out) if (!m.makes.includes('text') && m.note === 'Free') m.note = 'Price on OpenRouter';
    const auto = (id, name, note) => { const i = out.findIndex(m => m.id === id), m = i < 0 ? { p, id, sees: ['text', 'image'], makes: ['text'] } : out.splice(i, 1)[0]; return { ...m, makes: ['text'], tools: true, name, note }; };
    return [auto(FREE.id, FREE.name, 'OpenRouter picks a free model for you'), auto('openrouter/auto', 'Best model (automatic)', 'OpenRouter picks a model; uses credit'), ...out];
  })().then(l => { learnFacts(p, l); return l; }, e => { delete lists[p]; throw e; });
}
// What the chosen models can do is remembered, so that a message never waits for the whole list of models.
let facts = {};
function learnFacts(p, l) {
  for (const m of [S.model, setup.main, ...(setup.coder ? [setup.coder] : []), ...S.team]) { const x = svcOf(m) === p && l.find(x => x.id === m.id); if (x) facts[p + ' ' + m.id] = x; }
  if (p === 'openrouter') facts.cheap = cheapest(l); else facts.lists = { ...facts.lists, [p]: l };
  facts.at = { ...facts.at, [p]: Date.now() }; store.set('facts', facts);
}
const pays = () => setup.paid || S.paid && KEYED.some(p => ownKeys(p).length); // may Automatic use models that cost credit?
const freshen = () => {
  if (chosen().some(m => svcOf(m) === 'auto') && !(facts.picks?.order?.phone && Date.now() - facts.picked < 6 * 36e5)) api('picks', {}).then(r => { if (r.picks) { facts.picks = r.picks; facts.picked = Date.now(); store.set('facts', facts); } }).catch(() => {});
  if (pays() && chosen().some(m => svcOf(m) === 'auto')) for (const p of KEYED) if (!/^(pollinations|openrouter)$/.test(p) && keyOf(p) && !facts.lists?.[p]) loadList(p).catch(() => {});
  for (const p of new Set([...chosen().map(svcOf), ...(keyOf('pollinations') ? ['pollinations'] : []), 'cloudflare'])) if (p !== 'auto' && !(Date.now() - facts.at?.[p] < 864e5)) loadList(p).catch(() => {});
};
async function abilities(model = S.model) {
  const p = svcOf(model), known = [setup.main, setup.coder].find(m => m?.sees && sameModel(m, model)) || facts[p + ' ' + model.id] || (setup.models || []).find(m => sameModel(m, model)) || Object.values(facts.picks || {}).flatMap(Object.values).flat().find(m => p === 'openrouter' && m.id === model.id) || facts.lists?.[p]?.find(m => m.id === model.id); if (known) return known;
  if (isSpare(p, model.id)) return { sees: blind(p, model.id) ? ['text'] : ['text', 'image'], makes: ['text'], tools: true };
  if (model.id === FREE.id || p === 'auto') return { sees: ['text', 'image'], makes: ['text'], tools: true };
  const m = await loadList(p).then(l => l.find(m => m.id === model.id), () => null);
  return m || { sees: SERVICES[p]?.sees || ['text', 'image'], makes: ['text'] };
}

/* ---- Artifacts: web pages and documents found in replies ---- */
const blocksOf = (() => { const seen = new WeakMap(); return m => { const c = seen.get(m); if (c?.src === m.content) return c.blocks; const blocks = parse(m.content); seen.set(m, { src: m.content, blocks }); return blocks; }; })();
const isPage = b => b.t === 'code' && (/^(html?|xhtml|svg)$/.test(b.lang) || /^\s*<(!doctype html|html|svg)\b/i.test(b.text)) && (/<(!doctype|html|body|svg|script|style|canvas|main|section)\b/i.test(b.text) || b.text.split('\n').length > 11);
const isJs = b => b.t === 'code' && /^(js|javascript|mjs)$/.test(b.lang);
const pagesOf = m => m.role === 'assistant' && !m.doc?.card ? blocksOf(m).filter(isPage) : [];
// The name that the text around the code gives its file, or one that fits the language.
const codeName = (all, b) => (b.text.split('\n')[0].match(/^\s*(?:\/\/|#|\/\*|<!--|--)\s*((?:[\w@.-]+\/)*[\w@.-]+\.[a-z]\w{0,9})\b/i)?.[1] || (all[all.indexOf(b) - 1]?.runs || []).map(r => r.text).join('').slice(-90).match(/([\w@.-]+\/)*[\w@.-]+\.[a-z]\w{0,4}\b(?=[`*:)\s]*$)/i)?.[0] || 'code.' + extOf(b.lang)).split('/').pop();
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

const FMT = { pdf: ['PDF', 'pdf'], word: ['Word document', 'docx'], slides: ['PowerPoint', 'pptx'], deck: ['PDF', 'pdf'] };
// Older versions kept some designs as plain text, with the code on the pages.
const docOf = m => { const d = m.doc, own = d.md && !docs.isFree(d.md) && docs.mark(d.md, conv.isDeck(d.fmt)); if (own) d.md = own; return { kind: 'doc', fmt: d.fmt, title: d.title, md: d.md ?? m.content, m }; };
// How a file is drawn: the look that was picked for it, and the pictures from the chat that its text names.
const looksOf = d => ({ dress: d.dress, pic: async n => d.pics?.[n - 1] && files.get(d.pics[n - 1]) });

/* ---- Drawing the chat ---- */
const artHTML = (a, icon, title, sub, busy, thumb) => `<button class="art${busy ? ' busy' : ''}" ${a}><i ${thumb || ''}>${ICON[icon]}</i><span><b>${esc(title)}</b><small>${esc(sub)}</small></span>${busy ? '' : ICON.go}</button>`;
const kindName = f => ({ image: 'Picture', video: 'Video', frames: 'Still frames of a video', pdf: 'PDF', word: 'Word document', data: 'File' }[f.kind] || 'Text file');
const fileHTML = f => f.kind === 'image' ? `<button class="pic" data-a="file" data-f="${esc(f.id)}" aria-label="Open ${esc(f.name)}"><img data-src="${esc(f.id)}" alt="${esc(f.name)}"></button>`
  : f.kind === 'video' ? `<button class="pic play" data-a="file" data-f="${esc(f.id)}" aria-label="Play ${esc(f.name)}"><video data-src="${esc(f.id)}" muted playsinline preload="metadata"></video></button>`
  : artHTML(`data-a="file" data-f="${esc(f.id)}"`, f.kind === 'frames' ? 'vid' : 'doc', f.name, `${kindName(f)} · ${size(f.size)}`);
const act = (a, icon, label, more = '') => `<button class="icon" data-a="${a}" aria-label="${label}" title="${label}" ${more}>${ICON[icon]}</button>`;
function msgHTML(m, i) {
  const run = runs.get(chat), busy = !!run?.live.has(m), last = i === chat.msgs.length - 1, media = m.files?.length ? `<div class="media">${m.files.map(fileHTML).join('')}</div>` : '';
  if (m.auto) return `<details class="did"><summary>${ICON.ok}<span>${esc(m.auto)}</span></summary><div>${esc(m.content)}</div></details>` + media + (last && !run ? `<div class="acts">${act('retry', 'again', 'Send again')}</div>` : '');
  if (m.role === 'user') return media + (m.content ? `<div class="txt">${esc(m.picked && chat.msgs[i - 1]?.choice?.said?.join('\n') || m.content)}</div>` : '') + `<div class="acts">${last && !run ? act('retry', 'again', 'Send again') : ''}${act('edit', 'edit', 'Edit', run ? 'disabled' : '')}${m.content ? act('copy', 'copy', 'Copy') : ''}</div>`;
  const card = !!m.doc?.card, blocks = card ? [] : blocksOf(m), pages = blocks.filter(isPage); // a document that was asked for shows as a file, not as text in the chat
  const code = b => {
    const p = pages.indexOf(b), writing = busy && b.open;
    if (p >= 0) return artHTML(`data-a="page" data-n="${p}" ${writing ? 'disabled' : ''}`, 'web', pageName(b), writing ? `Writing… ${b.text.split('\n').length} lines` : 'Tap to open full screen', writing);
    // Loose CSS and JavaScript already run inside the page, and its Code tab shows them.
    if (pages.length && blocks.includes(b) && (b.lang === 'css' || isJs(b))) return `<p class="hint">${b.lang === 'css' ? 'Styles' : 'JavaScript'}${writing ? ': writing…' : ' included in the page.'}</p>`;
    // Long code is a file, not a wall of text.
    if (blocks.includes(b) && b.lang && !/^(text|txt|console|output)$/.test(b.lang) && b.text.split('\n').length > 14 && !art.drawsIn(b)) return artHTML(`data-a="src" data-n="${blocks.indexOf(b)}" ${writing ? 'disabled' : ''}`, 'run', codeName(blocks, b), writing ? `Writing… ${b.text.split('\n').length} lines` : `${count(b.text.split('\n').length, 'line', 'lines')} · Tap to open or download`, writing);
    return `<div class="code"><div class="bar"><span>${esc(b.lang || 'text')}</span>${!run && art.drawsIn(b) === 'python' ? `<button data-a="sketch" data-n="${blocks.indexOf(b)}">Draw it</button>` : ''}${isJs(b) && !pages.length && !writing ? `<button data-a="run" data-n="${blocks.indexOf(b)}">Run</button>` : ''}<button data-a="code">Copy</button></div><pre tabindex="0"><code>${esc(b.text)}</code></pre></div>`;
  };
  const all = replies(m).sort((a, b) => a.n - b.n);
  const tabs = all.length > 1 ? `<div class="alts" role="group" aria-label="Answers from ${all.length} models">${all.map(x => `<button data-a="alt" data-n="${x.n}" aria-pressed="${x === m}" class="${run?.live.has(x) ? 'live' : x.err ? 'bad' : ''}">${esc(LAB ? x.by : 'Answer ' + (x.n + 1))}</button>`).join('')}</div>` : '';
  return tabs + stepsHTML(m, busy) + webHTML(m, busy) + dev.did(m) + (m.think ? `<details ${m.open ? 'open' : ''}><summary>${busy && !m.content ? 'Thinking…' : 'Thoughts'}</summary><div>${esc(m.think)}</div></details>` : '')
    + (card ? busy ? '' : `<div class="txt"><p>Here is your ${FMT[m.doc.fmt][0]}.</p></div>` : m.content ? `<div class="txt">${html(blocks, code)}</div>` : '')
    + (card && busy && m.content ? artHTML('aria-disabled="true"', conv.isDeck(m.doc.fmt) ? 'deck' : 'doc', docs.titleOf(m.content, `Your ${FMT[m.doc.fmt][0]}`), `Writing… ${count(m.content.split(/\s+/).length, 'word', 'words')}`, true) : '')
    + (media && m.content ? media.replace('"media"', '"media after"') : media)
    + (m.doc && !busy ? artHTML('data-a="doc"', conv.isDeck(m.doc.fmt) ? 'deck' : 'doc', m.doc.title, `${FMT[m.doc.fmt][0]} · Tap to preview or download`) : '')
    + (busy ? '' : (m.sent || []).map((s, n) => `<div class="pack">${artHTML(`data-a="site" data-n="${n}"`, s.one ? 'doc' : s.site ? 'web' : 'box', s.one ? s.one.split('/').pop() : s.folder, s.one ? `File · ${size(s.bytes)}` : `${s.site ? 'Website' : 'Folder'} · ${count(s.files, 'file', 'files')} · ${s.fmt.toUpperCase()}`)}<button class="solid" data-a="pack" data-n="${n}" aria-label="Download ${esc(s.one || s.folder)}">${ICON.save}<span>Download</span></button></div>`).join(''))
    + (busy ? dev.card(m) : m.run?.dev && m.run.dev !== HERE ? '<p class="hint">Olad is answering this on your other device.</p>' : '')
    + (busy && m.drawing ? `<div class="wait" role="status">${MARK}${esc(m.drawing)}</div>` : '')
    + (busy && !m.drawing && !dev.card(m) && !m.content && !m.think && !m.web?.steps.length && !m.steps ? `<div class="wait" role="status">${MARK}${esc(run.live.get(m) || 'Thinking')}</div>` : '')
    + (busy ? '' : asksHTML(m, last && !run))
    + (m.err ? `<p class="err" role="alert">${esc(m.err)}</p>` : '')
    + (m.learned?.length ? `<button class="learned" data-a="learned">${ICON.mind}<span>Remembered: ${esc(m.learned.join(' '))}</span></button>` : '')
    + (busy ? '' : `<div class="acts">${m.content ? act('copy', 'copy', 'Copy') + act('export', 'save', 'Save as PDF or Word') : ''}${last && !run ? act('retry', 'again', 'Try again') : ''}${m.model && LAB ? `<span>${esc(m.before?.length ? `${[...new Set(m.before)].join(', ')}, finished by ${m.model}` : m.model)}</span>` : ''}</div>${tabs && last && !run ? '<p class="hint">The chat continues from the answer you have open.</p>' : ''}`);
}
const stepsHTML = (m, busy) => (m.steps ? `<ol class="steps" aria-label="Steps">${m.steps.map(s => `<li class="${s.s === 'now' && !busy ? 'next' : s.s}">${s.s === 'done' ? ICON.ok : ''}<span>${esc(s.t)}</span></li>`).join('')}</ol>` : '') + (m.used?.length ? `<p class="hint skill">${ICON.mind}<span>${m.used.length > 1 ? 'Skills' : 'Skill'}: ${esc(m.used.join(', '))}</span></p>` : '');
// What waits for the user: things to allow in a connected app, a question with buttons, dates for the calendar.
function asksHTML(m, open) {
  return (m.asks || []).map((q, n) => q.state ? `<p class="hint">${q.state === 'no' ? 'Not allowed: ' : 'Allowed: '}${esc(q.what)}</p>` : `<div class="ask"><b>${esc(q.what)}?</b>${q.detail ? `<details><summary>See exactly what</summary><pre>${esc(q.detail)}</pre></details>` : ''}${open ? `<div class="btns"><button class="solid" data-a="allow" data-n="${n}">Allow</button><button class="line" data-a="always" data-n="${n}">Always for ${esc(q.app)}</button><button class="line" data-a="deny" data-n="${n}">Don’t allow</button></div>` : '<p class="hint">Not done.</p>'}</div>`).join('')
    + (m.choice ? quiz.html(m, open) : '')
    + (m.dates || []).map((d, n) => `<div class="pack">${artHTML(`data-a="date" data-n="${n}"`, 'cal', d.title, links.dateText(d))}</div>`).join('')
    + (m.connect || []).map((n, i) => { const has = S.links.some(l => l.name === n || n === 'GitHub' && l.k === 'github'), set = n === 'GitHub' && !setup.github && setup.admin; return `<div class="pack">${artHTML(`data-a="connect" data-n="${i}"`, has ? 'ok' : 'plug', has ? `${n} is connected` : `${set ? 'Set up' : 'Connect'} ${n}`, has ? 'Tap to go on' : set ? 'Once, for everyone who uses Olad' : ['Calendar', 'Android phone', 'Blender'].includes(n) || n === 'GitHub' && !setup.github ? 'See the steps' : 'Sign in and allow Olad to use it')}</div>`; }).join('')
    + (m.place?.gone && open ? `<div class="pack">${artHTML('data-a="allow-repo"', 'plug', 'Choose repositories', 'Allow Olad to use it on GitHub')}</div>` : '')
    + (m.found || []).map((f, n) => `<div class="pack">${artHTML(`data-a="found" data-n="${n}"`, 'mind', f.names.length === 1 ? f.names[0] : count(f.names.length, 'skill', 'skills'), 'Look at it and add it')}</div>`).join('')
    + (m.tasks || []).map((t, n) => `<div class="pack">${artHTML(`data-a="task" data-n="${n}"`, 'clock', t.name, plans.text(t))}</div>`).join('')
    + (m.spawned?.length ? m.spawned.map(s => `<div class="pack">${artHTML(`data-a="goto" data-id="${esc(s.id)}"`, 'chat', s.title, 'Works on its own in this project')}</div>`).join('') : '')
    + (m.notes?.length ? `<button class="learned" data-a="notes">${ICON.mind}<span>Saved to the project: ${esc(m.notes.join(' '))}</span></button>` : '');
}
const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// What was searched and read for this reply, and what it cost.
function webHTML(m, busy) {
  const w = m.web; if (!w?.steps.length) return '';
  const s = w.steps.filter(x => x.k === 'search').length, o = w.steps.filter(x => x.k === 'page').length, f = w.steps.filter(x => x.k === 'file').length, l = w.steps.filter(x => x.k === 'look').length, r = w.steps.filter(x => x.k === 'cmd').length, u = w.steps.filter(x => x.k === 'app').length, d = w.steps.filter(x => x.k === 'site').reduce((n, x) => n + (x.n || 0), 0);
  const now = busy && runs.get(chat).live.get(m), sum = now ? now + '…' : [s && count(s, 'search', 'searches'), o && count(o, 'page opened', 'pages opened'), d && count(d, 'file downloaded', 'files downloaded'), f && count(f, 'file written', 'files written'), r && count(r, 'command run', 'commands run'), l && (l > 1 ? `looked at the page ${l} times` : 'looked at the page'), u && count(u, 'step in your apps', 'steps in your apps'), LAB && w.cost > 0 && `$${w.cost < 0.01 ? w.cost.toFixed(4) : w.cost.toFixed(2)} in total`].filter(Boolean).join(' · ') || 'Website not downloaded';
  const row = x => x.k === 'search' ? `<li>${ICON.dig}<span>${esc(x.q)}<small>${esc(x.err || count(x.n ?? 0, 'result', 'results'))}</small></span></li>`
    : x.k === 'look' ? `<li>${ICON.eye}<span>Opened ${esc(x.path)} on a ${x.phone ? 'phone' : 'computer'}<small>${esc(x.err || (x.n ? count(x.n, 'problem', 'problems') + ' found' : 'No errors'))}</small></span></li>`
    : x.k === 'cmd' ? `<li>${ICON.run}<span><code>${esc(x.q)}</code><small>${x.code ? 'Exit code ' + x.code : x.code === 0 ? 'Worked' : 'Running'}</small></span></li>`
    : x.k === 'app' ? `<li>${ICON.plug}<span>${esc(x.q)}</span></li>`
    : x.k === 'file' ? `<li>${ICON.doc}<span>${esc(x.path)}<small>${size(x.n)}</small></span></li>`
    : x.k === 'site' ? `<li>${ICON.save}<span><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(host(x.url))}</a><small>${esc(x.err || count(x.n || 0, 'file', 'files'))}</small></span></li>`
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
  return `<div class="hello">${inApp ? '' : EYE}<h2><em>Good ${h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}${n ? ',' : '.'}</em>${n ? ' ' + esc(n) + '.' : ''}<br>What are we making?</h2>${!inApp ? '' : links.eyeOn() ? `<button class="eyeCard" data-eye>${EYE}<span><b></b><small></small></span></button>` : `<button class="eyeCard big" data-eye>${EYE}<b></b><span></span><i></i></button>`}<div class="starts">
    <button data-s="Build a web page for ">${ICON.web}Web page</button><button data-s="Write a PDF about ">${ICON.doc}PDF or Word</button><button data-s="Make a presentation about ">${ICON.deck}Presentation</button>${canSearch() ? `<button data-s="?">${ICON.dig}Deep research</button>` : ''}<button data-s="Draw a picture of ">${ICON.edit}Draw a picture</button><button data-s="+">${ICON.pic}Picture or video</button></div>${LAB ? '<p class="hint">This is your test page. Users see the same chat without the model names, and follow what you set in Admin settings.</p>' : ''}</div>`;
}
// The eye's cards say what a tap does now: connect the phone and turn the eye on, or open its settings.
function eyes() {
  const on = links.eyeOn(); for (const c of document.querySelectorAll('.eyeCard[data-eye]')) {
    const [b, s, i] = [c.querySelector('b'), c.querySelector('small,b+span'), c.querySelector('i')]; b.textContent = i ? 'Ask about anything on your screen' : on ? 'The eye' : 'Turn on the eye';
    s.textContent = i ? 'The eye stays at the top of your screen, in every app. Tap it and ask.' : 'Ask about your screen'; if (i) i.textContent = 'Turn on the eye';
  }
}
if (inApp) { document.addEventListener('click', e => { if (e.target.closest('[data-eye]')) { nav(false); links.eye(); } }); document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (!chat.msgs.length && !chat.project) draw(); else eyes(); }); }
function draw() {
  const log = $('log'), run = runs.get(chat);
  log.innerHTML = chat.msgs.length ? chat.msgs.map((m, i) => `<div class="${m.role === 'user' ? 'me' : 'bot'}" data-i="${i}">${msgHTML(m, i)}</div>`).join('') : chat.project && proj.of(chat) ? proj.home(proj.of(chat)) : chat.code ? codes.home() : hello();
  hydrate(log); log.scrollTop = chat.msgs.length ? log.scrollHeight : 0;
  $('send').innerHTML = run ? ICON.stop : ICON.send; $('send').setAttribute('aria-label', run ? 'Stop' : 'Send');
  drawSide(); drawWeb(); own.chips(); codes.draw(); if (inApp) eyes();
}
function drawMsg(m) { const i = chat.msgs.indexOf(m), el = i >= 0 && $('log').querySelector(`[data-i="${i}"]`); if (el) { el.innerHTML = msgHTML(m, i); hydrate(el); } }
// Long replies take longer to draw, so they are drawn less often. That leaves the phone time to receive them.
let queued = false, rest = 0;
function drawLive() {
  if (queued) return; queued = true;
  setTimeout(() => requestAnimationFrame(() => {
    queued = false; const run = runs.get(chat); if (!run) return;
    const t = performance.now(), log = $('log'), stick = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    const end = chat.msgs.at(-1); codes.live(end); for (const m of chat.msgs) if (m === end || run.live.has(m)) drawMsg(m); if (stick) log.scrollTop = log.scrollHeight;
    rest = Math.min(400, (performance.now() - t) * 3);
  }), rest);
}
const shortName = n => n.replace(/^[^:]{2,20}: /, '');
function drawSide() {
  const q = $('seek').value.trim().toLowerCase(), day = new Date().setHours(0, 0, 0, 0); let group = '';
  const hit = mineHere().filter(c => !!c.code === !!chat.code).filter(c => q ? true : !c.project || !proj.of(c)).filter(c => !q || c.title.toLowerCase().includes(q) || c.msgs.some(m => m.content.toLowerCase().includes(q)));
  $('chats').innerHTML = hit.map(c => {
    const t = parseInt(c.id.slice(0, -4), 36), g = q ? '' : t >= day ? 'Today' : t >= day - 6 * 864e5 ? 'This week' : 'Earlier', head = g !== group ? `<h3>${g}</h3>` : ''; group = g;
    return `${head}<li class="${c === chat ? 'on' : c.unread && !runs.has(c) ? 'new' : ''}"><button class="open" data-id="${esc(c.id)}">${runs.has(c) ? '<i class="live" role="img" aria-label="Working"></i>' : ''}${esc(c.title || 'New chat')}</button><button class="del" data-id="${esc(c.id)}" aria-label="Delete chat ${esc(c.title)}">${ICON.x}</button></li>`;
  }).join('') || `<p>${q ? 'Nothing matches.' : chat.code ? 'Your coding sessions will be listed here.' : 'Your chats will be listed here.'}</p>`;
  proj.side(); $('where').hidden = LAB || !proj.of(chat); if (!$('where').hidden) $('where').innerHTML = ICON.proj + `<span>${esc(proj.of(chat).name)}</span>`;
  document.body.classList.toggle('pick', !LAB && (!!setup.models?.length || setup.admin)); $('model').title = 'Change model'; $('model').setAttribute('aria-label', `Model: ${shortName(model().name)}. Change model`);
  if (!LAB) return void ($('model').innerHTML = `<span>${esc(shortName(model().name))}</span>${ICON.down}`, $('setBtn').textContent = pref.initials());
  const team = chosen().length;
  $('model').innerHTML = `<span>${esc(shortName(S.model.name))}</span>${team > 1 ? `<b>+${team - 1}</b>` : ''}${ICON.down}`;
  $('teamBtn').hidden = team < 2; $('teamBtn').textContent = `${team} charges`; $('teamBtn').title = `${team} models answer each message, and each one charges separately`;
  $('setBtn').textContent = pref.initials();
}

/* ---- Web search button ---- */
function drawWeb() {
  const b = $('web'), on = deep || S.web === 'on';
  b.innerHTML = (deep ? ICON.dig : ICON.globe) + `<span>${deep ? 'Deep research' : on ? 'Web' : 'Web off'}</span>`; b.classList.toggle('on', on);
  b.setAttribute('aria-label', `Web search: ${deep ? 'deep research' : on ? 'on' : 'off'}`);
  $('box').placeholder = deep ? 'What should Olad research?' : 'Message Olad';
}
const canSearch = () => !!S.key || setup.has.includes('openrouter') && (setup.search || setup.admin);
$('web').onclick = () => {
  const set = (d, v) => () => { deep = d; if (v !== S.web) change('web', v); drawWeb(); $('box').focus(); }, search = canSearch(), key = search ? '' : ' Searching needs an OpenRouter key, even with other models.';
  if (!LAB) return menu($('web'), [['globe', 'Web on', set(false, 'on'), search ? 'Olad searches and opens websites when it needs to.' : 'Olad opens websites when it needs to.'], ...(search ? [['dig', 'Deep research', set(true, S.web), 'For your next message: many searches and pages. Takes a few minutes.']] : []), ['x', 'Web off', set(false, 'off'), 'Olad answers from what it already knows.']]);
  menu($('web'), [
    ['globe', 'Web on', set(false, 'on'), `The AI searches and opens websites when it needs to. Each search costs about $0.01 from your OpenRouter credit, also with free models. Opening websites has no fee.${key}`],
    ['dig', 'Deep research', set(true, S.web), 'For your next message: up to 15 searches and 15 pages. Takes a few minutes. Searches cost up to about $0.15, and the model’s own price is added.'],
    ['x', 'Web off', set(false, 'off'), 'The AI answers from what it already knows.'],
  ]);
};

/* ---- Attachments ---- */
const pick = accept => { $('pick').accept = accept; $('pick').click(); };
$('plus').onclick = () => menu($('plus'), [['pic', 'Pictures', () => pick('image/*')], ['vid', 'Videos', () => pick('video/*')], ['doc', 'Files', () => pick('')], ['book', 'Skills', () => own.pick(), chat.skills?.length ? chat.skills.map(s => s.name).join(', ') : 'Choose one for this chat']]);
$('pick').onchange = () => { attach([...$('pick').files]); $('pick').value = ''; };
async function attach(list) {
  for (const file of list) {
    if (tray.length >= 10) { toast('You can add up to 10 files to one message.'); break; }
    try {
      const { blob, ...f } = await files.read(file); await files.put(f.id, blob);
      if (/\.zip$/i.test(f.name) && f.size < 5.8e6) { const r = await drive('unpack', { bytes: new Uint8Array(await blob.arrayBuffer()), folder: bare(f.name) }); if (r.folder) { f.folder = r.folder; toast(`${f.name} is unpacked in My files.`); } }
      tray.push(f); drawTray();
    }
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
  if (blind.length && !LAB) { $('warn').innerHTML = '<span>Olad can’t see pictures or videos right now.</span>'; return ok; }
  if (blind.length) { $('warn').innerHTML = `<span>${esc(blind.map(m => shortName(m.name)).join(' and '))} can’t see pictures or videos.</span><button type="button">Choose one that can</button>`; $('warn').querySelector('button').onclick = () => openModels(need); }
  return ok;
}
addEventListener('paste', e => { const l = [...(e.clipboardData?.files || [])]; if (l.length && user && !layers.length) { e.preventDefault(); attach(l); } });
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => { if (!user || !e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); $('card').classList.toggle('over', t === 'dragover'); if (t === 'drop' && !layers.length) attach([...e.dataTransfer.files]); });

/* ---- Talking to the model ---- */
const fence = t => '`'.repeat(Math.max(3, ...[...t.matchAll(/`+/g)].map(m => m[0].length + 1)));
// Only the user's own instructions and memory go in the system message. Olad adds no rules of its own.
// Once a website's words are in the conversation, the name and memory are left out ("guarded"), so that a page cannot get at them.
function system(research, guarded, sketch, past = '', project = '') {
  const { text } = S.persona, name = guarded ? '' : S.persona.name, mem = S.memory.on && !guarded ? S.memory.list : [], out = [];
  if (text.trim()) out.push(text.trim());
  if (project) out.push(project);
  if (name.trim()) out.push(`The user's name is ${name.trim()}.`);
  if (mem.length) out.push('What you know about the user from earlier chats:\n' + mem.map(x => '- ' + x.text).join('\n'));
  if (S.memory.who && S.memory.on && !guarded) out.push('What kind of person the user is, so that your replies fit them: ' + S.memory.who);
  if (past && S.memory.on && !guarded) out.push(past);
  if (research) out.push(web.DEEP);
  if (sketch) out.push(art.HINT);
  return out.join('\n\n');
}
async function build(msgs, a) {
  const out = []; let made = [];
  for (const m of msgs) {
    if (m.role === 'assistant') { if (m.content) out.push({ role: 'assistant', content: m.doc?.own ? `${m.content}\n\n[The text of the file "${m.doc.title}":]\n\n${m.doc.md}` : m.content + (m.sent?.length ? `\n\n[In the user's files, with a card in the chat: ${m.sent.map(s => `the folder "${s.folder}", ${s.files} files`).join('; ')}]` : '') + (m.choice ? '\n\n' + asText(m.choice) : '') }); else if (m.choice) out.push({ role: 'assistant', content: asText(m.choice) }); if (m.files) made.push(...m.files.filter(f => f.kind === 'image')); continue; }
    const parts = [], text = t => parts.push({ type: 'text', text: t }), see = url => parts.push({ type: 'image_url', image_url: { url } });
    for (const f of made.slice(-2)) try {
      if (f.code) { const q = fence(f.code); text(`The picture "${f.name}" you made earlier, drawn with this ${f.lang} code:\n${q}\n${f.code}\n${q}`); } else text(`The picture you made earlier${f.from ? `, from the description "${f.from}"` : ''}${a.sees.includes('image') ? '' : ' (the user can see it, but this model can’t)'}${a.sees.includes('image') ? ':' : '.'}`);
      if (a.sees.includes('image')) see(await files.dataUrl(await files.get(f)));
    } catch {}
    made = [];
    for (const f of m.files || []) {
      if (f.work) { text(`[The user added "${f.name}". It is in the workspace as ${f.work}.]`); if (f.kind === 'data') continue; }
      let blob; try { blob = await files.get(f); } catch { text(`[File "${f.name}" is missing]`); continue; }
      if (f.kind === 'data') { text(f.folder ? `[The user attached "${f.name}". It is unpacked in the folder "${f.folder}" of the user's files.]` : `[The user attached the file "${f.name}". Code can open it: use run_code.]`); continue; }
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

// Runs drawing code and adds the finished pictures to the message. Gives what the model gets to know about it.
async function drawPicture(msg, { language, code, title, width, height, replace }, pics, r, kit) {
  const say = t => { msg.drawing = t; r.note = t; drawLive(); };
  try {
    const pictures = await Promise.all(/^svg$/i.test(language) ? [] : pics.map(async f => { const b = await files.get(f); return b.type === 'image/png' ? b : files.toImage(b, 'image/png', 3000); }));
    const out = await art.run({ lang: language, code, width, height, pictures, kit, signal: r.ctl.signal, note: say }), name = slug(String(title || 'Picture')), lang = art.LANGS[language.toLowerCase()];
    if (replace === true) { const old = (msg.files || []).filter(f => f.code), last = old.filter(f => f.code === old.at(-1).code); if (last.length) { msg.files = msg.files.filter(f => !last.includes(f)); sweep([{ files: last }]); } }
    for (const [i, b] of out.pictures.entries()) { await addFile(msg, b, `${name}${i ? ' ' + (i + 1) : ''}.${b.type.split('/')[1].replace('jpeg', 'jpg')}`, 'image'); Object.assign(msg.files.at(-1), { code, lang }); }
    return out;
  } finally { delete msg.drawing; drawLive(); }
}

// Adds one line from the app to the user's last message. Small models follow it better there than in a system message.
function tellModel(messages, t) {
  const m = messages.findLast(m => m.role === 'user'); if (!t || !m) return;
  m.content = typeof m.content === 'string' ? `${m.content}\n\n${t}` : [...m.content, { type: 'text', text: t }];
}
/* The server writes the reply (src/run.js), so it goes on when this page is closed. msg.run names it there. */
const runId = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12), BIG = 15e6;
// The user's own last words. Tapped answers complete the message that was asked about, so that one comes along.
const said = history => { const i = history.findLastIndex(m => m.role === 'user' && !m.auto && m.content), m = history[i]; return !m ? '' : m.picked ? [said(history.slice(0, i)), m.content].filter(Boolean).join('\n\n') : m.content; };
// Goes on under a new name, and remembers in the chat how far this reply got.
function nextRun(c, msg, more) { ended.push(msg.run.id); msg.run = { ...msg.run, ...more, id: runId() }; if (chats.includes(c)) save(c); }
async function getReply({ c, model: { p, id }, a, msg, r, history, last, fmt, draws }, fresh) {
  const code = c.code, project = proj.of(c), kind = kindOf(said(history), { deep: last?.deep, page: false }), byHand = dev.on && !draws && !fmt && !msg.n && !msg.run.pack && !c.helper, work = !!code || byHand || kind !== 'chat' || !!project || history.some(m => m.steps || m.sent || m.connect), loose = filesIn(history).filter(f => !/^(image|video|frames)$/.test(f.kind));
  const pics = filesIn(history).filter(f => f.kind === 'image').slice(-4), sketch = !draws && !fmt && !code && art.wanted(last?.content || '');
  const research = !!last?.deep && !draws, on = !draws && (research || S.web === 'on'), able = !draws && a.tools !== false;
  if (msg.run.sees) a = { ...a, sees: msg.run.sees };
  const noVideo = () => { a = { ...a, sees: a.sees.filter(x => x !== 'video') }; };
  // After a video was refused for lack of credit, frames are sent straight away for some hours, which also saves the upload.
  if (msg.run.small) a = { ...a, sees: a.sees.filter(x => !/^(video|file)$/.test(x)) };
  if (msg.run.frames || p === 'openrouter' && a.sees.includes('image') && Date.now() - facts.broke < 6 * 36e5) noVideo();
  let base, more = [], state, thought, cuts = 0, drawn = 0, looks;
  const small = async f => files.dataUrl(await files.toImage(await files.get(f), 'image/jpeg', 1024)), by = draws ? null : painter();
  // A clear request for a photo or art goes straight to the picture model, so a busy chat model cannot stop it.
  const mine = (last?.files || []).filter(f => f.kind === 'image').slice(0, 4), shown = (history.findLast(m => m.role === 'assistant')?.files || []).filter(f => f.kind === 'image' && !f.code).slice(-1);
  const other = (last?.files || []).some(f => f.kind !== 'image'), asks = !by || msg.run.fast || fmt || code || research || other || mine.length && !by.edit ? '' : art.request(last?.content || '', { first: history.length < 2, picture: by.edit && (mine.length || shown.length) });
  const before = history.findLast(m => m.role === 'assistant'); // its skills stay at hand
  const wish = asks === 'new' && S.memory.on && chats.length > 1 && PAST.test(last.content) ? 'ask' : asks; // it is about another chat
  const direct = by && (wish === 'new' || wish === 'change' || sketch && !able && (by.edit || !mine.length) && kindOf(last.content, { picture: true }) === 'draw');
  const past = S.memory.on && last ? recall(chats.filter(x => !!x.lab === !!c.lab && !x.code === !code && (x.project || '') === (c.project || '')), c, history.filter(m => m.role === 'user').slice(-2).map(m => m.content).join('\n')) : '';
  async function wished() {
    const refs = !by.edit ? [] : await Promise.all((mine.length || wish === 'new' ? mine : wish === 'change' || /\b(it|this|that|him|her|them|same|again)\b/i.test(last.content) ? shown : []).map(small));
    // These words lean on the chat, and no chat model turns them into a description, so what was said goes with them.
    let prompt = last.content; const said = wish === 'new' || wish === 'change' || refs.length ? [] : history.slice(0, -1).filter(m => m.content).slice(-4);
    if (said.length) prompt += '\n\nWhat was said before, for the details of the picture:\n' + said.map(m => m.content.replace(/```[^]*?(```|$)/g, ' ').trim().slice(m.role === 'user' ? 0 : -800).slice(0, 800)).join('\n');
    return { model: refs.length ? by.edit : by.model, prompt, refs, shape: art.shapeOf(last.content) };
  }
  async function job() {
    if (direct) { const image = await wished(); return { p: by.p, model: image.model, image }; }
    if (draws && !a.makes.includes('text')) { // models that only make pictures have their own address
      const from = (last?.files || []).filter(f => f.kind === 'image'); if (!from.length) from.push(...filesIn(history).filter(f => f.kind === 'image').slice(-1));
      const refs = a.sees.includes('image') ? await Promise.all(from.slice(0, 4).map(async f => p === 'pollinations' ? small(f) : files.dataUrl(await files.get(f)))) : [];
      return { p, model: id, image: { model: id, prompt: last?.content || 'Improve this picture', refs } };
    }
    if (!base) { base = await build(history, a); tellModel(base, fmt ? conv.WRITE(fmt, conv.isDeck(fmt) ? 'presentation' : FMT[fmt][0], pics.length, conv.redo(last?.content || '', history.findLast(m => m.role === 'assistant')?.doc) ? '' : lastLooks(c)) : !able && !draws && conv.mentions(last?.content || '') ? conv.KNOW : ''); }
    const next = await Promise.all((msg.run.next || []).map(async x => ({ p: x.p, model: x.m, ...(x.dark ? { dark: true } : {}), quick: S.quick && !research && !!(await abilities({ p: x.p, id: x.m })).quick })));
    if (by && able) looks ??= !by.edit ? [] : (await Promise.all(pics.map(async f => ({ name: f.name, url: await small(f).catch(() => '') })))).filter(x => x.url);
    const offers = !msg.n && !draws && !msg.run.pack && /\b(connect\w*|link|log ?in|sign ?in|github|git|repo\w*|push|calendar|blender|gmail|e-?mails?|drive|notion|todoist|linear|airtable|gamma|netlify|cloudflare|supabase|neon|sentry|stripe|calendly|hugging ?face|android|my phone|whats ?app|phone apps?)\b/i.test(said(history)) ? links.offers() : [];
    const both = tools => [false, true].map(guarded => [system(research && tools, guarded, sketch && !tools, past, project ? proj.about(project) : ''), tools && byHand && dev.about(), tools && able && !msg.n && !draws && (S.links.length || offers.length) && links.about(S.links.filter(l => l.k !== 'phone' || !c.helper))].filter(Boolean).join('\n\n'));
    return {
      p, model: id, messages: [...base, ...more], base: base.length, state, sees: a.sees, video: a.sees.includes('video') && a.sees.includes('image') && filesIn(history).some(f => f.kind === 'video'),
      sys: { tools: both(true), plain: both(false) }, able, on, research, draws, canSearch: canSearch(), cheap: facts.cheap, quick: S.quick && !research && !!a.quick, next, fast: msg.run.fast || false, wait: !!msg.run.wait, look: !!msg.run.look, words: last?.content || '',
      texts: [S.persona.text, project?.instructions || '', ...history.filter(m => m.role === 'user').map(m => m.content)], links: history.flatMap(m => m.web?.found || []), code, pageTools: [...(code ? [codes.TOOL] : [art.tool(pics), ...(fmt ? [] : [conv.tool(pics.length)]), art.codeTool(loose.map(f => f.name))]), ...(byHand ? dev.tools() : [])],
      title: c.title, chat: c.id, skills: msg.n || draws ? [] : await own.forJob([...history.filter(m => m.role === 'user').slice(-3).map(m => m.content), last?.content || ''].join('\n').slice(-6000), !!msg.run.pack), skillUse: S.skillUse, picked: (c.skills || []).map(s => s.id), offers, linked: links.linked(), how: links.how(), asked: history.map(m => m.place?.ask && m.place.app).filter(Boolean),
      lab: !!c.lab, dates: /\b(calendar|remind|meetings?|appointments?|schedule|events?|book|deadline)\b/i.test(said(history)), plans: !msg.n && !msg.run.pack && !c.lab && /\b(schedul\w*|remind\w*|every|each|daily|weekly|monthly|hourly|tomorrow|tonight|later|automatically|by yourself)\b/i.test(said(history)), work, ask: !msg.run.pack && !!last?.content, project: !!project, helper: !!c.helper, guarded: !!last?.stranger, apps: msg.n || draws ? [] : links.forJob().filter(l => l.k !== 'phone' || !c.helper), zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      used: before?.used, answers: !!before?.choice,
      drive: !msg.n && !fmt && !draws, folders: [...(code ? [code.folder] : []), ...sentIn(history).map(s => s.folder), ...filesIn(history).map(f => f.folder).filter(Boolean), ...(project ? [project.folder] : [])], got: sentIn(history).filter(s => !s.own).map(s => s.folder), // with several models, only the first uses the files
      ...(by && able ? { painter: { ...by, refs: looks, ...(wish === 'ask' ? { asked: await wished() } : {}) } } : {}),
      bring: { from: (x => x && copyOf(x, 'pdf', c))(able && !fmt && conv.source(history)), loose: loose.map(({ id, name }) => ({ id, name })), pics: pics.map(({ id, name, type }) => ({ id, name, type })), folder: project?.folder || '' }, // for the server, when this page is closed or paused
      msg: Object.fromEntries(['content', 'think', ...MADE].filter(k => msg[k] !== undefined).map(k => [k, msg[k]])),
    };
  }
  async function tool(call, kit) {
    let x; try { x = JSON.parse(call.function.arguments || '{}') || {}; } catch { return 'The request was not valid JSON.'; }
    if (call.function.name === 'run_command') return codes.command(x, msg, c, r);
    if (dev.is(call.function.name)) return dev.run(call.function.name, x, { m: msg, r, sees: a.sees.includes('image'), stranger: () => !!last?.stranger || !!msg.web?.steps.some(s => s.k !== 'file' && s.k !== 'look') });
    if (call.function.name === 'make_file') return makeFile(x, msg, c);
    if (call.function.name === 'run_code') return compute(x, msg, r, loose, project, kit);
    if (drawn++ >= 5) return SPENT;
    try {
      const out = await drawPicture(msg, x, pics, r, kit), said = out.text ? ' The code printed: ' + out.text.slice(0, 2000) : '';
      if (!a.sees.includes('image')) return 'The picture is finished and the user can see it. Make another one only if the user asked for several in their last message.' + said;
      const small = await files.toImage(out.pictures.at(-1), 'image/jpeg', 768);
      return { text: 'The picture is finished and the user can see it. If something in it is wrong, draw it again with replace on.' + said, drawn: await files.dataUrl(small) };
    } catch (e) { if (r.ctl.signal.aborted || e?.shown) throw e; if (typeof e !== 'string') console.error(e); return 'The picture was not made. ' + (typeof e === 'string' ? e : 'Something went wrong in the app.'); }
  }
  if (msg.run.pack) return job();
  for (;;) {
    const end = fresh ? await begin(c, msg, r, await job()) : await follow(msg, r).catch(e => { // the phone closed Olad before the message was sent
      if (e?.code === 'lost' && !cuts && Date.now() - parseInt(msg.run.id.slice(1, 9), 36) < 6e5) return { cut: true }; throw e; });
    fresh = true;
    if (end.error) throw { shown: end.error };
    if (end.broke) { facts.broke = Date.now(); store.set('facts', facts); toast('OpenRouter takes whole videos only with credit, so the AI gets still pictures from yours, without the sound.'); }
    if (end.small) { if (msg.run.small) throw { shown: 'These files are too big to send together. Send fewer or smaller files, or start a new chat.' }; a = { ...a, sees: a.sees.filter(x => !/^(video|file)$/.test(x)) }; base = null; nextRun(c, msg, { small: true }); continue; }
    if (end.frames) { noVideo(); base = null; nextRun(c, msg, { frames: true }); continue; }
    if (end.cut) { // the server restarted in the middle, which happens when Olad is updated
      if (cuts++) throw { shown: 'Olad restarted while this reply was being written. Try again.' };
      msg.content = ''; if (!more.length) { delete msg.think; for (const k of MADE) delete msg[k]; } else msg.think = thought; nextRun(c, msg); continue; // the part that is written again must not stand there twice
    }
    if (!end.calls) return end.done;
    // Drawing and making files need this page. After that the server goes on.
    base ??= await build(history, a); more = end.messages; state = end.state; thought = msg.think;
    const results = await Promise.all(end.calls.map(c => tool(c, end.kit || []))), made = results.filter(x => x.drawn);
    more.push(...end.calls.map((call, i) => ({ role: 'tool', tool_call_id: call.id, content: results[i].text || results[i] })), ...end.after);
    if (made.length) more.push({ role: 'user', content: made.flatMap(x => [{ type: 'text', text: x.about || 'The picture made by the draw_picture tool:' }, { type: 'image_url', image_url: { url: x.drawn } }]) });
    nextRun(c, msg);
  }
}
const MADE = ['web', 'sent', 'steps', 'choice', 'notes', 'spawn', 'asks', 'used', 'dates', 'tasks', 'connect', 'found', 'place']; // what the server fills in beside the text
const sentIn = msgs => msgs.flatMap(replies).flatMap(m => m.sent || []);
async function begin(c, msg, r, job) {
  if (job.apps?.length) await links.freshen(job.apps);
  const body = JSON.stringify({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...job, keys: keysFor(job) });
  if (new Blob([body]).size < BIG) return follow(msg, r, body, !!job.state);
  return { small: true };
}
const keysFor = job => { const list = p => [...new Set([call.last(p), ...keysOf(p)])].filter(Boolean); return Object.fromEntries(['openrouter', 'cloudflare', 'classic', job.p, ...(job.painter ? [job.painter.p] : []), ...(job.next || []).map(m => m.p)].map(p => [p, list(p)])); };
// Everything the server needs to do a scheduled task by itself. The name and memory stay out, because this copy is not locked with the password.
async function pack(t) {
  const c = { ...blank(proj.has(t.project) ? t.project : ''), msgs: [{ role: 'user', content: t.text }] }, msg = { role: 'assistant', content: '', run: { id: 'pack', ...pickFor(chosen()[0] || AUTO, c), pack: true } }, model = { p: msg.run.p, id: msg.run.m }, a = await abilities(model), draws = a.makes.includes('image');
  const job = await getReply({ c, model, a, msg, r: {}, history: c.msgs, last: c.msgs[0], draws, fmt: draws ? '' : conv.wantsDoc(t.text) }, true);
  for (const k in job.sys || {}) job.sys[k] = [job.sys[k][1], job.sys[k][1]];
  return { ...job, keys: keysFor(job), apps: t.reach ? links.forJob().filter(l => !l.refresh && !/^(blender|phone)$/.test(l.k)) : [] };
}
const addPic = (r, u) => { if (u && !r.pics.includes(u)) r.pics.push(u); };
const wakers = new Set; // called when the page is looked at again, or the internet is back
// Gets the reply from the server while it is written, and connects again whenever the connection drops.
// "body" starts it; without it, the server is already writing. Starting the same reply twice is harmless.
async function follow(msg, r, body, more) {
  const stop = r.ctl.signal, q = '?' + new URLSearchParams({ user: user.id, id: msg.run.id, ...(more ? { more: 1 } : {}) }); let end = null, tries = 0;
  const hear = x => {
    if ('content' in x) msg.content = x.content; if ('think' in x) msg.think = x.think;
    if (x.c) msg.content += x.c; if (x.t) msg.think = (msg.think || '') + x.t;
    if (x.m) { const open = msg.web?.open; for (const k of MADE) delete msg[k]; delete msg.model; delete msg.err; delete msg.drawing; Object.assign(msg, x.m); if (msg.web) msg.web.open = open; r.note = x.note; }
    for (const u of x.pics || (x.pic ? [x.pic] : [])) addPic(r, u);
    if (x.ask && !document.hidden) fetch('/api/run/here' + q, { method: 'POST' }).catch(() => {}); // the server wants to know who does the next step
    if (x.end) end = x.end;
  };
  for (;;) {
    stop.throwIfAborted();
    const ctl = new AbortController(), quit = () => ctl.abort(); let seen = Date.now();
    const wake = () => { if (Date.now() - seen > 20000) quit(); }, watch = setInterval(() => { if (Date.now() - seen > 45000) quit(); }, 5000); // the server says something every 15 seconds
    stop.addEventListener('abort', quit); wakers.add(wake);
    try {
      const res = await fetch(`/api/run/${body ? 'start' : 'watch'}` + q, { method: 'POST', body, signal: ctl.signal, keepalive: !!body && body.length < 5e4 }); // a short message is still sent when the app closes at once
      if (!res.ok) { const x = await res.json(); if (x.code) throw { shown: x.error, code: x.code }; throw 0; }
      const rd = res.body.getReader(), dec = new TextDecoder; let buf = '';
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        seen = Date.now(); tries = 0;
        const lines = (buf + dec.decode(value, { stream: true })).split('\n'); buf = lines.pop();
        for (const l of lines) if (l) { hear(JSON.parse(l)); body = null; }
        drawLive(); if (end) return end;
      }
    } catch (e) {
      if (stop.aborted) { fetch('/api/run/stop' + q, { method: 'POST', keepalive: true }).catch(() => {}); throw e; }
      if (e?.shown) throw e;
    } finally { clearInterval(watch); stop.removeEventListener('abort', quit); wakers.delete(wake); }
    // A message that never arrived is the user's to send again. A reply that is being written is waited for.
    if (++tries > 3 && body) throw { shown: 'Could not reach Olad. Check your internet connection and try again.' };
    r.note = 'Waiting for your internet connection'; drawLive();
    await new Promise(ok => { const go = () => { clearTimeout(t); wakers.delete(go); stop.removeEventListener('abort', go); ok(); }, t = setTimeout(go, Math.min(15000, 500 * 2 ** tries)); wakers.add(go); stop.addEventListener('abort', go); });
    r.note = '';
  }
}

async function drawBlock(c, msg, b, pics, r) {
  try { await drawPicture(msg, { language: art.drawsIn(b), code: b.text, title: c.title }, pics, r); msg.err = ''; }
  catch (e) { if (r.ctl.signal.aborted) throw e; if (typeof e !== 'string' && !e?.shown) console.error(e); msg.err = e?.shown || 'The code for this picture did not work' + (typeof e === 'string' ? ': ' + e.trim().split('\n').at(-1).slice(0, 300) : '.'); }
}

// The "Draw it" button on code that makes a picture.
async function sketchNow(m, b) {
  const c = chat, ctl = new AbortController(), live = new Map([[m, '']]), r = noteOf({ ctl }, live, m); runs.set(c, { ctl, live, here: true }); m.err = ''; draw();
  try { await drawBlock(c, m, b, filesIn(c.msgs.slice(0, c.msgs.indexOf(m))).filter(f => f.kind === 'image').slice(-4), r); } catch {}
  runs.delete(c); if (chats.includes(c)) save(c); if (c === chat) draw(); else drawSide();
}
const noteOf = (r, live, m) => Object.defineProperty(r, 'note', { get: () => live.get(m), set: t => live.set(m, t) });

// The user connected a phone, and this message or the one that it answers is about something on it.
const phoneJob = (c, words) => !c.helper && S.links.some(l => l.k === 'phone') && (onPhone(words) || !!instant(words) || words.length < 60 && !!c.msgs.findLast(m => m.role === 'assistant' && !m.run)?.web?.steps?.some(s => s.k === 'app' && s.q.startsWith('Phone: ')));
// Which model answers, and which take over if it fails: { p, m, next }.
function pickFor(m, chat) {
  // The models that the owner tested, best first for this message. Those that cost credit wait for the owner's OK.
  const tested = (kind, need) => best((setup.models || []).filter(x => !x.pay || pays() || setup.spare?.includes(x.p)), facts.picks, kind, need);
  const seen = filesIn(chat.msgs).some(f => /^(image|video|frames)$/.test(f.kind));
  const words = said(chat.msgs), phone = !chat.code && phoneJob(chat, words), eye = phone && byEye(words);
  // A model that the owner picked from a service they added themselves can hang there. Then others of that service that passed the test go on.
  if (LAB && isOwn(svcOf(m))) { const l = tested(phone ? 'phone' : chat.code ? 'code' : kindOf(words).replace('draw', 'chat'), '').filter(x => x.p === m.p && x.id !== m.id), can = x => x.sees.includes('image'), sharp = eye || seen, sight = eye && !(can({ sees: (setup.models || []).find(x => sameModel(x, m))?.sees || [SEES.test(m.id) ? 'image' : ''] })) ? l.filter(can).slice(0, 3) : [];
    // Work in photo apps needs eyes. A picked model that has none helps only when those that see do not answer.
    if (sight.length) { const line = [...sight.map(x => ({ p: x.p, m: x.id })), { p: m.p, m: m.id, dark: true }, ...l.filter(x => !can(x)).slice(0, 2).map(x => ({ p: x.p, m: x.id, dark: true }))]; return { ...line[0], next: line.slice(1), fast: true, look: true, sees: ['text', 'image'] }; }
    return { p: m.p, m: m.id, wait: true, ...(phone ? { fast: 'own', ...(eye ? { look: true } : {}) } : {}), next: [...l.filter(x => !sharp || can(x)).slice(0, 3), ...(sharp ? l.filter(x => !can(x)).slice(0, 2) : [])].filter(x => phone || !seen || can(x)).map(x => ({ p: x.p, m: x.id, ...(sharp && !can(x) ? { dark: true } : {}) })) }; }
  if (svcOf(m) !== 'auto') return { p: svcOf(m), m: m.id, ...(phone ? { fast: 'own', ...(eye ? { look: true } : {}) } : {}), ...(!LAB || /(:free|^openrouter\/free)$/.test(m.id) ? { next: [...(LAB ? [] : tested(kindOf(said(chat.msgs)).replace('draw', 'chat'), seen ? 'image' : '').filter(x => !sameModel(x, m)).slice(0, 3).map(x => ({ p: x.p, m: x.id }))), ...spares(setup.spare || [], filesIn(chat.msgs).some(f => /^(image|video|frames)$/.test(f.kind))), ...BACKUP, ...(m.id === FREE.id || !keyOf('openrouter') ? [] : [{ p: 'openrouter', m: FREE.id }])] } : {}) };
  const last = { ...chat.msgs.findLast(m => m.role === 'user'), content: words }, page = chat.msgs.findLast(m => m.role === 'assistant'), kinds = filesIn(chat.msgs).map(f => f.kind);
  const kind = chat.code ? 'code' : kindOf(last.content, { deep: last.deep, page: !!page && pagesOf(page).length > 0, picture: art.wanted(last.content), phone }).replace('draw', keyOf('pollinations') || !pays() ? 'chat' : 'draw'), o = { paid: pays(), router: !!keyOf('openrouter'), others: pays() ? Object.fromEntries(Object.entries(facts.lists || {}).filter(([p]) => p !== 'pollinations' && p !== 'cloudflare' && keyOf(p))) : {} };
  let l = kinds.includes('video') ? choose(facts.picks, kind === 'draw' ? 'chat' : kind, { ...o, need: 'video' }) : [];
  if (!l.length) l = choose(facts.picks, kind, { ...o, need: kinds.some(k => /^(image|video|frames)$/.test(k)) || kind === 'draw' && kinds.includes('image') ? 'image' : '' });
  // Models that see no pictures wait behind those that do: the words of the screen still help.
  if (kind !== 'draw' && !kinds.includes('video')) { const see = eye ? tested(kind, 'image') : [], t = see.length ? [...see.slice(0, 4), ...tested(kind, '').filter(x => !x.sees.includes('image')).slice(0, 3).map(x => ({ ...x, dark: true }))] : tested(kind, seen ? 'image' : '').slice(0, 4); if (eye && l.some(x => x.sees.includes('image'))) l = l.filter(x => x.sees.includes('image')); else if (see.length) l = []; l = [...t, ...l.filter(x => !t.some(y => sameModel(x, y)))].slice(0, 8); }
  const all = l.map(x => ({ p: x.p, m: x.id, ...(x.dark ? { dark: true } : {}) }));
  // Every model in the line has to manage the same message, so it is made for what all of them can see.
  const sees = ['text', 'image', 'video'].filter(k => l.length ? l.every(x => x.dark || x.sees.includes(k)) : k !== 'video');
  const build = (chat.code || kind === 'site') && !kinds.some(k => /^(image|video|frames)$/.test(k)) && (chat.code || !web.typed(last.content).length);
  if (kind !== 'draw' || !all.length) { if (!sees.includes('video')) all.push(...spares(setup.spare || [], kinds.some(k => /^(image|video|frames)$/.test(k))), ...(build ? [BUILDER] : []), ...BACKUP); if (keyOf('openrouter')) all.push({ p: 'openrouter', m: FREE.id }); }
  return { ...all[0], next: all.slice(1), ...(kind === 'phone' ? { fast: true, ...(eye && sees.includes('image') ? { look: true } : {}) } : {}), sees: build && !l.length ? ['text'] : sees };
}
const now = () => chat;
// Sends the chat to every chosen model at the same time.
async function ask(chat = now()) {
  if (runs.has(chat)) return;
  const models = chosen(chat), p = svc() === 'auto' ? 'openrouter' : svc();
  if (!models.length) return adm.open('keys', p);
  freshen();
  const msgs = models.map((m, n) => ({ role: 'assistant', content: '', run: { id: runId(), ...pickFor(m, chat), ...(dev.on ? { dev: HERE } : {}) }, ...(models.length > 1 ? { n, by: shortName(m.name).replace(' (automatic)', '') } : {}) }));
  if (msgs.length > 1) msgs[0].others = msgs.slice(1);
  chat.msgs.push(msgs[0]);
  await finish(chat, msgs, true);
}
// Replies that were being written when the page was closed, or that another device started. The server has them.
function resume() {
  for (const c of chats) { const m = c.msgs.at(-1), msgs = m && !runs.has(c) ? replies(m).filter(x => x.run && (!x.run.dev || x.run.dev === HERE)) : []; if (msgs.length) finish(c, msgs, false); }
}
// Waits for the replies at the end of a chat, and shows and saves them.
async function finish(c, msgs, fresh) {
  const history = c.msgs.slice(0, -1), user = history.findLast(m => m.role === 'user'), ctl = new AbortController(), live = new Map(msgs.map(m => [m, '']));
  const last = user?.auto ? { ...user, content: '' } : user?.picked ? { ...user, content: said(history) } : user; // the app wrote it, so it is not searched for wishes
  runs.set(c, { ctl, live });
  if (fresh) save(c); // with the names of the replies in it, so that they can be found again
  if (c === chat) draw(); else drawSide();
  if (fresh) setTimeout(() => { if (runs.has(c)) bell.offer(); }, 1500);
  const asked = new Map(msgs.map(m => [m, m.run]));
  await Promise.all(msgs.map(async msg => { await answer(c, msg, history, last, noteOf({ ctl }, live, msg), fresh); live.delete(msg); drawLive(); }));
  runs.delete(c);
  const here = !!c.lab === LAB; proj.after(c, msgs, asked);
  // If the answer on screen failed, open one that worked.
  if (c.msgs.at(-1).err && !c.msgs.at(-1).content) { const good = msgs.find(m => !m.err); if (good) open(c, c.msgs.length - 1, good); }
  if (chats.includes(c)) save(c); else { sweep(msgs); queueSync(); }
  if (c === chat) draw(); else drawSide();
  const msg = c.msgs.at(-1);
  if (!chats.includes(c)) return;
  links.keep(c, msg.place); talk.done(c, msg);
  if (c !== chat && here && !ctl.signal.aborted) toast(`${msg.err ? 'The reply stopped' : 'The reply is ready'} in “${c.title.slice(0, 40)}”.`);
  if (msg.err || c.code) return;
  // Code that makes a web page opens full screen by itself.
  const page = pagesOf(msg).at(-1);
  const made = msg.sent?.findLast(s => s.site);
  if (made && c === chat && !layers.length && !document.hidden) openSite(made);
  else if (page && !msg.files && !page.open && c === chat && !layers.length && !document.hidden) openPage(msg, page);
  const by = asked.get(msg); if (last?.content && by && !c.lab && !c.helper && !(c.task && c.msgs.length < 3)) learn(c, msg, { p: by.p, id: by.m, next: by.next }).catch(() => {});
}
// Puts another model's answer in the chat in place of the one on screen.
function open(c, i, next) {
  const now = c.msgs[i]; if (next === now) return;
  const others = replies(now).filter(m => m !== next); delete now.others;
  next.others = others; c.msgs[i] = next;
  if (now.learned) { next.learned = now.learned; delete now.learned; }
}
// Fills msg with one model's answer. Problems end up in msg.err. Without "fresh", the server is already writing it.
async function answer(c, msg, history, last, r, fresh) {
  const model = { p: msg.run.p, id: msg.run.m };
  let done = false; r.pics = [];
  try {
    const a = await abilities(model), draws = a.makes.includes('image'), fmt = draws || c.code ? '' : conv.wantsDoc(last?.content || '', history.findLast(m => m.role === 'assistant')?.doc);
    const reply = (o, fresh) => getReply({ c, model, a, msg, r, history, last, fmt, draws, ...o }, fresh);
    const second = fresh => { // the same request without the file type, for a model that refused because of it
      const h = history.slice(0, -1).concat({ ...last, content: conv.without(last.content) + '\n\nReply with only the text itself.' });
      return reply({ a: { ...a, tools: false }, history: h, last: { ...last, content: '', deep: false }, fmt: '' }, fresh);
    };
    if (fmt) msg.doc ??= { fmt, title: c.title, card: true };
    const again = !fresh && msg.run.again;
    // With several models, only the first does deep research, because each one pays for its own searches.
    done = again ? await second(false) : await reply({ last: msg.n ? { ...last, deep: false } : last }, fresh);
    for (const [i, u] of r.pics.entries()) { const n = msg.files?.length || 0; await addPicture(msg, u); if (msg.files?.length > n && msg.painted?.[i]) msg.files.at(-1).from = msg.painted[i].split('\n\nWhat was said before')[0]; }
    delete msg.painted;
    if (c.code && !(msg.web?.steps || []).some(s => s.k === 'file')) await codes.rescue(c, msg);
    // Some models answer with the code for a picture instead of drawing it. Then the app draws it.
    if (done && !msg.files && !msg.sent?.length && !msg.err && !draws && !fmt && !c.code && art.wanted(last?.content || '')) {
      const b = blocksOf(msg).findLast(art.drawsIn);
      if (b) await drawBlock(c, msg, b, filesIn(history).filter(f => f.kind === 'image').slice(-4), r);
    }
    if (!done) msg.err = 'The connection dropped before the reply finished.';
    else if (!msg.content && (msg.doc?.own || msg.doc?.copy)) msg.content = `Here is your ${FMT[msg.doc.fmt][0]}.`;
    else if (!msg.content && msg.sent?.length && !msg.err) msg.content = msg.sent.some(s => s.site) ? 'Your website is ready.' : 'Your files are ready.';
    else if (!msg.content && !msg.files && !msg.err && !msg.asks && !msg.choice && !msg.dates && !msg.spawn && !msg.connect && !msg.found) msg.err = 'The model sent back an empty reply.';
    if (done && !msg.err && !draws) await fileCard(c, msg, fmt, history, last, async () => {
      if (again) return;
      msg.content = ''; nextRun(c, msg, { again: true }); done = await second(true);
    });
    if (msg.err && msg.doc?.card) delete msg.doc;
    if (msg.doc?.md && /(\]\(\s*<?|src=["']?|url\(["']?)picture/i.test(msg.doc.md)) msg.doc.pics ||= [...filesIn(history).filter(f => f.kind === 'image').slice(-4), ...(msg.files || []).filter(f => f.kind === 'image')].map(({ id, name, type, size, kind }) => ({ id, name, type, size, kind }));
  } catch (e) {
    if (msg.doc?.card) { const own = docs.mark(msg.content, conv.isDeck(msg.doc.fmt)); own.split('</section>').length > 2 ? Object.assign(msg.doc, { md: own, title: docs.titleOf(own, c.title) }) : delete msg.doc; } // what was written so far shows as text, or as the slides that are finished
    if (r.ctl.signal.aborted) msg.err = msg.content ? '' : 'Stopped.';
    else { if (!e?.shown) console.error(e); msg.err = e?.shown || 'The reply stopped because of a problem on this page or your connection. Try again.'; }
  }
  if (c.code) await codes.done(c, msg);
  if (msg.run) { ended.push(msg.run.id); delete msg.run; }
}

// Turns the finished reply into the file that the user asked for. again() asks the model once more, without naming the file type.
async function fileCard(c, msg, fmt, history, last, again) {
  if (c.code || msg.doc?.own || msg.doc?.copy || msg.sent?.length) return;
  if (conv.onlyRefuses(msg.content) && (fmt || conv.mentions(last?.content || ''))) { // it says it has no tools for files, but the app does
    const from = !fmt && conv.source(history.slice(0, -1));
    if (from) { msg.doc = copyOf(from, conv.fmtOf(last.content), c); msg.content = `Here is your ${FMT[msg.doc.fmt][0]}.`; return; }
    if (!fmt) return;
    await again();
  }
  if (!fmt) return;
  if (msg.choice || !msg.content || conv.asksBack(msg.content) || conv.onlyRefuses(msg.content)) return void delete msg.doc; // a question, not a document
  const own = docs.mark(msg.content, conv.isDeck(fmt)), md = own || conv.clean(msg.content), old = conv.redo(last?.content || '', history.findLast(m => m.role === 'assistant')?.doc) && history.findLast(m => m.role === 'assistant').doc.dress;
  msg.doc = { fmt, title: docs.titleOf(md, c.title), md, card: true, ...(old && !own ? { dress: old } : {}) }; dressUp(msg.doc, c);
}
const copyOf = ({ m, ...from }, fmt, c) => ({ ...(m?.doc?.dress ? { dress: m.doc.dress } : {}), ...(m?.doc?.pics ? { pics: m.doc.pics } : {}), fmt: fmt === 'pdf' && conv.isDeck(m?.doc?.fmt) ? 'deck' : fmt, title: m?.doc?.title || docs.titleOf(from.text, c.title), md: from.text, copy: true });
// A text that is not designed yet gets its design from the AI: a short request with an outline, not the whole text (dress.js).
// The first of the models that answers with a design counts. Without one, the file is plain, and opening it later asks again.
async function designFor(md, fmt, title, c, before = '') {
  if (docs.isFree(md)) md = docs.designText(md);
  const end = new AbortController, late = AbortSignal.any([end.signal, AbortSignal.timeout(75e3)]), q = docs.askDesign(md, conv.isDeck(fmt), title, before || lastLooks(c)), m = pickFor(chosen()[0] || AUTO, c), line = [{ p: m.p, m: m.m }, ...(m.next || [])].filter(x => x.p !== 'pollinations').slice(0, 5);
  const one = async x => { const j = await (await call(x.p, 'chat', { body: { model: x.m, messages: [{ role: 'user', content: q }], stream: false }, signal: late })).json(), got = docs.readDesign(j.choices?.[0]?.message?.content); if (!got) throw new Error('no design'); return got; };
  try {
    return await new Promise((ok, no) => {
      let begun = 0, dead = 0, timer; const go = () => { clearTimeout(timer); if (begun >= line.length) return; const i = begun++; timer = setTimeout(go, 25e3); one(line[i]).then(ok, e => { console.warn('design', e); if (++dead === line.length) no(e); else if (i === begun - 1) go(); }); };
      late.addEventListener('abort', () => { clearTimeout(timer); no(late.reason); }, { once: true }); go();
    });
  } catch { return ''; } finally { end.abort(); }
}
const dressing = new WeakMap; // one request for each file, also when it is opened while the first one runs
function dressUp(d, c) {
  if (!d || d.dress || !d.md || docs.isFree(d.md)) return Promise.resolve();
  if (!dressing.has(d)) dressing.set(d, designFor(d.md, d.fmt, d.title, c).then(got => { if (!got) { setTimeout(() => dressing.delete(d), 60e3); return; } d.dress = got; if (chats.includes(c) && !runs.has(c)) save(c); }));
  return dressing.get(d);
}
// The colours and fonts of the newest files.
function lastLooks(c) {
  const l = [c, ...chats.filter(x => x !== c).slice(0, 12)].flatMap(x => (x?.msgs || []).filter(m => m.doc?.md).slice(-2).reverse()).map(m => m.doc.dress || (docs.isFree(m.doc.md) ? m.doc.md : '')).filter(Boolean).slice(0, 3);
  return [...new Set(l.flatMap(t => [...new Set(t.match(/#[0-9a-f]{6}\b/gi) || [])].slice(0, 4).concat((t.match(/font-family:\s*["']?([A-Z][\w ]+)/g) || []).slice(0, 2).map(f => f.replace(/.*:\s*["']?/, '')))))].slice(0, 14).join(', ');
}
// The make_file tool. Gives the text that the model gets back.
async function makeFile({ format, title, content } = {}, msg, c) {
  const fmt = { word: 'word', presentation: 'slides', presentation_pdf: 'deck' }[format] || 'pdf', text = typeof content === 'string' && content.trim(), own = text && docs.mark(text, conv.isDeck(fmt)) || text;
  const from = own ? null : conv.source(c.msgs.filter(m => m !== msg && !replies(m).includes(msg)));
  if (!own && !from) return 'There is no text in this chat yet. Call the tool again with the complete text in "content".';
  msg.doc = own ? { fmt, title: String(title || docs.titleOf(own, c.title)).slice(0, 80), md: own, own: true } : copyOf(from, fmt, c); dressUp(msg.doc, c);
  drawLive(); const more = own ? await docs.check(fmt, own, msg.doc.title, looksOf(msg.doc)).catch(e => (console.error(e), '')) : '';
  return fileReady(FMT[fmt][0], more);
}

// Reads what the user typed for lasting facts about them. Files and replies are never read for this.
// This is an extra request, so it is made only when a message seems to say something lasting, or after several messages.
const ABOUT = /\b(remember|forget|call me|from now on|always|never|na me|my name|(i|we)( a|['’]?)m (?!(going|trying|looking|asking|not sure|sorry|still)\b)|(i|we) (also |really |always |usually )?(live|work|study|speak|run|own|like|love|hate|prefer|have|teach|sell|play|come from)|(my|our) [\w ]{2,30} (is|are|was|called))\b/i;
async function learn(c, msg, chosenModel) {
  if (!S.memory.on) return;
  const fresh = c.msgs.slice(c.read || 0).filter(m => m.role === 'user' && m.content).map(m => m.content.slice(0, 2000));
  if (!fresh.length || !(ABOUT.test(fresh.at(-1)) || fresh.length > (S.memory.who ? 7 : 2))) return;
  const p = svcOf(chosenModel), model = chosenModel.id, known = S.memory.list, whoWas = S.memory.who || '', a = await abilities(chosenModel);
  if (!a.makes.includes('text')) return;
  const prompt = `Update the saved notes about a user.\n\nSaved notes (JSON):\n${JSON.stringify(known.map(({ id, text }) => ({ id, text })))}\n\nWhat the user just wrote (JSON):\n${JSON.stringify(fresh)}\n\nThe portrait of the user now, which they can read and change:\n${JSON.stringify(S.memory.who || '')}\n\nAdd only lasting facts the user states about themselves: name, work, place, language, people, goals, projects, likes, and how they want replies. Leave out one-time requests, guesses, passwords, keys and card numbers. Do not repeat a saved note. If a saved note is now wrong, or the user asks to forget it, list its id under "remove". Write each note as one short sentence in English that starts with "The user". Usually there is nothing to add.\n\nUnder "portrait", describe in at most 4 short sentences what kind of person this is to talk to: how they write, the language and tone they use, how much they seem to know, and what replies suit them. Build on the portrait above, keep what the user wrote in it, and use only what their words show. Say nothing about health, religion, politics, origin, sex life or money troubles. Leave it empty if their words show too little.\n\nReply with JSON only: {"add": ["..."], "remove": ["id"], "portrait": "..."}`;
  let r; // a busy model must not make Olad forget, so the ones that take over are asked too
  for (const m of [{ p, m: model }, ...(chosenModel.next || [])].slice(0, 3)) try {
    const j = await (await call(m.p, 'chat', { body: { model: m.m, messages: [{ role: 'user', content: prompt }], stream: false }, signal: AbortSignal.timeout(60000) })).json();
    r = JSON.parse(j.choices[0].message.content.match(/\{[^]*\}/)[0]); break;
  } catch {}
  if (!r) return;
  if (!chats.includes(c) || !S.memory.on || !c.msgs.some(m => replies(m).includes(msg))) return;
  c.read = c.msgs.indexOf(msg) + 1;
  const same = s => s.toLowerCase().replace(/\W+/g, ' ').trim(), now = S.memory.list, have = new Set(now.map(x => same(x.text)));
  const who = typeof r.portrait === 'string' && r.portrait.trim() && !/sk-|password/i.test(r.portrait) && whoWas === (S.memory.who || '') ? r.portrait.trim().slice(0, 700) : S.memory.who || '';
  const add = (Array.isArray(r.add) ? r.add : []).filter(t => typeof t === 'string' && t.trim() && !have.has(same(t)) && !/sk-|password/i.test(t)).slice(0, 5).map(t => t.trim().slice(0, 300));
  const remove = new Set((Array.isArray(r.remove) ? r.remove : []).map(String));
  const list = now.filter(x => !remove.has(x.id)).concat(add.map(note)).slice(-80);
  if (add.length || list.length !== now.length || who !== (S.memory.who || '')) {
    change('memory', { ...S.memory, list, who });
    if (add.length) { msg.learned = add; if (c === chat && !runs.has(c)) drawMsg(msg); }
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
  const md = texts.join('\n\n'), title = bare(list[0].name); return docs.make(fmt, md, title, { pictures: pics, dress: md && !pics.length ? await designFor(md, fmt, title, chat) : '' });
}
async function convert({ fmt, files: list, md, from }) {
  const c = chat, msg = { role: 'assistant', content: '' };
  c.msgs.push(msg); runs.set(c, { ctl: new AbortController(), live: new Map([[msg, 'Making your file']]), here: true }); draw();
  try {
    if (list) { const b = await convertFiles(list, fmt); await addFile(msg, b, slug(bare(list[0].name)) + '.' + FMT[fmt][1], fmt); }
    else if (md) msg.doc = copyOf({ m: from, text: md }, fmt, c);
    msg.content = list || md ? `Here is your ${FMT[fmt][0]}.` : `There is nothing in this chat to put in a ${FMT[fmt][0]} yet. Paste the text or attach a file with your message, or tell me what to write.`;
  } catch (e) { console.error(e); msg.err = e?.shown || 'Could not make this file. Check your internet connection and try again.'; }
  runs.delete(c); if (chats.includes(c)) save(c); if (c === chat) draw(); else drawSide();
}

async function submit() {
  const t = $('box').value.trim(); if ((!t && !tray.length) || runs.has(chat) || submit.busy) return;
  const local = chat.code ? null : conv.plan(t, tray, chat.msgs), app = !local && !tray.length && !deep && links.hear(chat, t);
  if (!local && !app) { submit.busy = true; try { if (!await check()) return; } finally { submit.busy = false; } }
  const list = tray; tray = [];
  if (!chat.title) chat.title = (t || list[0].name).replace(/\s+/g, ' ').slice(0, 60);
  if (!local && !app) await own.hear(chat, t);
  if (chat.code) { codes.begin(chat, t); if (list.length) { submit.busy = true; const c = chat; try { await codes.attach(c, list, files); } finally { submit.busy = false; } if (c !== chat) return void (tray = list); } }
  chat.msgs.push({ role: 'user', content: t, time: Date.now(), ...(list.length ? { files: list } : {}), ...(deep && !local ? { deep } : {}), ...(app ? app.mark : {}) });
  deep = false;
  todo.push(...list.map(f => f.id).filter(id => !todo.includes(id)));
  $('box').value = ''; fit(); drawTray(); save(); draw();
  if (!app) return local ? convert(local) : ask();
  const c = chat; submit.busy = true; let next; try { next = await app.run(); } finally { submit.busy = false; }
  if (next && await check()) ask(c);
}
// Adds a message that Olad wrote without a model.
function tell(c, m) { c.msgs.push({ role: 'assistant', content: '', ...m }); if (chats.includes(c)) save(c); if (c === chat) draw(); else drawSide(); }
// Adds a message for the user, or one from the app about something they allowed ("auto"), and gets the reply.
function say(c, m) { if (runs.has(c)) return; c.msgs.push({ role: 'user', time: Date.now(), ...m }); if (m.files) todo.push(...m.files.map(f => f.id)); save(c); if (c === chat) draw(); ask(c); }
// The run_code tool: runs in the sandbox of this page, with the files it needs, and keeps what it made in the user's files.
async function compute({ language, code, files: want, save_to }, msg, r, loose, project, kit) {
  const note = t => { msg.drawing = t; r.note = t; drawLive(); };
  try {
    const have = [], paths = []; let room = 25e6;
    for (const f of loose) if (String(code).includes(f.name)) { const b = await files.get(f); if ((room -= b.size) > 0) have.push({ name: f.name, data: await b.arrayBuffer() }); }
    for (const p of (Array.isArray(want) ? want : []).slice(0, 20)) { const l = await drive('list', { folder: p, max: 60 }); if (l.error) return `There is no file or folder "${p}".`; paths.push(...l.list); }
    for (const f of paths.slice(0, 80)) { if ((room -= f.size) < 0) break; note('Opening the files'); const x = await fetch(linkTo(f.path, 'file'), { signal: r.ctl.signal }); if (x.ok) have.push({ name: f.path, data: await x.arrayBuffer() }); }
    const names = have.map(h => h.name), out = await art.compute({ lang: language, code, files: have, kit, signal: r.ctl.signal, note });
    for (const b of out.pictures) await addFile(msg, b, `picture-${(msg.files?.length || 0) + 1}.${b.type.split('/')[1].replace('jpeg', 'jpg')}`, 'image');
    return await keepMade(out, { have: names, folder: String(save_to || project?.folder || 'results'), drive, msg });
  } catch (e) { if (r.ctl.signal.aborted || e?.shown) throw e; if (typeof e !== 'string') console.error(e); return 'The code stopped with an error:\n' + (typeof e === 'string' ? e : e?.error || 'Something went wrong in the app.'); }
  finally { delete msg.drawing; drawLive(); }
}
function fit() { const b = $('box'); b.style.height = 'auto'; b.style.height = b.scrollHeight + 'px'; }
function go(c) { chat = c; if (c.unread) { delete c.unread; if (chats.includes(c)) save(c); } deep = false; nav(false); codes.entered(); draw(); }

$('form').onsubmit = e => { e.preventDefault(); const run = runs.get(chat); run ? run.ctl.abort() : submit(); };
$('box').oninput = fit;
$('box').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); submit(); } };
$('card').onclick = e => { if (e.target === $('card') || e.target.className === 'gap') $('box').focus(); };
const another = () => chat.code && { folder: '' };
$('new').onclick = () => { go(blank('', another())); $('box').focus(); }; $('new2').onclick = () => { go(blank(chat.project, another())); $('box').focus(); };
$('where').onclick = () => go(blank(chat.project));
$('menu').onclick = () => nav(true); $('shade').onclick = () => nav(false); $('seek').oninput = drawSide;
$('seekBtn').onclick = () => { const on = $('seek').hidden; $('seek').hidden = !on; $('seekBtn').setAttribute('aria-expanded', on); $('seekBtn').innerHTML = on ? ICON.x : ICON.find; if (on) $('seek').focus(); else { $('seek').value = ''; drawSide(); } };
addEventListener('keydown', e => { if (e.key === 'Escape') nav(false); });
$('chats').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const c = chats.find(c => c.id === b.dataset.id); if (!c) return;
  if (b.className === 'open') return go(c);
  if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Delete?'; setTimeout(() => { if (b.isConnected) drawSide(); }, 3000); return; }
  runs.get(c)?.ctl.abort();
  if (c === chat) chat = blank(c.project, another());
  drop(c); draw();
};
$('log').addEventListener('toggle', e => { const i = e.target.closest('[data-i]')?.dataset.i; const m = i && chat.msgs[i]; if (m) (e.target.className === 'web' ? m.web : m).open = e.target.open; }, true);
// Questions with answers to tap.
const quiz = questions({ esc, ok: ICON.ok, send: (m, content) => say(chat, { content, picked: true }), redraw(m, n) {
  drawMsg(m); const el = $('log').querySelector(`[data-i="${chat.msgs.indexOf(m)}"] .ask[role=group]`); (n === undefined ? el : el?.querySelector(`[data-n="${n}"]`))?.focus({ preventScroll: true });
  if (n === undefined) el?.scrollIntoView({ block: 'nearest' });
} });
$('log').addEventListener('input', e => { if (e.target.matches('[data-own]')) quiz.type(chat.msgs[+e.target.closest('[data-i]').dataset.i], e.target); });
$('log').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('[data-own]')) { e.preventDefault(); quiz.tap(chat.msgs[+e.target.closest('[data-i]').dataset.i], 'qnext'); } });
$('log').onclick = e => {
  if (!chat.msgs.length && (proj.tap(e) || codes.tap(e))) return;
  const s = e.target.closest('[data-s]'); if (s) { if (s.dataset.s === '+') return $('plus').click(); if (s.dataset.s === '?') { deep = true; drawWeb(); return $('box').focus(); } $('box').value = s.dataset.s; fit(); return $('box').focus(); }
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const i = +b.closest('[data-i]').dataset.i, m = chat.msgs[i], n = +b.dataset.n, a = b.dataset.a;
  if (a === 'copy') copy(wordsIn(m.doc?.md ?? m.content), b);
  else if (a === 'code') copy(b.closest('.code').querySelector('code').textContent, b);
  else if (a === 'page') openPage(m, pagesOf(m)[n]);
  else if (a === 'run') openPage(m, blocksOf(m)[n]);
  else if (a === 'src') { const b = blocksOf(m)[n], name = codeName(blocksOf(m), b); openView(isJs(b) ? { kind: 'page', title: name, code: b.text, html: pageHtml(m, b), ext: 'js', tab: 'code' } : { kind: 'code', title: name, code: b.text }); }
  else if (a === 'doc') openView(docOf(m));
  else if (a === 'allow' || a === 'always' || a === 'deny') links.decide(chat, m, n, a);
  else if (a === 'dev') dev.decide(m, b.dataset.h);
  else if (a === 'choose' || a[0] === 'q') quiz.tap(m, a, n);
  else if (a === 'date') links.addDate(b, m.dates[n]);
  else if (a === 'allow-repo') links.allow(chat);
  else if (a === 'connect') links.connect(chat, m.connect[n], b);
  else if (a === 'found') { openSettings('skill'); own.find(m.found[n].link); }
  else if (a === 'task') plans.open(m.tasks[n]);
  else if (a === 'goto') { const c = chats.find(c => c.id === b.dataset.id); c ? go(c) : toast('This chat was deleted.'); }
  else if (a === 'notes') proj.edit(proj.of(chat));
  else if (a === 'site' && chat.code?.folder === m.sent[n].folder) codes.open(m.sent[n].site ? 'preview' : 'files');
  else if (a === 'site') m.sent[n].one ? getPack(m.sent[n], m.sent[n].one, 'file') : openSite(m.sent[n]);
  else if (a === 'pack') m.sent[n].one ? getPack(m.sent[n], m.sent[n].one, 'file') : getPack(m.sent[n]);
  else if (a === 'file') openView({ kind: 'file', file: findFile(b.dataset.f) });
  else if (a === 'learned') openSettings('mem');
  else if (a === 'alt') { const next = replies(m).find(x => x.n === n); if (next && next !== m) { open(chat, i, next); if (!runs.has(chat) && chats.includes(chat)) save(); drawMsg(next); $('log').querySelector(`[data-i="${i}"] [data-a=alt][data-n="${n}"]`)?.focus(); } }
  else if (a === 'export') menu(b, ['pdf', 'word', 'slides'].map(fmt => [fmt === 'slides' ? 'deck' : 'doc', 'Save as ' + { pdf: 'PDF', word: 'Word', slides: 'PowerPoint' }[fmt], () => { m.doc = { ...m.doc, fmt: fmt === 'pdf' && conv.isDeck(m.doc?.fmt) ? 'deck' : fmt, title: m.doc?.title || docs.titleOf(m.content, chat.title) }; if (chats.includes(chat)) save(); drawMsg(m); openView(docOf(m)); }]));
  else if (runs.has(chat)) return;
  else if (a === 'sketch') sketchNow(m, blocksOf(m)[n]);
  else if (a === 'retry') {
    const old = m.role === 'assistant' ? [chat.msgs.pop()] : []; if (old.length) sweep(old);
    const u = chat.msgs.at(-1), local = u && !chat.code && conv.plan(u.content, u.files, chat.msgs.slice(0, -1)); local ? convert(local) : ask();
  } else if (a === 'edit') editMsg(i);
};
function editMsg(i) {
  const m = chat.msgs[i], cut = chat.msgs.slice(i); $('box').value = m.content; deep = !!m.deep; const old = tray; tray = m.files || []; chat.msgs.length = i;
  if (chat.read > i) chat.read = i;
  if (!i) { chat.title = ''; drop(chat); } else save();
  sweep(cut); sweep([{ files: old }]); drawTray(); draw(); fit(); $('box').focus();
}
// Holding a finger on an own message opens a menu for it. A mouse has the buttons below the message, and selects text as usual.
const timeOf = m => { // messages from before the time was kept have none, but the first one is as old as its chat
  const t = m.time || (m === chat.msgs[0] ? parseInt(chat.id.slice(0, -4), 36) : 0); if (!(t > 1.6e12)) return '';
  const d = new Date(t), day = n => { const x = new Date(); x.setDate(x.getDate() - n); return x.toDateString() === d.toDateString(); };
  return `${day(0) ? 'Today' : day(1) ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
};
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('This browser did not allow copying.'); } }
async function shareText(t) { if (!navigator.share) return copyText(t); try { await navigator.share({ text: t }); } catch (e) { if (e.name !== 'AbortError') copyText(t); } }
function holdMenu(el) {
  const i = +el.closest('[data-i]').dataset.i, c = chat, m = c.msgs[i]; if (!m?.content) return; navigator.vibrate?.(12);
  menu(el, [['copy', 'Copy', () => copyText(m.content)], ['select', 'Select text', () => { $('selText').textContent = m.content; show($('selDlg')); }],
    ...(runs.has(c) ? [] : [['edit', 'Edit message', () => { if (c === chat && !runs.has(c) && c.msgs[i] === m) editMsg(i); }]]), ['share', 'Share prompt', () => shareText(m.content)]], timeOf(m));
}
let hold = 0, held = false, from = null;
const letGo = () => { clearTimeout(hold); hold = 0; };
$('log').addEventListener('touchstart', e => {
  letGo(); held = false; const el = e.target.closest('.me .txt'); if (!el || e.touches.length > 1) return;
  from = e.touches[0]; hold = setTimeout(() => { held = true; holdMenu(el); }, 450);
}, { passive: true });
$('log').addEventListener('touchmove', e => { const t = e.touches[0]; if (hold && Math.hypot(t.clientX - from.clientX, t.clientY - from.clientY) > 10) letGo(); }, { passive: true });
$('log').addEventListener('touchend', e => { letGo(); if (held) { held = false; e.preventDefault(); } }); // else the lifted finger taps beside the menu and closes it
$('log').addEventListener('touchcancel', letGo); $('log').addEventListener('scroll', letGo, { passive: true });
$('log').addEventListener('contextmenu', e => { if ((hold || held) && e.target.closest('.me .txt')) e.preventDefault(); }); // the phone's own menu

/* ---- The viewer: runs web pages, shows documents, pictures and videos, and downloads them ---- */
let view = null, frame = null, endView = null;
const openPage = (m, b) => b && openView({ kind: 'page', title: isJs(b) ? 'JavaScript' : pageName(b), code: isJs(b) ? b.text : pageHtml(m, b), html: pageHtml(m, b), ext: isJs(b) ? 'js' : 'html' });
function openView(v) {
  if (v.kind === 'file' && !v.file) return;
  view = v; v.tab = v.kind === 'code' || v.tab === 'code' && v.kind === 'page' ? 'code' : 'run';
  const page = v.kind === 'page';
  const site = v.kind === 'site';
  $('viewTitle').textContent = v.file?.name || v.title;
  $('viewSub').textContent = v.file ? `${kindName(v.file)} · ${size(v.file.size)}` : page ? 'Preview' : site ? `${v.sent.site ? 'Website' : 'Folder'} · ${count(v.sent.files, 'file', 'files')} · ${size(v.sent.bytes)}` : v.kind === 'code' ? count(v.code.split('\n').length, 'line', 'lines') : FMT[v.fmt][0];
  $('viewSize').hidden = $('viewAgain').hidden = !page && !(site && v.sent.site); $('viewSeg').hidden = !page && !v.file?.code && !(site && v.sent.site); $('viewSeg').lastElementChild.textContent = site ? 'Files' : 'Code'; if (site && !v.sent.site) v.tab = 'code'; $('viewSave').hidden = v.file?.kind === 'frames'; $('viewLook').hidden = v.kind !== 'doc';
  $('viewCopy').hidden = !(page || v.kind === 'doc' || v.kind === 'code' || ['text', 'word', 'pdf'].includes(v.file?.kind));
  show($('view')); drawView();
}
function clearView() { endView?.(); endView = null; frame = null; $('stage').replaceChildren(); $('oops').hidden = true; }
async function drawView() {
  const v = view, stage = $('stage'); clearView();
  for (const b of $('viewSeg').children) b.setAttribute('aria-pressed', b.dataset.v === v.tab);
  const fail = t => { if (view === v) stage.innerHTML = `<p class="none">${esc(t)}</p>`; }, el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  if (v.kind === 'site') return v.tab === 'code' ? showFiles(v, stage, fail) : showSite(v, stage, fail);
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
    if (v.kind === 'doc') { // Word and PowerPoint files are shown as the PDF with the same design
      const fits = docs.pdfCanWrite(v.md); if (!fits && v.fmt === 'word') return paper(docs.front(wordsIn(v.md)).md);
      if (!fits) toast(`This has letters the PDF font does not include. Download it as ${conv.isDeck(v.fmt) ? 'PowerPoint' : 'Word'} instead.`); const b = await pdfOf(v); if (view === v) await pdf(b);
    }
    else if (f.kind === 'image') { const i = el('img'); i.src = await files.url(f); i.alt = f.name; if (view === v) stage.replaceChildren(i); }
    else if (f.kind === 'video') { const i = el('video'); i.src = await files.url(f); i.controls = i.playsInline = true; if (view === v) { stage.replaceChildren(i); i.play().catch(() => {}); } }
    else if (f.kind === 'frames') { const x = JSON.parse(await (await files.get(f)).text()), d = el('div', 'sheets'); d.append(...x.sheets.map((s, n) => { const i = el('img'); i.src = s; i.alt = `Still frames, part ${n + 1}`; return i; })); if (view === v) stage.replaceChildren(d); }
    else if (f.kind === 'pdf') await pdf(await files.get(f));
    else { const t = await docs.textOf(await files.get(f), f.kind); if (view !== v) return; if (f.kind === 'word' || /\.(md|markdown)$/i.test(f.name)) paper(t); else { const p = el('pre'); p.textContent = t; stage.replaceChildren(p); } }
  } catch (e) { console.error(e); fail(e?.error || 'This could not be opened here. You can still try to download it.'); }
}
// The PDF of a document. It is kept until the design changes.
const wordsIn = t => docs.isFree(t) ? docs.designText(t) : t;
const pdfOf = v => v.blob ??= dressUp(v.m.doc, chat).then(() => docs.make(conv.isDeck(v.fmt) ? 'deck' : 'pdf', v.md, v.title, looksOf(v.m.doc))).catch(e => { v.blob = null; throw e; });
$('viewLook').onclick = () => {
  const v = view, d = v.m.doc, c = chat, show = () => { v.blob = null; if (chats.includes(c)) save(c); if (view === v) drawView(); };
  const last = c.msgs.findLast(m => m.role === 'assistant'), whole = docs.isFree(d.md) && !d.dress && last && replies(last).includes(v.m) && !runs.has(c);
  const again = async () => {
    if (v.busy) return; if (whole) { $('view').close(); return say(c, { content: 'Change the design completely: other colours, fonts, layouts and drawings. Keep the words.' }); } // the AI draws every page again, as a new reply v.busy = true; clearView(); $('stage').innerHTML = '<p class="none">The AI is making a new design…</p>';
    const before = d.dress || (docs.isFree(d.md) ? d.md : ''); let got = ''; try { got = await designFor(d.md, d.fmt, d.title, c, before); } finally { v.busy = false; }
    if (got) d.dress = got; else toast('No AI model answered, so the design stays as it is. Try again in a moment.'); show();
  };
  menu($('viewLook'), [['again', 'Make a new design', again, whole ? 'the AI draws it again in the chat, the words stay' : 'the AI designs it again, the words stay'], ...(d.dress && docs.isFree(d.md) ? [['look', 'Back to the first design', () => { delete d.dress; show(); }, 'as the AI drew it at first']] : [])]);
};
$('view').addEventListener('close', () => { view = null; clearView(); });
$('viewX').onclick = () => $('view').close();
$('viewSeg').onclick = e => { const b = e.target.closest('button'); if (b) { view.tab = b.dataset.v; drawView(); } };
$('viewAgain').onclick = () => { view.tab = 'run'; drawView(); };
$('viewSize').onclick = () => { const on = $('viewSize').getAttribute('aria-pressed') !== 'true'; $('viewSize').setAttribute('aria-pressed', on); frame?.classList.toggle('phone', on); };
$('viewCopy').onclick = async () => { const v = view, b = $('viewCopy'); try { copy(v.kind === 'page' || v.kind === 'code' ? v.code : v.kind === 'doc' ? wordsIn(v.md) : await docs.textOf(await files.get(v.file), v.file.kind), b); } catch { toast('Could not copy this.'); } };
// The page under preview is not trusted: it is only sent its own code, and only its error text is read, as plain text.
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow) return;
  if (e.data?.oladReady && !frame.sent) { frame.sent = true; frame.contentWindow.postMessage({ olad: watched(view.html) }, '*'); }
  else if (typeof e.data?.oladError === 'string' && $('oops').hidden) { view.error = e.data.oladError.slice(0, 400); $('oops').firstElementChild.textContent = 'This page has an error: ' + view.error; $('oops').hidden = false; }
});
$('fix').onclick = () => { $('box').value = view.sent ? `The website in the folder "${view.sent.folder}" shows this error: ${view.error}\nPlease fix it.` : `The page shows this error: ${view.error}\nPlease fix it and give me the whole page again.`; $('view').close(); fit(); $('box').focus(); };
$('viewSave').onclick = () => {
  const v = view, f = v.file, name = slug(f ? bare(f.name) : v.title);
  if (v.sent) return menu($('viewSave'), [...['zip', 'tar', 'tar.gz'].sort((a, b) => (b === v.sent.fmt) - (a === v.sent.fmt)).map(fmt => ['save', 'Download .' + fmt, () => getPack({ ...v.sent, fmt })]), ...(wantsPicker ? [['box', 'Save as a folder', () => saveFolder(v.sent.folder, drive, linkTo, toast)]] : [])]);
  const go = fn => async () => { try { await fn(); } catch (e) { console.error(e); toast(e?.shown || e?.error || 'Could not make this file. Check your internet connection and try again.'); } };
  if (v.kind === 'code') return files.save(new Blob([v.code], { type: 'text/plain' }), v.title);
  if (v.kind === 'page') return files.save(new Blob([v.code], { type: v.ext === 'js' ? 'text/javascript' : 'text/html' }), name + '.' + v.ext);
  const orig = f && ['save', `Download ${kindName(f).replace(/^(?!PDF|Word)./, c => c.toLowerCase())}`, go(async () => files.save(await files.get(f), f.name))];
  if (f?.kind === 'video') return orig[2]();
  const to = fmt => ['doc', `${f ? 'Convert to' : 'Download'} ${{ word: 'Word', slides: 'PowerPoint' }[fmt] || 'PDF'}`, go(async () => { if (!f) toast('Making your file…'); files.save(f ? await convertFiles([f], fmt) : /^(pdf|deck)$/.test(fmt) ? await pdfOf(v) : (await dressUp(v.m.doc, chat), await docs.make(fmt, v.md, v.title, looksOf(v.m.doc))), `${name}.${FMT[fmt][1]}`); })];
  if (f) return menu($('viewSave'), [orig, ...['pdf', 'word'].filter(x => x !== f.kind).map(to)]);
  menu($('viewSave'), [to(v.fmt), to({ pdf: 'word', word: 'pdf', slides: 'deck', deck: 'slides' }[v.fmt]), ['doc', 'Download Markdown', () => files.save(new Blob([wordsIn(v.md)], { type: 'text/markdown' }), name + '.md')]]);
};

/* ---- Folders in the user's files: websites and what the AI made. src/drive.js keeps them. ---- */
async function drive(op, x = {}) {
  if (x.bytes) { let s = ''; for (let i = 0; i < x.bytes.length; i += 32768) s += String.fromCharCode(...x.bytes.subarray(i, i + 32768)); x = { ...x, bytes: btoa(s) }; }
  return api(`drive/${op}?` + new URLSearchParams({ user: user.id }), x);
}
const linkTo = (path, fmt) => '/api/drive/get?' + new URLSearchParams({ user: user.id, path, fmt });
const openSite = s => openView({ kind: 'site', title: s.folder.split('/').pop(), sent: s });
// The browser downloads it by itself, so the size of the archive does not matter for this page.
async function getPack(s, path = s.folder, fmt = s.fmt) {
  try { const r = fmt === 'file' ? {} : await drive('info', { folder: path }); if (r.error) return toast(r.error); if (r.busy) toast('This folder is still being downloaded, so the archive holds what is there now.'); }
  catch (e) { return toast(e.error); }
  const a = document.createElement('a'); a.href = linkTo(path, fmt); a.download = ''; document.body.append(a); a.click(); a.remove();
}
async function showSite(v, stage, fail) {
  stage.innerHTML = '<p class="none">Opening…</p>';
  try {
    const r = await drive('see', { folder: v.sent.folder, watch: v.sent.own }); if (view !== v || v.tab !== 'run') return; if (r.error) return fail(r.error); if (!r.site) { v.sent = { ...v.sent, site: false }; return openView(v); }
    v.at = r.url; frame = document.createElement('iframe'); frame.title = v.title; frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock'); frame.allow = 'fullscreen'; frame.sent = true;
    frame.classList.toggle('phone', $('viewSize').getAttribute('aria-pressed') === 'true'); frame.src = r.url + r.home.split('/').map(encodeURIComponent).join('/'); stage.replaceChildren(frame);
  } catch (e) { fail(e?.error || 'This could not be opened. Try again.'); }
}
async function showFiles(v, stage, fail) {
  stage.innerHTML = '<p class="none">Opening…</p>';
  let r; try { r = await drive('list', { folder: v.sent.folder, max: 6000 }); } catch (e) { return fail(e.error); }
  if (view !== v || v.tab !== 'code') return; if (r.error) return fail('This folder is no longer in your files.');
  const root = v.sent.folder; let at = v.dir || root;
  const box = document.createElement('div'); box.className = 'tree'; stage.replaceChildren(box);
  const list = () => {
    v.dir = at; const dirs = new Map, here = [];
    for (const f of r.list) if (f.path.startsWith(at + '/')) { const rest = f.path.slice(at.length + 1), k = rest.indexOf('/'); if (k < 0) here.push(f); else { const d = rest.slice(0, k); dirs.set(d, (dirs.get(d) || 0) + 1); } }
    box.innerHTML = (at === root ? '' : `<button data-up>${ICON.go}<span><b>Back</b><small>${esc(at)}</small></span></button>`) + [...dirs].map(([d, n]) => `<button data-d="${esc(d)}">${ICON.box}<span><b>${esc(d)}</b><small>${count(n, 'file', 'files')}</small></span></button>`).join('')
      + here.map(f => `<button data-f="${esc(f.path)}">${ICON[/\.(png|jpe?g|webp|avif|gif|svg|ico)$/i.test(f.path) ? 'pic' : 'doc']}<span><b>${esc(f.path.split('/').pop())}</b><small>${size(f.size)}</small></span></button>`).join(''); stage.scrollTop = 0;
  };
  box.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('up' in b.dataset) { at = at.slice(0, at.lastIndexOf('/')); return list(); }
    if (b.dataset.d) { at += '/' + b.dataset.d; return list(); }
    if (b.dataset.b !== undefined) return list(); if (b.dataset.get) return getPack(v.sent, b.dataset.get, 'file'); if (!b.dataset.f) return;
    const path = b.dataset.f, bar = `<button data-b>${ICON.go}<span><b>Back</b><small>${esc(path)}</small></span></button><button data-get="${esc(path)}">${ICON.save}<span><b>Download this file</b></span></button>`; box.innerHTML = bar; stage.scrollTop = 0;
    if (/\.(png|jpe?g|webp|avif|gif|svg|ico)$/i.test(path)) { const i = new Image; i.alt = path; if (!v.at) try { v.at = (await drive('see', { folder: root })).url; } catch {} i.src = v.at + path.slice(root.length + 1).split('/').map(encodeURIComponent).join('/'); return box.append(i); }
    try { const t = await drive('read', { path, max: 200000 }); if (t.error) return; const pre = document.createElement('pre'); pre.textContent = t.text + (t.length > t.text.length ? '\n… The rest is in the download.' : ''); if (box.querySelector('[data-get]')?.dataset.get === path) box.append(pre); } catch (e) { toast(e.error); }
  };
  list();
}
async function drawDisk() {
  let r; try { r = await drive('tops'); } catch (e) { $('diskList').innerHTML = `<p class="none">${esc(e.error)}</p>`; return; }
  $('diskUsed').textContent = r.error || `${size(r.used)} of ${size(r.max)} used`;
  $('diskList').innerHTML = (r.folders || []).map(f => `<li>${artHTML(`data-o="${esc(f.folder)}"`, f.site ? 'web' : 'box', f.folder, `${f.site ? 'Website' : 'Folder'} · ${count(f.files, 'file', 'files')} · ${size(f.bytes)}`)}<button class="bad" data-x="${esc(f.folder)}" aria-label="Delete ${esc(f.folder)}">Delete</button></li>`).join('') || '<li><p class="none">Websites that Olad downloads or builds, and other files it makes, are kept here. Try “Download example.com as a zip”.</p></li>';
}
$('diskBtn').innerHTML = ICON.box + 'My files';
$('diskBtn').onclick = () => { nav(false); $('diskList').innerHTML = '<li><p class="none">Opening…</p></li>'; $('diskUsed').textContent = ''; show($('disk')); drawDisk(); };
$('diskList').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.o) { const r = await drive('info', { folder: b.dataset.o }); return r.error ? toast(r.error) : openSite({ ...r, fmt: 'zip' }); }
    if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Delete for good?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('armed'); b.textContent = 'Delete'; } }, 3000); return; }
    const r = await drive('delete', { paths: [b.dataset.x] }); if (r.error) toast(r.error); drawDisk();
  } catch (x) { toast(x?.error || 'Something went wrong. Try again.'); }
};

/* ---- Library: everything made or added, from every chat ---- */
let shelf = [];
$('libBtn').onclick = () => {
  nav(false);
  shelf = mineHere().flatMap(c => c.msgs.flatMap(replies).flatMap(m => [...pagesOf(m).map(b => ({ c, icon: 'web', title: pageName(b), sub: 'Web page', open: () => openPage(m, b) })), ...(m.doc ? [{ c, icon: 'doc', title: m.doc.title, sub: FMT[m.doc.fmt][0], open: () => openView(docOf(m)) }] : []), ...(m.sent || []).map(s => ({ c, icon: s.site ? 'web' : 'box', title: s.folder, sub: s.site ? 'Website' : 'Folder', open: () => openSite(s) })), ...(m.files || []).map(f => ({ c, f, icon: f.kind === 'image' ? 'pic' : /^(video|frames)$/.test(f.kind) ? 'vid' : 'doc', title: f.name, sub: kindName(f), open: () => openView({ kind: 'file', file: f }) }))]).reverse());
  $('libList').innerHTML = shelf.map((x, i) => artHTML(`data-i="${i}"`, x.icon, x.title, `${x.sub} · ${x.c.title}`)).join('') || '<p class="none">Web pages, documents, pictures and files from your chats will show up here.</p>';
  show($('lib'));
  shelf.slice(0, 60).forEach((x, i) => { if (x.f?.kind === 'image') files.url(x.f).then(u => { const im = new Image; im.src = u; im.alt = ''; $('libList').children[i]?.querySelector('i').replaceChildren(im); }, () => {}); });
};
$('libList').onclick = e => { const b = e.target.closest('button'); if (b) shelf[b.dataset.i].open(); };

/* ---- Settings ---- */
function openSettings(at = 'root') {
  nav(false); $('pName').value = S.persona.name; $('pText').value = S.persona.text; $('pSaved').textContent = '';
  pref.page(at); show($('set'));
}
function drawSet(all) {
  if (personaTimer) savePersona();
  $('mOn').checked = S.memory.on; $('mClear').hidden = !S.memory.list.length && !S.memory.who; if (document.activeElement !== $('mWho')) $('mWho').value = S.memory.who || '';
  $('mList').innerHTML = S.memory.list.map(x => `<li><span>${esc(x.text)}</span><button class="bad" data-id="${esc(x.id)}" aria-label="Forget: ${esc(x.text)}">Forget</button></li>`).toReversed().join('') || '<li><span class="hint">Nothing saved yet. Tell Olad about yourself in any chat, or add something above.</span></li>';
  $('kList').innerHTML = KEYED.flatMap(p => ownKeys(p).map((k, i, all) => `<li><span><b>${SERVICES[p].name}</b><small>Key ending in ${esc(k.slice(-4))}${i ? ' · used when the one above can’t be' : all.length > 1 ? ' · used first' : ''}</small></span><button class="bad" data-p="${p}" data-i="${i}" aria-label="Remove ${SERVICES[p].name} key ending in ${esc(k.slice(-4))}">Remove</button></li>`)).join('');
  $('ownKeys').hidden = !KEYED.some(p => ownKeys(p).length); links.draw(); pref.rows(); if (all) { own.draw(); $('set').querySelector('[data-notify]').outerHTML = bell.html(); } $('who').textContent = user.email;
}
$('setBtn').onclick = () => openSettings();
$('custBtn').onclick = () => openSettings('cust');
let personaTimer;
const savePersona = () => { clearTimeout(personaTimer); personaTimer = 0; const v = { name: $('pName').value.trim(), text: $('pText').value }; if (v.name !== S.persona.name || v.text !== S.persona.text) { change('persona', v); $('pSaved').textContent = 'Saved.'; drawSide(); } };
$('pName').oninput = $('pText').oninput = () => { $('pSaved').textContent = ''; clearTimeout(personaTimer); personaTimer = setTimeout(savePersona, 700); };
$('set').addEventListener('close', () => { if (personaTimer) savePersona(); if (!chat.msgs.length) draw(); });
$('mOn').onchange = () => change('memory', { ...S.memory, on: $('mOn').checked });
$('mWho').onchange = () => { change('memory', { ...S.memory, who: $('mWho').value.trim() }); drawSet(); toast('Saved.'); };
$('mAdd').onsubmit = e => { e.preventDefault(); const t = $('mText').value.trim(); if (!t) return; change('memory', { ...S.memory, list: [...S.memory.list, note(t)] }); $('mText').value = ''; drawSet(); };
$('mList').onclick = e => { const b = e.target.closest('button'); if (b) { change('memory', { ...S.memory, list: S.memory.list.filter(x => x.id !== b.dataset.id) }); drawSet(); } };
$('mClear').onclick = () => { const b = $('mClear'); if (b.dataset.sure) { change('memory', { ...S.memory, list: [], who: '' }); drawSet(); } else { b.dataset.sure = 1; b.textContent = 'Tap again to forget everything'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Forget everything'; }, 3000); } };
function setKeys(p, list) {
  const [first = '', ...rest] = list;
  if (first !== (ownKeys(p)[0] || '')) { if (p === 'openrouter') change('key', first); else { const keys = { ...S.keys }; if (first) keys[p] = first; else delete keys[p]; change('keys', keys); } }
  const more = { ...S.more }; if (rest.length) more[p] = rest; else delete more[p]; change('more', more);
  delete lists[p]; call.forget(p); freshen();
}
$('kList').onclick = e => { const b = e.target.closest('button'); if (b) { setKeys(b.dataset.p, ownKeys(b.dataset.p).filter((k, i) => i !== +b.dataset.i)); drawSet(); drawSide(); } };
/* ---- Model picker ---- */
let need = '', ready = {}, only = '', several = false, forAll = false; // forAll: the model that every user gets is chosen. 'add': one more that users may choose
async function openModels(n = '', p = '', all4 = false) {
  forAll = all4; $('modTitle').textContent = !LAB && !setup.admin ? 'Choose a model' : forAll === 'coder' ? 'Model for the coding agent' : forAll === 'add' ? 'Add a model for users' : forAll ? 'First model for users' : LAB ? 'Model for your test chats' : 'Choose a model'; const user = !LAB && !forAll; for (const id of ['several', 'quick']) $(id).closest('label').hidden = !!forAll || user;
  $('need').hidden = $('modKeys').hidden = user; $('find').hidden = user && (setup.models || []).length < 9;
  need = n; only = p; several = !forAll && S.team.length > 0; $('find').value = ''; show($('modDlg')); ready = {}; drawModels(); if (user) return;
  const all = Object.keys(SERVICES).filter(p => keyOf(p) || p === 'openrouter');
  await Promise.all(all.map(async p => { try { ready[p] = await loadList(p); } catch (e) { ready[p] = e?.shown || 'Could not load the models. Close this and open it again.'; } drawModels(); }));
}
const FITS = { free: m => m.note === 'Free' || m.id === FREE.id, image: m => m.sees.includes('image'), video: m => m.sees.includes('video'), draw: m => m.makes.includes('image') };
// What a user sees: only models that work and that the owner turned on, without the names of the services.
function drawMine() {
  const q = $('find').value.toLowerCase().split(/\s+/).filter(Boolean), now = model(), l = forUsers();
  for (const id of ['chosen', 'paintRow', 'modDone']) $(id).hidden = true;
  $('models').innerHTML = l.filter(m => q.every(w => m.name.toLowerCase().includes(w))).map(m => `<button data-p="${m.p}" data-id="${esc(m.id)}" aria-current="${sameModel(m, now)}">${esc(shortName(m.name))}${m.p === 'auto' ? '<small>Olad picks the best model for each task</small>' : m.sees?.includes('image') ? '<small>Understands pictures</small>' : ''}</button>`).join('') || '<p class="none">No models match. Try a shorter search.</p>';
}
function drawModels() {
  if (!LAB && !forAll) return drawMine();
  const main = forAll ? forAll === 'coder' && setup.coder || setup.main : S.model, picked = [main, ...(forAll ? [] : S.team)], on = m => picked.some(x => sameModel(x, m));
  $('several').checked = several; $('quick').checked = S.quick; $('modDone').hidden = !several;
  $('modDone').textContent = picked.length > 1 ? `Use these ${picked.length} models` : 'Use this model';
  const shades = keyOf('pollinations') && Array.isArray(ready.pollinations) ? ready.pollinations : null, now = S.painter || FLUX;
  $('paintRow').hidden = !shades || forAll;
  if (shades) $('painter').innerHTML = (shades.some(m => m.id === now) ? shades : [{ id: now, name: now.split('/').pop(), note: 'not in the list now' }, ...shades]).map(m => `<option value="${esc(m.id)}" ${m.id === now ? 'selected' : ''}>${esc(m.name)} · ${esc(m.note)}</option>`).join('');
  $('chosen').hidden = !several;
  $('chosen').innerHTML = picked.map((m, i) => `<li><span><b>${esc(shortName(m.name))}</b><small>${nameOf(svcOf(m))}${keyOf(svcOf(m)) ? '' : ' · no key, so it is skipped'}</small></span>${picked.length > 1 ? `<button class="icon" data-i="${i}" aria-label="Remove ${esc(m.name)}">${ICON.x}</button>` : ''}</li>`).join('');
  for (const b of $('need').children) b.setAttribute('aria-pressed', b.dataset.n === need);
  const q = $('find').value.toLowerCase().split(/\s+/).filter(Boolean), order = Object.keys(SERVICES).filter(p => forAll === 'add' ? p === 'cloudflare' || p !== 'pollinations' && setup.has.includes(p) : keyOf(p) || p === 'openrouter').sort((a, b) => (b === only) - (a === only));
  const auto = q.length || need || forAll === 'add' ? '' : `<button data-p="auto" data-id="auto" data-name="${AUTO.name}" ${several ? `aria-pressed="${on(AUTO)}"` : `aria-current="${sameModel(AUTO, main)}"`}>${AUTO.name}<small>Olad picks a model for each message, and switches to another when one fails or is too slow</small></button>`;
  $('models').innerHTML = auto + order.map(p => {
    const l = ready[p], head = `<h3>${SERVICES[p].name}</h3>`;
    if (!l) return head + '<p class="none">Loading models…</p>';
    if (typeof l === 'string') return head + `<p class="err">${esc(l)}</p>`;
    const ok = setup.works?.[p], there = m => forAll === 'add' && setup.models.some(x => sameModel(x, m)); // after a test, only the models that work
    const hit = l.filter(m => (!ok || ok.includes(m.id)) && !(forAll === 'add' && !m.makes.includes('text')) && (!need || FITS[need](m)) && q.every(w => (m.name + ' ' + m.id).toLowerCase().includes(w)));
    if (!hit.length) return order.length > 1 && (q.length || need) ? '' : head + '<p class="none">No models match.</p>';
    const can = m => [m.note, m.extra, m.sees.includes('video') ? 'pictures and video' : m.sees.includes('image') && (p === 'openrouter' || p === 'cloudflare') ? 'pictures' : '', m.makes.includes('image') ? 'makes pictures' : ''].filter(Boolean).join(' · ');
    return head + hit.slice(0, 120).map(m => `<button data-p="${p}" data-id="${esc(m.id)}" data-name="${esc(m.name)}" ${several ? `aria-pressed="${on(m)}"` : `aria-current="${forAll === 'add' ? there(m) : sameModel(m, main)}"`}>${esc(m.name)}${can(m) || m.id !== m.name ? `<small>${esc(can(m) || m.id)}</small>` : ''}</button>`).join('') + (hit.length > 120 ? '<p class="none">Search to see more.</p>' : '');
  }).join('') || auto || '<p class="none">No models match. Try a shorter search.</p>';
}
// The button in the chat input shows a short list. Everything else is one tap further, on the page with all models.
const forUsers = () => [AUTO, ...(setup.main.p === 'auto' ? [] : [setup.main]), ...(setup.models || [])].filter((m, i, all) => all.findIndex(x => shortName(x.name) === shortName(m.name)) === i || sameModel(m, model()));
$('model').onclick = () => {
  if (LAB && S.team.length) return openModels();
  const now = model(), all = LAB ? [now, ...forUsers()].filter((m, i, l) => l.findIndex(x => sameModel(x, m)) === i && (i === 0 || m.p === 'auto' || keyOf(svcOf(m)))).sort((a, b) => (b.p === 'auto') - (a.p === 'auto')) : forUsers();
  let l = all.slice(0, 7); if (!l.some(m => sameModel(m, now)) && all.some(m => sameModel(m, now))) l = [...l.slice(0, 6), all.find(m => sameModel(m, now))];
  const use = m => () => { if (LAB) setModels([m]); else pickOne(m); $('box').focus(); };
  menu($('model'), [...l.map(m => ['', shortName(m.name), use(m), m.p === 'auto' ? 'Olad picks the best model for each task' : m.sees?.includes('image') ? 'Understands pictures' : '', sameModel(m, now)]),
    ...(LAB || all.length > l.length ? [['find', LAB ? 'All models' : `All ${all.length} models`, () => openModels()]] : [])]);
};
function pickOne(m) { change('pick', { p: m.p, id: m.id, name: m.name }); drawSide(); check(); freshen(); }
$('find').oninput = drawModels;
$('need').onclick = e => { const b = e.target.closest('button'); if (b) { need = need === b.dataset.n ? '' : b.dataset.n; drawModels(); } };
function setModels([first, ...rest]) { change('model', first); change('team', rest); for (const p of new Set([first, ...rest].map(svcOf))) lists[p]?.then(l => learnFacts(p, l), () => {}); drawSide(); check(); freshen(); }
$('models').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const m = { p: b.dataset.p, id: b.dataset.id, name: b.dataset.name }, now = [S.model, ...S.team];
  if (!LAB && !forAll) { pickOne([AUTO, setup.main, ...(setup.models || [])].find(x => sameModel(x, m))); return $('modDlg').close(); }
  if (forAll === 'add') { const x = Array.isArray(ready[m.p]) && ready[m.p].find(x => x.id === m.id); if (x) adm.addOne(x).then(ok => ok && drawModels()); return; }
  if (forAll) { const x = Array.isArray(ready[m.p]) && ready[m.p].find(x => x.id === m.id) || {}; adm.set({ [forAll === 'coder' ? 'coder' : 'main']: { ...m, ...(x.sees ? { sees: x.sees, makes: x.makes, tools: x.tools !== false, quick: !!x.quick } : {}) } }); return $('modDlg').close(); }
  if (!several) { setModels([m]); return $('modDlg').close(); }
  const rest = now.filter(x => !sameModel(x, m));
  if (rest.length < now.length) { if (rest.length) setModels(rest); }
  else if (now.length >= TEAM) return toast(`You can use up to ${TEAM} models at once. Remove one first.`);
  else setModels([...now, m]);
  drawModels();
};
$('painter').onchange = () => change('painter', $('painter').value === FLUX ? '' : $('painter').value);
$('quick').onchange = () => change('quick', $('quick').checked);
$('several').onchange = () => { several = $('several').checked; if (!several) setModels([S.model]); drawModels(); };
$('chosen').onclick = e => { const b = e.target.closest('button'); if (b) { setModels([S.model, ...S.team].filter((m, i) => i !== +b.dataset.i)); drawModels(); } };
$('modDone').onclick = () => $('modDlg').close();
$('modKeys').onclick = () => { $('modDlg').close(); adm.open('keys'); };

/* ---- The other parts of the page. They get what they need from here. ---- */
const ctx = {
  $, S, ICON, eyes, SERVICES, KEYED, SHARE, esc, api, show, toast, copy, change, drive, files, docs, count, size, artHTML, menu, step: step1, drawSet, drawWeb, modelName: () => shortName(model().name), nav, blank, go, say, tell, write: t => { $('set').close(); nav(false); $('box').value = t; fit(); $('box').focus(); }, ask, save, draw, runs, slug, linkTo, call, shared, get facts() { return facts; }, ownKeys, setKeys, openModels, drop, shortName, note, loadList, pack, sync: () => sync().catch(() => {}), settings: t => openSettings(t), everyone: l => adm.run('set', { skills: l }),
  // Files that belong to the settings, such as skills. They are saved to the account like the files of chats.
  keepFiles: async l => { const ids = []; for (const b of l) { const id = files.newId(); await files.put(id, b); ids.push(id); } return ids; }, sendFiles: ids => { todo.push(...ids); }, waits: id => todo.includes(id),
  dropFiles: ids => { const used = inUse(), l = ids.filter(id => id && !used.has(id)); if (!l.length) return; files.drop(l); trash.push(...l.filter(id => !todo.includes(id))); todo = todo.filter(id => !l.includes(id)); keep(); queueSync(); }, admSkills: () => adm.skills(), side: () => { chats.sort((a, b) => a.id < b.id ? 1 : -1); drawSide(); }, wait: c => { if (!runs.has(c)) finish(c, [c.msgs.at(-1)], false); }, wasDropped: id => !!gone[id], redraw: drawMsg, live: drawLive, addFile, fit, openSite, getPack, admin: t => adm.open(t), chatOf: m => [chat, ...chats].find(c => c.msgs.some(x => replies(x).includes(m))),
  get user() { return user; }, get chat() { return chat; }, get chats() { return chats; }, get lab() { return LAB; }, get setup() { return setup; }, set setup(x) { setup = x; addOwn(); for (const p in lists) delete lists[p]; freshen(); drawSide(); },
};
const links = connections(ctx), proj = projects(ctx), own = ctx.skills = ownSkills(ctx), adm = adminPage(ctx), bell = ctx.bell = notify(ctx), plans = schedule(ctx), dev = device(ctx), codes = coding(ctx);
const open1 = () => { const m = chat.msgs.at(-1); return m?.role === 'assistant' && !runs.has(chat) ? m : null; };
const talk = voice(Object.assign(Object.create(ctx), { submit, fit, question: () => quiz.open(open1()), reply: t => quiz.said(open1(), t) }));
ctx.links = links; ctx.adm = adm; ctx.dev = dev;
const pref = prefs(ctx);

/* ---- Download as an app: the browser installs it, from public/manifest.webmanifest ---- */
let installer = null;
const asApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const getButtons = document.querySelectorAll('[data-get]');
for (const b of getButtons) { if (!b.dataset.ic) b.innerHTML = ICON.save + 'Download the app'; b.hidden = inApp || asApp && !android; b.onclick = getApp; }
$('setPhone').hidden = $('sideEye').hidden = !inApp; if (inApp) $('sideEye').innerHTML = EYE + '<span><b></b><small></small></span>'; $('setNew').hidden = !oldApp;
// Browsers that can install straight away hand over this event. It works once.
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
addEventListener('appinstalled', () => { installer = null; for (const b of getButtons) b.hidden = true; if ($('getDlg').open) $('getDlg').close(); toast('Olad is installed. Open it from your apps.'); });
function getApp() {
  nav(false); $('getApk').hidden = !android; $('getTitle').textContent = android ? 'Get the Olad app' : 'Download Olad';
  if (android) { $('getText').innerHTML = 'Your chats, the eye that answers questions about your screen, and voice, in one app. For Android 11 and newer.'; $('getSteps').innerHTML = '<li>Tap <b>Download for Android</b> and open the file.</li><li>Android asks whether your browser may install apps. Allow it. It warns you because the app is not from Google Play.</li><li>Open Olad from your apps. You stay logged in if you use the same browser.</li>'; show($('getDlg')); return; }
  if (installer) { const e = installer; installer = null; e.prompt(); return; }
  const ua = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const [text, steps] = apple ? ['Add Olad to your Home Screen from Safari.', ['Open this page in Safari.', 'Tap the Share button.', 'Tap <b>Add to Home Screen</b>, then <b>Add</b>.']]
    : ['Install Olad from Chrome or Edge. If you already did, open it from your apps.', ['Open this page in Chrome or Edge.', 'Click the install button at the right end of the address bar.', 'Click <b>Install</b>.']];
  $('getText').textContent = text; $('getSteps').innerHTML = steps.map(s => `<li>${s}</li>`).join(''); show($('getDlg'));
}
$('getLink').onclick = () => copy(location.origin, $('getLink'));

/* ---- Accounts: ask for the email first, then sign up or log in ---- */
let step = 'email', withG = false, joining = ''; // withG: this Olad has a Google login. joining: what Google said, until the password is typed
async function api(path, body) {
  let r, j;
  try { r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) } : { cache: 'no-store', signal: AbortSignal.timeout(30000) }); j = await r.json(); }
  catch { throw { error: 'Could not reach Olad. Check your internet connection and try again.' }; }
  if (!r.ok) throw j;
  return j;
}
const STEPS = {
  email: ['Log in or sign up', 'Enter your email. If you are new, you get an account.', 'Continue', 'Checking…'],
  login: ['Log in to your email', 'Welcome back. Enter your password.', 'Log in', 'Logging in…'],
  google: ['Log in to your email', 'This account uses Google, so there is no password.', '', ''],
  join: ['You already have an account', 'Enter its password once. After that, Google logs you in too.', 'Log in', 'Logging in…'],
  signup: ['Create your account', 'Choose a password for this email.', 'Create account', 'Creating your account…'],
  offline: ['Olad is not loading', '', 'Try again', 'Trying again…']
};
function showAuth(to, err = '') {
  step = to; const [t, p, b] = STEPS[to], pw = to === 'login' || to === 'signup' || to === 'join', fixed = pw || to === 'google'; if (to !== 'join') joining = '';
  $('authTitle').textContent = t; $('authText').textContent = to === 'email' && withG ? 'Use Google or your email. If you are new, you get an account.' : p; $('authText').hidden = !p; $('authOk').textContent = b;
  $('gRow').hidden = !(withG && to === 'email') && to !== 'google'; $('gOr').hidden = to === 'google'; $('authOk').hidden = to === 'google'; $('gSkip').hidden = to !== 'join'; googleBusy(false);
  $('email').readOnly = fixed; $('email').hidden = document.querySelector('label[for=email]').hidden = to === 'offline';
  $('passRow').hidden = !pw; $('authBack').hidden = !fixed || to === 'join'; $('pass').value = ''; $('passHint').hidden = to !== 'signup'; showPass(false); passLeft();
  $('pass').autocomplete = to === 'signup' ? 'new-password' : 'current-password';
  authErr(err); $('authForm').hidden = false;
  if (to === 'google') $('gBtn').focus(); else if (to !== 'offline') $(pw ? 'pass' : 'email').focus();
  look(); barColor(true);
}
// The phone's status bar takes the colour of the top of these pages, and the usual one after login (look.js).
const barColor = on => window.look.top(on);
function authErr(t) { $('authErr').textContent = t; $('authErr').hidden = !t; }
const authBusy = on => { $('authOk').disabled = on; $('authOk').textContent = STEPS[step][on ? 3 : 2]; };
function showPass(on) { $('pass').type = on ? 'text' : 'password'; $('passShow').textContent = on ? 'Hide' : 'Show'; $('passShow').setAttribute('aria-pressed', on); }
function passLeft() { const n = 8 - $('pass').value.length; $('passLeft').textContent = n === 8 ? 'Use at least 8 characters.' : n > 1 ? `${n} more characters.` : n === 1 ? '1 more character.' : 'Long enough.'; $('passLeft').classList.toggle('ok', n <= 0); }
// The eye of the big logo looks at the form, follows the email while it is typed, and closes for a hidden password.
function look() {
  const at = document.activeElement, typed = Math.min($('email').value.length, 28) / 28;
  $('auth').classList.toggle('shut', step === 'offline' || (at === $('pass') && at.type === 'password'));
  $('authEye').style.transform = at === $('email') && step === 'email' ? `translate(${-2 + typed * 4}px,3px)` : 'translate(0,2px)';
}
for (const t of ['focusin', 'focusout', 'input']) $('authForm').addEventListener(t, () => requestAnimationFrame(look));
$('authForm').addEventListener('input', () => { passLeft(); authErr(''); });
$('passShow').onclick = () => { showPass($('pass').type === 'password'); $('pass').focus(); };
$('authBack').onclick = $('gSkip').onclick = () => showAuth('email');
const googleBusy = on => { $('gBtn').disabled = on; $('gText').textContent = on ? 'Opening Google…' : 'Continue with Google'; };
addEventListener('pageshow', e => { if (e.persisted) googleBusy(false); }); // back from Google with the Back button
$('gBtn').onclick = async () => {
  if ($('authOk').disabled) return; googleBusy(true); authErr('');
  try { const { go } = await api('google/start', { email: step === 'google' ? $('email').value : '' }); try { sessionStorage.setItem('olad.back', location.pathname + location.search + location.hash); } catch {} location.href = go; }
  catch (x) { googleBusy(false); authErr(x.error || 'Something went wrong. Try again.'); }
};
// Google sent the visitor back to this page. Returns whether that was so and they are logged in now.
let cameBack = '';
async function fromGoogle() {
  const p = new URLSearchParams(location.search), state = p.get('state') || ''; if (!state.startsWith('in-')) return false;
  let to = '/'; try { to = sessionStorage.getItem('olad.back') || '/'; sessionStorage.removeItem('olad.back'); } catch {}
  cameBack = to; history.replaceState(null, '', to[0] === '/' && to[1] !== '/' ? to : '/');
  if (!p.get('code')) throw { error: p.get('error') === 'access_denied' ? 'You stopped the login with Google.' : 'Google did not log you in. Try again.' };
  const r = await api('google/finish', { state, code: p.get('code') }); if (!r.join) return true;
  $('email').value = r.join.email; showAuth('join'); joining = r.join.ticket; return null;
}
// Goes into Olad after a login. Where the visitor first wanted to go can need the page to load again.
async function enter() { signal(); if (cameBack && cameBack !== '/') return location.reload(); await start(await api('me')); }
$('authForm').onsubmit = async e => {
  e.preventDefault(); if ($('authOk').disabled) return;
  if (step === 'offline') return boot(); if (step === 'google') return $('gBtn').click();
  const email = $('email').value.trim(), password = $('pass').value; authErr('');
  if (step !== 'email' && !password) return authErr('Enter your password.');
  if (step === 'signup' && password.length < 8) return authErr('Use at least 8 characters.');
  authBusy(true);
  try {
    if (step === 'email') { const r = await api('check', { email }); showAuth(r.google ? 'google' : r.exists ? 'login' : 'signup'); }
    else { await api(step === 'signup' ? step : 'login', { email, password, ...(joining ? { ticket: joining } : {}) }); joining = ''; await enter(); }
  } catch (x) {
    if (x.code === 'exists') showAuth('login', x.error);
    else if (x.code === 'unknown') showAuth('signup', x.error);
    else if (x.code === 'nopass') showAuth('google', x.error);
    else if (x.code === 'google') showAuth('email', 'This took too long. Continue with Google again.');
    else { authErr(x.error || 'Something went wrong. Try again.'); if (x.code === 'wrong') $('pass').select(); }
  } finally { authBusy(false); }
};
$('outBtn').onclick = async () => {
  const b = $('outBtn'); b.disabled = true; b.textContent = 'Saving your chats and logging out…';
  // Once everything is safely in the account, this browser forgets it.
  try { const safe = await sync().catch(() => false); await bell.leave(); await api('logout', {}); dev.off(true); if (safe) { await forget(); await dev.forget(); } signal(); location.reload(); }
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
  return c ? { t: c.t, v: { title: c.title, msgs: c.msgs, read: c.read, lab: c.lab, project: c.project, helper: c.helper, task: c.task, unread: c.unread, skills: c.skills, code: c.code } } : gone[id] && { t: gone[id], v: null };
}
const running = id => runs.get(chats.find(c => c.id === id));
function take({ id, t, v }) {
  if ((mine(id)?.t || 0) >= t || running(id)) return false;
  if (id in DEFAULTS) { S[id] = v ?? structuredClone(DEFAULTS[id]); times[id] = t; if (id === 'key' || id === 'keys' || id === 'more') for (const p in lists) delete lists[p]; }
  else {
    if (v && !Array.isArray(v.msgs)) return false;
    const i = chats.findIndex(c => c.id === id), old = chats[i], c = v && { id, t, title: v.title || '', msgs: v.msgs, read: v.read, ...(v.lab ? { lab: true } : {}), ...(v.project ? { project: v.project } : {}), ...(v.helper ? { helper: true } : {}), ...(v.code ? { code: v.code } : {}), ...(v.skills?.length ? { skills: v.skills } : {}), ...(v.task ? { task: v.task, unread: !!v.unread } : {}) };
    if (i >= 0) chats.splice(i, 1);
    if (c) { chats.push(c); chats.sort((a, b) => a.id < b.id ? 1 : -1); delete gone[id]; } else gone[id] = t;
    if (old && old === chat) chat = c || blank(old.project, old.code && { folder: '' });
    if (old && !c) { const used = inUse(); files.drop(filesIn(old.msgs).map(f => f.id).filter(id => !used.has(id))); }
  }
  return true;
}
async function pass() {
  let safe = true; const old = [...ended]; // their chats are saved in this pass
  for (;;) {
    const have = { ...gone, ...times }; for (const c of chats) have[c.id] = c.t;
    const r = await api('sync', { user: user.id, have }), took = r.items.filter(take).length;
    if (took) { keep(); if (document.body.classList.contains('in')) { if (runs.has(chat)) drawSide(); else draw(); if ($('set').open && !personaTimer) drawSet(); } }
    for (const id of r.want) {
      const m = mine(id); if (!m) continue;
      if (stuck.has(id) || running(id)?.here) { safe = false; continue; }
      try { await api('save', { user: user.id, id, ...m }); if (m.v === null && gone[id] === m.t) { delete gone[id]; keep(); } }
      catch (x) { if (x.code !== 'big' && x.code !== 'full') throw x; stuck.add(id); safe = false; toast(x.error); }
    }
    if (!r.more || !took) { safe = safe && !r.more; break; }
  }
  for (let ids; (ids = old.splice(0, 40)).length;) { await api('run/stop?' + new URLSearchParams({ user: user.id, id: ids.join() }), {}); ended = ended.filter(x => !ids.includes(x)); keep(); }
  resume(); plans.news();
  const wait = [...todo]; // some at a time, because adding many skills makes many small files
  await Promise.all([1, 2, 3, 4, 5].map(async () => { for (let id; (id = wait.shift());) {
    if (stuck.has(id)) { safe = false; continue; }
    try { await files.upload(id); todo = todo.filter(x => x !== id); if (!inUse().has(id)) trash.push(id); keep(); }
    catch (x) { if (x.code !== 'files') { wait.length = 0; throw x; } if (!stuck.size) toast(x.error); stuck.add(id); safe = false; }
  } }));
  while (trash.length) { const ids = trash.slice(0, 100); await files.dropRemote(ids); trash = trash.filter(x => !ids.includes(x)); keep(); }
  return safe;
}
// Runs one pass at a time; a call during a pass gets one more pass after it.
function sync() {
  clearTimeout(timer);
  if (syncing) { again = true; return syncing; }
  return syncing = (async () => { try { let ok; do { again = false; ok = await pass(); } while (again); return ok; } finally { syncing = null; } })();
}
function trySync() { return sync().catch(x => { if (x.code === 'session' && !runs.size && !$('box').value) location.reload(); }); }
function queueSync() { clearTimeout(timer); timer = setTimeout(trySync, 700); }
const awake = () => { if (!user || document.hidden) return; for (const w of [...wakers]) w(); trySync(); };
document.addEventListener('visibilitychange', awake); addEventListener('online', awake);

async function start({ user: u, setup: x }) {
  user = u; files.use(u.id); if (x) setup = x; addOwn();
  LAB = setup.admin && (/^\/admin\b/.test(location.pathname) || new URLSearchParams(location.search).has('admin')); document.body.classList.toggle('lab', LAB);
  if (!LAB && /^\/admin\b/.test(location.pathname)) history.replaceState(null, '', '/');
  // Chats and the key saved before accounts existed go to the first account used in this browser.
  try { for (const k of ['key', 'model', 'chats']) { const v = localStorage.getItem('olad.' + k); if (v !== null) { if (localStorage.getItem(at(k)) === null) localStorage.setItem(at(k), v); localStorage.removeItem('olad.' + k); } } } catch {}
  for (const k in DEFAULTS) S[k] = store.get(k, structuredClone(DEFAULTS[k]));
  chats = store.get('chats', []).filter(c => Array.isArray(c.msgs)); times = store.get('times', {}); gone = store.get('gone', {}); todo = store.get('todo', []); trash = store.get('trash', []); ended = store.get('ended', []); facts = store.get('facts', {}); stuck.clear();
  // Items from before accounts kept data count as old, so they never replace what the account has.
  if (S.key) times.key ??= 1; if (store.get('model', null) && S.model.id !== FREE.id) times.model ??= 1;
  for (const c of chats) c.t ??= 1;
  // Work that only the page could do ends with the page.
  for (const m of chats.flatMap(c => replies(c.msgs.at(-1) || {}))) if (m.role === 'assistant' && !m.run && !m.content && !m.files && !m.err && !['asks', 'choice', 'dates', 'tasks', 'spawn', 'connect', 'found'].some(k => m[k])) { m.err = 'This stopped because Olad was closed. Try again.'; delete m.drawing; if (m.doc?.card) delete m.doc; }
  // Without a key here, wait for the account's own keys, so that the first message uses them.
  const ready = KEYED.some(p => ownKeys(p).length) || setup.has.length > 0 || chats.length > 0, first = ready ? trySync() : sync();
  if (!ready) await first;
  $('pass').value = ''; showPass(false); barColor(false); document.body.classList.add('in');
  chat = blank(); draw(); freshen(); first.finally(() => {
    // "Free models (automatic)" was the first choice before Olad could pick by itself. This changes it once.
    if (!times.paid) { change('paid', false); if (S.model.id === FREE.id) { change('model', AUTO); drawSide(); } freshen(); }
    resume(); adm.first(); adm.made(); links.back(); links.phone(); talk.back(); bell.check(); fromBell(new URLSearchParams(location.search).get('chat'));
  }).catch(() => {});
  // Files left behind by an unfinished message.
  first.then(async () => { const used = inUse(), left = (await files.localIds()).filter(id => !used.has(id) && !todo.includes(id)); if (left.length) files.drop(left); });
}
// A tap on a notification opens its chat. The chat of a scheduled task is made when the server is asked for it.
async function fromBell(id) {
  if (!id || LAB) return; if (location.search) history.replaceState(history.state, '', location.pathname); let c;
  for (let i = 0; i < 4 && !(c = chats.find(c => c.id === id)); i++) { await (i % 2 ? sync().catch(() => {}) : plans.news(true)); }
  if (c && c !== chat) { while (layers.length && layers.at(-1).open) { { const l = layers.at(-1); (l.of || l).close(); } await new Promise(ok => setTimeout(ok, 50)); } go(c); }
}
navigator.serviceWorker?.addEventListener('message', e => { if (user && e.data?.chat) fromBell(e.data.chat); });
async function boot() {
  authBusy(true);
  try {
    let bad = '', inside = false; try { inside = await fromGoogle(); if (inside) return await enter(); } catch (x) { bad = x.error || 'Something went wrong. Try again.'; }
    const me = await api('me'); withG = !!me.google; if (inside === null) return; // the password is asked for
    if (me.user) await start(me); else showAuth('email', bad);
  }
  catch (x) { showAuth('offline', x.error || 'Something went wrong. Try again.'); }
  finally { authBusy(false); }
}
boot();
