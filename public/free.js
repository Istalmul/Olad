// Files that the AI designs by itself. It writes HTML with its own CSS, one <section> for each slide or page. The browser
// lays that out in a hidden frame (layout.html) without scripts or internet. This reads back where everything stands, as shapes and
// lines of text, and makes a PDF and a PowerPoint file of it with real text.
import * as ds from './design.js';
import { toImage, dataUrl } from './files.js';
import { kindOf } from './mark.js';
export * from './mark.js';

const n = v => +v.toFixed(2), px = v => parseFloat(v) || 0;
export const SIZE = { deck: [960, 540], page: [794, 1123] };
const parse = src => new DOMParser().parseFromString(src, 'text/html'), say = el => el.textContent.replace(/\s+/g, ' ').trim();
export const titleOf = (src, or) => { const d = parse(src.replace(/<br\b/gi, ' <br')), t = d.querySelector('title'); d.querySelectorAll('style,script').forEach(e => e.remove()); const h = [t, ...d.querySelectorAll('h1,h2')].map(e => e && say(e)).find(Boolean); return (h || or || 'Document').slice(0, 80); };
function pagesOf(d) {
  for (const q of ['section', '.slide', '.page', 'body > article, body > main > div', 'body > div']) { const l = [...d.querySelectorAll(q)].filter(e => !e.parentElement.closest(q)); if (l.length) return l; }
  const s = d.createElement('section'); s.append(...d.body.childNodes); d.body.append(s); return [s];
}

// The lines of a chart. Some models write the title, the unit and the labels as attributes.
function values(e) {
  const t = e.textContent, many = /^[^:\n]+:\s*-?[\d.]+\s*[,|]\s*-?[\d.]/m.test(t), one = k => { const v = e.getAttribute(k); return v && !new RegExp(`^\\s*${k}\\s*:`, 'im').test(t) ? `${k}: ${v.replace(/\s+/g, ' ')}\n` : ''; };
  return one('title') + one('unit') + (many ? one('labels') : '') + t;
}

/* ---- Fonts: every name a model may write becomes one that the PDF has ---- */
const NAMES = [[/playfair|abril|bodoni|didot/, 'Playfair'], [/noto serif display|dm serif|display/, 'SerifDisplay'], [/cormorant|garamond|cinzel/, 'Cormorant'], [/lora|merriweather|crimson|libre baskerville|cambria|fraunces/, 'Lora'], [/georgia|times|noto serif|source serif|palatino|\bserif\b/, 'Serif'],
  [/montserrat|poppins|raleway|gotham|futura/, 'Montserrat'], [/anton|impact|archivo black/, 'Anton'], [/oswald|bebas|condensed|league gothic|arial narrow/, 'Oswald'], [/dancing|script|pacifico|caveat|satisfy|great vibes|cursive|handwrit/, 'Dancing'], [/nunito|quicksand|rubik|baloo|fredoka|comic/, 'Nunito'], [/josefin|century gothic/, 'Josefin'],
  [/jakarta|outfit|manrope|sora|dm sans|urbanist/, 'JakartaText'], [/grotesk|syne|archivo/, 'GroteskText'], [/mono|courier|consolas|menlo|fira code/, 'Mono']];
const faces = {}, fontOf = list => { if (!faces[list]) { const l = list.toLowerCase().split(',').map(s => s.replace(/["']/g, '').trim()); faces[list] = 'Inter'; for (const f of l) { const m = f === 'sans-serif' ? 'Inter' : /inter\b|arial|helvetica|roboto|system-ui|segoe|calibri|open sans|lato/.test(f) && !/narrow/.test(f) ? 'Inter' : f === 'serif' ? 'Serif' : NAMES.find(([r]) => r.test(f.replace('sans-serif', '')))?.[1]; if (m) { faces[list] = m; break; } } } return faces[list]; };

/* ---- Colours ---- */
let pen; const seen = new Map;
function colour(c) { // any CSS colour: ['#rrggbb', opacity]
  if (seen.has(c)) return seen.get(c); pen ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  const m = c.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/); let r = m && [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  if (!r) { pen.clearRect(0, 0, 1, 1); pen.fillStyle = '#000'; pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); const d = pen.getImageData(0, 0, 1, 1).data; r = [d[0], d[1], d[2], d[3] / 255]; }
  const out = ['#' + r.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''), r[3]]; seen.set(c, out); return out;
}
const split = s => { const out = []; let d = 0, a = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ',' && !d) { out.push(s.slice(a, i).trim()); a = i + 1; } } out.push(s.slice(a).trim()); return out; };
// A plain linear gradient over the whole box. Others are drawn by the browser as a picture.
function linear(css, x, y, w, h) {
  const m = css.match(/^linear-gradient\(([^]*)\)$/); if (!m) return null; const p = split(m[1]); let a = 180;
  if (/^(to |[-\d.]+(deg|turn|rad))/.test(p[0])) { const d = p.shift(), v = parseFloat(d); a = /deg/.test(d) ? v : /turn/.test(d) ? v * 360 : /rad/.test(d) ? v * 180 / Math.PI : { top: 0, right: 90, bottom: 180, left: 270 }[d.slice(3)] ?? (() => { const t = Math.atan2(h, w) * 180 / Math.PI; return { 'right top': 90 - t, 'top right': 90 - t, 'right bottom': 90 + t, 'bottom right': 90 + t, 'left bottom': 270 - t, 'bottom left': 270 - t }[d.slice(3)] ?? 270 + t; })(); }
  const r = a * Math.PI / 180, sx = Math.sin(r), sy = -Math.cos(r), L = Math.abs(w * sx) + Math.abs(h * sy), stops = [];
  for (const s of p) { const c = s.match(/^((?:[a-z]+\([^]*?\)(?=\s|$))|#\w+|[a-z]+)\s*([^]*)$/i); if (!c) return null; const at = c[2].trim().split(/\s+/).filter(Boolean).map(v => v.endsWith('%') ? parseFloat(v) / 100 : px(v) / L), q = colour(c[1]); if (at.length) at.forEach(v => stops.push([v, ...q])); else stops.push([null, ...q]); }
  if (stops.length < 2) return null; stops[0][0] ??= 0; stops.at(-1)[0] ??= 1;
  for (let i = 1; i < stops.length; i++) if (stops[i][0] === null) { let j = i; while (stops[j][0] === null) j++; const from = stops[i - 1][0], d = (stops[j][0] - from) / (j - i + 1); for (let k = i; k < j; k++) stops[k][0] = from + d * (k - i + 1); }
  stops.forEach((s, i) => { s[0] = Math.min(1, Math.max(i ? stops[i - 1][0] : 0, s[0])); if (!s[2]) s[1] = (stops[i - 1]?.[2] ? stops[i - 1] : stops.find(q => q[2]) || s)[1]; });
  const cx = x + w / 2, cy = y + h / 2; return { x1: cx - sx * L / 2, y1: cy - sy * L / 2, x2: cx + sx * L / 2, y2: cy + sy * L / 2, stops };
}
const lum = h => ds.contrast(h, '#000000');

/* ---- The hidden frame ---- */
async function frame(src, kind, pic) {
  const [W, H] = SIZE[kind], d = parse(src); d.querySelectorAll('script,iframe,object,embed,link,meta,base,noscript,template,video,audio').forEach(e => e.remove());
  const notes = new Map, pages = pagesOf(d), pics = {};
  const named = new Set([...src.matchAll(/picture[ _-]?(\d+)/gi)].map(m => +m[1])); await Promise.all([...named].map(async i => { try { const f = await pic?.(i); if (f) { const p = await toImage(f, f.type === 'image/png' ? 'image/png' : 'image/jpeg'); pics[i] = await dataUrl(p); } } catch { /* without this picture */ } }));
  const own = s => pics[String(s).match(/picture[ _-]?(\d+)/i)?.[1]] || '', css = [...d.querySelectorAll('style')].map(s => s.textContent).join('\n').replace(/@import\s*(url\(\s*("[^"]*"|'[^']*'|[^)]*)\s*\)|"[^"]*"|'[^']*')[^;{]*;?/g, '').replace(/@font-face\s*\{[^}]*\}/g, '').replace(/url\(\s*(["']?)([^)]*?)\1\s*\)/g, (a, _, u) => /^data:|^#/.test(u) ? a : own(u) ? `url(${own(u)})` : 'none');
  d.querySelectorAll('[style*="url("]').forEach(e => e.setAttribute('style', e.getAttribute('style').replace(/url\(\s*(["']?)([^)]*?)\1\s*\)/g, (a, _, u) => /^data:|^#/.test(u) ? a : own(u) ? `url(${own(u)})` : 'none')));
  d.querySelectorAll('img').forEach(i => { const u = i.getAttribute('src') || ''; i.removeAttribute('srcset'); i.removeAttribute('loading'); if (!/^data:/.test(u)) own(u) ? i.setAttribute('src', own(u)) : i.remove(); });
  pages.forEach((p, i) => { const a = [...p.querySelectorAll('aside.notes, aside[data-notes], aside[hidden], .speaker-notes')]; notes.set(i, a.map(say).join('\n\n')); a.forEach(e => e.remove()); });
  const el = document.createElement('iframe'); el.setAttribute('sandbox', 'allow-same-origin'); el.setAttribute('aria-hidden', 'true'); el.tabIndex = -1; el.style.cssText = `position:fixed;left:-20000px;top:0;width:${W}px;height:${H}px;border:0;visibility:hidden`;
  const body = d.body.cloneNode(false), hold = pages[0].parentElement !== d.body && pages.every(p => p.parentElement === pages[0].parentElement) ? pages[0].parentElement.cloneNode(false) : null; (hold || body).append(...pages); if (hold) { body.append(hold); hold.setAttribute('data-hold', ''); } pages.forEach(p => p.setAttribute('data-page', ''));
  const looks = `<style>*,*::before,*::after{box-sizing:border-box;font-synthesis:none}html,body{margin:0}:where(html,body){-webkit-text-size-adjust:none;text-size-adjust:none}body{font-family:Inter;color:#16181d;line-height:1.4}:where([data-page]){position:relative;padding:${kind === 'deck' ? '48px 56px' : '72px'}}chart{display:block;height:260px}img,svg{max-width:100%}</style><style>${css.replace(/<\/?style/gi, '')}</style><style>*,*::before,*::after{animation:none!important;transition:none!important}html,body,[data-hold]{display:block!important;margin:0!important;padding:0!important;width:${W}px!important;max-width:none!important;height:auto!important;min-height:0!important;overflow:visible!important;transform:none!important;zoom:1!important}[data-page]{width:var(--w,${W}px)!important;max-width:none!important;margin:0!important;flex:none!important;float:none!important;position:relative!important;inset:auto!important;transform:none!important;opacity:1!important;visibility:visible!important;border-radius:0!important;${kind === 'deck' ? `height:var(--h,${H}px)!important;min-height:0!important;max-height:none!important` : `height:auto!important;min-height:var(--h,${H}px)!important;max-height:none!important`}}</style>`;
  el.src = '/layout'; const ready = new Promise((ok, no) => { el.onload = ok; el.onerror = no; setTimeout(() => no(new Error('frame')), 20000); }); document.body.append(el);
  try { await ready; if (!el.contentDocument?.getElementById('layout')) throw new Error('frame'); } catch (e) { el.remove(); throw e; }
  for (const { name, value } of d.documentElement.attributes) if (/^(class|style|lang|dir)$/.test(name)) el.contentDocument.documentElement.setAttribute(name, value);
  el.contentDocument.documentElement.innerHTML = `<head>${looks}</head>${body.outerHTML}`; const doc = el.contentDocument, win = el.contentWindow, list = [...doc.querySelectorAll('[data-page]')]; const none = s => s.backgroundImage === 'none' && colour(s.backgroundColor)[1] < .02, under = [doc.querySelector('[data-hold]'), doc.body, doc.documentElement].filter(Boolean).map(e => win.getComputedStyle(e)).find(s => !none(s));
  // The paper of a page without a background is that of the body, or white.
  const paper = under && [under.backgroundColor, under.backgroundImage]; list.forEach(p => { const s = win.getComputedStyle(p); if (none(s)) { p.style.backgroundColor = paper?.[0] || '#fff'; if (paper && paper[1] !== 'none') p.style.backgroundImage = paper[1]; if (paper && colour(paper[0])[1] < .02 && paper[1] === 'none') p.style.backgroundColor = '#fff'; } if (s.display === 'none') p.style.setProperty('display', 'block', 'important'); });
  return { el, doc, win, list, notes, W, H, kind };
}
// Things that CSS makes and that cannot be read back become real elements: ::before and ::after, and numbers of lists.
function settle({ doc, win, list }) {
  const css = e => win.getComputedStyle(e);
  for (const p of list) {
    for (const e of [p, ...p.querySelectorAll('*')]) {
      if (e.closest('svg') || e.tagName === 'CHART') continue;
      for (const side of ['::before', '::after']) {
        const c = win.getComputedStyle(e, side); if (/^(none|normal)$/.test(c.content) || c.display === 'none') continue;
        const s = doc.createElement('span'), t = c.content; let w = ''; for (const k of c) if (!/^(content|counter|-webkit-locale|inline-size|block-size|min-|max-|perspective-origin|transform-origin)/.test(k)) w += `${k}:${c.getPropertyValue(k)};`;
        const text = [...t.matchAll(/"((?:[^"\\]|\\.)*)"|counter\((\w[\w-]*)(?:,\s*([\w-]+))?\)/g)].map(m => m[2] ? tally(e, m[2], m[3], css, p) : m[1].replace(/\\(.)/g, '$1')).join('');
        s.style.cssText = w; s.textContent = text; s.dataset.made = side === '::before' ? 'b' : 'a'; e.__add ??= []; e.__add.push(s);
      }
    }
  }
  const st = doc.createElement('style'); st.textContent = '[data-set]::before,[data-set]::after{content:none!important}'; doc.head.append(st);
  for (const p of list) for (const e of [p, ...p.querySelectorAll('*')]) if (e.__add) { e.dataset.set = ''; for (const s of e.__add) s.dataset.made === 'b' ? e.prepend(s) : e.append(s); }
}
function tally(e, name, style, css, page) { // counters, counted again by hand
  let v = 0; for (const x of page.querySelectorAll('*')) { const c = css(x), z = c.counterReset, i = c.counterIncrement; if (z.includes(name)) v = +(z.match(new RegExp(name + ' (-?\\d+)'))?.[1] || 0); if (i.includes(name)) v += +(i.match(new RegExp(name + ' (-?\\d+)'))?.[1] ?? 1); if (x === e) break; }
  return style === 'decimal-leading-zero' ? String(v).padStart(2, '0') : style === 'upper-alpha' ? String.fromCharCode(64 + v) : style === 'upper-roman' ? ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][v] || String(v) : String(v);
}
async function fonts(f) {
  const { list, win, doc } = f, need = new Set, used = [];
  for (const p of list) for (const e of [p, ...p.querySelectorAll('*')]) { const own = [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()); if (!own && e.tagName !== 'CHART') continue; const c = win.getComputedStyle(e), face = ds.fontFor(fontOf(c.fontFamily), e.textContent.replace(/[\u2190-\u27bf]/g, '')); need.add(face); used.push([e, face]); }
  await ds.loadFaces([...need, 'Inter', 'Mono'], doc); await ds.loadFaces([...need, 'Inter', 'Mono']);
  for (const [e, face] of used) { e.__face = face; e.style.setProperty('font-family', `Olad${face}, OladMono, sans-serif`, 'important'); }
  await doc.fonts.ready; await Promise.all([...doc.images].map(i => i.decode?.().catch(() => {})));
}
const words = p => { const w = p.ownerDocument.createTreeWalker(p, 4), out = []; for (let t; t = w.nextNode();) if (t.data.trim() && !/^(style|title|desc|chart)$/i.test(t.parentElement.tagName) && !t.parentElement.closest('svg,chart')) out.push(t); return out; };
const rectOf = t => { const r = t.ownerDocument.createRange(); r.selectNodeContents(t); return r.getBoundingClientRect(); };
// How much bigger the slide would have to be to hold all its words.
function spill(p) { const b = p.getBoundingClientRect(); let v = 0; for (const t of words(p)) { const r = rectOf(t); if (r.width) v = Math.max(v, r.bottom - b.bottom, r.right - b.right, b.left - r.left, b.top - r.top); } for (const c of p.querySelectorAll('chart,img,table')) { const r = c.getBoundingClientRect(); v = Math.max(v, Math.min(r.bottom - b.bottom, 400)); } return v; }
// A page with something wider than the paper is laid out wider and made smaller.
function narrow({ list, W, H }) {
  return list.map(p => { let k = 1; const out = () => { const b = p.getBoundingClientRect(); return Math.max(0, ...words(p).map(t => { const r = rectOf(t); return r.width ? r.right - b.right : 0; }), ...[...p.querySelectorAll('chart,table')].map(e => e.getBoundingClientRect().right - b.right)); }; for (const z of [1, 1.08, 1.16, 1.25, 1.35, 1.5]) { k = z; p.style.setProperty('--w', W * z + 'px'); p.style.setProperty('--h', H * z + 'px'); if (out() < 2) break; }
    // What goes a little over one page is made smaller to fit, instead of leaving the second one nearly empty.
    const set = z => { p.style.setProperty('--w', W * z + 'px'); p.style.setProperty('--h', H * z + 'px'); return p.getBoundingClientRect().height / (H * z); }, n = Math.ceil(set(k) - .01); if (n === 2) for (const z of [1.06, 1.12, 1.18, 1.25, 1.3]) if (z > k && set(z) <= n - 1 + .01 && out() < 2) return z; set(k); return k; });
}
function squeeze({ list, W, H }) { // a slide with too much on it is laid out on a larger sheet and made smaller as a whole
  return list.map(p => { let k = 1; for (const z of [1, 1.08, 1.16, 1.25, 1.35, 1.5, 1.7, 2, 2.4, 3]) { k = z; p.style.setProperty('--w', W * z + 'px'); p.style.setProperty('--h', H * z + 'px'); if (spill(p) < 3) break; } return k; });
}
// Long pages of a document go on to the next sheet, without cutting through lines, cards or rows.
function paginate({ list, win, H: paper, doc }, ks) {
  const css = e => win.getComputedStyle(e);
  return list.map((p, i) => { const H = paper * ks[i];
    const y0 = () => p.getBoundingClientRect().top, c = css(p); let top = px(c.paddingTop), low = px(c.paddingBottom); if (p.getBoundingClientRect().height <= H + 2) return 1; top = Math.max(44, Math.min(top, 96)); low = Math.max(44, Math.min(low, 96));
    const push = (e, by) => { if (e.tagName === 'TR') { const r = doc.createElement('tr'), t = doc.createElement('td'); t.colSpan = 50; t.style.cssText = `height:${by}px;padding:0;border:0;background:none`; r.style.cssText = 'background:none;border:0'; r.append(t); e.before(r); const h = e.closest('table').tHead?.rows[0]; if (h && h !== e) { const k = h.cloneNode(true); e.before(k); } return; }
      const was = e.getBoundingClientRect().top; e.style.setProperty('margin-top', px(css(e).marginTop) + by + 'px', 'important'); const left = by - (e.getBoundingClientRect().top - was); if (left > 1) e.style.setProperty('margin-top', px(css(e).marginTop) + left + 'px', 'important'); };
    // A long paragraph is cut between two lines.
    const cut = (e, at) => { const r = doc.createRange(); for (const t of words(e)) for (const m of t.data.matchAll(/\S+/g)) { r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); if (r.getBoundingClientRect().bottom <= at - 6) continue; const q = doc.createRange(); q.selectNodeContents(e); q.setStart(t, m.index); const rest = e.cloneNode(false); rest.append(q.extractContents()); rest.style.cssText += ';margin-top:0;text-indent:0;list-style:none'; e.style.marginBottom = '0'; e.after(rest); return e.textContent.trim().length > 60; } return false; };
    const walk = (e, deep) => {
      if (deep > 60) return;
      for (const k of [...e.children]) {
        const s = css(k), r = k.getBoundingClientRect(); if (!r.height || /absolute|fixed/.test(s.position) || /^(BR|STYLE)$/.test(k.tagName)) continue;
        const t = r.top - y0(), b = t + r.height, at = Math.floor((t + 1) / H), end = (at + 1) * H - low; let cross = b > end + 1;
        if (!cross && /^H[1-6]$/.test(k.tagName) && k.nextElementSibling) { const q = k.nextElementSibling.getBoundingClientRect(); cross = q.top - y0() + (/^(CHART|FIGURE|IMG|SVG)$/i.test(k.nextElementSibling.tagName) ? Math.min(q.height, H / 2) : Math.min(q.height, 70)) > end; }
        if (!cross) continue;
        const kids = [...k.children].filter(x => !/^(inline|none|contents)/.test(css(x).display)), flows = kids.length && !/^(svg|chart|img|tr|p|figure)$/i.test(k.tagName) && ![...k.childNodes].some(x => x.nodeType === 3 && x.data.trim());
        if (flows && t < end - 60 && (r.height > H * .3 || /^(TABLE|TBODY|UL|OL)$/.test(k.tagName)) && deep < 12) { if (k.tagName === 'TABLE') for (const x of k.querySelectorAll('tr,td,th')) x.style.background = css(x).background; walk(k, deep + 1); }
        else if (r.height > 110 && t < end - 60 && /^(P|LI|DIV|BLOCKQUOTE|DD)$/.test(k.tagName) && !k.querySelector('img,svg,chart') && cut(k, end + y0())) { walk(e, deep); return; }
        else if (r.height < H - top - low || t > end - 60) { push(k, (at + 1) * H + top - t); if (r.height > H - top - low && t > top + 60) { walk(e, deep + 1); return; } }
      }
    };
    walk(p, 0); const n = Math.max(1, Math.ceil((p.scrollHeight - 4) / H)); p.style.setProperty('--h', n * H + 'px'); return Math.max(n, Math.ceil((p.getBoundingClientRect().height - 4) / H));
  });
}

/* ---- Reading back what stands where ---- */
const EMO = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator})[\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3\p{Extended_Pictographic}\p{Regional_Indicator}]*/gu, isEmo = s => /[\u{1F000}-\u{1FAFF}\uFE0F]/u.test(s) || /^[\u231a\u231b\u23e9-\u23f3\u25fd\u25fe\u2614\u2615\u26a1\u26bd\u26be\u2705\u270a\u270b\u2728\u274c\u274e\u2753-\u2757\u2b50\u2b55]/.test(s);
const paint = async (w, h, draw, k = 2, type) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.scale(k, k); await draw(g); return c.toDataURL(type || 'image/png', .88); };
const path = (r, w, h) => new Path2D(ds.roundBox(0, 0, w, h, r));
async function read(f, p, k) {
  const { win } = f, css = e => win.getComputedStyle(e), out = [], later = [], base = p.getBoundingClientRect(), problems = [];
  const box = e => { const r = e.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }; };
  const corners = (c, w, h) => { const l = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(s => { const v = c[`border${s}Radius`].split(' ')[0]; return v.endsWith('%') ? parseFloat(v) / 100 * Math.min(w, h) : px(v); }), m = Math.min(1, ...[[0, 1, w], [1, 2, h], [2, 3, w], [3, 0, h]].map(([a, b, d]) => l[a] + l[b] > d ? d / (l[a] + l[b]) : 1)); return l.map(v => v * m); };
  const shape = (x, y, w, h, r, o) => r.every(v => v === r[0]) ? (r[0] * 2 >= Math.min(w, h) - .6 && Math.abs(w - h) < .6 && r[0] ? { k: 'circle', x: x + w / 2, y: y + h / 2, r: w / 2, ...o } : { k: 'rect', x, y, w, h, r: r[0], ...o }) : { k: 'path', d: ds.roundBox(x, y, w, h, r), at: { x, y, w, h }, ...o };
  // The colour behind an element, or nothing when a picture or a gradient is there.
  const behind = e => { for (let q = e; q; q = q.parentElement) { const c = css(q), [h, a] = colour(c.backgroundColor); if (c.backgroundImage !== 'none') return null; if (a > .9) return h; if (a > .05) return null; if (q === p) return '#ffffff'; } return '#ffffff'; };
  // The colour that is really there, whatever element it belongs to.
  const below = (x, y) => { for (let i = out.length; i--;) { const s = out[i], b = s.at || (s.k === 'circle' ? { x: s.x - s.r, y: s.y - s.r, w: 2 * s.r, h: 2 * s.r } : s); if (s.k === 'text' || s.soft || s.mx || !(b.x <= x && b.x + b.w >= x && b.y <= y && b.y + b.h >= y)) continue; if (s.grad) { const l = s.grad.stops, m = l[l.length >> 1]; if ((s.op ?? 1) < .3) continue; return l.every(q => q[2] > .9 && ds.contrast(q[1], m[1]) < 1.6) ? m[1] : null; } if (s.k === 'image' || s.k === 'raw' || s.k === 'chart') return null; if (s.k === 'circle' && Math.hypot(x - s.x, y - s.y) > s.r || !s.fill || s.fill === 'none') continue; if ((s.op ?? 1) < .9) { if ((s.op ?? 1) < .3) continue; return null; } return s.fill; } return '#ffffff'; };
  const raster = (e, c, b, r) => { // the browser draws backgrounds that a PDF cannot hold
    const s = { k: 'image', ...b, src: {} }, style = ['background-image', 'background-size', 'background-position', 'background-repeat', 'background-origin', 'background-clip'].map(q => `${q}:${c.getPropertyValue(q)}`).join(';').replace(/"/g, "'"), kk = b.w * b.h > 3e5 ? 1.5 : 2;
    later.push((async () => { try { const i = new Image; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${b.w}" height="${b.h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${b.w}px;height:${b.h}px;box-sizing:border-box;${style.replace(/&/g, '&amp;').replace(/</g, '&lt;')}"></div></foreignObject></svg>`); await i.decode(); s.src.url = await paint(b.w, b.h, g => { g.clip(path(r, b.w, b.h)); g.drawImage(i, 0, 0, b.w, b.h); }, kk); } catch (x) { console.warn(x); } })()); return s;
  };
  function back(e, c, o, put) {
    const b = box(e); if (b.w < .3 || b.h < .3) return; const r = corners(c, b.w, b.h), [fill, a] = colour(c.backgroundColor), sides = ['Top', 'Right', 'Bottom', 'Left'].map(s => ({ w: /none|hidden/.test(c[`border${s}Style`]) ? 0 : px(c[`border${s}Width`]), c: colour(c[`border${s}Color`]), s: c[`border${s}Style`] })), lines = sides.map(s => s.w && s.c[1] ? s : { ...s, w: 0 }), some = lines.filter(s => s.w), same = some.length === 4 && some.every(s => s.w === some[0].w && s.c[0] === some[0].c[0]), op = v => { const t = v * o; return t < .995 ? { op: +t.toFixed(3) } : {}; };
    const sh = c.boxShadow !== 'none' && split(c.boxShadow).filter(s => !/inset/.test(s))[0]; let shade;
    if (sh) { const [sc, sa] = colour(sh.match(/^(rgba?\([^)]*\)|\w+\([^)]*\)|#\w+)/)?.[0] || '#000'), [dx, dy, bl, sp] = (sh.replace(/^(\w+\([^)]*\)|#\w+)/, '').match(/-?[\d.]+px/g) || []).map(px); if (sa > .01) { shade = { dx, dy, bl, c: sc, a: sa * o }; const N = bl > 1 ? Math.min(18, Math.max(6, Math.round(bl * .8))) : 1; for (let i = 0; i < N; i++) { const g = (sp || 0) + (N > 1 ? bl * (.8 - 1.5 * i / N) : 0), w = b.w + 2 * g, h = b.h + 2 * g; if (w > 0 && h > 0) put({ ...shape(b.x + dx - g, b.y + dy - g, w, h, r.map(v => v ? Math.max(0, v + g) : N > 1 ? Math.max(0, g) : 0), { fill: sc, op: +(sa * o * (N > 1 ? 1.1 / N * Math.sin(Math.PI * (i + .7) / (N + .6)) * 1.4 : 1)).toFixed(4) }), soft: true }); } } }
    if (shade && a < .1 && c.backgroundImage === 'none') { const paper = behind(e); if (paper) put(shape(b.x, b.y, b.w, b.h, r, { fill: paper })); } // CSS draws no shadow inside a card without a colour
    // One thick side on a card with round corners follows the corners.
    const edge = some.length === 1 && r.some(Boolean) && a > .98 && c.backgroundImage === 'none' && lines.findIndex(s => s.w);
    if (typeof edge === 'number' && edge >= 0) { const l = lines[edge], d = l.w; put({ ...shape(b.x, b.y, b.w, b.h, r, { fill: l.c[0], ...op(l.c[1]) }), shade }); const q = [[0, d, 0, -d], [0, 0, -d, 0], [0, 0, 0, -d], [d, 0, -d, 0]][edge], cut = [[0, 1], [1, 2], [2, 3], [3, 0]][edge]; put(shape(b.x + q[0], b.y + q[1], b.w + q[2], b.h + q[3], r.map((v, i) => cut.includes(i) ? Math.max(0, v - d) : v), { fill, ...op(a) })); return; }
    if (a > .003) put({ ...shape(b.x, b.y, b.w, b.h, r, { fill, ...op(a) }), shade });
    if (c.backgroundImage !== 'none' && !/text/.test(c.webkitBackgroundClip || c.backgroundClip || '')) { const l = split(c.backgroundImage), whole = split(c.backgroundSize).every(s => /^(auto|cover|100%( 100%)?)$/.test(s)); if (whole && l.every(s => linear(s, 0, 0, 10, 10))) for (const s of l.reverse()) put(shape(b.x, b.y, b.w, b.h, r, { fill: '#888888', grad: linear(s, b.x, b.y, b.w, b.h), ...op(1) })); else put({ ...raster(e, c, b, r), ...op(1) }); }
    if (same) { const l = some[0], q = l.w / 2, dash = /dash/.test(l.s) ? `${n(l.w * 3)} ${n(l.w * 2.4)}` : /dot/.test(l.s) ? `${n(l.w)} ${n(l.w * 1.6)}` : ''; put(shape(b.x + q, b.y + q, b.w - l.w, b.h - l.w, r.map(v => Math.max(0, v - q)), { stroke: l.c[0], sw: l.w, dash, ...op(l.c[1]) })); }
    else lines.forEach((l, i) => { if (!l.w) return; const d = l.w, q = [[0, 0, b.w, d], [b.w - d, 0, d, b.h], [0, b.h - d, b.w, d], [0, 0, d, b.h]][i]; if (/dash|dot/.test(l.s)) put({ k: 'path', d: i % 2 ? `M${n(b.x + q[0] + d / 2)} ${n(b.y)}V${n(b.y + b.h)}` : `M${n(b.x)} ${n(b.y + q[1] + d / 2)}H${n(b.x + b.w)}`, at: { x: b.x + q[0], y: b.y + q[1], w: q[2], h: q[3] }, stroke: l.c[0], sw: d, dash: /dot/.test(l.s) ? `${n(d)} ${n(d * 1.6)}` : `${n(d * 3.5)} ${n(d * 2.5)}`, ...op(l.c[1]) }); else put({ k: 'rect', x: b.x + q[0], y: b.y + q[1], w: q[2], h: q[3], fill: l.c[0], ...op(l.c[1]) }); });
  }
  const metrics = {}, rise = (face, b, i) => metrics[`${face}${b}${i}`] ??= (pen ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), pen.font = `${i ? 'italic ' : ''}${b ? 700 : 400} 100px Olad${face}`, pen.measureText('x').fontBoundingBoxAscent / 100);
  function text(t, o, put) {
    const e = t.parentElement, c = css(e); if (c.visibility === 'hidden') return; const size = px(c.fontSize), face = e.__face || c.fontFamily.match(/Olad(\w+)/)?.[1] || 'Inter', b = +c.fontWeight >= 600, i = c.fontStyle !== 'normal', ls = px(c.letterSpacing); let [fill, a] = colour(c.webkitTextFillColor || c.color);
    // Words filled with a gradient get its colour at the place where they stand.
    if (a < .1) for (let q = e; q && q !== p.parentElement; q = q.parentElement) { const s = css(q); if (!/text/.test(s.webkitBackgroundClip || s.backgroundClip || '')) continue; const z = box(q), g = linear(split(s.backgroundImage)[0], z.x, z.y, z.w, z.h), w = rectOf(t); if (g) { const X = w.left - base.left + w.width / 2, Y = w.top - base.top + w.height / 2, dx = g.x2 - g.x1, dy = g.y2 - g.y1, at = Math.max(0, Math.min(1, ((X - g.x1) * dx + (Y - g.y1) * dy) / (dx * dx + dy * dy || 1))), j = Math.max(1, g.stops.findIndex(v => v[0] >= at)), [u, v] = [g.stops[j - 1], g.stops[j]]; fill = ds.mix(u[1], v[1], v[0] > u[0] ? (at - u[0]) / (v[0] - u[0]) : 0); a = 1; } else [fill, a] = colour(s.color); break; }

    if (size < 1) return; if (a < .05) { let g = e; while (g !== p && css(g).backgroundImage === 'none') g = g.parentElement; const m = css(g).backgroundImage.match(/rgba?\([^)]*\)|#\w{3,8}/); if (!m) return; [fill, a] = colour(m[0]); } // letters filled with a gradient
    let turned = false; for (let q = e; q && !turned; q = q.parentElement) turned = !!q.__mx;
    if (a > .5 && !turned) { const q = rectOf(t), bg = below(q.left - base.left + q.width / 2, q.top - base.top + q.height / 2); if (bg && ds.contrast(fill, bg) < (px(c.fontSize) < 40 ? 3 : 1.3)) fill = lum(bg) > 6 ? '#16181d' : '#ffffff'; } // words that nobody could see
    let blk = e; while (blk !== p && /^inline$|^contents$/.test(css(blk).display)) blk = blk.parentElement; const up = c.textTransform, change = s => up === 'uppercase' ? s.toLocaleUpperCase() : up === 'lowercase' ? s.toLocaleLowerCase() : up === 'capitalize' ? s.replace(/(^|\s)(\p{L})/gu, (_, x, y) => x + y.toLocaleUpperCase()) : s;
    const r = t.ownerDocument.createRange(), keep = /pre/.test(c.whiteSpace), under = (() => { for (let q = e; q; q = q.parentElement) { const d = css(q).textDecorationLine; if (/underline|line-through/.test(d)) return d; if (q === blk) break; } return ''; })(), link = e.closest('a[href]')?.getAttribute('href'), href = /^(https?:|mailto:|tel:)/i.test(link || '') ? link : undefined, just = css(blk).textAlign === 'justify'; let line = null; const lines = [];
    const push = (s, q, em) => {
      const x = q.left - base.left, y = q.top - base.top;
      if (em) { line = null; const z = size * 1.25, im = { k: 'image', x, y: y + q.height / 2 - z / 2, w: Math.max(q.width, 1), h: z, src: {}, emo: s, blk, face, size, b, i, fill }; later.push(paint(im.w, z, g => { g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textBaseline = 'middle'; g.fillStyle = fill; g.fillText(s, 0, z / 2 + size * .05); }, 3).then(u => { im.src.url = u; })); return put(im); }
      const mono = face !== 'Mono' && MONO(face, s), f2 = mono ? 'Mono' : face;
      if (line && Math.abs(line.top - y) < 2 && line.font === f2 && !just) { line.text += s; line.w = q.right - base.left - line.x; return; }
      if (line && Math.abs(line.top - y) >= 2) line.text = line.text.trimEnd();
      line = { k: 'text', x, y: y + (mono ? size * .8 + (q.height - size * 1.17) / 2 : rise(face, b, i) * size), top: y, tall: q.height, w: q.width, size, font: f2, b, i, ls, fill, text: s, blk, node: t, href, line: css(blk).lineHeight, align: css(blk).textAlign, under, ...(a * o < .995 ? { op: +(a * o).toFixed(3) } : {}) }; lines.push(line);
    };
    const raw = t.data; let gap = '';
    for (const m of raw.matchAll(keep ? /[^\n]+/g : /\S+/g)) {
      const w = m[0], bits = []; let at = 0; for (const x of w.matchAll(EMO)) if (isEmo(x[0])) { if (x.index > at) bits.push([at, x.index]); bits.push([x.index, x.index + x[0].length, 1]); at = x.index + x[0].length; } if (at < w.length) bits.push([at, w.length]);
      if (!keep && m.index > 0 && /\s/.test(raw[m.index - 1])) gap = ' ';
      for (const [s, z, em] of bits) {
        r.setStart(t, m.index + s); r.setEnd(t, m.index + z); const q = [...r.getClientRects()].filter(q => q.width > 0); if (!q.length) continue; const str = change(w.slice(s, z)).normalize('NFC');
        if (q.length > 1 && !em) { let last = null; const ch = [...w.slice(s, z)]; let u = m.index + s; for (const h of ch) { r.setStart(t, u); r.setEnd(t, u += h.length); const v = r.getBoundingClientRect(); if (last && Math.abs(last.q.top - v.top) < 2) { last.s += h; last.q = { left: last.q.left, top: last.q.top, right: v.right, width: v.right - last.q.left, height: v.height }; } else { if (last) push(change(last.s), last.q); last = { s: h, q: v }; } } if (last) push(change(last.s), last.q); gap = ''; continue; }
        if (gap && line && Math.abs(line.top - (q[0].top - base.top)) < 2 && !just && !em) line.text += gap; gap = ''; push(str, q[0], em);
      }
    }
    lines.forEach(put);
  }
  function pic(e, c, o, put) {
    const b = box(e), r = corners(c, b.w, b.h); if (!e.naturalWidth || b.w < 1 || b.h < 1) return; const s = { k: 'image', ...b, src: {}, ...(o < .995 ? { op: o } : {}) }, fitting = c.objectFit, kk = Math.min(2, Math.max(1, e.naturalWidth / b.w)), pos = c.objectPosition.split(' ').map(v => parseFloat(v) / 100), round = r.some(Boolean) || /contain|none|scale/.test(fitting);
    later.push(paint(b.w, b.h, g => { g.clip(path(r, b.w, b.h)); if (c.filter !== 'none') g.filter = c.filter; const W = e.naturalWidth, H = e.naturalHeight, z = fitting === 'cover' ? Math.max(b.w / W, b.h / H) : /contain|scale/.test(fitting) ? Math.min(b.w / W, b.h / H) : 0, w = z ? W * z : b.w, h = z ? H * z : b.h; g.drawImage(e, (b.w - w) * (pos[0] ?? .5), (b.h - h) * (pos[1] ?? .5), w, h); }, kk, round ? 'image/png' : 'image/jpeg').then(u => { s.src.url = u; })); put(s);
  }
  function drawing(e, c, o, put) { // an <svg> goes in as it is, with its styles written on it
    const b = box(e), copy = e.cloneNode(true), a = [e, ...e.querySelectorAll('*')], z = [copy, ...copy.querySelectorAll('*')], fonts = new Set; if (b.w < 1 || b.h < 1) return;
    a.forEach((q, i) => { const s = css(q), t = z[i]; if (!s || /^(defs|linearGradient|radialGradient|clipPath|mask|title|desc)$/.test(q.tagName)) return; if (q.tagName === 'stop') { const [h, v] = colour(s.stopColor); t.setAttribute('stop-color', h); t.setAttribute('stop-opacity', v * (+s.stopOpacity || 0)); t.removeAttribute('style'); return; }
      for (const [k, v] of [['fill', s.fill], ['stroke', s.stroke]]) if (/^url/.test(v)) t.setAttribute(k, v.match(/url\("?[^")]*"?\)/)[0].replace(/"/g, '').replace(/url\([^#]*#/, 'url(#')); else if (v === 'none') t.setAttribute(k, 'none'); else { const [h, y] = colour(v); t.setAttribute(k, h); if (y < 1) t.setAttribute(k + '-opacity', +(y * (parseFloat(s[k + 'Opacity']) || 1)).toFixed(3)); }
      for (const [k, v] of [['stroke-width', px(s.strokeWidth)], ['stroke-linecap', s.strokeLinecap], ['stroke-linejoin', s.strokeLinejoin], ['opacity', q === e ? 1 : s.opacity]]) t.setAttribute(k, v); if (s.strokeDasharray !== 'none') t.setAttribute('stroke-dasharray', s.strokeDasharray.replace(/px/g, ''));
      if (/^(text|tspan)$/.test(q.tagName)) { const face = ds.fontFor(fontOf(s.fontFamily.replace(/Olad/g, '')), q.textContent), bold = +s.fontWeight >= 600; const known = q.__face || face; t.setAttribute('font-family', known); t.setAttribute('font-size', px(s.fontSize)); t.setAttribute('font-weight', bold ? 'bold' : 'normal'); t.setAttribute('font-style', s.fontStyle === 'normal' ? 'normal' : 'italic'); if (/^(text|tspan)$/.test(q.tagName)) t.setAttribute('text-anchor', s.textAnchor); if (/middle|central/.test(s.dominantBaseline)) { t.setAttribute('dy', n(px(s.fontSize) * .35)); t.removeAttribute('dominant-baseline'); } if (px(s.letterSpacing)) t.setAttribute('letter-spacing', px(s.letterSpacing)); fonts.add(`${known}|${bold ? 1 : ''}|${s.fontStyle === 'normal' ? '' : 1}`); }
      t.removeAttribute('style'); t.removeAttribute('class'); });
    copy.removeAttribute('data-set'); const tag = 'v' + Math.round(b.x) + '_' + Math.round(b.y) + '_'; for (const q of copy.querySelectorAll('[id]')) q.id = tag + q.id;
    copy.setAttribute('x', n(b.x)); copy.setAttribute('y', n(b.y)); copy.setAttribute('width', n(b.w)); copy.setAttribute('height', n(b.h)); if (!copy.getAttribute('viewBox')) copy.setAttribute('viewBox', `0 0 ${px(e.getAttribute('width')) || n(b.w)} ${px(e.getAttribute('height')) || n(b.h)}`);
    const src = new XMLSerializer().serializeToString(copy).replace(/url\(#/g, 'url(#' + tag).replace(/href="#/g, 'href="#' + tag); put({ k: 'raw', at: b, fonts: [...fonts], make: pre => { const t = pre ? src.replace(/font-family="/g, `font-family="${pre}`) : src; return o < .995 ? `<g opacity="${o}">${t}</g>` : t; } });
  }
  function graph(e, c, o, put) {
    const g = ds.chart(e.__text, e.getAttribute('type') || e.className || 'bar'); if (!g) return; let [ink] = colour(c.color); const b = box(e), paper = behind(e) || (lum(ink) > 6 ? '#22242c' : '#ffffff'), own = (e.getAttribute('colors') || '').match(/#[0-9a-f]{6}\b/gi) || [1, 2, 3, 4].map(i => c.getPropertyValue('--c' + i).trim()).filter(Boolean).map(v => colour(v)[0]), size = Math.max(9, Math.min(16, px(c.fontSize) || 13)); let accent = own[0]; if (ds.contrast(ink, paper) < 3.5) ink = lum(paper) > 6 ? '#22242c' : '#ffffff'; // light words from a dark page, on a white card
    if (!accent) for (const q of p.querySelectorAll('h1,h2,h3,strong,span,div,b')) { const s = css(q); for (const v of [s.color, s.backgroundColor]) { const [h, a] = colour(v), m = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); if (a > .9 && Math.max(...m) - Math.min(...m) > 90 && ds.contrast(h, paper) > 2.4) { accent = h; break; } } if (accent) break; } accent ||= ink;
    const series = [accent, ...own.slice(1), ...['#0e9f9a', '#e0862b', '#c2408f', '#3b54e6'].filter(x => x !== accent)].slice(0, 4), look = { series, ink, paper, soft: ds.mix(ink, paper, .3), line: ds.mix(ink, paper, .82), tint: ds.mix(accent, paper, .85) }; let y = b.y, h = b.h;
    if (g.title) { put({ k: 'text', x: b.x, y: y + size, top: y, tall: size * 1.3, w: b.w, size: size * 1.05, font: 'Inter', b: true, fill: ink, text: g.title, blk: e, node: e, align: 'left', line: 'normal', under: '' }); y += size * 2; h -= size * 2; }
    put({ k: 'chart', c: g, look, x: b.x, y, w: b.w, h, size });
  }
  async function walk(e, o, put) {
    const c = css(e); if (c.display === 'none') return; const op = o * (e === p ? 1 : +c.opacity); if (op < .01) return;
    let to = put; const m = e !== p && e.__mx; if (m) { const b = box(e), [ox, oy] = c.transformOrigin.split(' ').map(px), at = [b.x + ox, b.y + oy], q = new DOMMatrix().translate(...at).multiply(m).translate(-at[0], -at[1]); to = s => put(turn(s, q)); }
    if (e.tagName === 'svg') return drawing(e, c, op, to); if (e.tagName === 'CHART') return graph(e, c, op, to);
    if (c.visibility !== 'hidden') { if (e !== p) back(e, c, op, to); else { const z = to; back(e, c, 1, s => z({ ...s, paper: true })); } if (e.tagName === 'IMG') return pic(e, c, op, to); }
    if (c.display === 'list-item' && c.listStyleType !== 'none' && c.visibility !== 'hidden') marker(e, c, op, to);
    if (e !== p && /hidden|clip/.test(c.overflowX + c.overflowY)) { const b = box(e), r = corners(c, b.w, b.h), z = to; to = s => { const q = s.at || (s.k === 'circle' ? { x: s.x - s.r, y: s.y - s.r, w: 2 * s.r, h: 2 * s.r } : s.k === 'text' ? { x: s.x, y: s.top, w: s.w, h: s.tall } : s); if (s.clip || s.mx || (q.x >= b.x - .6 && q.y >= b.y - .6 && q.x + q.w <= b.x + b.w + .6 && q.y + q.h <= b.y + b.h + .6 && (r.every(v => !v) || s.k === 'text' || q.w < b.w - 2 && q.h < b.h - 2))) return z(s); if (q.x > b.x + b.w || q.x + q.w < b.x || q.y > b.y + b.h || q.y + q.h < b.y) return; z({ ...s, clip: { ...b, r } }); }; }
    const kids = [...e.childNodes].map((k, i) => ({ k, i, z: k.nodeType === 1 ? parseInt(css(k).zIndex) || 0 : 0 })).sort((a, b) => a.z - b.z || a.i - b.i);
    for (const { k } of kids) { if (k.nodeType === 3) { if (k.data.trim()) text(k, op, to); } else if (k.nodeType === 1) await walk(k, op, to); }
  }
  function marker(e, c, o, put) { const t = words(e)[0]; if (!t || t.parentElement.closest('li') !== e) return; const r = t.ownerDocument.createRange(); r.setStart(t, t.data.search(/\S/)); r.setEnd(t, t.data.search(/\S/) + 1); const q = r.getBoundingClientRect(), z = px(c.fontSize), y = q.top - base.top, all = [...e.parentElement.children].filter(x => x.tagName === 'LI'), num = /decimal|alpha|roman/.test(c.listStyleType), mark = win.getComputedStyle(e, '::marker'), [fill, a] = colour(mark.color || c.color), x = q.left - base.left; if (num) { const v = (+e.parentElement.getAttribute('start') || 1) + all.indexOf(e), s = (/alpha/.test(c.listStyleType) ? String.fromCharCode(96 + v) : v) + '.', w = ds.measure(s, z, 'Inter', +mark.fontWeight >= 600); put({ k: 'text', x: x - w - z * .45, y: y + q.height / 2 + z * .36, top: y, tall: q.height, w, size: z, font: 'Inter', b: +mark.fontWeight >= 600, fill, text: s, blk: e.__m ??= {}, node: e, align: 'left', line: 'normal', under: '', op: a * o }); } else put({ k: 'circle', x: x - z * .75, y: y + q.height / 2, r: z * .15, fill, op: a * o }); }
  // Turned and moved things are measured as if they stood straight, and then turned as shapes.
  for (const e of p.querySelectorAll('chart')) { e.__text = values(e); e.textContent = ''; }
  for (const e of p.querySelectorAll('*')) { if (e.closest('svg') && e.tagName !== 'svg') continue; const c = css(e), t = c.transform, ro = c.rotate, sc = c.scale, tr = c.translate; let m = new DOMMatrix, any = false; const b = e.getBoundingClientRect(); if (tr && tr !== 'none') { const [a, d = '0'] = tr.split(' '), v = (s, l) => s.endsWith('%') ? parseFloat(s) / 100 * l : px(s); m = m.translate(v(a, b.width), v(d, b.height)); any = true; } if (ro && ro !== 'none') { m = m.rotate(parseFloat(ro)); any = true; } if (sc && sc !== 'none') { const [a, d = a] = sc.split(' ').map(Number); m = m.scale(a, d); any = true; } if (t !== 'none') { m = m.multiply(new DOMMatrix(t)); any = true; } if (any && !m.isIdentity) e.__mx = m; }
  for (const e of p.querySelectorAll('*')) if (e.__mx) for (const q of ['transform', 'rotate', 'scale', 'translate']) e.style.setProperty(q, 'none', 'important');
  for (const e of p.querySelectorAll('*')) if (/vertical|sideways/.test(css(e).writingMode) && !/vertical|sideways/.test(css(e.parentElement).writingMode)) { const b = e.getBoundingClientRect(), f = /flow|auto/.test(css(e).position); e.style.cssText += `;writing-mode:horizontal-tb!important;white-space:nowrap!important;width:${b.height}px!important;height:${b.width}px!important;margin:${(b.height - b.width) / 2}px ${(b.width - b.height) / 2}px!important`; e.__mx = new DOMMatrix().rotate(90).multiply(e.__mx || new DOMMatrix); }
  await walk(p, 1, s => out.push(s)); await Promise.all(later);
  // Words that lie on other words. The AI is told, so that it can move them.
  const by = new Map; for (const s of out) if (s.k === 'text' && !s.mx && s.blk?.contains && (s.op ?? 1) > .3) { const q = by.get(s.blk), b = { l: s.x, t: s.top + s.tall * .2, r: s.x + s.w, b: s.top + s.tall * .8, s: s.text }; by.set(s.blk, q ? { l: Math.min(q.l, b.l), t: Math.min(q.t, b.t), r: Math.max(q.r, b.r), b: Math.max(q.b, b.b), s: q.s } : b); }
  const bs = [...by]; for (let i = 0; i < bs.length && problems.length < 3; i++) for (let j = i + 1; j < bs.length; j++) { const [ea, a] = bs[i], [eb, b] = bs[j]; if (ea.contains(eb) || eb.contains(ea)) continue; const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w > 4 && h > 3 && w * h > .12 * Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t))) { problems.push(`"${a.s.trim().slice(0, 30)}" lies on "${b.s.trim().slice(0, 30)}"`); break; } }
  for (const s of out) if (s.k === 'text') s.text = s.text.trimEnd();
  for (const s of out) if (s.src) s.url = s.src.url; // the pictures are ready now
  return { shapes: out.filter(s => s.k !== 'image' || s.url), k, problems };
}
const cover = {}, MONO = (face, s) => { const l = cover[face] ??= /^(Inter|JakartaText|GroteskText|Jakarta|Grotesk|Playfair|Montserrat|Anton|Cormorant)$/.test(face) ? /^[\u2196-\u2211\u2213-\u2247\u2249-\u225f\u2261-\u2263\u2266-\u25ce\u25d0-\u27bf\u2b00-\u2bff]+$/ : /^[\u2190-\u2211\u2213-\u2263\u2266-\u25ce\u25d0-\u27bf\u2b00-\u2bff]+$/; return l.test(s); };
function turn(s, m) { // moving is simple, turning goes along with the shape
  if (Math.abs(m.a - 1) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && !s.mx && !/path|raw/.test(s.k) && !s.grad) return { ...s, x: s.x + m.e, y: s.y + m.f, ...(s.top !== undefined ? { top: s.top + m.f } : {}), ...(s.clip ? { clip: { ...s.clip, x: s.clip.x + m.e, y: s.clip.y + m.f } } : {}) };
  const q = s.mx ? m.multiply(new DOMMatrix(s.mx)) : m; return { ...s, mx: [q.a, q.b, q.c, q.d, q.e, q.f] };
}

// Models start a page for every heading, which leaves them half empty. Where the next page has the same plain background and
// fits below as a whole, it moves up. The first page stays alone.
function join(pages, W, H) {
  const span = g => { if (g.sheets > 1 || g.k !== 1) return null; let a = H, b = 0; for (const s of g.shapes) { const q = s.at || (s.k === 'circle' ? { x: s.x - s.r, y: s.y - s.r, w: 2 * s.r, h: 2 * s.r } : s.k === 'text' ? { y: s.top ?? s.y - s.size, h: s.tall ?? s.size * 1.3, w: 0 } : s); if (s.mx || !Number.isFinite(q.y + q.h)) return null; if (q.w >= W - 4 && q.h >= H - 4) { if (s.k !== 'rect' || s.grad || s.fill !== g.bg[0]) return null; continue; } if (s.soft) continue; a = Math.min(a, q.y); b = Math.max(b, q.y + q.h); } return b > a ? [a, b] : null; }, out = [];
  for (const [i, g] of pages.entries()) {
    const last = out.at(-1), p = i > 1 && String(last.bg) === String(g.bg) && span(last), q = p && span(g), dy = q && p[1] + 44 - q[0];
    if (q && q[1] + dy <= H - 60) { last.shapes = [...last.shapes, ...g.shapes.filter(s => !(s.w >= W - 4 && s.h >= H - 4)).map(s => turn(s, new DOMMatrix([1, 0, 0, 1, 0, dy])))]; last.problems.push(...g.problems); } else out.push({ ...g });
  }
  return out;
}
// All pages as shapes. Gives [{ shapes, notes, sheets, k }].
const kept = new Map;
async function build(src, kind, pic) {
  const key = kind + src; if (kept.has(key)) return kept.get(key); const job = (async () => {
    const f = await frame(src, kind, pic); try {
      settle(f); await fonts(f); const ks = kind === 'deck' ? squeeze(f) : narrow(f), sheets = kind === 'deck' ? ks.map(() => 1) : paginate(f, ks), out = [];
      for (let i = 0; i < f.list.length; i++) out.push({ ...await read(f, f.list[i], ks[i]), sheets: sheets[i], notes: f.notes.get(i), bg: colour(f.win.getComputedStyle(f.list[i]).backgroundColor) }); const some = out.filter(p => p.shapes.length); return kind === 'page' ? join(some, f.W, f.H) : some;
    } finally { f.el.remove(); }
  })(); kept.set(key, job); if (kept.size > 3) kept.delete(kept.keys().next().value); try { return await job; } catch (e) { kept.delete(key); throw e; }
}
const under = s => s.k === 'text' && s.under && !s.mx ? [s, { k: 'rect', x: s.x, y: /through/.test(s.under) ? s.y - s.size * .3 : s.y + s.size * .12, w: s.w, h: Math.max(.6, s.size * .06), fill: s.fill, op: s.op }] : [s];
const flat = (l, move) => l.flatMap(s => s.k === 'chart' ? move(ds.chartShapes(s.c, s.look, s.w, s.h, s.size), s.x, s.y).map(q => s.mx ? { ...q, mx: s.mx } : q) : under(s));

export async function pdf(src, title, { pic } = {}, kind) {
  const [pages, { pdfMake }, { move }] = await Promise.all([build(src, kind, pic), import('./docs.js'), import('./slides.js')]), p = await pdfMake(), [W, H] = SIZE[kind], w = kind === 'deck' ? 960 : 595.28, h = kind === 'deck' ? 540 : 841.89, content = [], total = pages.reduce((a, g) => a + g.sheets, 0);
  const numbered = pages.filter(g => g.shapes.some(s => s.k === 'text' && /^\W*(page )?\d{1,3}( ?(\/|of) ?\d+)?\W*$/i.test(s.text) && s.top > g.sheets * H * g.k - 90 * g.k)).length > pages.length / 2; // the AI wrote numbers itself
  for (const g of pages) {
    const l = flat(g.shapes, move), reach = s => { const b = s.at || (s.k === 'circle' ? { y: s.y - s.r, h: 2 * s.r } : s.k === 'text' ? { y: s.top ?? s.y - s.size, h: (s.tall ?? s.size) + s.size * .4 } : s); return s.mx || s.k === 'path' && !s.at ? [-1e9, 1e9] : [b.y, b.y + b.h]; };
    for (let i = 0; i < g.sheets; i++) {
      const T = kind === 'page' ? H * g.k : H, y = i * T, on = g.sheets < 2 ? l : l.filter(s => { const [a, b] = reach(s); return b > y && a < y + T; }), z = 1 / g.k; let more = [];
      if (kind === 'page' && !numbered && total > 2 && content.length && !l.some(s => s.k === 'text' && s.top > y + T - 60 * g.k && s.top < y + T)) { const dark = g.bg[1] > .5 && ds.contrast(g.bg[0], '#ffffff') > 4; more = [{ k: 'text', x: (W - 56) * g.k, y: y + T - 30 * g.k, size: 11 * g.k, anchor: 'end', font: 'Inter', fill: dark ? '#ffffff' : '#555b66', op: .8, text: String(content.length + 1) }]; }
      const m = [z, 0, 0, z, 0, -y * z]; content.push({ svg: ds.svg([{ k: 'rect', x: 0, y: 0, w: W, h: H, fill: '#ffffff' }, ...[...on, ...more].map(s => { if (z === 1 && !y) return s; const q = s.mx ? new DOMMatrix(m).multiply(new DOMMatrix(s.mx)) : new DOMMatrix(m); return { ...s, mx: [q.a, q.b, q.c, q.d, q.e, q.f] }; })], W, H), width: w, ...(content.length ? { pageBreak: 'before' } : {}) });
    }
  }
  if (!content.length) throw new Error('empty');
  return new Blob([await p.createPdf({ info: { title, creator: 'Olad' }, pageSize: { width: w, height: h }, pageMargins: 0, defaultStyle: { font: 'Inter', fontFeatures: { ccmp: false } }, content }).getBlob()], { type: 'application/pdf' });
}

const asUrl = b => new Promise(ok => { const r = new FileReader; r.onload = () => ok(r.result); r.readAsDataURL(b); });
export async function slides(src, title, { pic } = {}) {
  const { script } = await import('./docs.js'), [pages, Pptx, { putChart }] = await Promise.all([build(src, 'deck', pic), script('/vendor/pptxgen.bundle.js', 'PptxGenJS'), import('./slides.js')]), x = new Pptx, hex = h => h.slice(1).toUpperCase(), [W, H] = SIZE.deck;
  x.defineLayout({ name: 'WIDE', width: W / 72, height: H / 72 }); x.layout = 'WIDE'; x.title = title; x.company = x.author = 'Olad';
  for (const g of pages) {
    const p = x.addSlide(), z = 1 / g.k, q = v => v * z / 72, l = g.shapes; if (g.bg[1] > .9) p.background = { color: hex(g.bg[0]) }; const done = new Set; let hard = [];
    const flush = async () => { if (!hard.length) return; const b = await ds.png(hard.map(s => { const m = new DOMMatrix([z, 0, 0, z, 0, 0]).multiply(s.mx ? new DOMMatrix(s.mx) : new DOMMatrix); return { ...s, mx: [m.a, m.b, m.c, m.d, m.e, m.f] }; }), W, H, 1.6), f = await crop(b, W, H); if (f) p.addImage({ data: f.url, x: f.x / 72, y: f.y / 72, w: f.w / 72, h: f.h / 72 }); hard = []; };
    for (const s of l) {
      if (s.soft || s.paper && s.k === 'rect' && !s.grad) continue;
      if (s.k === 'text' || s.emo) {
        if (done.has(s.blk)) continue; done.add(s.blk); await flush(); const mine = l.filter(t => t.blk === s.blk), a = mine.filter(t => t.k === 'text'), one = a[0] || s, tops = []; for (const t of a) if (!tops.some(v => Math.abs(v - t.top) < one.size * .5)) tops.push(t.top);
        const el = s.blk, left = Math.min(...mine.map(t => t.x)), right = Math.max(...mine.map(t => t.x + t.w)), top = Math.min(...mine.map(t => t.top ?? t.y)), low = Math.max(...mine.map(t => (t.top ?? t.y) + (t.tall ?? t.h))), many = tops.length > 1, runs = []; let last = null;
        for (const t of mine) { const nl = last && (t.top ?? t.y + t.h / 2) > (last.top ?? last.y) + one.size * .6, br = nl && last.node && t.node && last.node !== t.node && broken(last.node, t.node, el); if (br || nl && one.size >= 34) runs.at(-1).options.breakLine = true; const space = last && !br && !(nl && one.size >= 34) && (nl || t.x - (last.x + last.w) > one.size * .12) && !/\s$/.test(runs.at(-1).text) ? ' ' : '', size = +(t.size * z).toFixed(1);
          runs.push({ text: space + (t.emo || t.text), options: { fontFace: ds.OFFICE[t.font || t.face], fontSize: size, bold: !!t.b || /^(Anton|Jakarta|Grotesk)$/.test(t.font), italic: !!t.i, color: hex(t.fill), ...(t.op < .97 ? { transparency: Math.round(100 - t.op * 100) } : {}), ...(t.ls ? { charSpacing: +(t.ls * z).toFixed(1) } : {}), ...(/underline/.test(t.under) ? { underline: { style: 'sng' } } : {}), ...(t.href ? { hyperlink: { url: t.href } } : {}) } }); last = t; }
        const al = /center/.test(one.align) ? 'center' : /right|end/.test(one.align) ? 'right' : 'left', slack = many ? 4 : 0, step = many ? (Math.max(...tops) - Math.min(...tops)) / (tops.length - 1) : 0, turned = one.mx; let bx = left, by = top, rot = 0;
        if (turned) { const m = new DOMMatrix(turned), c = m.transformPoint({ x: (left + right) / 2, y: (top + low) / 2 }); rot = (Math.atan2(m.b, m.a) * 180 / Math.PI + 360) % 360; bx = c.x - (right - left) / 2; by = c.y - (low - top) / 2; }
        // Another font may be wider, so a line that must not break gets more room, on the side where it grows.
        const free = many && one.size < 34 ? 0 : turned ? 8 : Math.min((right - left) * .3 + 10, al === 'left' ? Math.max(10, W * g.k - right - 4) : 1e4), wide = al === 'center' ? [free / 2, free] : al === 'right' ? [free, free] : [turned ? free / 2 : 0, free];
        // Devices without the narrow fonts show a wide one, so those words must fit in that too.
        if (/^(Anton|Oswald)$/.test(one.font)) { const row = tops.map(v => a.filter(t => Math.abs(t.top - v) < one.size * .5).reduce((s, t) => s + ds.measure(t.text + ' ', t.size, 'Inter', true) + t.ls * t.text.length, 0)), fits = many && one.size < 34 ? 1 : Math.min(1, (right - left + wide[1]) * .97 / Math.max(...row, 1)); if (fits < 1) for (const r of runs) r.options.fontSize = +(r.options.fontSize * fits).toFixed(1); }
        p.addText(runs, { x: q(bx - slack / 2 - wide[0]), y: q(by), w: q(right - left + slack + wide[1]) + .02, h: q(low - top), margin: 0, align: al, valign: many ? 'top' : 'middle', wrap: true, fit: many && one.size < 34 ? 'shrink' : 'none', ...(step ? { lineSpacing: +(step * z).toFixed(1) } : {}), ...(rot ? { rotate: rot } : {}) }); continue;
      }
      if (s.k === 'chart' && !s.mx) { await flush(); putChart(p, s.c, { ...s.look, soft: s.look.soft }, { x: q(s.x), y: q(s.y), w: q(s.w), h: q(s.h) }, s.size * z); continue; }
      const plainBox = /^(rect|circle)$/.test(s.k) && !s.grad && !s.clip && !s.mx && !s.dash, fillOf = () => ({ fill: s.fill && s.fill !== 'none' ? { color: hex(s.fill), transparency: Math.round(100 - (s.op ?? 1) * 100) } : { type: 'none' }, line: s.stroke ? { color: hex(s.stroke), width: s.sw * z, transparency: Math.round(100 - (s.op ?? 1) * 100) } : { type: 'none' }, ...(s.shade ? { shadow: { type: 'outer', color: hex(s.shade.c), opacity: Math.min(1, s.shade.a), blur: Math.min(100, s.shade.bl * z), offset: Math.hypot(s.shade.dx, s.shade.dy) * z, angle: (Math.atan2(s.shade.dy, s.shade.dx) * 180 / Math.PI + 360) % 360 } } : {}) });
      if (plainBox) { await flush(); if (s.k === 'circle') p.addShape('ellipse', { x: q(s.x - s.r), y: q(s.y - s.r), w: q(2 * s.r), h: q(2 * s.r), ...fillOf() }); else p.addShape(s.r ? 'roundRect' : 'rect', { x: q(s.x), y: q(s.y), w: q(s.w), h: Math.max(q(s.h), .006), ...(s.r ? { rectRadius: Math.min(q(s.r), q(Math.min(s.w, s.h)) / 2) } : {}), ...fillOf() }); }
      else if (s.k === 'image' && !s.clip && !s.mx && (s.op ?? 1) > .98) { await flush(); p.addImage({ data: s.url, x: q(s.x), y: q(s.y), w: q(s.w), h: q(s.h) }); }
      else if (s.k === 'chart') { const { move } = await import('./slides.js'); hard.push(...move(ds.chartShapes(s.c, s.look, s.w, s.h, s.size), s.x, s.y).map(t => ({ ...t, mx: s.mx }))); }
      else hard.push(s);
    }
    await flush(); if (g.notes) p.addNotes(g.notes);
  }
  return new Blob([await x.write({ outputType: 'blob' })], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}
// Whether a new line between two pieces of text is one that the design asked for.
const broken = (a, b, el) => { const r = el.ownerDocument.createRange(); try { r.setStartAfter(a); r.setEndBefore(b); return !!r.cloneContents().querySelector('br,div,p,li'); } catch { return false; } };
async function crop(blob, W, H) { // only the part that is not empty
  const i = await createImageBitmap(blob), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let a = c.width, b = c.height, r = -1, l = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { if (x < a) a = x; if (x > r) r = x; if (y < b) b = y; if (y > l) l = y; } if (r < 0) return null;
  const w = r - a + 1, h = l - b + 1, k = W / c.width, o = new OffscreenCanvas(w, h); o.getContext('2d').drawImage(i, -a, -b); return { url: await asUrl(await o.convertToBlob({ type: 'image/png' })), x: a * k, y: b * k, w: w * k, h: h * k };
}

// What the AI is told about the file that it designed.
export async function check(src, kind, opts) {
  const g = await build(src, kind, opts?.pic), all = g.reduce((a, p) => a + p.sheets, 0), name = kind === 'deck' ? 'slide' : 'page', out = [`It has ${all} ${name}${all === 1 ? '' : 's'}.`], small = g.flatMap((p, i) => p.k > 1.3 ? [i + 1] : []), bad = g.flatMap((p, i) => p.problems.map(t => `${name} ${i + 1}: ${t}`)).slice(0, 6);
  if (small.length) out.push(`Too much for its size, so everything was made smaller: slide ${small.join(', ')}.`); if (bad.length) out.push(`Words that overlap: ${bad.join('; ')}.`); if (small.length || bad.length) out.push('You can correct this once by calling make_file again with the complete design.'); return out.join(' ');
}

export const textOf = t => toMd(t, kindOf(t)).md;
/* ---- As plain Markdown: for Word, and to copy the text ---- */
export function toMd(src, kind = 'page') {
  const d = parse(src.replace(/<br\b/gi, ' <br').replace(/(<\/(?:b|strong|span)>)(?=[\p{L}\p{N}<])/giu, '$1 ')), css = [...d.querySelectorAll('style')].map(s => s.textContent).join('\n'); d.querySelectorAll('script,style,svg,title').forEach(e => e.remove()); const pages = pagesOf(d), out = [], inline = e => [...e.childNodes].map(c => c.nodeType === 3 ? c.data.replace(/\s+/g, ' ').replace(/([*_`|])/g, '\\$1') : c.nodeType !== 1 ? '' : c.tagName === 'BR' ? ' ' : /^(B|STRONG)$/.test(c.tagName) && say(c) ? `**${inline(c).trim()}**` : /^(I|EM)$/.test(c.tagName) && say(c) ? `*${inline(c).trim()}*` : c.tagName === 'A' && /^https?:/.test(c.getAttribute('href') || '') ? `[${inline(c).trim()}](${c.getAttribute('href')})` : inline(c)).join(''), one = e => inline(e).replace(/\s+/g, ' ').trim();
  const BLOCK = /^(DIV|P|UL|OL|LI|TABLE|H[1-6]|SECTION|ARTICLE|HEADER|FOOTER|MAIN|FIGURE|FIGCAPTION|BLOCKQUOTE|CHART|IMG|ASIDE|NAV|DL|DT|DD|PRE|HR)$/;
  pages.forEach((p, i) => {
    const l = []; let head = false; const walk = e => { for (const c of [...e.childNodes]) {
      if (c.nodeType === 3) { const t = c.data.replace(/\s+/g, ' ').trim(); if (t) l.push(t); continue; } if (c.nodeType !== 1) continue; const t = c.tagName;
      if (/^H[1-6]$/.test(t)) { const s = one(c).replace(/(^|[^\\])\*+/g, '$1'); if (s) { const k = kind === 'deck' ? (head ? 3 : i ? 2 : 1) : Math.max(+t[1], i && !head && t === 'H1' ? 2 : 1); head = true; l.push('#'.repeat(k) + ' ' + s); } }
      else if (/^(UL|OL)$/.test(t)) { const s = [...c.children].map((x, j) => `${t === 'OL' ? j + 1 + '.' : '-'} ${one(x)}`).filter(x => /\S\s+\S/.test(x)).join('\n'); if (s) l.push(s); }
      else if (t === 'TABLE') { const r = [...c.rows].map(x => '| ' + [...x.cells].map(y => one(y) || ' ').join(' | ') + ' |'); if (r.length) l.push([r[0], '|' + '---|'.repeat(c.rows[0].cells.length), ...r.slice(1)].join('\n')); }
      else if (t === 'CHART') l.push('```chart ' + (c.getAttribute('type') || 'bar') + '\n' + values(c).split('\n').map(x => x.trim()).filter(Boolean).join('\n') + '\n```');
      else if (t === 'IMG') { const m = (c.getAttribute('src') || '').match(/^picture\d+/i); if (m) l.push(`![${c.alt || ''}](${m[0]})`); } else if (t === 'BLOCKQUOTE') l.push('> ' + one(c));
      else if (t === 'ASIDE' && /notes|speaker/.test(c.className + c.outerHTML.slice(0, 60))) l.push('Notes: ' + say(c)); else if ([...c.children].some(x => BLOCK.test(x.tagName) || x.querySelector('div,p,h1,h2,h3,ul,ol,table'))) walk(c); else { const s = one(c); if (s && !/^(\W*|\d{1,3}( ?\/ ?\d{1,3})?)$/.test(s)) l.push(s); }
    } }; walk(p); const at = l.findIndex(x => /^#{1,2} /.test(x)); if (kind === 'deck' && at > 0) l.unshift(...l.splice(at, 1)); if (l.length) out.push(l.join('\n\n'));
  });
  return { md: out.join(kind === 'deck' ? '\n\n---\n\n' : '\n\n'), css };
}
// The colours and fonts of a design, for its Word version.
export function lookFrom(src) {
  const { css } = toMd(src), all = [...(css + src).matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map(m => m[1].length === 3 ? '#' + [...m[1]].map(c => c + c).join('') : m[0]).map(c => c.toLowerCase()), count = {}; for (const c of all) count[c] = (count[c] || 0) + 1;
  const ch = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v); }, l = Object.keys(count).sort((a, b) => count[b] - count[a]), vivid = l.filter(c => ch(c) > 70), fit = vivid.filter(c => ds.contrast(c, '#ffffff') > 3), dark = l.find(c => ds.contrast(c, '#ffffff') > 9 && ch(c) > 8) || l.find(c => ds.contrast(c, '#ffffff') > 9) || '#16181d';
  const fam = r => (css.match(r) || [])[1], body = fontOf(fam(/(?:body|html|section|\.text|\.slide|\.body)[^{}]*\{[^}]*font-family:\s*([^;}]+)/i) || 'Inter'), head = fontOf(fam(/h[12][^{}]*\{[^}]*font-family:\s*([^;}]+)/i) || body), accent = fit[0] || dark;
  return { head, body, office: [ds.OFFICE[head], ds.OFFICE[body]], ink: ds.mix(dark, '#101014', .75), dark, series: [accent, ...vivid.filter(c => c !== accent), '#0e9f9a', '#e0862b', '#c2408f'].slice(0, 4) };
}
