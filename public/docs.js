// Makes and reads documents. The libraries in /vendor are big, so each is loaded only when it is first needed.
// The designs come from the AI: free.js reads its HTML, and dress.js puts a text into its design.
import { parse, plain } from './md.js';
import { toImage, dataUrl } from './files.js';
import * as ds from './design.js';
import * as free from './free.js';
import { wear } from './dress.js';

const loaded = {};
export const script = (src, name) => loaded[src] ??= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = src;
  s.onload = () => ok(window[name]); s.onerror = () => { delete loaded[src]; s.remove(); no(new Error('load')); };
  document.head.append(s);
});
export const titleOf = (md, or = 'Document') => { if (free.isFree(md)) return free.titleOf(md, or); const { meta, md: t } = ds.front(md), h = parse(t).find(b => b.t === 'h'); return (h ? plain(h.runs) : meta.title || or).replace(/\s+/g, ' ').trim().slice(0, 80) || 'Document'; };
// The PDF fonts cover Latin (with Yoruba, Hausa and Igbo letters), Greek and Cyrillic.
export const pdfCanWrite = md => !/[\u0590-\u10ff\u1100-\u11ff\u1200-\u137f\u1780-\u17ff\u2e80-\ud7ff\uf900-\ufaff]/.test(md);
const asPicture = async blob => { const p = await toImage(blob, blob.type === 'image/png' ? 'image/png' : 'image/jpeg'); return { url: await dataUrl(p), w: p.w, h: p.h, blob: p }; };
const fit = (p, w, h) => { const k = Math.min(1, w / p.w, h / p.h); return [p.w * k, p.h * k]; };
// Gets the pictures that a text names, such as ![The shop](picture2). pic(2) gives the file, or nothing.
export async function gather(blocks, pic) {
  const out = {};
  for (const b of blocks) if (b.t === 'pic' && !(b.src in out)) try { const f = await pic?.(+b.src); out[b.src] = f ? await asPicture(f) : null; } catch { out[b.src] = null; }
  return out;
}

/* ---- What PDF and Word share ---- */
const W = 595.28, H = 841.89, M = 56, WIDE = W - 2 * M;
const digits = c => { const t = plain(c).trim(); return !t || (/\d/.test(t) && /^[-−+(~≈]?\s*([₦$€£₵¥₹#]|NGN|USD|GHS|KES|ZAR|EUR|GBP)?\s*[-−]?[\d.,\s]+\s*(%|[a-z]{1,4}|[A-Z]{1,3})?\)?$/.test(t)); };
const TOTAL = /^(grand |sub)?-? ?(total|balance|amount) ?(due|paid)?\b/i;
// Which columns hold numbers, which rows are totals, and how wide each column is.
function grid(b, look, width, size, pad) {
  const all = [b.head, ...b.rows], n = b.head.length, num = b.head.map((_, i) => i > 0 && b.rows.length > 0 && b.rows.some(r => plain(r[i])) && b.rows.every(r => digits(r[i])));
  for (; ; size -= .5) {
    const long = (c, bold) => Math.max(0, ...plain(c).split(/\s+/).map(w => ds.measure(w, size, look.body, bold))), full = (c, bold) => Math.max(0, ...plain(c).split('\n').map(w => ds.measure(w, size, look.body, bold)));
    const min = b.head.map((_, i) => Math.max(18, ...all.map((r, j) => num[i] ? full(r[i], true) : long(r[i], !j))) + 2), nat = b.head.map((_, i) => Math.max(min[i], ...all.map((r, j) => Math.min(280, full(r[i], !j) + 2)))), room = width - pad * 2 * n, sum = a => a.reduce((x, y) => x + y, 0);
    if (sum(min) > room && size > 7) continue;
    let w; if (sum(min) > room) w = min.map(x => x * room / sum(min)); else if (sum(nat) <= room) w = nat.map(x => x + (room - sum(nat)) * x / sum(nat)); else w = min.map((x, i) => x + (room - sum(min)) * (nat[i] - x) / (sum(nat) - sum(min)));
    return { w, num, size, total: b.rows.map((r, i) => i > 0 && TOTAL.test(plain(r.find(c => plain(c).trim()) || []).trim())) };
  }
}
const long = b => { const t = plain(b.runs || []).trim(); return t.length; };
// Reads the text and takes the title, the line under it, and who and when from its top.
function open(md, title, { look, pictures = [] }) {
  const r = ds.read(md); r.look = ds.lookOf(look, r.meta.accent);
  // The lines that models put between parts only disturb where a heading follows.
  const { meta } = r, blocks = r.blocks.filter((b, i) => b.t !== 'hr' || !/^(h|hr)$/.test(r.blocks[i + 1]?.t || 'h')), top = {}, two = blocks.filter(b => b.t === 'h' && b.n === 2).length, words = ds.wordsOf(blocks).split(/\s+/).length;
  if (blocks[0]?.t === 'h' && blocks[0].n === 1) top.title = blocks.shift().runs; else if (meta.title) top.title = [{ text: meta.title }];
  const sub = blocks[0], slim = sub?.t === 'p' && long(sub) < 180 && sub.runs.every(x => x.i || x.b || !x.text.trim());
  if (meta.subtitle) { top.sub = ds.textRuns(meta.subtitle); if (sub?.t === 'p' && plain(sub.runs).trim() === plain(top.sub)) blocks.shift(); } else if (top.title && slim) top.sub = blocks.shift().runs.map(x => ({ ...x, i: false, b: false }));
  if (top.title && blocks[0]?.t === 'hr') blocks.shift();
  top.by = [meta.author, meta.date].filter(Boolean).join('  ·  ');
  const sober = !look || /letter|cv|resume|contract|form/i.test(meta.kind || '');
  top.cover = !!top.title && !ds.is.no(meta.cover) && (ds.is.yes(meta.cover) || (!sober && two >= 4 && words > 900));
  const toc = two > 2 && !ds.is.no(meta.contents) && (ds.is.yes(meta.contents) || (top.cover && two >= 6));
  return { ...r, blocks, top, sober, toc, foot: meta.footer || title, only: !md && pictures.length };
}
// The cover of a document as shapes. Word gets only the art ("bare") and writes the words itself.
function cover(look, top, bare) {
  const out = [{ k: 'rect', x: 0, y: 0, w: W, h: H + 1, fill: look.light ? '#ffffff' : look.dark }]; if (bare) return out;
  let size = 46, lines; do { size -= 2; lines = ds.wrap(top.title, WIDE, size, look.head, true); } while (size > 26 && (lines.length > 4 || lines.some(l => l.w > WIDE)));
  const put = (ls, size, y, fill, lh) => { for (const l of ls) { let x = M; for (const r of l.runs) { out.push({ k: 'text', x, y, size, font: r.font, b: r.b, i: r.i, fill, text: r.text }); x += r.w; } y += size * lh; } return y; };
  const on = look.light ? look.ink : look.on, soft = look.light ? look.soft : look.onSoft;
  let y = H * (look.light ? .3 : .56) + size; if (look.light) out.push({ k: 'rect', x: M, y: M, w: WIDE, h: 1, fill: look.ink }, { k: 'rect', x: M, y: H - M - 26, w: WIDE, h: 1, fill: look.line });
  y = put(lines, size, y, on, 1.14); if (top.sub) put(ds.wrap(top.sub, WIDE * .86, 15, look.body), 15, y + 8, soft, 1.5);
  if (top.by) put(ds.wrap([{ text: top.by }], WIDE, 11, look.body), 11, H - M, soft, 1.4);
  return out;
}
const AMBER = { ink: '#8a5200', tint: '#fff5e0' }, noteInk = (b, look) => /warning|caution|danger/.test(b.kind) ? AMBER : { ink: look.link, tint: look.tint };

/* ---- PDF ---- */
export async function pdfMake() {
  const p = await script('/vendor/pdfmake.min.js', 'pdfMake');
  p.setUrlAccessPolicy?.(u => u.startsWith(location.origin + '/'));
  p.addFonts(Object.fromEntries(ds.FONTS.map(f => [f, { normal: ds.fileOf(f), bold: ds.fileOf(f, 1), italics: ds.fileOf(f, 0, 1), bolditalics: ds.fileOf(f, 1, 1) }])));
  return p;
}
const SPLIT = new RegExp(`(${ds.SYMBOL.source}+)`);
const pdfRuns = (runs, look, extra = {}) => runs.flatMap(r => r.text.normalize('NFC').replace(ds.EMOJI, '').split(SPLIT).filter(Boolean).map(text => {
  const o = { text, ...extra };
  if (r.b) o.bold = true;
  if (r.i) o.italics = true;
  if (r.s) o.decoration = 'lineThrough';
  if (r.code || ds.SYMBOL.test(text)) o.font = 'Mono';
  if (r.code) { o.fontSize = 9; o.background = look.tint; }
  if (r.href) { o.link = r.href; o.color = look.link; }
  return o;
}));
const box = (fill, x = 14, y = 11) => ({ hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => fill, paddingLeft: () => x, paddingRight: () => x, paddingTop: () => y, paddingBottom: () => y });
function pdfBlocks(blocks, look, o) {
  const runs = (r, x) => pdfRuns(r, look, x), inner = b => pdfBlocks(b, look, { ...o, inner: true }), tight = l => { if (l.length) l[l.length - 1] = { ...l.at(-1), margin: [...(l.at(-1).margin || [0, 0, 0]).slice(0, 3), 0] }; return l; };
  let next = false;
  const out = blocks.map((b, i) => {
    if (b.t === 'break') { next = true; return null; }
    const x = draw(b, i); if (next && x) { x.pageBreak = 'before'; next = false; } return x;
  }).filter(Boolean);
  // A heading stays with what follows, also when that cannot be cut over two pages.
  for (let i = out.length - 2; i >= 0; i--) if (out[i].headlineLevel && out[i + 1].unbreakable && !out[i + 1].pageBreak) { const { pageBreak, ...h } = out[i]; out.splice(i, 2, { stack: [h, out[i + 1]], unbreakable: true, ...(pageBreak ? { pageBreak } : {}) }); }
  return out;
  function draw(b, i) {
    if (b.t === 'h') {
      const font = ds.fontFor(b.n < 2 ? look.head : look.sub, plain(b.runs)), t = { text: runs(b.runs, { font, bold: true }), headlineLevel: 1, lineHeight: 1.15 };
      if (b.n <= 2) return { ...t, fontSize: b.n === 1 ? 23 : 17, color: look.ink, margin: [0, i ? 20 : 0, 0, 7], ...(o.toc && b.n === 2 ? { tocItem: true, tocMargin: [0, 7, 0, 0] } : {}) };
      return { ...t, fontSize: b.n === 3 ? 12.5 : 11, color: b.n === 3 ? look.link : look.ink, margin: [0, i ? 11 : 0, 0, 4] };
    }
    if (b.t === 'hr') return { canvas: [{ type: 'line', x1: 0, y1: 0, x2: WIDE, y2: 0, lineWidth: .7, lineColor: look.line }], margin: [0, 6, 0, 14] };
    if (b.t === 'code') return { table: { widths: ['*'], body: [[{ text: b.text.replace(/\t/g, '  ').replace(ds.EMOJI, '') || ' ', font: 'Mono', fontSize: 8.3, preserveLeadingSpaces: true, lineHeight: 1.35 }]] }, layout: box('#f4f5f8'), margin: [0, 3, 0, 12] };
    if (b.t === 'note') { const c = noteInk(b, look); return { table: { widths: ['*'], body: [[{ stack: [...(b.label ? [{ text: b.label, bold: true, color: c.ink, fontSize: 10, margin: [0, 0, 0, 3] }] : []), ...tight(inner(b.blocks))] }]] }, layout: box(c.tint, 16, 12), margin: [0, 5, 0, 14], unbreakable: ds.wordsOf(b.blocks).length < 900 }; }
    if (b.t === 'quote') {
      const words = ds.wordsOf(b.blocks);
      if (words.length < 260 && b.blocks.every(x => x.t === 'p')) return { stack: b.blocks.map((x, j) => j && j === b.blocks.length - 1 || /^[—–-]/.test(plain(x.runs)) ? { text: runs(x.runs), color: look.soft, fontSize: 10, margin: [0, 5, 0, 0] } : { text: runs(x.runs, { font: ds.fontFor(look.sub, words) }), fontSize: 16, lineHeight: 1.3, color: look.link }), margin: [26, 10, 26, 18], unbreakable: true };
      return { stack: inner(b.blocks), color: look.soft, margin: [26, 4, 26, 8] };
    }
    if (b.t === 'table') {
      const g = grid(b, look, o.width || WIDE, 9.7, 8), side = j => g.num[j] ? 'right' : 'left', last = b.rows.length;
      return { table: { headerRows: 1, dontBreakRows: true, widths: g.w, body: [b.head.map((c, j) => ({ text: runs(c, { bold: true }), color: look.sober ? look.ink : '#ffffff', alignment: side(j) })), ...b.rows.map((r, k) => r.map((c, j) => ({ text: runs(c, g.total[k] ? { bold: true } : {}), alignment: side(j), ...(g.num[j] ? { fontFeatures: { ccmp: false, kern: false } } : {}) })))] },
        layout: { hLineWidth: n => n === 0 ? (look.sober ? 1.2 : 0) : n === 1 && look.sober ? 1.2 : n > 1 && g.total[n - 1] ? 1.2 : n > 1 ? .5 : 0, vLineWidth: () => 0, hLineColor: n => n < 2 || g.total[n - 1] ? look.ink : look.line, fillColor: n => !n ? (look.sober ? null : (look.light ? look.ink : look.dark)) : g.total[n - 1] ? look.tint : null, paddingTop: () => 6, paddingBottom: () => 6, paddingLeft: () => 8, paddingRight: () => 8 }, fontSize: g.size, lineHeight: 1.25, margin: [0, 5, 0, 16] };
    }
    if (b.t === 'stats') { const per = b.items.length > 4 ? Math.ceil(b.items.length / 2) : b.items.length, cut = []; for (let k = 0; k < b.items.length; k += per) cut.push(b.items.slice(k, k + per));
      return { stack: cut.map(row => { const size = Math.min(25, ...row.map(s => 25 * (WIDE / per - 34) / Math.max(1, ds.measure(s.value, 25, look.head, true)))); return { table: { widths: Array(per).fill('*'), body: [Array.from({ length: per }, (_, k) => { const s = row[k]; return s ? { stack: [{ text: runs(ds.textRuns(s.value), { font: ds.fontFor(look.head, s.value), bold: true }), fontSize: size, color: look.link, lineHeight: 1.1 }, { text: runs(ds.textRuns(s.label)), fontSize: 9.5, color: look.ink, lineHeight: 1.25 }, ...(s.change ? [{ text: runs(ds.textRuns(s.change)), fontSize: 9, color: look.soft, margin: [0, 2, 0, 0] }] : [])], fillColor: look.tint } : { text: '' }; })] }, layout: { hLineWidth: () => 0, vLineWidth: (n, t) => n && n < t.table.widths.length ? 8 : 0, vLineColor: () => '#ffffff', paddingLeft: () => 12, paddingRight: () => 10, paddingTop: () => 11, paddingBottom: () => 10 }, margin: [0, 0, 0, 8] }; }), margin: [0, 6, 0, 10], unbreakable: true }; }
    if (b.t === 'timeline') return { table: { widths: [b.steps ? 22 : Math.min(120, Math.max(...b.items.map(s => ds.measure(s.when, 10.5, look.body, true))) + 6), '*'], dontBreakRows: true, body: b.items.map((s, k) => b.steps ? [{ text: String(k + 1), font: look.head, bold: true, fontSize: 17, color: look.link, lineHeight: 1 }, { stack: [{ text: runs(ds.textRuns(s.when), { bold: true }) }, ...(s.what ? [{ text: runs(ds.textRuns(s.what + ' ' + s.text)) }] : [])] }] : [{ text: runs(ds.textRuns(s.when), { bold: true }), color: look.link, fontSize: 10.5 }, { stack: [{ text: runs(ds.textRuns(s.what), { bold: !!s.text }) }, ...(s.text ? [{ text: runs(ds.textRuns(s.text)) }] : [])] }]) }, layout: { hLineWidth: n => n ? .5 : 0, vLineWidth: () => 0, hLineColor: () => look.line, paddingLeft: n => n ? 12 : 0, paddingRight: () => 0, paddingTop: () => 8, paddingBottom: () => 7 }, margin: [0, 4, 0, 14] };
    if (b.t === 'chart') { const h = b.kind === 'donut' ? 150 : Math.max(180, Math.min(420, b.labels.length > 9 ? b.labels.length * 20 : 190)); return { stack: [...(b.title ? [{ text: b.title, bold: true, fontSize: 11, margin: [0, 0, 0, 8] }] : []), { svg: ds.svg(ds.chartShapes(b, look, WIDE, h), WIDE, h), width: WIDE }, ...(b.source ? [{ text: b.source, fontSize: 8.5, color: look.soft, margin: [0, 6, 0, 0] }] : [])], margin: [0, 8, 0, 18], unbreakable: true }; }
    if (b.t === 'pic') { const q = o.pics[b.src]; if (!q) return null; const [w, h] = fit({ w: q.w * 9, h: q.h * 9 }, WIDE, 330); return { stack: [{ image: q.url, width: w, height: h }, ...(b.alt ? [{ text: b.alt, fontSize: 9, color: look.soft, margin: [0, 5, 0, 0] }] : [])], margin: [0, 6, 0, 16], unbreakable: true }; }
    if (b.t === 'list') return { [b.num ? 'ol' : 'ul']: b.items.map(it => { const s = inner(it.blocks); if (it.box && s[0]) s[0].text = [{ text: it.box, font: 'Mono' }, ...(s[0].text || [])]; return { stack: s.map(x => ({ ...x, margin: [0, 0, 0, 4] })) }; }), markerColor: look.link, ...(b.num ? { start: b.start } : {}), margin: [0, 0, 0, 9] };
    return { text: runs(b.runs), margin: [0, 0, 0, 9] };
  }
}

export async function makePdf(md, title, opts = {}) {
  const d = open(md, title, opts), { look, top } = d, pictures = opts.pictures || [], [p, pics] = await Promise.all([pdfMake(), gather(d.blocks, opts.pic), ds.loadFonts(look)]), content = [];
  if (top.cover) content.push({ text: ' ', pageBreak: 'after' });
  else if (top.title) content.push({ text: pdfRuns(top.title, look, { font: ds.fontFor(look.head, plain(top.title)), bold: true }), fontSize: long({ runs: top.title }) > 60 ? 23 : 28, lineHeight: 1.1, margin: [0, d.sober ? 0 : 10, 0, top.sub || top.by ? 6 : 16] },
    ...(top.sub ? [{ text: pdfRuns(top.sub, look), fontSize: 13, lineHeight: 1.35, color: look.soft, margin: [0, 0, 0, top.by ? 6 : 18] }] : []), ...(top.by ? [{ text: top.by, fontSize: 9.5, color: look.soft, margin: [0, 0, 0, 18] }] : []));
  if (d.toc) content.push({ toc: { title: { text: 'Contents', font: look.head, bold: true, fontSize: 20, margin: [0, 0, 0, 10] }, numberStyle: { color: look.soft } }, ...(d.blocks.filter(b => b.t === 'h' && b.n === 2).length > 7 ? { pageBreak: 'after' } : { margin: [0, 0, 0, 24] }) });
  content.push(...pdfBlocks(d.blocks, look, { toc: d.toc, pics }));
  for (const [i, b] of pictures.entries()) { const q = await asPicture(b), [w, h] = fit(q, WIDE, 720); content.push({ image: q.url, width: w, height: h, alignment: 'center', ...(i || md ? { pageBreak: 'before' } : {}) }); }
  const first = top.cover ? ds.svg([...cover(look, top)], W, H + 1) : '', doc = {
    info: { title, creator: 'Olad' }, pageSize: 'A4', pageMargins: [M, M + 4, M, 64], content, defaultStyle: { font: look.body, fontFeatures: { ccmp: false }, fontSize: look.body === 'Serif' ? 10.3 : 10.5, lineHeight: 1.42, color: look.ink },
    background: n => n === 1 && first ? { svg: first, width: W } : n === 1 && !d.sober && !d.only ? { canvas: [{ type: 'rect', x: 0, y: 0, w: W, h: 10, color: look.accent }] } : null,
    footer: (n, all) => all > 1 && md && !(n === 1 && top.cover) ? { columns: [{ text: d.foot, width: '*', color: look.soft, noWrap: true }, { text: String(n), width: 40, alignment: 'right', color: look.ink }], fontSize: 8.5, margin: [M, 24, M, 0] } : null,
    pageBreakBefore: (n, q) => n.headlineLevel === 1 && !!n.startPosition && (n.startPosition.verticalRatio > .86) && !n.pageBreak,
  };
  return new Blob([await p.createPdf(doc).getBlob()], { type: 'application/pdf' });
}

/* ---- Word ---- */
export async function makeWord(md, title, opts = {}) {
  const o0 = open(md, title, opts), { look, top } = o0, pictures = opts.pictures || [], [d, pics] = await Promise.all([script('/vendor/docx.min.js', 'docx'), gather(o0.blocks, opts.pic), ds.loadFonts(look)]), numbering = [];
  const [HEAD, BODY] = look.office, c = h => h.slice(1).toUpperCase(), tw = pt => Math.round(pt * 20), px = pt => Math.round(pt * 96 / 72);
  const text = (r, extra = {}) => {
    const base = { bold: r.b, italics: r.i, strike: r.s, ...(r.code ? { font: 'Consolas', shading: { type: 'clear', fill: c(look.tint) } } : {}), ...extra };
    const t = r.text.split('\n').map((x, i) => new d.TextRun({ text: x, break: i ? 1 : 0, ...base, ...(r.href ? { style: 'Hyperlink' } : {}) }));
    return r.href ? [new d.ExternalHyperlink({ children: t, link: r.href })] : t;
  };
  const line = (color, size = 4) => ({ style: 'single', size, color: c(color) }), none = { style: 'none', size: 0, color: 'auto' }, bare = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const P = (runs, o = {}, extra = {}) => new d.Paragraph({ children: runs.flatMap(r => text(r, extra)), ...o }), T = (t, extra, o) => P(ds.textRuns(t), o, extra), gap = n => new d.Paragraph({ spacing: { after: 0, line: tw(n), lineRule: 'exact' }, children: [] });
  const cell = (children, w, o = {}) => new d.TableCell({ children, width: { size: tw(w), type: 'dxa' }, ...o }), table = (rows, w, o = {}) => new d.Table({ rows, width: { size: w.reduce((a, b) => a + tw(b), 0), type: 'dxa' }, columnWidths: w.map(tw), layout: 'fixed', borders: bare, ...o });
  const image = async (blob, w, h, more) => new d.ImageRun({ type: blob.type === 'image/png' ? 'png' : 'jpg', data: await blob.arrayBuffer(), transformation: { width: px(w), height: px(h) }, ...more });
  const none0 = { spacing: { after: 0 } };
  async function blocks(bs, o = {}) { const out = []; let next = false; for (const b of bs) { if (b.t === 'break') { next = true; continue; } if (next) { out.push(new d.Paragraph({ pageBreakBefore: true, spacing: { after: 0, line: 20, lineRule: 'exact' }, children: [] })); next = false; } out.push(...await one(b, o)); } return out; }
  async function one(b, o) {
    if (b.t === 'h') return [new d.Paragraph({ heading: 'Heading' + b.n, children: b.runs.flatMap(r => text(r)), ...o })];
    if (b.t === 'hr') return [new d.Paragraph({ border: { bottom: { ...line(look.line), space: 1 } } })];
    if (b.t === 'code') return [table([new d.TableRow({ children: [cell(b.text.split('\n').map(l => new d.Paragraph({ ...none0, children: [new d.TextRun({ text: l || ' ', font: 'Consolas', size: 17 })] })), WIDE, { shading: { type: 'clear', fill: 'F4F5F8' }, margins: { top: 160, bottom: 160, left: 220, right: 220 } })] })], [WIDE]), gap(10)];
    if (b.t === 'note') { const q = noteInk(b, look); return [gap(4), table([new d.TableRow({ children: [cell([...(b.label ? [T(b.label, { bold: true, color: c(q.ink), size: 20 }, { spacing: { after: 40 } })] : []), ...await blocks(b.blocks, { spacing: { after: 40 } })], WIDE, { shading: { type: 'clear', fill: c(q.tint) }, margins: { top: 200, bottom: 160, left: 280, right: 280 } })] })], [WIDE]), gap(12)]; }
    if (b.t === 'quote') { const s = ds.wordsOf(b.blocks), pull = s.length < 260 && b.blocks.every(x => x.t === 'p'); if (!pull) return blocks(b.blocks, { indent: { left: 520, right: 520 } });
      return b.blocks.map((x, j) => (j && j === b.blocks.length - 1) || /^[—–-]/.test(plain(x.runs)) ? P(x.runs, { indent: { left: 520, right: 520 }, spacing: { after: 280 } }, { color: c(look.soft), size: 20 }) : P(x.runs, { indent: { left: 520, right: 520 }, spacing: { before: j ? 0 : 200, after: j === b.blocks.length - 1 ? 300 : 80 }, keepNext: j < b.blocks.length - 1 }, { font: HEAD, size: 32, color: c(look.link) })); }
    if (b.t === 'table') {
      const g = grid(b, look, WIDE, 10, 7), one = (r, k) => r.map((x, j) => { const head = k < 0, sum = g.total[k], ln = line(head || sum ? look.ink : look.line, head || sum ? 8 : 4); return cell([P(x, { ...none0, keepNext: b.rows.length < 9 && k < b.rows.length - 1, alignment: g.num[j] ? 'right' : 'left' }, { size: Math.round(g.size * 2), ...(head ? { bold: true, color: look.sober ? c(look.ink) : 'FFFFFF' } : sum ? { bold: true } : {}) })], g.w[j] + 14, { margins: { top: 110, bottom: 110, left: 140, right: 140 }, verticalAlign: 'center', ...(head && !look.sober ? { shading: { type: 'clear', fill: c((look.light ? look.ink : look.dark)) } } : sum ? { shading: { type: 'clear', fill: c(look.tint) } } : {}), borders: { left: none, right: none, bottom: ln, top: head && !look.sober ? none : ln } }); });
      return [table([new d.TableRow({ tableHeader: true, cantSplit: true, children: one(b.head, -1) }), ...b.rows.map((r, k) => new d.TableRow({ cantSplit: true, children: one(r, k) }))], g.w.map(x => x + 14)), gap(14)];
    }
    if (b.t === 'stats') { const per = b.items.length > 4 ? Math.ceil(b.items.length / 2) : b.items.length, w = WIDE / per, out = [gap(4)]; for (let k = 0; k < b.items.length; k += per) { const row = b.items.slice(k, k + per), size = Math.min(26, ...row.map(s => 26 * (w - 34) / Math.max(1, ds.measure(s.value, 26, look.head, true)))), white = { style: 'single', size: 48, color: 'FFFFFF' };
      out.push(table([new d.TableRow({ cantSplit: true, children: Array.from({ length: per }, (_, j) => { const s = row[j]; return cell(s ? [T(s.value, { font: HEAD, bold: true, size: Math.round(size * 2), color: c(look.link) }, none0), T(s.label, { size: 19 }, none0), ...(s.change ? [T(s.change, { size: 18, color: c(look.soft) }, none0)] : [])] : [new d.Paragraph({})], w, { ...(s ? { shading: { type: 'clear', fill: c(look.tint) } } : {}), margins: { top: 180, bottom: 160, left: 220, right: 160 }, borders: { top: none, bottom: none, left: j ? white : none, right: j < per - 1 ? white : none } }); }) })], Array(per).fill(w)), gap(8)); } return out; }
    if (b.t === 'timeline') { const a = b.steps ? 30 : Math.min(130, Math.max(...b.items.map(s => ds.measure(s.when, 11, look.body, true))) + 20), w = [a, WIDE - a], bd = k => ({ top: k ? line(look.line) : none, bottom: none, left: none, right: none }), m = { top: 130, bottom: 110, left: 0, right: 120 };
      return [table(b.items.map((s, k) => new d.TableRow({ cantSplit: true, children: [cell([T(b.steps ? String(k + 1) : s.when, { bold: true, color: c(look.link), ...(b.steps ? { font: HEAD, size: 32 } : {}) }, none0)], w[0], { borders: bd(k), margins: m }), cell(b.steps ? [T(s.when, { bold: true }, none0), ...(s.what ? [T(s.what + ' ' + s.text, {}, none0)] : [])] : [T(s.what, s.text ? { bold: true } : {}, none0), ...(s.text ? [T(s.text, {}, none0)] : [])], w[1], { borders: bd(k), margins: m })] })), w), gap(12)]; }
    if (b.t === 'chart') { const h = b.kind === 'donut' ? 150 : Math.max(180, Math.min(420, b.labels.length > 9 ? b.labels.length * 20 : 190)), pic = await ds.png(ds.chartShapes(b, look, WIDE, h), WIDE, h); return [...(b.title ? [T(b.title, { bold: true }, { keepNext: true, spacing: { before: 160, after: 120 } })] : []), new d.Paragraph({ spacing: { after: b.source ? 60 : 260 }, children: [await image(pic, WIDE, h, { altText: { title: b.title || 'Chart', name: 'Chart', description: b.series.map(s => (s.name ? s.name + ': ' : '') + b.labels.map((l, i) => `${l} ${s.v[i]}`).join(', ')).join('. ') } })] }), ...(b.source ? [T(b.source, { size: 17, color: c(look.soft) }, { spacing: { after: 260 } })] : [])]; }
    if (b.t === 'pic') { const q = pics[b.src]; if (!q) return []; const [w, h] = fit({ w: q.w * 9, h: q.h * 9 }, WIDE, 330); return [new d.Paragraph({ spacing: { before: 100, after: b.alt ? 60 : 240 }, children: [await image(q.blob, w, h)] }), ...(b.alt ? [T(b.alt, { size: 18, color: c(look.soft) }, { spacing: { after: 240 } })] : [])]; }
    if (b.t === 'list') {
      const level = o.level ?? 0, ref = 'n' + numbering.length;
      numbering.push({ reference: ref, levels: Array.from({ length: 9 }, (_, i) => ({ level: i, format: b.num ? 'decimal' : 'bullet', text: b.num ? `%${i + 1}.` : i % 2 ? '–' : '•', start: i === level ? b.start || 1 : 1, alignment: 'start', style: { run: { color: c(look.link), bold: b.num }, paragraph: { indent: { left: 400 * (i + 1), hanging: 400 } } } })) });
      const out = [];
      for (const it of b.items) {
        const [f, ...rest] = it.blocks, first = f?.t === 'p' ? f.runs : [], more = f?.t === 'p' ? rest : it.blocks, at = Math.min(level, 8);
        out.push(new d.Paragraph({ spacing: { after: 70 }, numbering: { reference: ref, level: at }, children: [...(it.box ? [new d.TextRun(it.box)] : []), ...first.flatMap(r => text(r))] }));
        for (const x of more) out.push(...await blocks([x], x.t === 'list' ? { level: level + 1 } : { indent: { left: 400 * (at + 1) } }));
      }
      return out;
    }
    return [new d.Paragraph({ children: b.runs.flatMap(r => text(r)), ...o, level: undefined })];
  }
  const children = [], page = { size: { width: 11906, height: 16838 }, margin: { top: 1200, bottom: 1200, left: 1120, right: 1120, footer: 560 } }, sections = [];
  if (top.cover) {
    const back = await image(await ds.png(cover(look, top, true), W, H, 2), W, H, { floating: { horizontalPosition: { relative: 'page', offset: 0 }, verticalPosition: { relative: 'page', offset: 0 }, behindDocument: true, allowOverlap: true, wrap: { type: 0 } } });
    const on = c(look.light ? look.ink : look.on), soft = c(look.light ? look.soft : look.onSoft), n = long({ runs: top.title });
    sections.push({ properties: { page }, footers: { default: new d.Footer({ children: [new d.Paragraph({})] }) }, children: [new d.Paragraph({ spacing: { after: tw(H * (look.light ? .22 : .47)) }, children: [back] }), P(top.title, { spacing: { after: 240, line: 250, lineRule: 'auto' }, alignment: 'left' }, { font: HEAD, bold: true, color: on, size: n > 70 ? 60 : n > 40 ? 72 : 88 }), ...(top.sub ? [P(top.sub, { spacing: { after: 300 } }, { color: soft, size: 30 })] : []), ...(top.by ? [T(top.by, { color: soft, size: 22 })] : [])] });
  } else if (top.title) children.push(new d.Paragraph({ heading: 'Title', children: top.title.flatMap(r => text(r)), ...(o0.sober ? {} : { border: { top: { ...line(look.accent, 48), space: 14 } } }) }), ...(top.sub ? [P(top.sub, { spacing: { after: top.by ? 100 : 320 } }, { color: c(look.soft), size: 26 })] : []), ...(top.by ? [T(top.by, { color: c(look.soft), size: 19 }, { spacing: { after: 320 } })] : []));
  children.push(...await blocks(o0.blocks));
  for (const b of pictures) { const q = await asPicture(b), [w, h] = fit(q, 450, 645); children.push(new d.Paragraph({ children: [await image(q.blob, w, h)] })); }
  sections.push({ properties: { page: { ...page, ...(top.cover ? { pageNumbers: { start: 1 } } : {}) } }, children, ...(md ? { footers: { default: new d.Footer({ children: [new d.Paragraph({ ...none0, tabStops: [{ type: 'right', position: tw(WIDE) }], children: [new d.TextRun({ text: o0.foot.slice(0, 90), size: 17, color: c(look.soft) }), new d.TextRun({ children: ['\t', d.PageNumber.CURRENT], size: 17, color: c(look.ink) })] })] }) } } : {}) });
  const head = (size, before, color = look.ink) => ({ run: { size, bold: true, color: c(color), font: HEAD }, paragraph: { spacing: { before, after: 120, line: 264, lineRule: 'auto' }, keepNext: true, keepLines: true } });
  const doc = new d.Document({ title, creator: 'Olad', numbering: { config: numbering }, styles: { default: { document: { run: { font: BODY, size: 22, color: c(look.ink) }, paragraph: { spacing: { after: 160, line: 300, lineRule: 'auto' } } }, title: { run: { size: long({ runs: top.title }) > 60 ? 46 : 56, bold: true, font: HEAD, color: c(look.ink) }, paragraph: { spacing: { after: top.sub || top.by ? 120 : 320, line: 252, lineRule: 'auto' } } }, heading1: head(46, 400), heading2: head(34, 400), heading3: head(25, 240, look.link), heading4: head(23, 200), heading5: head(22, 180), heading6: head(22, 180), hyperlink: { run: { color: c(look.link), underline: { type: 'single' } } } } }, sections });
  return d.Packer.toBlob(doc);
}
// Presentations: "slides" is a PowerPoint file, and "deck" the same slides as a PDF.
export { front } from './design.js';
export { isFree, mark, textOf as designText } from './free.js';
export { ask as askDesign, design as readDesign } from './dress.js';
// A file that the AI designed as a whole is HTML. Any other text is Markdown, and "dress" is the design that the AI made for it.
const deck = fmt => /^(slides|deck)$/.test(fmt), LONG = 12000; // words. Longer texts flow through pdfmake, with the colours and fonts of the design
function plan(fmt, src, title, opts = {}) {
  const own = free.isFree(src), { dress = '', ...rest } = opts, kind = own && free.kindOf(src);
  if (own && !dress && (kind === 'deck' ? deck(fmt) || fmt === 'pdf' : fmt === 'pdf')) return { free: kind, src };
  const md = own ? free.toMd(src, deck(fmt) || kind === 'deck' && fmt === 'pdf' ? 'deck' : 'page').md : src;
  if (deck(fmt) || own && kind === 'deck' && fmt === 'pdf') return { free: 'deck', src: wear(md, dress, true, title) };
  if (fmt === 'pdf' && dress && !rest.pictures?.length && md.split(/\s+/).length < LONG) return { free: 'page', src: wear(md, dress, false, title) };
  return { md, opts: { ...rest, look: dress ? free.lookFrom(dress) : own ? free.lookFrom(src) : null } };
}
export async function make(fmt, src, title, opts) { const p = plan(fmt, src, title, opts); return p.free ? fmt === 'slides' ? free.slides(p.src, title, opts) : free.pdf(p.src, title, opts, p.free) : (fmt === 'word' ? makeWord : makePdf)(p.md, title, p.opts); }
export const check = async (fmt, src, title, opts) => { const p = free.isFree(src) && plan(fmt, src, title, opts); return p?.free ? free.check(p.src, p.free, opts) : ''; };

/* Reading */
async function openPdf(blob) {
  const lib = await (loaded.pdfjs ??= import('/vendor/pdf.min.mjs').catch(e => { delete loaded.pdfjs; throw e; }));
  lib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  return lib.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise;
}
async function pageTo(pdf, n, width) {
  const page = await pdf.getPage(n), v1 = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: Math.min(width / v1.width, 4) });
  const canvas = document.createElement('canvas'); canvas.width = viewport.width; canvas.height = viewport.height;
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
  return canvas;
}
// Draws the pages one by one as they come into view. Returns a function that stops it.
export async function showPdf(blob, box) {
  const pdf = await openPdf(blob), first = (await pdf.getPage(1)).getViewport({ scale: 1 });
  const see = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { see.unobserve(e.target); const el = e.target; pageTo(pdf, +el.dataset.page, Math.min(el.clientWidth * Math.min(devicePixelRatio || 1, 2), 2000)).then(c => { c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Page ' + el.dataset.page); el.style.aspectRatio = c.width + '/' + c.height; el.replaceChildren(c); }, () => {}); } }, { root: box.closest('.stage'), rootMargin: '600px' });
  for (let i = 1; i <= pdf.numPages; i++) { const el = document.createElement('div'); el.className = 'sheet'; el.dataset.page = i; el.style.aspectRatio = first.width + '/' + first.height; box.append(el); see.observe(el); }
  return () => { see.disconnect(); pdf.loadingTask.destroy(); };
}
export async function pdfPictures(blob, max = 8) {
  const pdf = await openPdf(blob), out = [];
  try { for (let i = 1; i <= Math.min(pdf.numPages, max); i++) out.push((await pageTo(pdf, i, 1200)).toDataURL('image/jpeg', .82)); } finally { pdf.loadingTask.destroy(); }
  return out;
}
async function pdfText(blob) {
  const pdf = await openPdf(blob), out = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      let s = '', y = null;
      for (const it of (await (await pdf.getPage(i)).getTextContent()).items) {
        if (it.str === undefined) continue;
        const ny = it.transform[5]; if (y !== null && Math.abs(ny - y) > 2 && !s.endsWith('\n')) s += Math.abs(ny - y) > 20 ? '\n\n' : '\n';
        s += it.str; if (it.hasEOL && !s.endsWith('\n')) s += '\n'; y = ny;
      }
      out.push(s.trim());
    }
  } finally { pdf.loadingTask.destroy(); }
  return out.join('\n\n').trim();
}
const texts = new WeakMap();
export async function textOf(blob, kind) {
  if (texts.has(blob)) return texts.get(blob);
  const t = kind === 'pdf' ? await pdfText(blob) : kind === 'word' ? (await (await script('/vendor/mammoth.browser.min.js', 'mammoth')).extractRawText({ arrayBuffer: await blob.arrayBuffer() })).value.trim() : await blob.text();
  texts.set(blob, t); return t;
}
