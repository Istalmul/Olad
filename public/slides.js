// Makes presentations from Markdown. Each slide gets the layout that fits what is on it, so the slides do not all look
// the same. One description of the slides gives both files: PowerPoint with real text, tables and charts that can be
// edited, and PDF, which is also the preview.
import { plain } from './md.js';
import * as ds from './design.js';
import { script, pdfMake, gather } from './docs.js';

const W = 960, H = 540, M = 54, IN = W - 2 * M, END = 488;

/* ---- Cutting the text into slides ---- */
const head = b => b.t === 'h' && b.n < 3, note = b => b.t === 'p' && /^\s*\W{0,3}(speaker )?notes?\W{0,3}:/i.test(plain(b.runs));
function cut(blocks) {
  const out = [], rules = blocks.filter(b => b.t === 'hr' || b.t === 'break').length, start = () => out.push({ title: null, blocks: [], notes: [] }) && out.at(-1);
  let s = start(), said = false;
  for (const b of blocks) {
    if (b.t === 'hr' || b.t === 'break') { if (s.title || s.blocks.length) s = start(); said = false; continue; }
    // Without lines between the slides, each heading starts one. With them, a second big heading on a slide does too.
    if (head(b) && (s.title || s.blocks.length)) { if (rules > 1 && s.title && b.n > s.level && !s.blocks.length) { s.sub = b.runs; continue; } s = start(); said = false; }
    if (head(b)) { s.title = b.runs.map(r => ({ ...r, b: false, i: false, text: r.text.replace(/^slide \d+\s*[:.–-]\s*/i, '') })); s.level = b.n; continue; }
    if (note(b)) { said = true; s.notes.push(plain(b.runs).replace(/^\s*\W{0,3}(speaker )?notes?\W{0,3}:\W{0,3}\s*/i, '')); continue; }
    if (said && b.t === 'p') { s.notes.push(plain(b.runs)); continue; }
    s.blocks.push(b);
  }
  return out.filter(s => s.title || s.blocks.length);
}

/* ---- Putting things on a slide: "shapes" for the PDF, "real" for PowerPoint ---- */
class Slide {
  constructor(look, dry) { this.look = look; this.shapes = []; this.real = []; this.dry = dry; this.bg = '#ffffff'; this.ink = look.ink; this.soft = look.soft; this.tone = look.link; }
  rect(x, y, w, h, fill, r = 0) { if (this.dry) return; this.shapes.push({ k: 'rect', x, y, w, h, fill, r }); this.real.push({ t: 'rect', x, y, w, h, fill, r }); }
  dot(x, y, r, fill) { if (this.dry) return; this.shapes.push({ k: 'circle', x, y, r, fill }); this.real.push({ t: 'dot', x, y, r, fill }); }
  // paras: [{ runs, bullet, deep }]. Gives the height. With "h" the text stands in the middle or at the bottom of it.
  text(paras, { x, y, w, h, size = 18, font = 'body', color = this.ink, align = 'left', valign = 'top', lh = 1.32, gap = .5, bold, even }) {
    if (even) { const count = v => paras.reduce((a, p) => a + ds.wrap(p.runs, v, size, this.look[font], bold).length, 0), n = count(w); if (n > 1) { let a = w * .5; for (let b = w; b - a > 6;) { const m = (a + b) / 2; count(m) > n ? a = m : b = w = m; } } } // lines of about the same length
    const face = this.look[font], all = []; let tall = 0;
    paras.forEach((p, i) => { const pad = p.bullet ? size * (1.25 + (p.deep || 0) * 1.1) : 0, lines = ds.wrap(p.runs, w - pad, size, face, bold); all.push({ p, pad, lines, top: tall += i ? size * gap : 0 }); tall += lines.length * size * lh; });
    if (this.dry) return tall;
    const y0 = y + (h ? (valign === 'middle' ? (h - tall) / 2 : valign === 'bottom' ? h - tall : 0) : 0);
    for (const { p, pad, lines, top } of all) lines.forEach((l, i) => {
      const base = y0 + top + size * (lh * (i + .5) + .355); if (!i && p.bullet) this.shapes.push(p.bullet === '•' ? { k: 'circle', x: x + pad - size * .92, y: base - size * .34, r: size * .13, fill: this.tone } : { k: 'text', x: x + pad - size * 1.25, y: base, size, font: 'Inter', b: true, fill: this.tone, text: p.bullet });
      let at = x + pad + (align === 'center' ? (w - pad - l.w) / 2 : align === 'right' ? w - pad - l.w : 0); for (const r of l.runs) { this.shapes.push({ k: 'text', x: at, y: base, size, font: r.font, b: r.b, i: r.i, fill: r.href ? this.tone : color, href: r.href, text: r.text }); at += r.w; }
    });
    this.real.push({ t: 'text', paras, x, y: y0, w, h: tall, size, font, color, align, lh, gap, bold }); return tall;
  }
  say(t, o) { return this.text([{ runs: typeof t === 'string' ? ds.textRuns(t) : t }], o); }
  chart(c, x, y, w, h) { if (this.dry) return; this.shapes.push(...move(ds.chartShapes(c, this.look, w, h, c.kind === 'donut' ? 17 : 15), x, y)); this.real.push({ t: 'chart', c, x, y, w, h }); }
  image(p, x, y, w, h) { if (this.dry) return; this.shapes.push({ k: 'image', url: p.crop(w, h), x, y, w, h }); this.real.push({ t: 'image', url: p.crop(w, h), x, y, w, h }); }
  table(b, x, y, w, size) {
    const n = b.head.length, look = this.look, pad = size * .6, nat = b.head.map((_, i) => Math.min(w * .5, Math.max(...[b.head, ...b.rows].map((r, k) => ds.measure(plain(r[i]), size, look.body, !k)))) + 2 * pad + 2), sum = nat.reduce((a, c) => a + c, 0), min = b.head.map((_, i) => Math.max(...[b.head, ...b.rows].flatMap(r => plain(r[i]).split(/\s+/)).map(t => ds.measure(t, size, look.body, true))) + 2 * pad + 2), low = min.reduce((a, c) => a + c, 0);
    const cols = sum <= w ? nat.map(v => v * w / sum) : low >= w ? min.map(v => v * w / low) : min.map((v, i) => v + (w - low) * (nat[i] - v) / Math.max(1, sum - low)), num = b.head.map((_, i) => i > 0 && b.rows.length > 0 && b.rows.every(r => /^\W*[\d.,\s]+\W*\w{0,3}$/.test(plain(r[i]).trim())));
    const at = i => cols.slice(0, i).reduce((a, c) => a + c, 0); let top = y; const heights = [];
    [b.head, ...b.rows].forEach((r, k) => {
      const lines = r.map((c, i) => ds.wrap(c, cols[i] - 2 * pad, size, look.body, !k)), rh = Math.max(...lines.map(l => l.length)) * size * 1.3 + size * .95; heights.push(rh);
      if (!this.dry) { this.shapes.push(k ? { k: 'rect', x, y: top + rh - .8, w, h: .8, fill: look.line } : { k: 'rect', x, y: top, w, h: rh, fill: look.art === 'bars' || look.light ? look.ink : look.dark });
        lines.forEach((ls, i) => ls.forEach((l, j) => { let a = x + at(i) + (num[i] ? cols[i] - pad - l.w : pad); for (const q of l.runs) { this.shapes.push({ k: 'text', x: a, y: top + size * (.475 + 1.3 * (j + .5) + .355), size, font: q.font, b: q.b, i: q.i, fill: k ? this.ink : '#ffffff', text: q.text }); a += q.w; } })); }
      top += rh;
    });
    if (!this.dry) this.real.push({ t: 'table', b, x, y, w, cols, heights, num, size, n }); return top - y;
  }
}
export const move = (l, x, y) => l.map(s => s.k === 'path' ? { ...s, d: s.d.replace(/([MLHVQCA])([^MLHVQCAZ]*)/g, (_, c, a) => { const v = a.trim().split(/[\s,]+/).map(Number); return c + (c === 'H' ? v[0] + x : c === 'V' ? v[0] + y : c === 'A' ? [...v.slice(0, 5), v[5] + x, v[6] + y].join(' ') : v.map((q, i) => q + (i % 2 ? y : x)).join(' ')); }) } : { ...s, x: s.x + x, y: s.y + y });

/* ---- Any blocks, one under the other ---- */
const asList = (b, deep = 0) => b.items.flatMap((it, i) => { const [f, ...rest] = it.blocks; return [{ runs: [...(it.box ? [{ text: it.box }] : []), ...(f?.runs || [])], bullet: b.num ? `${b.start + i}.` : '•', deep }, ...rest.flatMap(x => x.t === 'list' ? asList(x, deep + 1) : x.runs ? [{ runs: x.runs }] : [])]; });
function flow(s, blocks, x, y, w, k, room) {
  const size = 18 * k, y0 = y, look = s.look, grow = blocks.filter(b => /^(chart|pic)$/.test(b.t)).length;
  let fixed = 0; if (grow && room) { const dry = new Slide(look, true); fixed = flow(dry, blocks.filter(b => !/^(chart|pic)$/.test(b.t)), x, 0, w, k) + size * grow; }
  blocks.forEach((b, i) => {
    if (i) y += size * (b.t === 'h' ? 1.1 : .75);
    if (b.t === 'h') y += s.say(b.runs, { x, y, w, size: 20 * k, bold: true, lh: 1.25 }) - size * .3;
    else if (b.t === 'list') y += s.text(asList(b), { x, y, w, size, gap: .45 });
    else if (b.t === 'table') y += s.table(b, x, y, w, 15 * k);
    else if (b.t === 'quote') { const t = ds.wordsOf(b.blocks); y += s.say([{ text: t }], { x, y, w, size: 22 * k, font: 'head', color: s.tone, lh: 1.3 }); }
    else if (b.t === 'note') { const pad = size * .9, warn = /warning|caution|danger/.test(b.kind), inner = [...(b.label ? [{ runs: [{ text: b.label, b: true }] }] : []), ...b.blocks.flatMap(q => q.t === 'list' ? asList(q) : q.runs ? [{ runs: q.runs }] : [])], o = { x: x + pad, y: y + pad, w: w - 2 * pad, size: 16 * k, gap: .25 }, h = new Slide(look, true).text(inner, o) + 2 * pad; s.rect(x, y, w, h, warn ? '#fff5e0' : look.tint, 8); s.text(inner, o); y += h; }
    else if (b.t === 'code') { const l = b.text.split('\n'), z = Math.min(14 * k, (w - 28) / Math.max(...l.map(t => ds.measure(t, 1, 'Mono')), 1)), h = l.length * z * 1.45 + 24; s.rect(x, y, w, h, '#f4f5f8', 8); s.text(l.map(t => ({ runs: [{ text: t || ' ', code: true }] })), { x: x + 14, y: y + 12, w: w - 20, size: z, lh: 1.45, gap: 0 }); y += h; }
    else if (b.t === 'stats') y += numbers(s, b.items, x, y, w, 34 * k, k);
    else if (b.t === 'timeline') y += s.text(b.items.map((t, j) => ({ runs: [{ text: t.when + '  ', b: true }, ...ds.textRuns([t.what, t.text].filter(Boolean).join('. '))], ...(b.steps ? { bullet: j + 1 + '.' } : {}) })), { x, y, w, size });
    else if (b.t === 'chart') { if (b.title) y += s.say(b.title, { x, y, w, size: 14, bold: true }) + 8; const h = room ? Math.max(120, (room - fixed) / grow - (b.title ? 27 : 0) - (b.source ? 20 : 0)) : 200; s.chart(b, x, y, w, h); y += h; if (b.source) y += 6 + s.say(b.source, { x, y: y + 6, w, size: 11, color: s.soft }); }
    else if (b.t === 'pic') { const p = s.pics?.[b.src]; if (!p) return; const max = room ? Math.max(120, (room - fixed) / grow) : 200, h = Math.min(max, w * p.h / p.w); s.image(p, x, y, Math.min(w, h * p.w / p.h), h); y += h; }
    else if (b.runs) y += s.say(b.runs, { x, y, w, size });
  });
  return y - y0;
}
function numbers(s, items, x, y, w, size, k = 1) {
  const n = items.length, gap = 28, cw = (w - gap * (n - 1)) / n; size = Math.min(size, ...items.map(i => size * (cw - 4) / Math.max(1, ds.measure(i.value, size, s.look.head, true)))); let tall = 0;
  items.forEach((it, i) => { const at = x + i * (cw + gap); let h = s.say([{ text: it.value }], { x: at, y, w: cw + 4, size, font: 'head', bold: true, color: s.tone, lh: 1.1 }); h += 4 + s.say(it.label, { x: at, y: y + h + 4, w: cw, size: 16 * k, lh: 1.3 }); if (it.change) h += 2 + s.say(it.change, { x: at, y: y + h + 2, w: cw, size: 14 * k, color: s.soft }); tall = Math.max(tall, h); });
  return tall;
}
const tallOf = (look, blocks, w, k, pics) => { const d = new Slide(look, true); d.pics = pics; return flow(d, blocks, 0, 0, w, k); };
const STEPS = [1.5, 1.4, 1.3, 1.2, 1.1, 1, .92, .84, .77, .7];
const fitting = (look, blocks, w, h, pics, most = 1.4) => STEPS.filter(k => k <= most).find(k => tallOf(look, blocks, w, k, pics) <= h);

/* ---- Layouts ---- */
const only = (s, t) => s.blocks.length === 1 && s.blocks[0].t === t, short = r => plain(r).length;
// "**Name**: what it is" on every line: cards.
const leads = b => { if (b?.t !== 'list' || b.items.length < 2 || b.items.length > 6) return null; const l = b.items.map(it => { const r = it.blocks[0]?.runs, f = r?.[0]; if (it.blocks.length > 1 || !f?.b || r.length < 2) return null; const rest = r.slice(1).map((x, i) => i ? x : { ...x, text: x.text.replace(/^\s*[:.–—-]\s*/, '') }); return { name: f.text.replace(/[:.]\s*$/, ''), rest }; }); return l.every(Boolean) ? l : null; };
function layout(s, sl, info) {
  const { look } = s, { title, blocks } = sl, last = info.i === info.all - 1, first = info.i === 0, small = blocks.every(b => b.t === 'p' && short(b.runs) < 160) && blocks.length < 3, pic = blocks.find(b => b.t === 'pic' && s.pics[b.src]);
  if (first && title && (small || (pic && blocks.length < 4))) return cover(s, sl, info, pic);
  if (title && small && !pic && (!blocks.length || (last && info.all > 3) || (sl.level === 1 && blocks.length < 2 && short(title) < 60))) return divider(s, sl, last && blocks.length ? 'end' : '');
  if (only(sl, 'quote') || (!title && only(sl, 'p') && short(blocks[0].runs) < 160)) return quote(s, sl);
  // Everything else has a title on top.
  let y = 46; const beside = pic && blocks.length >= 1 && blocks.filter(b => b.t === 'pic').length === 1, tw = beside ? IN * .46 : IN;
  if (beside) { const p = s.pics[pic.src], x = Math.round(W * .54); s.image(p, x, 0, W - x, H); }
  if (title) { let size = 34; while (size > 20 && ds.wrap(title, tw, size, look.sub, true).length > (beside ? 3 : 2)) size -= 2; y += s.say(title, { x: M, y, w: tw, size, font: 'sub', bold: true, lh: 1.16, even: true }); }
  if (sl.sub) y += 4 + s.say(sl.sub, { x: M, y: y + 4, w: tw, size: 17, color: s.soft });
  y += 24; const room = END - y, rest = beside ? blocks.filter(b => b !== pic) : blocks;
  if (beside) { if (!rest.length) { if (pic.alt) s.say(pic.alt, { x: M, y, w: tw - 10, size: 18, color: s.soft }); return; } const k = fitting(look, rest, tw - 10, room, s.pics) || .7; flow(s, rest, M, y, tw - 10, k, room); return; }
  const b = rest[0], cards = rest.length <= 2 && leads(b);
  if (rest.length <= 2 && b?.t === 'stats' && b.items.length < 5 && (!rest[1] || rest[1].t === 'p')) {
    const one = b.items.length === 1, d = new Slide(look, true), h = numbers(d, b.items, 0, 0, IN, one ? 120 : 62, one ? 1.4 : 1.15), more = rest[1] ? tallOf(look, [rest[1]], IN * .75, 1) + 34 : 0, top = y + Math.max(0, (room - h - more) * .42);
    numbers(s, b.items, M, top, IN, one ? 120 : 62, one ? 1.4 : 1.15); if (rest[1]) s.say(rest[1].runs, { x: M, y: top + h + 34, w: IN * .75, size: 18, color: s.soft }); return;
  }
  if (cards) {
    const n = cards.length, words = Math.max(...cards.map(c => short(c.rest))), cols = n === 4 && words > 70 ? 2 : n > 4 ? 3 : n, rows = Math.ceil(n / cols), foot = rest[1] ? tallOf(look, [rest[1]], IN, 1) + 22 : 0, gap = 18, cw = (IN - gap * (cols - 1)) / cols, pad = b.num ? 0 : 20, most = (room - foot - gap * (rows - 1)) / rows;
    const tall = (z, c, dry, x, t) => { const p = b.num ? z * 2.5 : 0, o = { x: x + pad, w: cw - 2 * pad, size: z * 1.12, bold: true, lh: 1.22, font: 'sub' }, h = dry.say([{ text: c.name }], { ...o, y: t + pad + p }); return pad * 2 + p + h + 6 + dry.say(c.rest, { x: x + pad, y: t + pad + p + h + 6, w: cw - 2 * pad, size: z, lh: 1.36 }); }, dry = new Slide(look, true);
    const z = [22, 21, 20, 19, 18, 17, 16, 15, 14, 13].find(z => cards.every(c => tall(z, c, dry, 0, 0) <= most));
    if (z) {
      const need = Math.max(...cards.map(c => tall(z, c, dry, 0, 0))), h = b.num ? need : Math.min(most, Math.max(need, rows > 1 ? need : Math.min(most, need * 1.12))), top = y + Math.max(0, (room - foot - rows * h - gap * (rows - 1)) * (rows > 1 ? .3 : .36));
      cards.forEach((c, i) => { const x = M + (i % cols) * (cw + gap), t = top + Math.floor(i / cols) * (h + gap); if (b.num) { s.rect(x, t, cw, 1.2, look.line); s.say(String(b.start + i), { x, y: t + z * .7, w: cw, size: z * 1.45, font: 'head', bold: true, color: s.tone, lh: 1.1 }); } else s.rect(x, t, cw, h, look.tint, 10); tall(z, c, s, x, t); });
      if (rest[1]) flow(s, [rest[1]], M, top + rows * h + gap * (rows - 1) + 22, IN, 1); return;
    }
  }
  if (rest.length === 1 && b.t === 'timeline' && b.items.length > 1 && b.items.length < 7) {
    const n = b.items.length, gap = 20, cw = (IN - gap * (n - 1)) / n, put = (d, z, t, i, x, top) => { const o = { x, w: cw }; let h = d.say(b.steps ? String(i + 1) : t.when, { ...o, y: top, size: z * 1.3, font: 'head', bold: true, color: d.tone, lh: 1.15 }); const a = b.steps ? t.when : t.what, c = b.steps ? [t.what, t.text].filter(Boolean).join('. ') : t.text; h += 26 + d.say(a, { ...o, y: top + h + 26, size: z, bold: !!c, lh: 1.3 }); if (c) h += 4 + d.say(c, { ...o, y: top + h + 4, size: z * .92, color: d.soft, lh: 1.34 }); return h; };
    const dry = new Slide(look, true), z = [22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12].find(z => b.items.every((t, i) => put(dry, z, t, i, 0, 0) <= room));
    if (z) { const top = y + (room - Math.max(...b.items.map((t, i) => put(dry, z, t, i, 0, 0)))) * .35, big = Math.max(...b.items.map((t, i) => dry.say(b.steps ? String(i + 1) : t.when, { x: 0, w: cw, y: 0, size: z * 1.3, font: 'head', bold: true, lh: 1.15 }))); if (big < z * 1.3 * 1.15 * 1.5) { s.rect(M, top + big + 11, IN - cw + 4, 1.6, look.line); b.items.forEach((_, i) => s.dot(M + 5 + i * (cw + gap), top + big + 12, 5, s.tone)); } b.items.forEach((t, i) => put(s, z, t, i, M + i * (cw + gap), top)); return; }
  }
  if (rest.length === 1 && b.t === 'list' && b.items.length > 1 && b.items.length < 7 && b.items.every(i => i.blocks.length === 1 && i.blocks[0].t === 'p')) { // a few points: each gets a row of its own
    const n = b.items.length, put = (d, z, it, i, t) => d.say(it.blocks[0].runs, { x: M + 52, y: t, w: IN - 60, size: z, lh: 1.3 }), dry = new Slide(look, true), z = [28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16].find(z => b.items.reduce((a, it) => a + put(dry, z, it, 0, 0) + z * 1.2, 0) <= room);
    if (z) { const hs = b.items.map(it => put(dry, z, it, 0, 0)), pad = Math.min(z * 2.4, (room - hs.reduce((a, c) => a + c, 0)) / n); let t = y; b.items.forEach((it, i) => { if (i) s.rect(M, t, IN, 1, look.line); b.num ? s.say(String(b.start + i), { x: M, y: t + pad / 2, w: 44, size: z, font: 'head', bold: true, color: s.tone, lh: 1.3 }) : s.rect(M + 4, t + pad / 2 + z * .4, z * .5, z * .5, s.tone, look.art === 'tiles' || look.art === 'hills' ? 20 : 0); put(s, z, it, i, t + pad / 2); t += hs[i] + pad; }); return; }
  }
  if (rest.length === 1 && b.t === 'p' && short(b.runs) < 260) { const z = [32, 30, 28, 26, 24, 22].find(z => new Slide(look, true).say(b.runs, { x: M, y: 0, w: IN * .86, size: z, lh: 1.34 }) <= room) || 20; s.say(b.runs, { x: M, y: y + 10, w: IN * .86, size: z, lh: 1.34 }); return; }
  // Smaller headings make columns.
  const h3 = rest.filter(q => q.t === 'h').length;
  if ((h3 === 2 || h3 === 3) && rest[0].t === 'h') { const cols = []; for (const q of rest) q.t === 'h' ? cols.push([q]) : cols.at(-1).push(q); const gap = 40, cw = (IN - gap * (h3 - 1)) / h3, k = Math.min(...cols.map(c => fitting(look, c, cw, room, s.pics) || 0)); if (k) { cols.forEach((c, i) => { const x = M + i * (cw + gap); if (i) s.rect(x - gap / 2, y, 1, room * .92, look.line); flow(s, c, x, y, cw, k, room); }); return; } }
  // Words beside a chart or a table.
  const show = rest.find(q => q.t === 'chart' || q.t === 'table'), words = rest.filter(q => q !== show);
  if (show && words.length && (show.t === 'chart' || show.head.length < 4)) { const a = IN * .36, c = IN - a - 44, k = fitting(look, words, a, room, s.pics, 1.2), j = show.t === 'table' ? fitting(look, [show], c, room, s.pics, 1.2) : 1; if (k && j) { flow(s, words, M, y, a, k); flow(s, [show], M + a + 44, y, c, j, room); return; } }
  // A long list in two columns.
  if (rest.length === 1 && b.t === 'list' && b.items.length > 6) { const half = Math.ceil(b.items.length / 2), l = [{ ...b, items: b.items.slice(0, half) }, { ...b, start: (b.start || 1) + half, items: b.items.slice(half) }], cw = (IN - 44) / 2, k = Math.min(...l.map(x => fitting(look, [x], cw, room, s.pics) || 0)); if (k) { l.forEach((x, i) => flow(s, [x], M + i * (cw + 44), y, cw, k)); return; } }
  flow(s, rest, M, y, IN, fitting(look, rest, IN, room, s.pics) || .7, room);
}
function dark(s) { const l = s.look; if (l.light) return; s.bg = l.dark; s.ink = l.on; s.soft = l.onSoft; s.tone = ds.contrast(l.glow, l.dark) > 3 ? l.glow : l.on; }
function cover(s, { title, sub, blocks }, { meta }, pic) {
  dark(s); const { look } = s, words = blocks.filter(b => b.t === 'p'), w = pic ? IN * .5 : look.light ? IN * .86 : IN * .6; s.art = !pic; s.bare = true;
  if (pic) { const x = Math.round(W * .58); s.image(s.pics[pic.src], x, 0, W - x, H); }
  if (look.light && !pic) s.rect(M, 46, IN, 1.2, look.ink);
  let size = 58; while (size > 28 && (ds.wrap(title, w, size, look.head, true).length > (size > 44 ? 3 : 4) || ds.wrap(title, w, size, look.head, true).some(l => l.w > w + 1 || /^\S{0,2}$/.test(l.runs[0]?.text || '') && size > 44))) size -= 3;
  const under = [...(sub ? [{ runs: sub }] : meta.subtitle && !words.length ? [{ runs: ds.textRuns(meta.subtitle) }] : []), ...words.slice(0, 1).map(b => ({ runs: b.runs }))], by = [meta.author, meta.date].filter(Boolean).join('  ·  ') || (words[1] ? plain(words[1].runs) : '');
  const d = new Slide(look, true), a = d.say(title, { x: M, y: 0, w, size, font: 'head', bold: true, lh: 1.1 }), u = under.length ? 18 + d.text(under, { x: M, y: 0, w: w * .92, size: 20, lh: 1.42 }) : 0, y = Math.max(40, (H - a - u) * .46);
  s.say(title, { x: M, y, w, size, font: 'head', bold: true, lh: 1.1, even: true }); if (under.length) s.text(under, { x: M, y: y + a + 18, w: w * .92, size: 20, lh: 1.42, color: s.soft }); if (by) s.say(by, { x: M, y: H - 62, w, size: 14, color: s.soft });
}
function divider(s, { title, sub, blocks }, end) {
  dark(s); const { look } = s, w = IN * (look.light ? .8 : end ? .6 : .8); if (end) s.art = true; else if (!look.light && look.art !== 'bars') { s.bg = look.link; s.ink = '#ffffff'; s.soft = ds.mix('#ffffff', look.link, .15); s.tone = '#ffffff'; } else if (look.art === 'bars') { s.bg = look.ink; s.ink = '#ffffff'; s.soft = '#c9c5c1'; s.tone = look.accent; }
  if (look.light) s.rect(M, 46, IN, 1.2, look.ink); const z = [54, 50, 46, 42, 38, 34, 30].find(z => ds.wrap(title, w, z, look.head, true).length < 4) || 28, more = [...(sub ? [sub] : []), ...blocks.map(b => b.runs)], d = new Slide(look, true), a = d.say(title, { x: M, y: 0, w, size: z, font: 'head', bold: true, lh: 1.12 }), u = more.length ? 18 + d.text(more.map(runs => ({ runs })), { x: M, y: 0, w, size: 20 }) : 0, y = (H - a - u) * (end ? .46 : .62);
  s.bare = true; s.say(title, { x: M, y, w, size: z, font: 'head', bold: true, lh: 1.12, even: true }); if (more.length) s.text(more.map(runs => ({ runs })), { x: M, y: y + a + 18, w, size: 20, color: s.soft });
}
function quote(s, { title, blocks }) {
  dark(s); s.bare = true; const { look } = s, b = blocks[0], ps = b.t === 'quote' ? b.blocks.filter(x => x.runs).map(x => x.runs) : [b.runs]; let by = ps.length > 1 ? ps.pop() : null, runs = ps.flatMap((p, i) => i ? [{ text: '\n' }, ...p] : p);
  if (!by) { const l = runs.at(-1), m = l?.text.match(/^([^]*\S)\s*\n?\s+[—–]\s*([^—–]{3,80})$/); if (m) { runs = [...runs.slice(0, -1), { ...l, text: m[1] }]; by = [{ text: m[2] }]; } }
  const w = IN * .86, h = title ? 330 : 400, d = new Slide(look, true), z = [40, 36, 32, 29, 26, 23, 20].find(z => d.say(runs, { x: M, y: 0, w, size: z, font: 'head', lh: 1.28 }) < h) || 18, a = d.say(runs, { x: M, y: 0, w, size: z, font: 'head', lh: 1.28 }), y = (H - a - (by ? 48 : 0)) * .48;
  if (title) s.say(title, { x: M, y: 46, w: IN, size: 16, color: s.soft }); s.say(runs, { x: M, y, w, size: z, font: 'head', bold: true, even: true, lh: 1.28, color: look.light ? look.link : s.ink }); if (by) s.say(by.map((r, i) => i ? r : { ...r, text: r.text.replace(/^\s*[—–-]+\s*/, '') }), { x: M, y: y + a + 22, w, size: 17, color: s.soft });
}
// A slide with far too much on it becomes two, and so on.
function split(sl, look, pics) {
  const room = 340, one = sl.blocks.length === 1 && sl.blocks[0], rough = b => tallOf(look, b, sl.blocks.some(x => x.t === 'pic' && pics[x.src]) ? IN * .46 : IN, .77, pics);
  const words = sl.blocks.filter(b => b.t !== 'pic'), show = words.filter(b => /^(chart|table)$/.test(b.t)), side = show.length === 1 && words.length > 1 && rough(words.filter(b => b !== show[0])) < 130; if (!words.length || one?.t === 'chart' || side || rough(words) <= room * (one?.t === 'list' ? 1.9 : 1)) return [sl];
  let a, b;
  if (words.length > 1 && sl.blocks.length > 1) { let k = 1; while (k < sl.blocks.length - 1 && rough(sl.blocks.slice(0, k + 1)) <= room) k++; if (sl.blocks[k - 1].t === 'h' && k > 1) k--; a = sl.blocks.slice(0, k); b = sl.blocks.slice(k); }
  else { const q = words[0], half = l => Math.ceil(l.length / 2); if (q.t === 'list' && q.items.length > 1) { const k = half(q.items); a = [{ ...q, items: q.items.slice(0, k) }]; b = [{ ...q, start: (q.start || 1) + k, items: q.items.slice(k) }]; } else if (q.t === 'table' && q.rows.length > 1) { const k = half(q.rows); a = [{ ...q, rows: q.rows.slice(0, k) }]; b = [{ ...q, rows: q.rows.slice(k) }]; } else if (q.t === 'code' && q.text.includes('\n')) { const l = q.text.split('\n'), k = half(l); a = [{ ...q, text: l.slice(0, k).join('\n') }]; b = [{ ...q, text: l.slice(k).join('\n') }]; } else if (q.t === 'p') { const t = plain(q.runs).match(/[^.!?]+[.!?]*\s*/g) || []; if (t.length < 2) return [sl]; const k = half(t); a = [{ t: 'p', runs: [{ text: t.slice(0, k).join('') }] }]; b = [{ t: 'p', runs: [{ text: t.slice(k).join('') }] }]; } else return [sl]; if (sl.blocks.length > 1) a = [...a, ...sl.blocks.filter(x => x !== q)]; }
  return [...split({ ...sl, blocks: a }, look, pics), ...split({ ...sl, blocks: b, notes: [], again: true }, look, pics)];
}

const crops = new Map();
async function ready(p) { // PowerPoint and PDF get the picture already cut to its place
  const img = new Image; img.src = p.url; await img.decode(); const id = p.url;
  p.crop = (w, h) => { const key = id.length + id.slice(-60) + Math.round(w) + 'x' + Math.round(h); if (crops.has(key)) return crops.get(key); const k = Math.max(w / p.w, h / p.h), sw = w / k, sh = h / k, c = document.createElement('canvas'), z = Math.min(2, Math.max(1, 1 / k)); c.width = w * z; c.height = h * z; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, (p.w - sw) / 2, (p.h - sh) / 2, sw, sh, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', .88); if (crops.size > 40) crops.clear(); crops.set(key, u); return u; };
}
async function build(md, title, { look: name, pic, seed } = {}) {
  const r = ds.read(md, seed), look = name ? ds.lookOf(name, md, r.meta.accent) : r.look, [pics] = await Promise.all([gather(r.blocks, pic), ds.loadFonts(look)]);
  await Promise.all(Object.values(pics).filter(Boolean).map(ready));
  let list = cut(r.blocks); if (!list.length) list = [{ title: [{ text: title }], blocks: [], notes: [] }];
  if (list[0].blocks.length && !list[0].blocks.every(b => b.t === 'p' && short(b.runs) < 160 || b.t === 'pic')) { // a text that starts at once gets a first slide
    if (list[0].level === 1 && list.length > 1) list.splice(0, 1, { ...list[0], blocks: [] }, { title: null, blocks: list[0].blocks, notes: [] }); else list.unshift({ title: [{ text: r.meta.title || title }], blocks: [], notes: [], level: 1 });
  }
  const parts = list.flatMap((s, i) => i ? split(s, look, pics) : [s]);
  const slides = parts.map((sl, i) => { const s = new Slide(look); s.pics = pics; s.notes = sl.notes.join('\n\n'); s.title = sl.title ? plain(sl.title) : ''; layout(s, sl, { i, all: parts.length, meta: r.meta });
    if (!s.bare) { const side = sl.blocks.filter(b => b.t === 'pic' && pics[b.src]).length === 1; s.say([{ text: String(i + 1) }], { x: side ? M : W - M - 60, y: 508, w: 60, size: 11, align: side ? 'left' : 'right', color: s.soft }); if (!side) s.say([{ text: r.meta.footer || (list[0].title ? plain(list[0].title) : title).slice(0, 90) }], { x: M, y: 508, w: IN * .8, size: 11, color: s.soft }); }
    return s; });
  return { look, slides, more: parts.length - list.length };
}
const back = (s, look) => s.art ? ds.art(look, W, H, s.title) : [{ k: 'rect', x: 0, y: 0, w: W, h: H, fill: s.bg }];
// What the AI is told after it made a presentation.
export async function check(md, title, opts) { const { slides, more } = await build(md, title, opts); return `It has ${slides.length} slides.${more ? ` ${more === 1 ? 'One slide' : more + ' slides'} had too much text and went on to a new slide.` : ''}`; }

export async function makeDeck(md, title, opts) {
  const [{ look, slides }, p] = await Promise.all([build(md, title, opts), pdfMake()]);
  return new Blob([await p.createPdf({ info: { title, creator: 'Olad' }, pageSize: { width: W, height: H }, pageMargins: 0, defaultStyle: { font: 'Inter', fontFeatures: { ccmp: false } }, content: slides.map((s, i) => ({ svg: ds.svg([...back(s, look), ...s.shapes], W, H), width: W, ...(i ? { pageBreak: 'before' } : {}) })) }).getBlob()], { type: 'application/pdf' });
}

// A chart that can be edited in PowerPoint.
export function putChart(p, d, look, at, size = 15) {
  const c = h => h.slice(1).toUpperCase(), pie = d.kind === 'donut', many = d.series.length > 1, n = d.series[0].v.length, unit = d.unit.replace(/"/g, ''), pre = unit.match(/^([₦$€£₵¥₹])\s*(\w*)$/), code = !unit ? '#,##0.##' : pre ? `"${pre[1]}"#,##0.##"${pre[2]}"` : `#,##0.##"${unit === '%' ? '' : ' '}${unit}"`, whole = d.series.every(z => z.v.every(Number.isInteger)), form = whole ? code.replace('.##', '') : code, words = { fontFace: (look.body && look.office ? look.body : 'Calibri'), color: c(look.ink) };
  const colors = pie ? d.labels.map((_, i) => i < 4 ? look.series[i % look.series.length] : ds.mix(look.ink, look.paper || '#ffffff', i === 4 ? .5 : .7)) : look.series;
  p.addChart(pie ? 'doughnut' : d.kind, d.series.map((z, i) => ({ name: z.name || d.title || 'Series ' + (i + 1), labels: d.labels, values: z.v })), { ...at, chartColors: (pie || many ? colors : colors.slice(0, 1)).map(c), showLegend: pie || many, legendPos: pie ? 'r' : 't', legendFontSize: size, legendFontFace: words.fontFace, legendColor: words.color, altText: d.title || 'Chart',
    ...(pie ? { holeSize: 62, showPercent: true, showValue: false, dataLabelColor: 'FFFFFF', dataLabelFontSize: size - 1, dataLabelFontFace: words.fontFace, dataBorder: { pt: 1.5, color: c(look.paper || '#ffffff') } } : { barDir: d.kind === 'bar' && n > 9 ? 'bar' : 'col', barGapWidthPct: 45, lineSize: 2.5, lineDataSymbolSize: 7, showValue: n * d.series.length <= 12, dataLabelFormatCode: form, dataLabelFontSize: size - 1, dataLabelFontBold: true, dataLabelFontFace: words.fontFace, dataLabelColor: words.color, ...(d.kind === 'line' ? { dataLabelPosition: 't' } : { dataLabelPosition: 'outEnd' }), catAxisLabelFontFace: words.fontFace, catAxisLabelFontSize: size - 1, catAxisLabelColor: words.color, ...(d.kind === 'bar' && n > 9 ? { catAxisOrientation: 'maxMin' } : {}), valAxisHidden: n * d.series.length <= 12, valAxisLabelFontSize: Math.max(8, size - 4), valAxisLabelFontFace: words.fontFace, valAxisLabelColor: c(look.soft), valAxisLabelFormatCode: form, valGridLine: n * d.series.length <= 12 ? { style: 'none' } : { color: c(look.line), size: .5 }, catGridLine: { style: 'none' } }) });
}

export async function makeSlides(md, title, opts) {
  const [{ look, slides }, Pptx] = await Promise.all([build(md, title, opts), script('/vendor/pptxgen.bundle.js', 'PptxGenJS')]), x = new Pptx, c = h => h.slice(1).toUpperCase(), q = v => v / 72, FACE = { head: look.office[0], sub: look.office[0], body: look.office[1] };
  x.defineLayout({ name: 'WIDE', width: q(W), height: q(H) }); x.layout = 'WIDE'; x.title = title; x.company = x.author = 'Olad'; x.theme = { headFontFace: FACE.head, bodyFontFace: FACE.body };
  for (const s of slides) {
    const p = x.addSlide(); p.background = { color: c(s.bg) };
    if (s.art) { const b = await ds.png(back(s, look), W, H, 2); p.background = { data: await new Promise(ok => { const r = new FileReader; r.onload = () => ok(r.result); r.readAsDataURL(b); }) }; }
    for (const o of s.real) {
      const at = { x: q(o.x), y: q(o.y), w: q(o.w), h: q(o.h) };
      if (o.t === 'rect') p.addShape(o.r ? 'roundRect' : 'rect', { ...at, h: Math.max(at.h, .008), fill: { color: c(o.fill) }, line: { type: 'none' }, ...(o.r ? { rectRadius: Math.min(q(o.r), at.h / 2) } : {}) });
      else if (o.t === 'dot') p.addShape('ellipse', { x: q(o.x - o.r), y: q(o.y - o.r), w: q(o.r * 2), h: q(o.r * 2), fill: { color: c(o.fill) }, line: { type: 'none' } });
      else if (o.t === 'image') p.addImage({ data: o.url, ...at });
      else if (o.t === 'text') {
        const runs = o.paras.flatMap((a, i) => { const l = a.runs.filter(r => r.text), n = l.length; return l.map((r, j) => ({ text: r.text.replace(ds.EMOJI, ''), options: { bold: !!(r.b || o.bold), italic: !!r.i, ...(r.code ? { fontFace: 'Consolas' } : {}), ...(r.s ? { strike: 'sngStrike' } : {}), ...(r.href ? { hyperlink: { url: r.href }, color: c(s.tone) } : {}), ...(!j && a.bullet ? { bullet: a.bullet === '•' ? { indent: o.size * 1.1, color: c(s.tone) } : { type: 'number', startAt: parseInt(a.bullet) || 1, indent: o.size * 1.3, color: c(s.tone) }, indentLevel: a.deep || 0 } : {}), ...(!j && i ? { paraSpaceBefore: o.size * o.gap } : {}), breakLine: j === n - 1 && i < o.paras.length - 1 } })); });
        if (runs.length) p.addText(runs, { ...at, w: at.w + .06, h: at.h + .04, margin: 0, fontFace: FACE[o.font], fontSize: +o.size.toFixed(1), color: c(o.color), align: o.align, valign: 'top', lineSpacingMultiple: +(o.lh / 1.21).toFixed(2), fit: 'shrink' });
      } else if (o.t === 'table') p.addTable([o.b.head, ...o.b.rows].map((r, k) => r.map((cell, i) => ({ text: cell.length ? cell.map(z => ({ text: z.text, options: { bold: !!z.b || !k, italic: !!z.i } })) : '', options: { align: o.num[i] ? 'right' : 'left', valign: 'middle', color: k ? c(s.ink) : 'FFFFFF', ...(k ? {} : { fill: { color: c(look.art === 'bars' || look.light ? look.ink : look.dark) } }), border: [{ type: 'none' }, { type: 'none' }, k ? { type: 'solid', pt: .75, color: c(look.line) } : { type: 'none' }, { type: 'none' }] } }))), { x: at.x, y: at.y, w: at.w, colW: o.cols.map(q), rowH: o.heights.map(q), fontFace: FACE.body, fontSize: +o.size.toFixed(1), margin: [.03, q(o.size * .6), .03, q(o.size * .6)] });
      else if (o.t === 'chart') putChart(p, o.c, { ...look, ink: s.ink, soft: s.soft, body: FACE.body }, at);
    }
    if (s.notes) p.addNotes(s.notes);
  }
  return new Blob([await x.write({ outputType: 'blob' })], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}
