// Text that is written in Markdown gets its design from the AI too. The app sends the AI an outline, the AI answers with
// CSS and a drawing for the cover, and this puts the text, word for word, into the HTML that free.js lays out.
// There are no ready looks: without an answer from the AI, a file is plain black on white.
import { plain, esc, html } from './md.js';
import * as ds from './design.js';

const runs = r => html([{ t: 'p', runs: r }]).slice(3, -4), short = b => plain(b).length;
function block(b, up) {
  if (b.t === 'h') { const n = Math.max(2, Math.min(4, b.n + up)); return `<h${n}>${runs(b.runs)}</h${n}>`; }
  if (b.t === 'chart') return `<chart type="${b.kind}">${esc([b.title && 'title: ' + b.title, b.unit && 'unit: ' + b.unit, ...(b.series.length > 1 ? ['labels: ' + b.labels.map(l => l.replace(/\|/g, '/')).join(' | '), ...b.series.map((s, i) => `${(s.name || 'Series ' + (i + 1)).replace(/[:|]/g, ' ')}: ${s.v.join(' | ')}`)] : b.labels.map((l, i) => `${l.replace(/[:|]/g, ' ')}: ${b.series[0].v[i]}`))].filter(Boolean).join('\n'))}</chart>`;
  if (b.t === 'stats') return `<div class="stats">${b.items.map(s => `<div class="stat"><b>${esc(s.value)}</b><span>${esc(s.label)}</span>${s.change ? `<small>${esc(s.change)}</small>` : ''}</div>`).join('')}</div>`;
  if (b.t === 'timeline') return (one => `<div class="${one}s">${b.items.map((s, i) => { const [k, t, x] = b.steps ? [i + 1, s.when, [s.what, s.text]] : [s.when, s.what, [s.text]]; return `<div class="${one}"><b>${esc(String(k))}</b><div><strong>${esc(t)}</strong>${x.filter(Boolean).map(q => `<p>${esc(q)}</p>`).join('')}</div></div>`; }).join('')}</div>`)(b.steps ? 'step' : 'time');
  if (b.t === 'note') return `<div class="note">${b.label ? `<strong>${esc(b.label)}</strong>` : ''}${b.blocks.map(x => block(x, up)).join('')}</div>`;
  if (b.t === 'pic') return `<figure><img src="picture${b.src}" alt="${esc(b.alt)}">${b.alt ? `<figcaption>${esc(b.alt)}</figcaption>` : ''}</figure>`;
  if (b.t === 'table') { const num = b.head.map((_, i) => b.rows.length && b.rows.every(r => { const t = plain(r[i] || []).trim(); return !t || /\d/.test(t) && /^[^\p{L}]*(?:NGN|USD|GHS|KES)?[^\p{L}]*(?:[a-z%]{0,3})$/u.test(t); })), cell = (t, c, i) => `<${t}${num[i] ? ' class="num"' : ''}>${runs(c || [])}</${t}>`; return `<table><thead><tr>${b.head.map((c, i) => cell('th', c, i)).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr${/^(sub ?)?total|^balance|^amount due/i.test(plain(r[0] || [])) ? ' class="sum"' : ''}>${b.head.map((_, i) => cell('td', r[i], i)).join('')}</tr>`).join('')}</tbody></table>`; }
  if (b.t === 'quote') return `<blockquote>${b.blocks.map(x => block(x, up)).join('')}</blockquote>`;
  if (b.t === 'break') return '';
  return html([b]);
}

/* ---- Cutting a text into slides ---- */
const note = b => b.t === 'p' && /^\s*\W{0,3}(speaker )?notes?\W{0,3}:/i.test(plain(b.runs)), size = b => ({ chart: 520, pic: 520, stats: 260, table: 60 * ((b.rows?.length || 0) + 1), list: 0 }[b.t] ?? 0) + (/^(chart|pic|stats|table)$/.test(b.t) ? 0 : ds.wordsOf([b]).length + 45 * (b.items?.length || 1));
function cut(blocks) {
  const rules = blocks.filter(b => /^(hr|break)$/.test(b.t)).length, out = [], start = () => { out.push({ title: null, blocks: [], notes: [] }); return out.at(-1); }; let s = start(), said = false;
  for (const b of blocks) {
    if (/^(hr|break)$/.test(b.t)) { if (s.title || s.blocks.length) s = start(); said = false; continue; }
    if (b.t === 'h' && b.n < 3) {
      if (rules > 1 && s.title && b.n > s.level && !s.blocks.length) { s.sub = b.runs; continue; }
      if (s.title || s.blocks.length) { s = start(); said = false; } s.title = b.runs.map(r => ({ ...r, b: false, i: false, text: r.text.replace(/^slide \d+\s*[:.–-]\s*/i, '') })); s.level = b.n; continue;
    }
    if (note(b)) { said = true; s.notes.push(plain(b.runs).replace(/^\s*\W{0,3}(speaker )?notes?\W{0,3}:\W{0,3}\s*/i, '')); continue; }
    if (said && b.t === 'p') s.notes.push(plain(b.runs)); else s.blocks.push(b);
  }
  // A slide with far too much on it becomes two, and so on.
  const split = s => { if (s.blocks.reduce((a, b) => a + size(b), 0) < 1150) return [s]; let a, b; if (s.blocks.length > 1) { let k = 1, n = size(s.blocks[0]); while (k < s.blocks.length - 1 && n + size(s.blocks[k]) < 1000) n += size(s.blocks[k++]); if (k > 1 && s.blocks[k - 1].t === 'h') k--; a = s.blocks.slice(0, k); b = s.blocks.slice(k); }
    else { const q = s.blocks[0], key = q.items ? 'items' : q.rows ? 'rows' : ''; if (key && q[key].length > 1) { const k = Math.ceil(q[key].length / 2); a = [{ ...q, [key]: q[key].slice(0, k) }]; b = [{ ...q, [key]: q[key].slice(k), ...(q.num ? { start: (q.start || 1) + k } : {}) }]; }
      else if (q.t === 'p') { const l = plain(q.runs).match(/[^.!?]+[.!?]*\s*/g) || []; if (l.length < 2) return [s]; const k = Math.ceil(l.length / 2); a = [{ ...q, runs: [{ text: l.slice(0, k).join('') }] }]; b = [{ ...q, runs: [{ text: l.slice(k).join('') }] }]; } else return [s]; }
    return [...split({ ...s, blocks: a }), ...split({ ...s, blocks: b, notes: [] })]; };
  return out.filter(s => s.title || s.blocks.length).flatMap(split);
}

/* ---- The HTML ---- */
// Weak rules (:where) that only keep things in their place. Every rule of the AI wins over them.
const BASE = {
  both: ':where(h1,h2,h3,h4){margin:0;line-height:1.15}:where(p){margin:0}:where(ul,ol){margin:0;padding-left:1.3em}:where(li){margin:.35em 0}:where(.cover){display:flex;flex-direction:column;justify-content:center;overflow:hidden}:where(.cover .art){position:absolute;inset:0;width:100%;height:100%}:where(.cover .words){position:relative;max-width:78%}:where(.sub){font-size:20px;margin:16px 0 0}:where(.by){font-size:14px;margin:24px 0 0}:where(table){width:100%;border-collapse:collapse}:where(th,td){text-align:left;padding:8px 10px;border-bottom:1px solid #d5d8df;vertical-align:top}:where(.num){text-align:right;white-space:nowrap}:where(.sum){font-weight:700}:where(.stats){display:flex;gap:28px}:where(.stat){flex:1}:where(.stat b){display:block;font-size:40px;line-height:1.1}:where(.stat span,.stat small){display:block}:where(.step,.time){display:flex;gap:18px;margin:0 0 12px}:where(.step>b){flex:none;min-width:36px}:where(.time>b){flex:none;width:110px}:where(.note){padding:14px 18px;border-left:4px solid currentColor}:where(blockquote){margin:0;font-style:italic}:where(figure){margin:0}:where(figure img){display:block;max-height:420px}:where(figcaption){font-size:13px}:where(pre){white-space:pre-wrap;font-size:13px;margin:0}',
  deck: ':where(.slide){display:flex;flex-direction:column;gap:30px;font-size:22px}:where(h1){font-size:56px}:where(h2){font-size:36px}:where(h3){font-size:22px}:where(.body){flex:1;display:flex;flex-direction:column;gap:18px;min-height:0}:where(.has-stats .body,.has-chart .body,.has-table .body,.two .body,.quote .body){justify-content:center}:where(.part .body){flex:none}:where(.part){justify-content:center}:where(.part h2){font-size:52px}:where(.two .body){flex-direction:row;align-items:center;gap:40px}:where(.two .body>*){flex:1;min-width:0}:where(.nr){position:absolute;right:56px;bottom:20px;font-size:12px}:where(chart){height:320px;width:100%}:where(.quote blockquote){font-size:34px}',
  page: ':where(.text,.cover){font-size:14.5px;line-height:1.6}:where(h1){font-size:44px}:where(h2){font-size:26px;margin:32px 0 10px}:where(h3){font-size:18px;margin:22px 0 6px}:where(h4){font-size:15px;margin:16px 0 4px}:where(.top){margin:0 0 28px}:where(.text>p,.text>ul,.text>ol,.text>pre){margin:0 0 12px}:where(.text>table,.text>chart,.text>.stats,.text>.steps,.text>.times,.text>.note,.text>blockquote,.text>figure){margin:18px 0 22px}',
};
export function wear(md, dress = '', deck, title = 'Document') {
  const { meta, blocks: all } = ds.read(md), svg = (dress.match(/<svg\b[^]*?<\/svg>/i) || [''])[0].replace(/<svg\b/i, '<svg class="art" preserveAspectRatio="xMidYMid slice"'), css = [...dress.matchAll(/<style[^>]*>([^]*?)<\/style>/gi)].map(m => m[1]).join('\n'), by = [meta.author, meta.date].filter(Boolean).join(' · '), sub = meta.subtitle && ds.textRuns(meta.subtitle);
  const words = (t, s, more = '') => `<div class="words"><h1>${runs(t)}</h1>${s ? `<p class="sub">${runs(s)}</p>` : ''}${more}${by ? `<p class="by">${esc(by)}</p>` : ''}</div>`, page = body => `<style>${BASE.both}${BASE[deck ? 'deck' : 'page']}</style><style>${css}</style>${body}`;
  if (deck) {
    const list = cut(all), first = list[0], small = first && first.blocks.every(b => b.t === 'p' && short(b.runs) < 200); if (!first || !first.title || !small) { const t = meta.title ? [{ text: meta.title }] : first?.level === 1 && first.title || [{ text: title }]; if (first?.level === 1 && first.title && list.length > 1 || !first?.blocks.length && first) first.title = null; list.unshift({ title: t, blocks: [], notes: [] }); }
    const say = s => s.notes.length ? `<aside class="notes">${esc(s.notes.join('\n\n'))}</aside>` : '', shown = list.filter((s, i) => !i || s.title || s.blocks.length);
    return page(shown.map((s, i) => {
      if (!i) return `<section class="slide cover">${svg}${words(s.title, s.sub || sub, s.blocks.map(b => `<p class="sub">${runs(b.runs)}</p>`).join(''))}${say(s)}</section>`;
      const nr = `<span class="nr">${i + 1}</span>`, b = s.blocks, wide = b.filter(x => /^(chart|pic|table)$/.test(x.t)), part = b.length === 0 || b.length === 1 && b[0].t === 'p' && short(b[0].runs) < 90, quote = b.length === 1 && b[0].t === 'quote';
      // Something to look at stands beside its words.
      const two = wide.length === 1 && b.length > 1 && wide[0].head?.length !== 0 && !(wide[0].head?.length > 4), body = two ? `${(l => `<div>${l.map(x => block(x, 0)).join('')}</div>`)(b.filter(x => x !== wide[0]))}${block(wide[0], 0)}` : b.map(x => block(x, 0)).join('');
      return `<section class="slide ${part ? 'part' : quote ? 'quote' : s.title ? 'v' + (i % 3 + 1) : 'v1'}${two ? ' two' : ''}${b[0] && !two && b.length === 1 ? ' has-' + b[0].t : ''}">${s.title ? `<h2>${runs(s.title)}</h2>` : ''}${s.sub ? `<p class="sub">${runs(s.sub)}</p>` : ''}${body ? `<div class="body">${body}</div>` : ''}${nr}${say(s)}</section>`;
    }).join(''));
  }
  const blocks = all.filter((b, i) => b.t !== 'hr' || !/^(h|hr)$/.test(all[i + 1]?.t || 'h')), t = blocks[0]?.t === 'h' && blocks[0].n === 1 ? blocks.shift().runs : meta.title ? [{ text: meta.title }] : null, n = ds.wordsOf(blocks).split(/\s+/).length, cover = t && !ds.is.no(meta.cover) && (ds.is.yes(meta.cover) || n > 900 && blocks.filter(b => b.t === 'h').length > 3);
  const parts = [[]]; for (const b of blocks) b.t === 'break' ? parts.push([]) : parts.at(-1).push(b); const up = blocks.some(b => b.t === 'h' && b.n === 1) ? 1 : 0;
  const text = parts.filter((p, i) => p.length || !i).map((p, i) => `<section class="text">${t && !cover && !i ? `<header class="top">${words(t, sub)}</header>` : ''}${p.map(b => block(b, up)).join('')}</section>`).join('');
  return page((cover ? `<section class="cover">${svg}${words(t, sub)}</section>` : '') + text);
}

/* ---- What the AI is asked ---- */
export function ask(md, deck, title, before = '') {
  const { blocks } = ds.read(md), src = wear(md, '', deck, title), has = [...new Set([...src.replace(/<style>[^]*?<\/style>/g, '').matchAll(/<(\w+)(?: class="([\w -]+)")?/g)].map(m => m[2] ? `${m[1]}.${m[2].split(' ').join('.')}` : m[1]))].filter(x => !/^(strong|em|br|a|aside)/.test(x)).slice(0, 60), old = [...new Set(before.match(/#[0-9a-f]{6}\b/gi) || [])].slice(0, 8), outline = blocks.filter(b => b.t === 'h').slice(0, 30).map(b => '- ' + plain(b.runs).slice(0, 100)).join('\n');
  return `You are a graphic designer. Design this ${deck ? 'presentation' : 'document'}. The words are finished and the app puts them in, so do not write them again. Answer with only one <style> with CSS${src.includes('class="slide cover"') || src.includes('class="cover"') ? ', and after it one inline <svg> drawing for the cover' : ''}. Nothing else.

Title: ${title}
${outline ? `Parts:\n${outline}\n` : ''}How it starts: """${ds.wordsOf(blocks).slice(0, 900)}"""

Make a design that belongs to this subject and no other: its own colours, fonts, backgrounds, lines and shapes. A letter, contract or CV stays calm and light.${old.length ? ` It must look clearly different from the design before, which used ${old.join(', ')}.` : ''}

${deck ? 'Each slide is a <section class="slide"> of 960 by 540 px. The first is .cover (its words are in .words, above the drawing svg.art), a title alone is .part, a quote is .quote, and the others take turns as .v1, .v2 and .v3: give these three different layouts and backgrounds. A slide with .two has words and a chart, table or picture side by side. The text is in .body, the slide number in .nr. Titles 32 to 64 px, text 18 px or more.' : 'The paper is A4, 794 px wide. The text is in <section class="text">, whose pages follow by themselves, so give it no height. The title is in .top, or on a page of its own, section.cover of 794 by 1123 px, with its words in .words above the drawing svg.art. Text 13 to 16 px.'}
Elements in it: ${has.join(', ')}.${src.includes('class="time"') ? ' The <b> of a .time holds a date or a month, so it needs room.' : ''}
${src.includes('<chart') ? 'A chart takes its colours from "color" (its words) and "--c1", "--c2", "--c3" (its bars and lines), set on "chart".\n' : ''}Set the background and the colour of words on each kind of section, with strong contrast. ::before, ::after, gradients, borders and grid work. Files from the internet and animations do not. Fonts: Inter, Plus Jakarta Sans, Space Grotesk, Montserrat, Nunito, Josefin Sans, Oswald, Anton, Playfair Display, Noto Serif Display, Cormorant Garamond, Lora, Noto Serif, Dancing Script. The drawing has a viewBox of ${deck ? '0 0 960 540' : '0 0 794 1123'}, no words in it, and leaves the place of the title calm.`;
}
// The design in the answer, or nothing when there is none.
export function design(reply) {
  const t = String(reply || '').replace(/<think>[^]*?<\/think>/gi, ''), css = [...t.matchAll(/<style[^>]*>([^]*?)(?:<\/style>|$)/gi)].map(m => m[1]).join('\n') || (t.match(/```css\s*\n([^]*?)(?:\n```|$)/i) || [])[1] || '', svg = (t.match(/<svg\b[^]*?<\/svg>/i) || [''])[0];
  return (css.match(/\{[^{}]*:[^{}]*\}/g) || []).length > 2 && /#[0-9a-f]{3}|rgb|hsl|oklch/i.test(css) ? `<style>${css.trim()}</style>${svg}`.slice(0, 60000) : '';
}
