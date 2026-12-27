// What was said in the user's other chats, so that they don't have to repeat themselves in a new one.
// It is looked up on this device, without an AI request. The saved facts about the user are kept in app.js.
const SKIP = new Set('about above after again also always and another any anything are because been before being below between both but can cannot chat chats could did does doing done down each earlier even every few for from generate get give going good had has have hello help her here him his how into its just know last let like look make many me mean more most much must need never new next not now off okay old olad once one only other our out over please put really remember said same say see send should show some something still such take talk tell than thank thanks that the their them then there these they thing things think this those through time told too under until use very want was way well were what when where which while who why will with without would write yes yesterday you your create picture image photo'.split(' '));
export const PAST = /\b(remember|recall|forg[eo]t(ten)?|last (time|chat|week|night)|yesterday|earlier|previous(ly)?|before|again|continue|carry on|go on|where (we|i) (stopped|left)|other chat|we (talked|discussed|spoke|did|made|were)|i (told|said|asked|gave) (you)?|you (said|told|made|wrote|gave|suggested))\b/i;
const words = t => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter(w => !SKIP.has(w)).map(w => w.replace(/(ies|es|s)$/, '')).filter(w => w.length > 2));
const tidy = (t, max) => {
  t = t.replace(/```[^]*?(```|$)/g, ' [code] ').replace(/\b(sk|pk|gsk|xai|AIza)[-_]?[\w-]{12,}/g, '[key]').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).replace(/\s\S*$/, '') + ' …' : t;
};
const day = c => { const t = parseInt(c.id.slice(0, -4), 36); return t > 1.5e12 && t < 1e13 ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
const head = c => `Chat "${tidy(c.title || 'Untitled', 80)}"${day(c) ? `, ${day(c)}` : ''}`;
// Each message of the user with the reply to it. Replies written from websites stay out, so that a page's words cannot get into other chats.
const pairs = c => c.msgs.flatMap((m, i) => m.role === 'user' && m.content ? [{ c, i, q: m.content, a: c.msgs[i + 1]?.role === 'assistant' && !c.msgs[i + 1].web ? c.msgs[i + 1].content || '' : '' }] : []);

// chats: newest first. asked: what the user wrote last in this chat. Gives the text for the model, or ''.
export function recall(chats, now, asked) {
  const others = chats.filter(c => c !== now && c.msgs.some(m => m.role === 'user' && m.content)).slice(0, 200); if (!others.length) return '';
  const past = PAST.test(asked), want = words(asked.slice(0, 2000)), out = [], used = new Set;
  const add = (x, q, a) => { const k = x.c.id + x.i; if (used.has(k)) return; used.add(k); out.push(`${head(x.c)}:\nUser: ${tidy(x.q, q)}${x.a ? `\nYou: ${tidy(x.a, a)}` : ''}`); };
  if (want.size) {
    const all = others.flatMap(pairs).slice(0, 3000).map(x => ({ ...x, has: words(x.c.title + ' ' + x.q.slice(0, 4000) + ' ' + x.a.slice(0, 6000)) })), often = {};
    for (const x of all) for (const w of want) if (x.has.has(w)) often[w] = (often[w] || 0) + 1;
    // Rare words say more than common ones. One word is enough only when few messages have it, or the user asks about the past.
    all.map(x => { const hit = [...want].filter(w => x.has.has(w)); return { ...x, n: hit.length, score: hit.reduce((s, w) => s + Math.log(1 + all.length / often[w]) + .2, 0) }; })
      .filter(x => x.n > 1 || x.n && (past || want.size < 4)).sort((a, b) => b.score - a.score).slice(0, past ? 5 : 3).forEach(x => add(x, 500, 900));
  }
  if (past) pairs(others[0]).slice(-3).forEach(x => add(x, 500, 900));
  const list = others.slice(0, 6).map(c => `- ${head(c)}. The user wrote last: ${tidy(pairs(c).at(-1).q, 140)}`);
  return `The user's other chats with you, newest first:\n${list.join('\n')}${out.length ? `\n\nParts of them that may matter now:\n\n${out.join('\n\n')}` : ''}`;
}
