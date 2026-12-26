// Makes and reads documents. The libraries in /vendor are big, so each is loaded only when it is first needed.
import { parse, plain } from './md.js';
import { toImage, dataUrl } from './files.js';

const loaded = {};
const script = (src, name) => loaded[src] ??= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = src;
  s.onload = () => ok(window[name]); s.onerror = () => { delete loaded[src]; s.remove(); no(new Error('load')); };
  document.head.append(s);
});
export const titleOf = (md, or = 'Document') => { const h = parse(md).find(b => b.t === 'h'); return (h ? plain(h.runs) : or).replace(/\s+/g, ' ').trim().slice(0, 80) || 'Document'; };
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{FE0F}\u{200D}\u{20E3}]/gu, SYMBOLS = /([\u2190-\u22ff\u2300-\u27bf]+)/;
// The PDF fonts cover Latin (with Yoruba, Hausa and Igbo letters), Greek and Cyrillic.
export const pdfCanWrite = md => !/[\u0590-\u10ff\u1100-\u11ff\u1200-\u137f\u1780-\u17ff\u2e80-\ud7ff\uf900-\ufaff]/.test(md);

/* PDF */
async function pdfMake() {
  const p = await script('/vendor/pdfmake.min.js', 'pdfMake'), f = n => new URL('/fonts/' + n + '.ttf', location).href;
  p.setUrlAccessPolicy?.(u => u.startsWith(location.origin + '/'));
  const mono = f('DejaVuSansMono');
  p.addFonts({ Doc: { normal: f('NotoSans_400Regular'), bold: f('NotoSans_700Bold'), italics: f('NotoSans_400Regular_Italic'), bolditalics: f('NotoSans_700Bold_Italic') }, Mono: { normal: mono, bold: mono, italics: mono, bolditalics: mono } });
  return p;
}
const pdfRuns = (runs, extra = {}) => runs.flatMap(r => r.text.normalize('NFC').replace(EMOJI, '').split(SYMBOLS).filter(Boolean).map(text => {
  const o = { text, ...extra };
  if (r.b) o.bold = true;
  if (r.i) o.italics = true;
  if (r.s) o.decoration = 'lineThrough';
  if (r.code || SYMBOLS.test(text)) o.font = 'Mono';
  if (r.code) { o.fontSize = 9.5; o.background = '#eef0f6'; }
  if (r.href) { o.link = r.href; o.color = '#2a3fe0'; }
  return o;
}));
const HSIZE = [0, 22, 16, 13, 11.5, 11, 11];
const pdfBlocks = blocks => blocks.map((b, i) => {
  if (b.t === 'h') return { text: pdfRuns(b.runs, { bold: true }), fontSize: HSIZE[b.n], lineHeight: 1.2, margin: [0, i ? 12 : 0, 0, 5], headlineLevel: 1 };
  if (b.t === 'hr') return { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 483, y2: 0, lineWidth: .7, lineColor: '#d4d7e3' }], margin: [0, 6, 0, 12] };
  if (b.t === 'code') return { table: { widths: ['*'], body: [[{ text: b.text.replace(/\t/g, '  ').replace(EMOJI, '') || ' ', font: 'Mono', fontSize: 8.5, preserveLeadingSpaces: true, lineHeight: 1.3 }]] }, layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => '#f3f4f9', paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 8, paddingBottom: () => 8 }, margin: [0, 2, 0, 10] };
  if (b.t === 'quote') return { table: { widths: ['*'], body: [[{ stack: pdfBlocks(b.blocks), color: '#555b73' }]] }, layout: { hLineWidth: () => 0, vLineWidth: n => n ? 0 : 2, vLineColor: () => '#c4c9da', paddingLeft: () => 12 }, margin: [0, 2, 0, 8] };
  if (b.t === 'table') return { table: { headerRows: 1, widths: b.head.map(() => b.head.length > 4 ? '*' : 'auto'), body: [b.head.map(c => ({ text: pdfRuns(c, { bold: true }) })), ...b.rows.map(r => r.map(c => ({ text: pdfRuns(c) })))] }, layout: { hLineWidth: () => .7, vLineWidth: () => 0, hLineColor: () => '#d4d7e3', fillColor: n => n ? null : '#f3f4f9', paddingTop: () => 5, paddingBottom: () => 5, paddingLeft: () => 8, paddingRight: () => 8 }, fontSize: 10, margin: [0, 4, 0, 12] };
  if (b.t === 'list') return { [b.num ? 'ol' : 'ul']: b.items.map(it => { const s = pdfBlocks(it.blocks); if (it.box && s[0]) s[0].text = [{ text: it.box, font: 'Mono' }, ...(s[0].text || [])]; return { stack: s.map(x => ({ ...x, margin: [0, 0, 0, 3] })) }; }), ...(b.num ? { start: b.start } : {}), margin: [0, 0, 0, 8] };
  return { text: pdfRuns(b.runs), margin: [0, 0, 0, 8] };
});
const asPicture = async blob => { const p = await toImage(blob, blob.type === 'image/png' ? 'image/png' : 'image/jpeg'); return { url: await dataUrl(p), w: p.w, h: p.h, blob: p }; };
const fit = (p, w, h) => { const k = Math.min(1, w / p.w, h / p.h); return [p.w * k, p.h * k]; };

export async function makePdf(md, title, pictures = []) {
  const p = await pdfMake(), content = pdfBlocks(parse(md));
  for (const [i, b] of pictures.entries()) { const q = await asPicture(b), [w, h] = fit(q, 483, 720); content.push({ image: q.url, width: w, height: h, alignment: 'center', ...(i || md ? { pageBreak: 'before' } : {}) }); }
  const doc = {
    info: { title }, pageSize: 'A4', pageMargins: [56, 56, 56, 60], content, defaultStyle: { font: 'Doc', fontFeatures: { ccmp: false }, fontSize: 11, lineHeight: 1.35, color: '#14172b' },
    footer: (n, all) => all > 1 && md ? { text: `${n} / ${all}`, alignment: 'center', fontSize: 8.5, color: '#8a90a8', margin: [0, 22, 0, 0] } : null,
    pageBreakBefore: (n, q) => n.headlineLevel === 1 && !!n.startPosition && n.startPosition.verticalRatio > .92,
  };
  return new Blob([await p.createPdf(doc).getBlob()], { type: 'application/pdf' });
}

/* Word */
export async function makeWord(md, title, pictures = []) {
  const d = await script('/vendor/docx.min.js', 'docx'), numbering = [];
  const text = (r, extra = {}) => {
    const base = { bold: r.b, italics: r.i, strike: r.s, ...(r.code ? { font: 'Consolas', shading: { type: 'clear', fill: 'EEF0F6' } } : {}), ...extra };
    const t = r.text.split('\n').map((x, i) => new d.TextRun({ text: x, break: i ? 1 : 0, ...base, ...(r.href ? { style: 'Hyperlink' } : {}) }));
    return r.href ? [new d.ExternalHyperlink({ children: t, link: r.href })] : t;
  };
  const line = { style: 'single', size: 4, color: 'D4D7E3' }, none = { style: 'none', size: 0, color: 'auto' };
  const blocks = (bs, o = {}) => bs.flatMap(b => {
    if (b.t === 'h') return [new d.Paragraph({ heading: 'Heading' + b.n, children: b.runs.flatMap(r => text(r)), ...o })];
    if (b.t === 'hr') return [new d.Paragraph({ border: { bottom: { ...line, space: 1 } } })];
    if (b.t === 'code') return b.text.split('\n').map(l => new d.Paragraph({ spacing: { after: 0 }, shading: { type: 'clear', fill: 'F3F4F9' }, children: [new d.TextRun({ text: l || ' ', font: 'Consolas', size: 18 })] })).concat(new d.Paragraph({}));
    if (b.t === 'quote') return blocks(b.blocks, { indent: { left: 360 }, border: { left: { style: 'single', size: 12, color: 'C4C9DA', space: 10 } } });
    if (b.t === 'table') {
      const cell = (c, head) => new d.TableCell({ margins: { top: 80, bottom: 80, left: 120, right: 120 }, ...(head ? { shading: { type: 'clear', fill: 'F3F4F9' } } : {}), children: [new d.Paragraph({ spacing: { after: 0 }, children: c.flatMap(r => text(r, head ? { bold: true } : {})) })] });
      return [new d.Table({ width: { size: 100, type: 'pct' }, borders: { top: line, bottom: line, left: none, right: none, insideHorizontal: line, insideVertical: none }, rows: [new d.TableRow({ tableHeader: true, children: b.head.map(c => cell(c, true)) }), ...b.rows.map(r => new d.TableRow({ children: r.map(c => cell(c)) }))] }), new d.Paragraph({})];
    }
    if (b.t === 'list') {
      const level = o.level ?? 0; let ref;
      if (b.num) { ref = 'n' + numbering.length; numbering.push({ reference: ref, levels: Array.from({ length: 9 }, (_, i) => ({ level: i, format: 'decimal', text: `%${i + 1}.`, start: i === level ? b.start : 1, alignment: 'start', style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } } })) }); }
      return b.items.flatMap(it => {
        const [f, ...rest] = it.blocks, first = f?.t === 'p' ? f.runs : [], more = f?.t === 'p' ? rest : it.blocks, at = Math.min(level, 8);
        return [new d.Paragraph({ spacing: { after: 60 }, ...(ref ? { numbering: { reference: ref, level: at } } : { bullet: { level: at } }), children: [...(it.box ? [new d.TextRun(it.box)] : []), ...first.flatMap(r => text(r))] }),
          ...more.flatMap(x => blocks([x], x.t === 'list' ? { level: level + 1 } : { indent: { left: 720 * (at + 1) } }))];
      });
    }
    return [new d.Paragraph({ children: b.runs.flatMap(r => text(r)), ...o, level: undefined })];
  });
  const children = blocks(parse(md));
  for (const b of pictures) { const q = await asPicture(b), [w, h] = fit(q, 600, 860); children.push(new d.Paragraph({ children: [new d.ImageRun({ type: q.blob.type === 'image/png' ? 'png' : 'jpg', data: await q.blob.arrayBuffer(), transformation: { width: Math.round(w), height: Math.round(h) } })] })); }
  const head = (size, before) => ({ run: { size, bold: true, color: '14172B', font: 'Calibri' }, paragraph: { spacing: { before, after: 100 }, keepNext: true } });
  const doc = new d.Document({ title, creator: 'Olad', numbering: { config: numbering }, styles: { default: { document: { run: { font: 'Calibri', size: 22 }, paragraph: { spacing: { after: 140, line: 288 } } }, heading1: head(44, 0), heading2: head(32, 280), heading3: head(26, 220), heading4: head(24, 180), heading5: head(22, 160), heading6: head(22, 160) } }, sections: [{ children }] });
  return d.Packer.toBlob(doc);
}
export const make = (fmt, md, title, pictures) => (fmt === 'word' ? makeWord : makePdf)(md, title, pictures);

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
