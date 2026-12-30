// Tells a file that the AI designed in HTML from one in Markdown. Used by the page and by the server.
// The design in a reply, or nothing. Models like to wrap it in a code block and say a word before it.
export function pick(t) {
  t = String(t || '').replace(/\r/g, '').trim(); const f = t.match(/(?:^|\n)(```+|~~~+)(?:html?|xml|svg)?[ \t]*\n(\s*<[^]*?)(?:\n\1[ \t]*(?:\n|$)|$)/i), x = f && DESIGN.test(f[2]) && f[2].length > t.length * .5 ? f[2].trim() : t;
  const at = x.search(/<(!doctype|html|head|style|body|section)\b/i); if (at < 0 || !DESIGN.test(x)) return '';
  // Some models write a plan with headings, or a word to the user, around the design. That is not a part of it.
  const all = x.slice(at).replace(/\n(```+|~~~+)\s*$/, ''), end = Math.max(...['</section>', '</body>', '</html>', '</style>', '</svg>', '</div>'].map(e => { const k = all.toLowerCase().lastIndexOf(e); return k < 0 ? -1 : k + e.length; })), out = end > all.length * .7 && !/<\w/.test(all.slice(end)) ? all.slice(0, end) : all;
  return at < 400 && !/^#{1,3} /m.test(x.slice(0, at)) || out.length > x.length * .5 ? out : '';
}
const DESIGN = /<(section|body)\b|<(div|article|main)[^>]*class="[^"]*\b(slide|page)\b/i;
// The first line of a stored design says whether it is made of slides or of pages.
export const mark = (t, deck) => { const x = pick(t); return x && `<!--${deck ? 'deck' : 'page'}-->\n${x}`; }, kindOf = t => /^\s*<!--deck-->/.test(t) ? 'deck' : 'page';
export const isFree = t => /^\s*(?:<!--(?:deck|page)-->\s*)?<(!doctype|html|head|style|body|section)\b/i.test(t || '') && DESIGN.test(t);
