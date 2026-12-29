// Finds and changes the addresses inside HTML, CSS and JavaScript files, without touching anything else in them.
// The text is given as "latin1", one character for each byte, so files in any alphabet come out as they were.
const utf8 = s => /[\x80-\xff]/.test(s) ? Buffer.from(s, 'latin1').toString('utf8') : s;
const decode = s => utf8(s.replace(/&(amp|#38|#x26);/gi, '&').replace(/&(quot|#34);/gi, '"').replace(/&(apos|#39|#x27);/gi, "'")).trim();
const encode = s => s.replace(/&/g, '&amp;').replace(/"/g, '%22').replace(/</g, '%3C');
const LOCAL = /^(#|$|[a-z][a-z0-9+.-]*:(?!\/\/))/i; // parts of the same page, and data:, mailto:, javascript: and the like

// fn(address, use) gives the new address, or nothing to keep the old one.
// use: "page" (a link or a frame), "asset" (the page needs it), "base", or "other" (kept, but not downloaded).
const change = (raw, use, fn) => { const s = decode(raw); if (LOCAL.test(s)) return null; const to = fn(s, use); return to === undefined || to === null || to === s ? null : to; };

export function css(src, fn) {
  return src.replace(/(url\(\s*)(?:"([^"\n]{1,4000})"|'([^'\n]{1,4000})'|([^()"'\s]{1,4000}))(\s*\))|(@import\s{1,20})(?:"([^"\n]{1,4000})"|'([^'\n]{1,4000})')/gi, (all, open, a, b, c, close, imp, d, e) => {
    const to = change(a ?? b ?? c ?? d ?? e, 'asset', fn); if (to === null) return all;
    const s = `"${to.replace(/"/g, '%22')}"`; return imp ? imp + s : open + s + close;
  });
}
// Only the files that a script imports by name. Other text in a script can mean anything.
export function js(src, fn) {
  return src.replace(/(\bfrom\s{0,5}|\bimport\s{0,5}\(?\s{0,5})(["'])((?:\.{0,2}\/|https?:\/\/)[^"'\s]{1,500})\2/g, (all, head, q, s) => { const to = change(s, 'asset', fn); return to === null ? all : head + q + to + q; });
}
// Files that a script names in its text, such as "/assets/photo.webp". They may or may not exist.
export function named(src) {
  const out = new Set;
  for (const m of src.matchAll(/["'`]((?:\.{0,2}\/|https?:\/\/)?[\w@~%.\/-]{1,300}\.(?:css|m?js|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf|mp4|webm|mp3|json|glb|gltf))(?:\?[\w=&.-]{0,80})?["'`]/g)) { if (m[1].includes('/')) out.add(m[1]); if (out.size > 300) break; }
  return [...out];
}

function endOf(s, i) { // of a tag, minding quotes
  let q = 0, eq = false;
  for (let k = i + 1; k < s.length; k++) {
    const c = s.charCodeAt(k);
    if (q) { if (c === q) { q = 0; eq = false; } } else if (c === 62) return k + 1; else if (c === 61) eq = true; else if (eq && (c === 34 || c === 39)) q = c; else if (c > 32) eq = false;
  }
  return -1;
}
const ATTR = /([^\s=>"'\/]{1,60})(\s{0,20}=\s{0,20})(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const ASSETS = /\b(stylesheet|icon|apple-touch-icon|apple-touch-icon-precomposed|mask-icon|preload|modulepreload|prefetch|manifest|apple-touch-startup-image)\b/i;
const FILE = /\.(png|jpe?g|webp|avif|gif|svg|ico|mp4|webm|mp3)([?#]|$)/i;
function useOf(tag, name, rel) {
  if (tag === 'base') return name === 'href' ? 'base' : '';
  if (tag === 'a' || tag === 'area') return name === 'href' ? 'page' : '';
  if (tag === 'iframe' || tag === 'frame') return name === 'src' ? 'page' : '';
  if (tag === 'link') return name !== 'href' ? '' : ASSETS.test(rel) ? 'asset' : /\b(preconnect|dns-prefetch)\b/i.test(rel) ? '' : 'other';
  if (tag === 'form') return name === 'action' ? 'other' : '';
  if (name === 'src' || name === 'poster' || name === 'background') return 'asset';
  if (tag === 'object') return name === 'data' ? 'asset' : '';
  if (/^(use|image|feimage)$/.test(tag)) return name === 'href' || name === 'xlink:href' ? 'asset' : '';
  return '';
}
// "https://x/a,b.jpg 1x, /c.jpg 2x": an address may hold commas, but not at its end.
function srcset(s, fn) {
  let out = '', i = 0, hit = false;
  while (i < s.length) {
    const lead = /^[\s,]*/.exec(s.slice(i))[0]; i += lead.length; out += lead;
    let u = /^\S*/.exec(s.slice(i))[0], tail = ''; if (!u) break; i += u.length;
    if (u.endsWith(',')) { tail = ','; u = u.replace(/,+$/, ''); } else { const k = s.indexOf(',', i), e = k < 0 ? s.length : k + 1; tail = s.slice(i, e); i = e; }
    const to = change(u, 'asset', fn); if (to !== null) hit = true;
    out += (to === null ? u : encode(to).replace(/,/g, '%2C')) + tail;
  }
  return hit ? out : null;
}
function oneTag(name, tag, fn) {
  const rel = name === 'link' ? /\brel\s{0,20}=\s{0,20}["']?([^"'>]{1,100})/i.exec(tag)?.[1] || '' : ''; let hit = false;
  const now = tag.replace(ATTR, (all, attr, eq, a, b, c) => {
    const n = attr.toLowerCase(), v = a ?? b ?? c, put = to => { if (to === null) return all; hit = true; return `${attr}${eq}"${to}"`; };
    if (n === 'style') return /url\(/i.test(v) ? put((x => x === v ? null : x.replace(/"/g, b === undefined ? "'" : '&quot;'))(css(v.replace(/&(quot|#34);/gi, '"'), fn))) : all;
    if (/^(data-)?(lazy-)?(img|image)?srcset$/.test(n)) return put(srcset(v, fn));
    const use = useOf(name, n, rel) || (/^data-(src|bg|background|original|lazy|lazy-src|image|poster)$/.test(n) && FILE.test(v) ? 'asset' : '');
    const to = use ? change(v, use, fn) : null; return put(to === null ? null : encode(to));
  });
  // A changed file no longer has the fingerprint in "integrity", and "crossorigin" stops files that open from a folder.
  return hit && (name === 'link' || name === 'script') ? now.replace(/\s(integrity|crossorigin)(\s{0,20}=\s{0,20}("[^"]*"|'[^']*'|[^\s"'>]+))?(?=[\s\/>])/gi, '') : now;
}
export function html(src, fn) {
  const out = []; let at = 0, i = 0;
  while ((i = src.indexOf('<', i)) >= 0) {
    if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i + 4); if (e < 0) break; i = e + 3; continue; }
    const c = src.charCodeAt(i + 1) | 32; if (c < 97 || c > 122) { i++; continue; }
    const end = endOf(src, i); if (end < 0) break;
    const name = /^[a-z][a-z0-9:-]*/i.exec(src.slice(i + 1, i + 40))[0].toLowerCase(), tag = src.slice(i, end), now = oneTag(name, tag, fn);
    if (now !== tag) { out.push(src.slice(at, i), now); at = end; }
    i = end;
    if (/^(script|style|textarea|title)$/.test(name)) {
      const close = new RegExp('</' + name, 'gi'); close.lastIndex = i; const e = close.exec(src)?.index ?? src.length;
      if (name === 'style') { const body = src.slice(i, e), next = css(body, fn); if (next !== body) { out.push(src.slice(at, i), next); at = e; } }
      if (name === 'script' && /\stype\s*=\s*["']?module/i.test(tag)) { const body = src.slice(i, e), next = js(body, fn); if (next !== body) { out.push(src.slice(at, i), next); at = e; } }
      i = e;
    }
  }
  out.push(src.slice(at)); return out.join('');
}
export const rewrite = { html, css, js };
export const kindOf = path => /\.(html?|xhtml)$/i.test(path) ? 'html' : /\.css$/i.test(path) ? 'css' : /\.m?js$/i.test(path) ? 'js' : '';
// The way from one file to another inside a folder, written as an address.
export function relative(from, to) {
  const a = from.split('/').slice(0, -1), b = to.split('/'); let n = 0; while (n < a.length && n < b.length - 1 && a[n] === b[n]) n++;
  return [...a.slice(n).map(() => '..'), ...b.slice(n).map(encodeURIComponent)].join('/');
}
