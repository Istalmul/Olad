// Finds the skills that fit a task. With hundreds of them the model cannot read the whole list with every message, so it
// sees the ones that fit best and can search the rest. Used by the page and by the server.
const words = s => new Set((String(s).toLowerCase().match(/[\p{L}\p{N}+#]{2,}/gu) || []).map(w => w.length > 4 ? w.replace(/(ings?|ers?|ed|es|s)$/, '').slice(0, 9) : w));
// The list with the best fit first. A word that few skills have counts more.
export function rank(skills, text) {
  const want = words(text), has = skills.map(s => [words(`${s.id} ${s.name}`), words(s.when)]), n = {};
  for (const w of want) n[w] = has.filter(([a, b]) => a.has(w) || b.has(w)).length;
  return skills.map((s, i) => ({ s, i, p: [...want].reduce((p, w) => p + (n[w] ? (has[i][0].has(w) ? 2.5 : has[i][1].has(w) ? 1 : 0) * Math.log(1 + skills.length / n[w]) : 0), 0) })).sort((a, b) => b.p - a.p || a.i - b.i);
}
const line = s => `- ${s.id}: ${s.when}`;
// What the model reads about the skills. "all" is false when it has to search for the others.
export function listing(skills, text) {
  const full = skills.map(line).join('\n'); if (full.length <= 9000) return { all: true, text: full };
  const r = rank(skills, text), best = r.slice(0, 14).map(x => x.s), rest = r.slice(14).map(x => x.s); let names = '', left = rest.length;
  for (const s of rest) { if (names.length + s.id.length > 1800) break; names += (names && ', ') + s.id; left--; }
  return { all: false, text: `${best.map(line).join('\n')}\nMore: ${names}${left ? `, and ${left} others` : ''}. If none of these fits a special task, look for one with "search".` };
}
