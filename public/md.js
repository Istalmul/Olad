// Markdown: parse() turns text into blocks, html() draws them on the page, and docs.js puts the same
// blocks into PDF and Word files. Everything is escaped before any tag is added.
export const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

const INLINE = /(`+)([^]+?)\1(?!`)|!?\[([^\]]*)\]\((https?:\/\/[^\s)]+)[^)]*\)|\*\*\*(\S[^]*?)\*\*\*|\*\*(\S[^]*?)\*\*|(?<![\w*\\])\*([^\s*](?:[^*]*[^\s*])?)\*(?![\w*])|~~(\S[^]*?)~~|(https?:\/\/[^\s<>()\]]+[^\s<>()\].,;:!?'"])|<br\s*\/?>/g;
// Returns runs: {text, b, i, s, code, href}
export function inline(s, st = {}) {
  const out = [], put = (text, more) => { if (text) out.push({ text, ...st, ...more }); };
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    put(s.slice(at, m.index)); at = m.index + m[0].length;
    if (m[2] !== undefined) put(m[2].length > 2 && /^ .* $/s.test(m[2]) ? m[2].slice(1, -1) : m[2], { code: true });
    else if (m[4]) out.push(...inline(m[3] || 'picture', { ...st, href: m[4] }));
    else if (m[5]) out.push(...inline(m[5], { ...st, b: true, i: true }));
    else if (m[6]) out.push(...inline(m[6], { ...st, b: true }));
    else if (m[7]) out.push(...inline(m[7], { ...st, i: true }));
    else if (m[8]) out.push(...inline(m[8], { ...st, s: true }));
    else if (m[9]) put(m[9], st.href ? {} : { href: m[9] });
    else put('\n');
  }
  put(s.slice(at));
  return out;
}

const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/, HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const isRule = r => r !== undefined && r.includes('-') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(r);
const starts = l => /^\s*(```|~~~)|^\s{0,3}#{1,6}\s|^>/.test(l) || HR.test(l) || ITEM.test(l);

export function parse(src) {
  const L = src.replace(/\r/g, '').split('\n'), out = [];
  let i = 0, m;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    if (m = l.match(/^(\s*)(```+|~~~+)\s*([^\s`]*)/)) {
      const text = [], pad = new RegExp('^\\s{0,' + m[1].length + '}'); let open = true; i++;
      while (i < L.length) { const x = L[i++]; if (x.trim().startsWith(m[2]) && !x.trim().slice(m[2].length).trim()) { open = false; break; } text.push(x.replace(pad, '')); }
      out.push({ t: 'code', lang: m[3].toLowerCase(), text: text.join('\n'), open }); continue;
    }
    if (m = l.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/)) { out.push({ t: 'h', n: m[1].length, runs: inline(m[2]) }); i++; continue; }
    if (HR.test(l)) { out.push({ t: 'hr' }); i++; continue; }
    if (l[0] === '>') { const b = []; while (i < L.length && L[i][0] === '>') b.push(L[i++].replace(/^>\s?/, '')); out.push({ t: 'quote', blocks: parse(b.join('\n')) }); continue; }
    if (l.includes('|') && isRule(L[i + 1])) {
      const head = cells(l).map(c => inline(c)), rows = []; i += 2;
      while (i < L.length && L[i].includes('|')) { const r = cells(L[i++]).map(c => inline(c)); while (r.length < head.length) r.push([]); rows.push(r.slice(0, head.length)); }
      out.push({ t: 'table', head, rows }); continue;
    }
    if (m = l.match(ITEM)) {
      const base = m[1].length, num = /\d/.test(m[2]), items = [];
      while (i < L.length) {
        const n = L[i].match(ITEM);
        if (n && n[1].length <= base) { if (/\d/.test(n[2]) !== num || n[1].length < base) break; items.push([n[3]]); i++; }
        else if (!L[i].trim()) { const x = L[i + 1]; if (x !== undefined && (/^\s{2,}\S/.test(x) || (x.match(ITEM) || [])[1]?.length === base)) { items.at(-1).push(''); i++; } else break; }
        else if (/^\s/.test(L[i]) || !starts(L[i])) { items.at(-1).push(L[i].replace(new RegExp('^\\s{0,' + (base + (num ? 3 : 2)) + '}'), '')); i++; }
        else break;
      }
      out.push({ t: 'list', num, start: num ? parseInt(m[2]) : 1, items: items.map(b => { const box = b[0].match(/^\[([ xX])\]\s+/); if (box) b[0] = b[0].slice(box[0].length); return { box: box && box[1] !== ' ' ? '☑ ' : box ? '☐ ' : '', blocks: parse(b.join('\n')) }; }) });
      continue;
    }
    const p = [l.trimStart()]; i++;
    while (i < L.length && L[i].trim() && !starts(L[i]) && !(L[i].includes('|') && isRule(L[i + 1]))) p.push(L[i++]);
    out.push({ t: 'p', runs: inline(p.join('\n')) });
  }
  return out;
}

export const plain = runs => runs.map(r => r.text).join('');
const run = r => {
  let h = esc(r.text).replace(/\n/g, '<br>');
  if (r.code) h = `<code>${h}</code>`;
  if (r.b) h = `<strong>${h}</strong>`;
  if (r.i) h = `<em>${h}</em>`;
  if (r.s) h = `<del>${h}</del>`;
  return r.href ? `<a href="${esc(r.href)}" target="_blank" rel="noopener noreferrer">${h}</a>` : h;
};
const runs = rs => rs.map(run).join('');
// "code" draws a code block; the chat uses it to add buttons and artifact cards.
export function html(blocks, code = b => `<pre><code>${esc(b.text)}</code></pre>`) {
  return blocks.map(b => {
    if (b.t === 'code') return code(b);
    if (b.t === 'h') { const n = Math.min(b.n + 1, 5); return `<h${n}>${runs(b.runs)}</h${n}>`; }
    if (b.t === 'hr') return '<hr>';
    if (b.t === 'quote') return `<blockquote>${html(b.blocks, code)}</blockquote>`;
    if (b.t === 'table') return `<div class="tbl"><table><thead><tr>${b.head.map(c => `<th>${runs(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${runs(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (b.t === 'list') {
      const tag = b.num ? 'ol' : 'ul';
      return `<${tag}${b.num && b.start !== 1 ? ` start="${b.start}"` : ''}>${b.items.map(it => { const [f, ...rest] = it.blocks; return `<li>${it.box}${f?.t === 'p' ? runs(f.runs) + html(rest, code) : html(it.blocks, code)}</li>`; }).join('')}</${tag}>`;
    }
    return `<p>${runs(b.runs)}</p>`;
  }).join('');
}
