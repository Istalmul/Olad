// What documents and presentations are made of: fonts, colours, blocks of a text, charts and drawing. It holds no ready
// designs: those come from the AI, either as a whole file in HTML (free.js) or as a design for a text (dress.js).
import { parse, plain, esc } from './md.js';

/* ---- Fonts. The files are in /fonts/doc. "office" is the font that Word and PowerPoint use, because everybody has it. ---- */
const FILES = {
  Inter: ['Inter', 'Inter-Bold', 'Inter-Italic', 'Inter-BoldItalic'], Serif: ['Serif', 'Serif-Bold', 'Serif-Italic', 'Serif-BoldItalic'],
  SerifDisplay: ['SerifDisplay'], Jakarta: ['Jakarta'], Grotesk: ['Grotesk'], Mono: ['../DejaVuSansMono'],
  JakartaText: ['Jakarta-Regular', 'Jakarta'], GroteskText: ['Grotesk-Regular', 'Grotesk'], Playfair: ['Playfair', 'Playfair-Bold', 'Playfair-Italic'], Montserrat: ['Montserrat', 'Montserrat-Bold'], Oswald: ['Oswald', 'Oswald-Bold'],
  Lora: ['Lora', 'Lora-Bold', 'Lora-Italic'], Anton: ['Anton'], Dancing: ['Dancing'], Nunito: ['Nunito', 'Nunito-Bold'], Josefin: ['Josefin', 'Josefin-Bold'], Cormorant: ['Cormorant', 'Cormorant-Bold', 'Cormorant-Italic'],
};
export const fileOf = (font, b, i) => { const l = FILES[font], n = (b ? 1 : 0) + (i ? 2 : 0); return new URL('/fonts/doc/' + (l[n] || i && l[2] || b && l[1] || l[0]) + '.ttf', location).href; };
export const FONTS = Object.keys(FILES);
export const OFFICE = { Inter: 'Calibri', Serif: 'Georgia', SerifDisplay: 'Georgia', Jakarta: 'Calibri', Grotesk: 'Arial', JakartaText: 'Calibri', GroteskText: 'Arial', Mono: 'Consolas', Playfair: 'Georgia', Montserrat: 'Trebuchet MS', Oswald: 'Arial Narrow', Lora: 'Cambria', Anton: 'Impact', Dancing: 'Segoe Script', Nunito: 'Calibri', Josefin: 'Century Gothic', Cormorant: 'Garamond' };
// Some fonts lack letters of Hausa, Yoruba or Igbo, or the naira sign. A text with one of them is set in a similar font as a whole.
const HAUSA = 'ƁɓƊɗƘƙƳƴƐɛƆɔǸǹ', MARKS = '\\u0300-\\u036f', OTHER = '\\u0370-\\u052f', ARROW = '\\u2190-\\u2195', LACKS = Object.fromEntries([['Jakarta|JakartaText|Cormorant|Anton', HAUSA + OTHER], ['Grotesk|GroteskText', HAUSA + MARKS + OTHER], ['Nunito', HAUSA + OTHER + ARROW], ['Playfair', HAUSA + 'ṣṢṅṄ₦' + OTHER], ['Lora', HAUSA + 'ṣṢṅṄ₦' + OTHER + ARROW], ['Oswald|Dancing|Josefin', HAUSA + 'ṣṢṅṄ' + MARKS + OTHER + ARROW]].flatMap(([f, l]) => f.split('|').map(k => [k, new RegExp(`[${l}]`)])));
const LIKE = { Playfair: 'SerifDisplay', Lora: 'Serif', Cormorant: 'SerifDisplay', Dancing: 'SerifDisplay' };
export const fontFor = (font, text) => LACKS[font]?.test(String(text).normalize('NFC')) ? LIKE[font] || 'Inter' : font;
const mine = {};
// Loads the fonts of a look for measuring text.
export const loadFonts = look => { const l = [look.head, look.sub, look.body]; return loadFaces([...l, ...l.map(f => LIKE[f]).filter(Boolean), 'Inter', 'Mono']); };
export async function loadFaces(need, doc = document) {
  const FontFace = doc.defaultView.FontFace, ready = doc === document ? mine : {};
  await Promise.all([...new Set(need)].flatMap(f => FILES[f].map((_, n) => { const b = n % 2 === 1, i = n > 1, url = fileOf(f, b, i); return ready[url] ??= new FontFace('Olad' + f, `url(${url})`, { weight: b ? '700' : '400', style: i ? 'italic' : 'normal' }).load().then(x => { doc.fonts.add(x); }).catch(e => { delete ready[url]; throw e; }); })));
}

/* ---- Colours ---- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = a => '#' + a.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
const lum = h => { const [r, g, b] = rgb(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const strong = (c, on = '#ffffff', need = 4.6) => { const to = lum(on) > .4 ? '#000000' : '#ffffff'; for (let k = 0; k < 1; k += .06) { const x = mix(c, to, k); if (contrast(x, on) >= need) return x; } return to; };
const hue = h => { const [r, g, b] = rgb(h), m = Math.max(r, g, b), d = m - Math.min(r, g, b); return !d ? 0 : 60 * (m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4); };

// The colours and fonts for a Word file and a chart. Without a design from the AI: black on white.
const NONE = { head: 'Inter', body: 'Inter', office: ['Calibri', 'Calibri'], ink: '#16181d', dark: '#23262e', series: ['#3458a4', '#c0782a', '#0f9471', '#a03fb5'], light: true, sober: true };
export function lookOf(own, accent) {
  const l = { ...(own || NONE) }, a = /^#[0-9a-f]{6}$/i.test(accent || '') && !own && strong(accent.toLowerCase(), '#ffffff', 3); if (a) l.series = [a, ...l.series.slice(1)];

  // The thin lines of the display letters need size, so smaller headings use the plain serif.
  l.sub = l.head === 'SerifDisplay' ? 'Serif' : l.head; l.accent = l.series[0]; l.link = strong(l.accent); l.second = l.series[1]; l.tint = mix(l.accent, '#ffffff', .92); l.line = mix(l.ink, '#ffffff', .84); l.soft = strong(mix(l.ink, '#ffffff', .4));
  l.on = strong('#ffffff', l.dark, 4); l.onSoft = strong(mix(l.on, l.dark, .28), l.dark, 4.5);
  return l;
}

/* ---- Reading ---- */
const KEYS = 'look|design|theme|style|accent|colou?r|cover|subtitle|author|by|date|contents|toc|kind|type|footer|title';
// Splits off the settings that may stand on top between two lines of ---, and opens a text that is wrapped in one big code block.
export function front(md) {
  md = String(md).replace(/\r/g, '').trim();
  const w = md.match(/^(```+|~~~+)(?:markdown|md)?[ \t]*\n([^]*)\n\1$/); if (w && !(w[1] === '```' && /^```\s*$/m.test(w[2]) && (w[2].match(/^```/gm).length % 2))) md = w[2].trim();
  const meta = {}, m = md.match(/^---[ \t]*\n([^]*?)\n---[ \t]*(?:\n|$)/), lines = m ? m[1].split('\n').filter(l => l.trim()) : [];
  if (!lines.length || !lines.every(l => new RegExp(`^\\s*(${KEYS})\\s*:`, 'i').test(l))) return { meta, md };
  for (const l of lines) { const i = l.indexOf(':'), v = l.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, '$2'); let k = l.slice(0, i).trim().toLowerCase(); k = { design: 'look', theme: 'look', style: 'look', color: 'accent', colour: 'accent', by: 'author', toc: 'contents', type: 'kind' }[k] || k; if (v) meta[k] = v; }
  return { meta, md: md.slice(m[0].length).trim() };
}
const yes = v => /^(yes|true|on|1)$/i.test(v || ''), no = v => /^(no|false|off|none|0)$/i.test(v || '');
export const is = { yes, no };
const NOTE = { note: 'Note', info: 'Note', tip: 'Tip', success: 'Tip', important: 'Important', warning: 'Warning', caution: 'Warning', danger: 'Warning', callout: '', highlight: '' };
const rows = t => t.split('\n').map(l => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean), parts = l => l.split(/\s*\|\s*/).map(x => x.trim());
const textRuns = s => parse(s)[0]?.runs || [{ text: s }];
export const number = s => { const m = String(s).replace(/(\d),(?=\d{3}\b)/g, '$1').match(/[-−]?\d*\.?\d+/); return m ? +m[0].replace('−', '-') : NaN; };
export function chart(t, kind) {
  const c = { t: 'chart', kind: /pie|do(ugh)?nut/i.test(kind) ? 'donut' : /line|area/i.test(kind) ? 'line' : 'bar', labels: [], series: [], title: '', unit: '' };
  const vals = s => (/\|/.test(s) ? s.split('|') : c.labels.length > 1 && s.split(',').length === c.labels.length ? s.split(',') : /^[^,]*\d,\d{3}(,\d{3})*[^,]*$/.test(s) ? [s] : /,\s/.test(s) ? s.split(/,\s+/) : s.split(',')).map(x => x.trim()).filter(Boolean), data = [];
  for (const l of rows(t)) {
    if (/^\|?[\s:|-]+\|?$/.test(l)) continue;
    const i = l.search(/[:|]/), k = (i < 0 ? l.split(',')[0] : l.slice(0, i)).trim().replace(/^["']|["']$/g, ''), v = (i < 0 ? l.split(',').slice(1).join(',') : l.slice(i + 1)).trim().replace(/^["'[]|["'\]]$/g, '');
    if (/^title$/i.test(k)) c.title = v; else if (/^(unit|units)$/i.test(k)) c.unit = v; else if (/^type$/i.test(k)) c.kind = chart('', v).kind; else if (/^(source)$/i.test(k)) c.source = v;
    else if (/^(labels|categories|x)$/i.test(k)) c.labels = vals(v).map(x => x.replace(/^["']|["']$/g, '')); else if (/^(series|legend|names)$/i.test(k)) c.names = vals(v); else if (k) data.push([k, vals(v).map(number)]);
  }
  const good = data.filter(d => d[1].length && d[1].every(Number.isFinite));
  if (c.labels.length) c.series = good.map(([name, v]) => ({ name, v: c.labels.map((_, i) => v[i] ?? 0) }));
  else { c.labels = good.map(d => d[0]); const n = Math.max(0, ...good.map(d => d[1].length)); c.series = Array.from({ length: n }, (_, i) => ({ name: c.names?.[i] || '', v: good.map(d => d[1][i] ?? 0) })); }
  c.series = c.series.slice(0, 4); if (c.kind === 'donut' && (c.labels.length > 6 || c.series.length > 1 || c.series[0]?.v.some(v => v < 0))) c.kind = 'bar';
  return c.series.length && c.labels.length ? c : null;
}
function special(b) {
  if (b.t === 'code') {
    const l = b.lang.replace(/[^a-z]/g, ''), more = b.info || '';
    if (/^(chart|bar|barchart|line|linechart|pie|donut|doughnut)$/.test(l)) return chart(b.text, l === 'chart' ? more : l) || b;
    if (/^(stats?|numbers|metrics|kpis?)$/.test(l)) { const items = rows(b.text).map(parts).filter(p => p[0]).slice(0, 8).map(([value, label = '', change = '']) => ({ value, label, change })); return items.length ? { t: 'stats', items } : b; }
    if (/^(timeline|steps|process|roadmap)$/.test(l)) { const items = rows(b.text).map(parts).map(([when, what = '', ...rest]) => ({ when: when.replace(/^\d+[.)]\s+/, ''), what, text: rest.join(' ') })); return items.length ? { t: 'timeline', items, steps: /steps|process/.test(l) } : b; }
    if (Object.hasOwn(NOTE, l)) return { t: 'note', kind: l, label: NOTE[l], blocks: parse(b.text) };
    if (/^(pagebreak|newpage)$/.test(l)) return { t: 'break' };
  }
  if (b.t === 'quote' && b.blocks[0]?.t === 'p') {
    const f = b.blocks[0].runs[0], m = f?.text.match(/^\[!(\w+)\][ \t]*\n?/), k = m?.[1].toLowerCase();
    if (m && Object.hasOwn(NOTE, k)) return { t: 'note', kind: k, label: NOTE[k], blocks: [{ t: 'p', runs: [{ ...f, text: f.text.slice(m[0].length) }, ...b.blocks[0].runs.slice(1)] }, ...b.blocks.slice(1)] };
  }
  if (b.t === 'p') {
    const t = plain(b.runs).trim(), pic = t.match(/^!\[([^\]]*)\]\(\s*<?((?:picture[ _-]?\d+)[^)>\s]*)>?[^)]*\)$/i);
    if (pic) return { t: 'pic', src: pic[2].toLowerCase().match(/\d+/)[0], alt: pic[1] };
    if (/^(<!--\s*page ?break\s*-->|\\(pagebreak|newpage)|\[pagebreak\])$/i.test(t)) return { t: 'break' };
  }
  return b;
}
// "```chart bar": the words after the first one are kept, because md.js drops them. HTML comments other than page breaks go.
export function read(src) {
  const { meta, md } = front(src), info = [];
  const text = md.replace(/^(\s*(?:```+|~~~+)[ \t]*)([\w-]+)[ \t]+([^\n`]+)$/gm, (_, a, l, x) => { info.push(x); return `${a}${l}~${info.length - 1}`; }).replace(/<!--(?!\s*page ?break)[^]*?-->/gi, '');
  const blocks = parse(text).map(b => { if (b.t === 'code') { const m = b.lang.match(/^(.*)~(\d+)$/); if (m) b = { ...b, lang: m[1], info: info[m[2]] }; } return special(b); });
  return { meta, blocks };
}
export const wordsOf = blocks => blocks.map(b => b.runs ? plain(b.runs) : b.blocks ? wordsOf(b.blocks) : b.items ? b.items.map(i => i.blocks ? wordsOf(i.blocks) : Object.values(i).join(' ')).join(' ') : b.rows ? [b.head, ...b.rows].flat().map(plain).join(' ') : b.text || '').join(' ');
export { textRuns };

/* ---- Drawing. A drawing is a list of shapes, which svg() writes down: for the PDF as it is, for Word as a picture. ---- */
const pen = typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(8, 8).getContext('2d');
export const measure = (text, size, font = 'Inter', b, i) => { pen.font = `${i ? 'italic ' : ''}${b ? 700 : 400} 100px Olad${font}`; return pen.measureText(text).width * size / 100; };
const n = x => +x.toFixed(2);
// Besides that, a shape can have mx (a matrix), clip (a box with round corners) and grad (a gradient as its fill).
export const roundBox = (x, y, w, h, r) => { const [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r, k = (p, q) => `A${n(p)} ${n(p)} 0 0 1 ${q}`; return `M${n(x + a)} ${n(y)}H${n(x + w - b)}${b ? k(b, `${n(x + w)} ${n(y + b)}`) : ''}V${n(y + h - c)}${c ? k(c, `${n(x + w - c)} ${n(y + h)}`) : ''}H${n(x + d)}${d ? k(d, `${n(x)} ${n(y + h - d)}`) : ''}V${n(y + a)}${a ? k(a, `${n(x + a)} ${n(y)}`) : ''}Z`; };
export function svg(shapes, w, h, { faces = '' } = {}) {
  let defs = '', id = 0;
  const one = s => {
    let fill = s.fill || 'none'; if (s.grad) { const g = s.grad; defs += `<linearGradient id="g${++id}" gradientUnits="userSpaceOnUse" x1="${n(g.x1)}" y1="${n(g.y1)}" x2="${n(g.x2)}" y2="${n(g.y2)}">${g.stops.map(([at, c, o]) => `<stop offset="${+at.toFixed(4)}" stop-color="${c}" stop-opacity="${+o.toFixed(3)}"/>`).join('')}</linearGradient>`; fill = `url(#g${id})`; }
    const op = s.op !== undefined ? ` opacity="${s.op}"` : '', paint = `fill="${fill}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.sw || 1}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}` : ''}${op}`;
    if (s.k === 'raw') return s.make(faces ? 'Olad' : '');
    if (s.k === 'rect') return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(Math.max(0, s.w))}" height="${n(Math.max(0, s.h))}"${s.r ? ` rx="${s.r}"` : ''} ${paint}/>`;
    if (s.k === 'circle') return `<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r)}" ${paint}/>`;
    if (s.k === 'path') return `<path d="${s.d}" ${paint}${s.round ? ' stroke-linejoin="round" stroke-linecap="round"' : ''}/>`;
    if (s.k === 'image') return `<image x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" preserveAspectRatio="none" href="${s.url}"/>`;
    if (s.k === 'text') { const t = `<text x="${n(s.x)}" y="${n(s.y)}" font-family="${faces ? 'Olad' + s.font : s.font}" font-size="${n(s.size)}"${s.b ? ' font-weight="bold"' : ''}${s.i ? ' font-style="italic"' : ''}${s.anchor ? ` text-anchor="${s.anchor}"` : ''}${s.ls ? ` letter-spacing="${n(s.ls)}"` : ''} fill="${s.fill}"${op} xml:space="preserve">${esc(s.text)}</text>`; return s.href ? `<a href="${esc(s.href)}">${t}</a>` : t; }
    return '';
  };
  const out = shapes.map(s => { let t = one(s); if (s.clip) { defs += `<clipPath id="c${++id}"><path d="${roundBox(s.clip.x, s.clip.y, s.clip.w, s.clip.h, s.clip.r || 0)}"/></clipPath>`; t = `<g clip-path="url(#c${id})">${t}</g>`; } return s.mx ? `<g transform="matrix(${s.mx.map(v => +v.toFixed(5)).join(' ')})">${t}</g>` : t; });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">${faces || defs ? `<defs>${faces ? `<style>${faces}</style>` : ''}${defs}</defs>` : ''}${out.join('')}</svg>`;
}
const b64 = async url => { const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
// The same as a PNG, for places that take no SVG.
export async function png(shapes, w, h, scale = 2) {
  const used = [...new Set(shapes.flatMap(s => s.k === 'text' ? [`${s.font}|${s.b ? 1 : ''}|${s.i ? 1 : ''}`] : s.fonts || []))];
  const faces = (await Promise.all(used.map(async u => { const [f, b, i] = u.split('|'); return `@font-face{font-family:Olad${f};font-weight:${b ? 700 : 400};font-style:${i ? 'italic' : 'normal'};src:url(data:font/ttf;base64,${await b64(fileOf(f, b, i))})}`; }))).join('');
  const img = new Image(w * scale, h * scale); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(shapes, w, h, { faces: faces || ' ' })); await img.decode();
  const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}
// Cuts text into lines that fit. "runs" keep their bold and italic. Gives [{ w, runs: [{ text, w, b, i, ... }] }].
export function wrap(runs, width, size, font, bold) {
  const lines = [{ w: 0, runs: [] }];
  const f = fontFor(font, plain(runs)), add = (r, text) => {
    const b = r.b || bold, face = r.code || SYMBOL.test(text) ? 'Mono' : f, w = measure(text, size, face, b, r.i); let l = lines.at(-1);
    if (l.w + measure(text.trimEnd(), size, face, b, r.i) > width + .5 && l.runs.length) { const last = l.runs.at(-1); if (last) { const t = last.text.trimEnd(); l.w -= last.w; last.w = measure(t, size, last.font, last.b, last.i); last.text = t; l.w += last.w; } lines.push(l = { w: 0, runs: [] }); if (!text.trim()) return; }
    const p = l.runs.at(-1); if (p && p.src === r && p.font === face) { p.text += text; const nw = measure(p.text, size, face, b, r.i); l.w += nw - p.w; p.w = nw; } else { l.runs.push({ ...r, b, src: r, text, w, font: face }); l.w += w; }
  };
  for (const r of runs) r.text.normalize('NFC').replace(EMOJI, '').split('\n').forEach((part, i) => {
    if (i) lines.push({ w: 0, runs: [] });
    for (let word of part.match(/\S+\s*|\s+/g) || []) {
      const p = lines.at(-1).runs.at(-1); if (!word.trim() && p) { p.text += word; const w = measure(p.text, size, p.font, p.b, p.i); lines.at(-1).w += w - p.w; p.w = w; p.src = null; continue; } // SVG drops a space at the start
      while (measure(word, size, f, r.b || bold, r.i) > width && word.length > 4) { let k = word.length - 1; while (k > 1 && measure(word.slice(0, k), size, f, r.b || bold, r.i) > width) k--; add(r, word.slice(0, k)); word = word.slice(k); }
      add(r, word);
    }
  });
  return lines;
}
export const EMOJI = /[\u{1F000}-\u{1FAFF}\u{FE0F}\u{200D}\u{20E3}]/gu, SYMBOL = /[\u2196-\u2211\u2213-\u2247\u2249-\u225f\u2261-\u2263\u2266-\u22ff\u2300-\u25ce\u25d0-\u2712\u2714-\u27bf]/;

/* ---- Charts ---- */
const LOCALE = 'en';
export const say = (v, unit = '', short) => { const a = Math.abs(v), t = short && a >= 1e4 ? new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(v) : new Intl.NumberFormat(LOCALE, { maximumFractionDigits: a < 10 ? 2 : 1 }).format(v), u = unit.trim(); return !u ? t : /^[₦$€£₵¥₹]$|^(NGN|USD|GHS|KES|ZAR|EUR|GBP|R|KSh)$/i.test(u) ? (v < 0 ? '−' : '') + u + (u.length > 1 ? ' ' : '') + t.replace(/^-/, '') : /^[₦$€£₵¥₹]\s*\w+$/.test(u) ? u[0] + t + u.slice(1) : /^(%|°|k|m|bn)/i.test(u) ? t + u : t + ' ' + u; };
export function scale(max, min = 0) { const span = max - min || 1, raw = span / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw * .999), out = []; for (let v = Math.floor(min / step) * step; ; v += step) { out.push(+v.toPrecision(12)); if (v >= max - step * .001) break; } return out; }
const roundTop = (x, y, w, h, r) => { r = Math.min(r, w / 2, h); return `M${n(x)} ${n(y + h)}V${n(y + r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}H${n(x + w - r)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + r)}V${n(y + h)}Z`; };
const roundEnd = (x, y, w, h, r) => { r = Math.min(r, h / 2, w); return `M${n(x)} ${n(y)}H${n(x + w - r)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + r)}V${n(y + h - r)}Q${n(x + w)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)}H${n(x)}Z`; };
export function chartShapes(c, look, w, h, size = 9.5) {
  const out = [], paper = look.paper || '#ffffff', font = 'Inter', text = (t, x, y, o = {}) => out.push({ k: 'text', text: t, x, y, size, font, fill: look.soft, ...o }), cut = (t, max, s = size) => { if (measure(t, s) <= max) return t; while (t.length > 1 && measure(t + '…', s) > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  const color = i => look.series[i % look.series.length], all = c.series.flatMap(s => s.v), many = c.series.length > 1; let top = 2;
  if (many) { let x = 0; c.series.forEach((s, i) => { out.push({ k: 'rect', x, y: top + size * .1, w: size, h: size, r: 2, fill: color(i) }); text(s.name || 'Series ' + (i + 1), x + size * 1.5, top + size, { fill: look.ink }); x += size * 3.2 + measure(s.name || 'Series 1', size); }); top += size * 2.4; }
  if (c.kind === 'donut') {
    const v = c.series[0].v, sum = v.reduce((a, b) => a + b, 0) || 1, tall = w < size * 26 && h - top > size * (v.length * 1.8 + 7), r = tall ? Math.min(w * .42, (h - top - size * (v.length * 1.8 + 1.5)) / 2) : Math.min((h - top) / 2 - 2, w * .24), cx = tall ? w / 2 : r + 4, cy = tall ? top + r : top + (h - top) / 2, ri = r * .62; let a = -Math.PI / 2;
    v.forEach((x, i) => { const d = x / sum * 2 * Math.PI, e = a + Math.min(d, 2 * Math.PI - .001), big = d > Math.PI ? 1 : 0, p = (q, k) => `${n(cx + Math.cos(q) * k)} ${n(cy + Math.sin(q) * k)}`; if (d > 0) out.push({ k: 'path', d: `M${p(a, r)}A${n(r)} ${n(r)} 0 ${big} 1 ${p(e, r)}L${p(e, ri)}A${n(ri)} ${n(ri)} 0 ${big} 0 ${p(a, ri)}Z`, fill: i < 4 ? color(i) : mix(look.ink, paper, i === 4 ? .5 : .7), stroke: paper, sw: 2 }); a += d; });
    const x = tall ? 0 : cx + r + size * 3, lh = tall ? size * 1.8 : Math.min(size * 2.5, (h - top) / v.length), y0 = tall ? cy + r + size * 1.2 : cy - lh * v.length / 2, end = Math.min(w, x + size * 5 + Math.max(...c.labels.map(l => measure(l, size))) + Math.max(...v.map(q => measure(say(q, c.unit) + '  (00%)', size, font, true)))), max = end - x; v.forEach((q, i) => { const y = y0 + lh * (i + .5) + size * .36, val = say(q, c.unit) + (c.unit.trim() === '%' ? '' : `  (${Math.round(q / sum * 100)}%)`); out.push({ k: 'rect', x, y: y - size * .85, w: size, h: size, r: 2, fill: i < 4 ? color(i) : mix(look.ink, paper, i === 4 ? .5 : .7) }); const vw = measure(val, size, font, true); text(cut(c.labels[i], max - vw - size * 3), x + size * 1.6, y, { fill: look.ink }); text(val, end, y, { anchor: 'end', b: true, fill: look.ink }); });
    return out;
  }
  const wide = c.kind === 'bar' && (c.labels.length > 9 || Math.max(...c.labels.map(l => measure(l, size))) > (w - 40) / c.labels.length) && all.every(v => v >= 0);
  if (wide) { // long names: bars that lie down
    const lab = Math.min(w * .36, Math.max(...c.labels.map(l => measure(l, size))) + 10), max = Math.max(...all) || 1, room = Math.max(...all.map(v => measure(say(v, c.unit, true), size, font, true))) + 8, rh = (h - top) / c.labels.length, bh = Math.min(rh * .66 / c.series.length, 22);
    c.labels.forEach((l, i) => { const y = top + rh * i + (rh - bh * c.series.length) / 2; text(cut(l, lab - 8), 0, y + bh * c.series.length / 2 + size * .36, { fill: look.ink }); c.series.forEach((s, j) => { const bw = Math.max(1, (w - lab - room) * s.v[i] / max); out.push({ k: 'path', d: roundEnd(lab, y + bh * j, bw, bh - (many ? 1.5 : 0), 3), fill: color(j) }); text(say(s.v[i], c.unit, true), lab + bw + 6, y + bh * j + bh / 2 + size * .36, { b: true, fill: look.ink }); }); });
    return out;
  }
  const low = Math.min(0, ...all), near = c.kind === 'line' && Math.min(...all) > 0 && (Math.max(...all) - Math.min(...all)) < Math.min(...all) * .5, ticks = scale(Math.max(...all, near ? -Infinity : 0), near ? Math.min(...all) : low), t0 = ticks[0], t1 = ticks.at(-1);
  const fits = Math.max(...all.map(v => measure(say(v, c.unit, true), size, font, true))) <= (many ? Math.min(w / c.labels.length * .7 / c.series.length, 54) + 3 : w / c.labels.length), labelled = c.kind === 'bar' && c.labels.length * c.series.length <= 12 && fits, left = labelled && low === 0 ? 0 : Math.max(...ticks.map(t => measure(say(t, c.unit, true), size))) + 8, bottom = h - size * 2, y = v => bottom - (v - t0) / (t1 - t0) * (bottom - top - size * 1.6), step = (w - left) / c.labels.length;
  if (left) for (const t of ticks) { out.push({ k: 'rect', x: left, y: y(t) - .3, w: w - left, h: .6, fill: look.line }); text(say(t, c.unit, true), left - 8, y(t) + size * .34, { anchor: 'end' }); }
  const skip = Math.ceil(Math.max(...c.labels.map(l => measure(l, size) + 8)) / step); c.labels.forEach((l, i) => { if (i % skip === 0) text(cut(l, step * skip - 4), left + step * (i + .5), h - size * .45, { anchor: 'middle', fill: look.ink }); });
  if (c.kind === 'bar') {
    const bw = Math.min(step * .7 / c.series.length, 54), z = y(Math.max(t0, 0));
    c.labels.forEach((_, i) => c.series.forEach((s, j) => { const x = left + step * (i + .5) + (j - c.series.length / 2) * bw, v = s.v[i], q = y(v), g = many ? 1.5 : 0; out.push(v >= 0 ? { k: 'path', d: roundTop(x, q, bw - g, Math.max(.8, z - q), 4), fill: color(j) } : { k: 'rect', x, y: z, w: bw - g, h: q - z, fill: color(j) }); if (labelled && measure(say(v, c.unit, true), size, font, true) < step / c.series.length) text(say(v, c.unit, true), x + (bw - g) / 2, v >= 0 ? q - size * .5 : q + size * 1.2, { anchor: 'middle', b: true, fill: look.ink }); }));
    out.push({ k: 'rect', x: left, y: z - .5, w: w - left, h: 1, fill: mix(look.ink, paper, .55) });
  } else c.series.forEach((s, j) => {
    const p = s.v.map((v, i) => [left + step * (i + .5), y(v)]), d = p.map(([a, b], i) => `${i ? 'L' : 'M'}${n(a)} ${n(b)}`).join('');
    if (!many && p.length > 1) out.push({ k: 'path', d: `${d}L${n(p.at(-1)[0])} ${n(bottom)}L${n(p[0][0])} ${n(bottom)}Z`, fill: look.tint });
    out.push({ k: 'path', d, stroke: color(j), sw: 2.2, round: true }); p.forEach(([a, b], i) => { if (p.length <= 12 || i === p.length - 1) out.push({ k: 'circle', x: a, y: b, r: 3.4, fill: color(j), stroke: paper, sw: 1.4 }); });
    const e = p.at(-1), first = p[0], under = many && s.v.at(-1) < c.series[1 - j]?.v.at(-1) && e[1] + size * 1.9 < bottom; if (many && c.series.length < 3) text(say(s.v.at(-1), c.unit, true), e[0], e[1] + (under ? size * 1.7 : -size * .9), { anchor: 'middle', b: true, fill: look.ink }); if (!many) { text(say(s.v.at(-1), c.unit, true), e[0], e[1] - size * .9, { anchor: 'middle', b: true, fill: look.ink }); if (p.length > 2) text(say(s.v[0], c.unit, true), first[0], first[1] - size * .9, { anchor: 'middle', b: true, fill: look.ink }); }
  });
  return out;
}

