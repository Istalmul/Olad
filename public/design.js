// The looks of documents and presentations, and what both are made of: colours, fonts, number cards, charts and covers.
// The AI (or a file made straight from the chat) gives Markdown. read() turns it into blocks, and docs.js and slides.js
// lay them out. So a file looks designed with any model, and its look can be changed later without the model.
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

// series: the chart colours in their order, checked for colour-blind readers.
export const LOOKS = {
  modern: { name: 'Modern', about: 'indigo and clean, for most things', head: 'Jakarta', body: 'Inter', office: ['Calibri', 'Calibri'], ink: '#111633', dark: '#111a4a', series: ['#3b54e6', '#0e9f9a', '#e0862b', '#c2408f'], art: 'tiles' },
  executive: { name: 'Executive', about: 'navy and gold with a serif, for business, finance and law', head: 'SerifDisplay', body: 'Inter', office: ['Georgia', 'Calibri'], ink: '#142033', dark: '#0f2342', series: ['#1f5fa8', '#b8862b', '#0f9471', '#a03fb5'], art: 'rings', glow: '#d9b15f' },
  editorial: { name: 'Editorial', about: 'a magazine in white and wine red, for stories, essays and culture', head: 'SerifDisplay', body: 'Serif', office: ['Georgia', 'Georgia'], ink: '#1d1a1b', dark: '#5e1526', series: ['#a8324a', '#008c9a', '#c98a1b', '#5b5fc7'], art: 'type', light: true },
  fresh: { name: 'Fresh', about: 'green and friendly, for health, food, farming, nature and schools', head: 'Jakarta', body: 'Inter', office: ['Calibri', 'Calibri'], ink: '#12291f', dark: '#0c3f2b', series: ['#1b8a5a', '#d9932b', '#3c6fd1', '#b4487f'], art: 'hills' },
  bold: { name: 'Bold', about: 'large and loud in orange and black, for pitches, events and youth', head: 'Grotesk', body: 'Inter', office: ['Arial', 'Arial'], ink: '#141210', dark: '#e8471c', series: ['#e8471c', '#2b5bd7', '#0f9d7a', '#a03fb5'], art: 'bars' },
  sunset: { name: 'Sunset', about: 'plum and amber, for beauty, fashion, travel and celebrations', head: 'SerifDisplay', body: 'Inter', office: ['Georgia', 'Calibri'], ink: '#2a1230', dark: '#3d1040', series: ['#b83280', '#e08a1e', '#2c7fb8', '#5b9a3c'], art: 'sun' },
  plain: { name: 'Plain', about: 'black on white without decoration, for letters, contracts and forms', head: 'Inter', body: 'Inter', office: ['Calibri', 'Calibri'], ink: '#16181d', dark: '#23262e', series: ['#3458a4', '#c0782a', '#0f9471', '#a03fb5'], art: 'type', light: true, sober: true },
};
const FITS = [
  ['plain', /\b(dear (sir|madam|mr|mrs|ms|hiring)|yours (faithfully|sincerely)|affidavit|agreement between|terms and conditions|hereby|curriculum vitae|work experience|r[ée]sum[ée])\b/i],
  ['executive', /\b(invoice|quarterly|revenue|shareholders?|board of directors|investment|audit|balance sheet|company profile|business plan|proposal|legal|policy)\b/i],
  ['fresh', /\b(health|nutrition|recipe|farm(ing|ers?)?|agricultur\w+|climate|environment\w*|plants?|hospital|patients?|lesson|pupils?)\b/i],
  ['sunset', /\b(wedding|birthday|fashion|beauty|salon|perfume|makeup|travel|holiday|honeymoon)\b/i],
  ['bold', /\b(start-?up|festival|concert|music|football|sports?|gaming|hackathon|launch)\b/i],
  ['editorial', /\b(once upon a time|chapter (one|1)|poems?|novel|essay|short story|memoir|history of)\b/i],
];
// The look with this name or, without one, the one that fits the text.
export function lookOf(name, md = '', accent, seed) {
  if (name?.own) return finish({ key: 'own', ...LOOKS.modern, ...name.own });
  if (!Object.hasOwn(LOOKS, String(name).toLowerCase()) && seed) return invent(md, accent, seed);
  const key = Object.hasOwn(LOOKS, String(name).toLowerCase()) ? String(name).toLowerCase() : (FITS.find(([, r]) => r.test(md.slice(0, 3000))) || ['modern'])[0], l = { key, ...LOOKS[key] };
  if (/^#[0-9a-f]{6}$/i.test(accent || '')) { accent = strong(accent.toLowerCase(), '#ffffff', 3); l.series = [accent, ...l.series.filter(c => { const d = Math.abs(hue(c) - hue(accent)); return Math.min(d, 360 - d) > 35; })].slice(0, 4); l.dark = l.art === 'bars' ? accent : mix(accent, '#0a0a14', .62); l.glow &&= null; }
  return finish(l);
}
function finish(l) {
  // The thin lines of the display letters need size, so smaller headings use the plain serif.
  l.sub = l.head === 'SerifDisplay' ? 'Serif' : l.head; l.accent = l.series[0]; l.link = strong(l.accent); l.second = l.series[1]; l.tint = mix(l.accent, '#ffffff', .92); l.line = mix(l.ink, '#ffffff', .84); l.soft = strong(mix(l.ink, '#ffffff', .4));
  l.on = strong('#ffffff', l.dark, 4); l.onSoft = strong(mix(l.on, l.dark, .28), l.dark, 4.5); l.glow ||= mix(l.accent, '#ffffff', .35);
  return l;
}

// A look of its own for each file: the number makes the colours, the fonts and the art, and the text decides how serious they are.
const HUES = ['#3b54e6', '#1b8a5a', '#b83280', '#0f7f8c', '#c2410c', '#6d3fc0', '#a8324a', '#1f5fa8', '#8a6a12', '#0b7a75', '#d1366b', '#4d7c0f', '#9a4a1f', '#334e8c', '#7a2e8e', '#b45309'];
const PAIRS = [['Jakarta', 'Inter'], ['Playfair', 'Lora'], ['Montserrat', 'Montserrat'], ['Oswald', 'Inter'], ['SerifDisplay', 'Inter'], ['Grotesk', 'GroteskText'], ['Josefin', 'Nunito'], ['Lora', 'Inter'], ['Nunito', 'Nunito'], ['Cormorant', 'Lora'], ['Anton', 'Inter'], ['Playfair', 'JakartaText']];
const CALM = { plain: 1, executive: 1, editorial: 1 }, SERIOUS = [1, 2, 4, 7, 9, 11];
export function invent(md, accent, seed) {
  let q = seed >>> 0 || 1; const next = k => (q = (Math.imul(q, 1664525) + 1013904223) >>> 0, Math.floor(q / 2 ** 32 * k)), fit = FITS.find(([, r]) => r.test(md.slice(0, 3000)))?.[0], calm = CALM[fit];
  const [head, text] = PAIRS[calm ? SERIOUS[next(SERIOUS.length)] : next(PAIRS.length)], body = fontFor(text, md), c = /^#[0-9a-f]{6}$/i.test(accent || '') ? strong(accent.toLowerCase(), '#ffffff', 3) : HUES[next(HUES.length)], far = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return Math.min(d, 360 - d) > 40; };
  const start = next(4), rest = ['#0e9f9a', '#e0862b', '#c2408f', '#3c6fd1'], more = rest.map((_, i) => rest[(i + start) % 4]).filter(x => far(x, c)), arts = calm ? ['rings', 'type', 'frame', 'waves'] : ['tiles', 'rings', 'hills', 'bars', 'sun', 'waves', 'frame', 'dots'], a = fit === 'plain' ? 'type' : arts[next(arts.length)];
  return finish({ key: 'own', name: 'Own design', head, body, office: [OFFICE[head], OFFICE[body]], ink: mix(c, '#101014', .86), dark: a === 'bars' ? strong(c, '#ffffff', 4.6) : mix(c, '#0a0a14', .5 + next(4) * .08), series: [c, ...more].slice(0, 4), art: a, ...(a === 'type' ? { light: true } : {}), ...(fit === 'plain' ? { sober: true } : {}) });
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
  const vals = s => (/\|/.test(s) ? s.split('|') : /^[^,]*\d,\d{3}(,\d{3})*[^,]*$/.test(s) ? [s] : /,\s/.test(s) ? s.split(/,\s+/) : s.split(',')).map(x => x.trim()).filter(Boolean), data = [];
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
export function read(src, seed) {
  const { meta, md } = front(src), info = [];
  const text = md.replace(/^(\s*(?:```+|~~~+)[ \t]*)([\w-]+)[ \t]+([^\n`]+)$/gm, (_, a, l, x) => { info.push(x); return `${a}${l}~${info.length - 1}`; }).replace(/<!--(?!\s*page ?break)[^]*?-->/gi, '');
  const blocks = parse(text).map(b => { if (b.t === 'code') { const m = b.lang.match(/^(.*)~(\d+)$/); if (m) b = { ...b, lang: m[1], info: info[m[2]] }; } return special(b); });
  return { meta, blocks, look: lookOf(meta.look, md, meta.accent, seed) };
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
    const v = c.series[0].v, sum = v.reduce((a, b) => a + b, 0) || 1, r = Math.min((h - top) / 2 - 2, w * .24), cx = r + 4, cy = top + (h - top) / 2, ri = r * .62; let a = -Math.PI / 2;
    v.forEach((x, i) => { const d = x / sum * 2 * Math.PI, e = a + Math.min(d, 2 * Math.PI - .001), big = d > Math.PI ? 1 : 0, p = (q, k) => `${n(cx + Math.cos(q) * k)} ${n(cy + Math.sin(q) * k)}`; if (d > 0) out.push({ k: 'path', d: `M${p(a, r)}A${n(r)} ${n(r)} 0 ${big} 1 ${p(e, r)}L${p(e, ri)}A${n(ri)} ${n(ri)} 0 ${big} 0 ${p(a, ri)}Z`, fill: i < 4 ? color(i) : mix(look.ink, paper, i === 4 ? .5 : .7), stroke: paper, sw: 2 }); a += d; });
    const x = cx + r + size * 3, lh = Math.min(size * 2.5, (h - top) / v.length), y0 = cy - lh * v.length / 2, end = Math.min(w, x + size * 5 + Math.max(...c.labels.map(l => measure(l, size))) + Math.max(...v.map(q => measure(say(q, c.unit) + '  (00%)', size, font, true)))), max = end - x; v.forEach((q, i) => { const y = y0 + lh * (i + .5) + size * .36, val = say(q, c.unit) + (c.unit.trim() === '%' ? '' : `  (${Math.round(q / sum * 100)}%)`); out.push({ k: 'rect', x, y: y - size * .85, w: size, h: size, r: 2, fill: i < 4 ? color(i) : mix(look.ink, paper, i === 4 ? .5 : .7) }); const vw = measure(val, size, font, true); text(cut(c.labels[i], max - vw - size * 3), x + size * 1.6, y, { fill: look.ink }); text(val, end, y, { anchor: 'end', b: true, fill: look.ink }); });
    return out;
  }
  const wide = c.kind === 'bar' && (c.labels.length > 9 || Math.max(...c.labels.map(l => measure(l, size))) > (w - 40) / c.labels.length) && all.every(v => v >= 0);
  if (wide) { // long names: bars that lie down
    const lab = Math.min(w * .36, Math.max(...c.labels.map(l => measure(l, size))) + 10), max = Math.max(...all) || 1, room = Math.max(...all.map(v => measure(say(v, c.unit, true), size, font, true))) + 8, rh = (h - top) / c.labels.length, bh = Math.min(rh * .66 / c.series.length, 22);
    c.labels.forEach((l, i) => { const y = top + rh * i + (rh - bh * c.series.length) / 2; text(cut(l, lab - 8), 0, y + bh * c.series.length / 2 + size * .36, { fill: look.ink }); c.series.forEach((s, j) => { const bw = Math.max(1, (w - lab - room) * s.v[i] / max); out.push({ k: 'path', d: roundEnd(lab, y + bh * j, bw, bh - (many ? 1.5 : 0), 3), fill: color(j) }); text(say(s.v[i], c.unit, true), lab + bw + 6, y + bh * j + bh / 2 + size * .36, { b: true, fill: look.ink }); }); });
    return out;
  }
  const low = Math.min(0, ...all), near = c.kind === 'line' && Math.min(...all) > 0 && (Math.max(...all) - Math.min(...all)) < Math.min(...all) * .5, ticks = scale(Math.max(...all, near ? -Infinity : 0), near ? Math.min(...all) : low), t0 = ticks[0], t1 = ticks.at(-1);
  const labelled = c.kind === 'bar' && c.labels.length * c.series.length <= 12, left = labelled && low === 0 ? 0 : Math.max(...ticks.map(t => measure(say(t, c.unit, true), size))) + 8, bottom = h - size * 2, y = v => bottom - (v - t0) / (t1 - t0) * (bottom - top - size * 1.6), step = (w - left) / c.labels.length;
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

/* ---- Art for covers. Fills w by h; the same title gives the same picture. ---- */
export function art(look, w, h, seed = '') {
  let q = 7; for (const ch of seed) q = (q * 31 + ch.codePointAt(0)) >>> 0; const rnd = () => (q = (q * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const bg = look.light ? '#ffffff' : look.dark, out = [{ k: 'rect', x: 0, y: 0, w, h: h + 1, fill: bg }], tall = h > w, A = look.accent, B = look.second, L = look.glow;
  if (look.art === 'tiles') {
    const s = tall ? w / 6 : h / 5, cols = tall ? 6 : 3, rowsN = tall ? 5 : 5, x0 = tall ? 0 : w - s * cols, set = [A, mix(A, look.dark, .45), L, B, mix(A, look.dark, .7)]; let last;
    for (let r = 0; r < rowsN; r++) for (let c = 0; c < cols; c++) {
      if (rnd() < (tall ? r * .16 : (cols - 1 - c) * .22)) continue; let f; do f = set[Math.floor(rnd() * set.length)]; while (f === last); last = f; const x = x0 + c * s, y = r * s, k = Math.floor(rnd() * 5);
      if (k === 0) out.push({ k: 'rect', x, y, w: s, h: s, fill: f }); else if (k === 1) out.push({ k: 'circle', x: x + s / 2, y: y + s / 2, r: s / 2, fill: f });
      else { const [a, b, d] = [[x, y, 1], [x + s, y, 0], [x + s, y + s, 1], [x, y + s, 0]][k === 4 ? 0 : k - 1 + (rnd() > .5 ? 1 : 0)], sx = a === x ? 1 : -1, sy = b === y ? 1 : -1; out.push({ k: 'path', d: `M${n(a)} ${n(b)}H${n(a + s * sx)}A${n(s)} ${n(s)} 0 0 ${d} ${n(a)} ${n(b + s * sy)}Z`, fill: f }); }
    }
  } else if (look.art === 'rings') { const cx = tall ? w * .92 : w * .9, cy = tall ? h * .16 : h * .28, r0 = Math.min(w, h) * .1; for (let i = 0; i < 9; i++) out.push({ k: 'circle', x: cx, y: cy, r: r0 * (1 + i * .75), stroke: L, sw: i % 3 ? .7 : 1.6, op: +(1 - i * .09).toFixed(2) }); out.push({ k: 'circle', x: cx, y: cy, r: r0 * .55, fill: L }); }
  else if (look.art === 'hills') { const y = tall ? 0 : 0, W = tall ? w : w * .42, x = tall ? 0 : w - W, H = tall ? h * .46 : h; out.push({ k: 'rect', x, y, w: W, h: H, fill: mix(A, '#ffffff', .78) }, { k: 'circle', x: x + W * (.3 + rnd() * .4), y: y + H * .36, r: Math.min(W, H) * .17, fill: B });
    [[.52, mix(A, '#ffffff', .4)], [.66, A], [.82, mix(A, look.dark, .6)]].forEach(([t, f], i) => { const a = y + H * t, d = H * .09 * (i % 2 ? 1 : -1); out.push({ k: 'path', d: `M${n(x)} ${n(a)}C${n(x + W * .3)} ${n(a - d * 2)} ${n(x + W * .6)} ${n(a + d * 2)} ${n(x + W)} ${n(a - d)}V${n(y + H)}H${n(x)}Z`, fill: f }); }); }
  else if (look.art === 'bars') { const N = tall ? 9 : 8, W = tall ? w : w * .4, x = w - W, bw = W / N; for (let i = 0; i < N; i++) { const t = (tall ? h * .4 : h) * (.18 + .8 * Math.abs(Math.sin(i * .9 + rnd() * 1.2))); out.push({ k: 'rect', x: x + i * bw, y: 0, w: bw * .62, h: t, fill: i % 3 === 1 ? '#ffffff' : '#141210' }); } }
  else if (look.art === 'waves') { const y = tall ? 0 : 0, base = tall ? h * .44 : h, x0 = tall ? 0 : w * .56, W = w - x0; for (let i = 0; i < 6; i++) { const t = tall ? base * (.3 + i * .12) : h * (.12 + i * .15), d = (tall ? h : h * 1.4) * (.05 + rnd() * .05); out.push({ k: 'path', d: `M${n(x0)} ${n(t + d)}C${n(x0 + W * .25)} ${n(t - d)} ${n(x0 + W * .55)} ${n(t + d * 2)} ${n(w)} ${n(t - d)}`, stroke: [L, A, B][i % 3], sw: [14, 5, 9][i % 3], round: true }); } }
  else if (look.art === 'frame') { const g = Math.min(w, h) * .045; out.push({ k: 'rect', x: g, y: g, w: w - 2 * g, h: h - 2 * g, stroke: L, sw: 1.2 }); const s = Math.min(w, h) * .16, cx = tall ? w / 2 : w * .8, cy = tall ? h * .27 : h / 2; for (let i = 0; i < 4; i++) out.push({ k: 'path', d: `M${n(cx)} ${n(cy - s * (1.3 - i * .3))}L${n(cx + s * (1.3 - i * .3))} ${n(cy)}L${n(cx)} ${n(cy + s * (1.3 - i * .3))}L${n(cx - s * (1.3 - i * .3))} ${n(cy)}Z`, ...(i === 3 ? { fill: B } : { stroke: L, sw: i ? .8 : 1.6 }) }); }
  else if (look.art === 'dots') { const cols = tall ? 11 : 9, s = tall ? w / 11 : h / 11, x0 = tall ? 0 : w - s * cols; for (let r = 0; r < (tall ? 10 : 11); r++) for (let c = 0; c < cols; c++) { const k = tall ? 1 - r / 11 : (c + 1) / cols; out.push({ k: 'circle', x: x0 + s * (c + .5), y: s * (r + .5), r: s * .44 * k * (.35 + rnd() * .65), fill: rnd() > .8 ? B : rnd() > .5 ? A : L }); } }
  else if (look.art === 'sun') { const R = tall ? w * .36 : h * .36, cx = tall ? w * .56 : w * .78, cy = tall ? h * .3 : h * .56; out.push({ k: 'circle', x: cx, y: cy, r: R, fill: B }); for (let i = 0; i < 6; i++) { const y = cy + R * (.05 + i * .17); out.push({ k: 'rect', x: cx - R - 2, y, w: R * 2 + 4, h: R * (.03 + i * .018), fill: look.dark }); } out.push({ k: 'circle', x: cx - R * .72, y: cy - R * .78, r: R * .2, fill: A }); }
  return out;
}
