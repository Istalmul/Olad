// Questions that the user answers by tapping. The model asks with the ask_choice tool (plan.js), or talk.js makes them
// from questions that it wrote as text. They sit in msg.choice: { q, l: [{ t, a }], many }, with further ones in "more".
// Used by the page and by the server.
const cut = (s, n) => String(s ?? '').trim().slice(0, n);
export const parts = c => [c, ...(c.more || [])];
const OTHER = /^(other|others|something else|anything else|none of (these|the above)|custom|not sure)\b.{0,25}$/i; // the card has a field for that

// Makes a choice of what a model gave: { questions: [{ question, options, many }] }, or one question by itself.
export function choiceOf(x) {
  const l = (Array.isArray(x?.questions) ? x.questions : [x]).slice(0, 4).map(q => {
    const seen = new Set, all = (Array.isArray(q?.options) ? q.options : []).map(o => ({ t: cut(o?.label ?? o, 80), a: cut(o?.about, 200) })).filter(o => o.t && !OTHER.test(o.t) && !seen.has(o.t.toLowerCase()) && seen.add(o.t.toLowerCase()));
    return { q: cut(q?.question, 300), l: all.slice(0, 6), ...(q?.many === true ? { many: true } : {}) };
  }).filter(q => q.q && q.l.length > 1);
  return l.length ? join(l) : null;
}
export const join = ([first, ...more]) => ({ ...first, ...(more.length ? { more } : {}) });
// The questions as the model finds them in the chat afterwards.
export const asText = c => parts(c).map(q => `${q.q} (${q.l.map(o => o.t).join(', ')})`).join('\n');

/* ---- Questions that a model wrote as text ---- */
const LISTS = /\([^)]*[,/][^)]*\)|\b(or|etc|e\.g|such as|for example|like)\b|^\s*([-*•]|\d+[.)])\s/im;
// Is this short reply mostly a question with answers to pick from? Then it is worth asking a model for the buttons.
export function asksUser(t) {
  t = t.trim(); if (t.length > 1500 || /```/.test(t) || !t.slice(-250).includes('?')) return false;
  const at = lead(t).length, rest = t.slice(at); return LISTS.test(rest) || rest.length > 120 && rest.split('?').length > 2;
}
// What the text says before its questions. The card takes the place of the rest.
export function lead(t) {
  const l = t.trim().split(/\n\s*\n/); let i = l.length;
  while (i && (l[i - 1].includes('?') || l[i - 1].length < 80 || /^\s*([-*•]|\d+[.)])\s/.test(l[i - 1]))) i--;
  while (i < l.length && !l[i].includes('?')) i++; // words before the first question stay
  if (i >= l.length) return t.trim();
  const p = l[i], end = p.indexOf('?'), before = p.slice(0, end), row = before.lastIndexOf('\n') + 1;
  const from = /^\s*([-*•#]|\d+[.)])/.test(p.slice(row)) ? row : Math.max(row, ...[...before.matchAll(/[.!]["”’)]?\s+/g)].map(m => m.index + m[0].length));
  return [...l.slice(0, i), p.slice(0, from)].join('\n\n').trim();
}
export const FIND = t => `This is a message from an assistant to a user:\n\n${JSON.stringify(t)}\n\nTurn the questions in it that the user has to answer into questions with answers to tap. Write in the language of the message. At most 4 short questions, the most important ones, each about one thing, with 2 to 6 short answers that fit it, the likeliest first. Use the answers that the message names, and add likely ones when it names none. Leave out questions that only the user's own words can answer, such as a name or an address, and answers like "Other". "many" is true when several answers can be right together. If the message only greets, or offers help in general, give no questions.\n\nReply only with JSON: {"questions":[{"question":"...","options":["...","..."],"many":false}]}`;

/* ---- The card ---- */
// x: { esc, ok (an icon), redraw(m), send(m, text) }
export function questions({ esc, ok, redraw, send }) {
  const drafts = new WeakMap, of = m => { let d = drafts.get(m); if (!d) drafts.set(m, d = { at: 0, picks: parts(m.choice).map(() => []), own: [] }); return d; };
  const answer = (q, d, i) => [...d.picks[i].map(n => q.l[n].t), (d.own[i] || '').trim()].filter(Boolean).join(', ');
  // An answered card shows only the questions, because the answers are in the user's message below it.
  function html(m, open) {
    const c = m.choice, all = parts(c);
    if (!open) return `<div class="ask was">${all.map(q => `<p>${esc(q.q)}</p>`).join('')}</div>`;
    const d = of(m), i = d.at, q = all[i], last = i === all.length - 1;
    return `<div class="ask" role="group" aria-label="${esc(q.q)}" tabindex="-1">${all.length > 1 ? `<small>Question ${i + 1} of ${all.length}</small>` : ''}<b class="q">${esc(q.q)}</b>${q.many ? '<small>Choose all that fit.</small>' : ''}
      <div class="opts${q.many ? ' many' : ''}">${q.l.map((o, n) => `<button data-a="choose" data-n="${n}" aria-pressed="${d.picks[i].includes(n)}">${q.many ? `<i>${ok}</i>` : ''}<span><b>${esc(o.t)}</b>${o.a ? `<small>${esc(o.a)}</small>` : ''}</span></button>`).join('')}</div>
      <input type="text" data-own maxlength="500" placeholder="Or type your own answer" aria-label="Your own answer" enterkeyhint="${last ? 'send' : 'next'}" value="${esc(d.own[i] || '')}">
      <div class="btns">${i ? '<button class="line" data-a="qback">Back</button>' : ''}${all.length > 1 ? '<button class="line" data-a="qskip">Skip</button>' : ''}<button class="solid" data-a="qnext" ${answer(q, d, i) ? '' : 'disabled'}>${last ? 'Send' : 'Next'}</button></div></div>`;
  }
  function next(m) {
    const d = of(m), all = parts(m.choice);
    if (d.at < all.length - 1) { d.at++; return redraw(m); }
    const said = all.map((q, i) => answer(q, d, i) || 'You decide');
    m.choice.said = said; m.choice.picked = d.picks[0][0] ?? -1;
    send(m, all.length > 1 ? all.map((q, i) => `${q.q}\n${said[i]}`).join('\n\n') : said[0]);
  }
  return {
    html,
    tap(m, a, n) {
      const d = of(m), q = parts(m.choice)[d.at], l = d.picks[d.at];
      if (a === 'qback') { d.at--; redraw(m); }
      else if (a === 'qskip') { d.picks[d.at] = []; d.own[d.at] = ''; next(m); }
      else if (a === 'qnext') { if (answer(q, d, d.at)) next(m); }
      else if (q.many) { d.picks[d.at] = l.includes(n) ? l.filter(x => x !== n) : [...l, n].sort((a, b) => a - b); redraw(m, n); }
      else { d.picks[d.at] = [n]; d.own[d.at] = ''; next(m); }
    },
    // The question that waits for an answer, and an answer that the user spoke.
    open: m => m?.choice && !m.choice.said ? parts(m.choice)[of(m).at] : null,
    said(m, t) {
      const d = of(m), q = parts(m.choice)[d.at], low = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), w = ` ${low(t)} `, n = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].findIndex(k => w.includes(` ${k} `));
      if (/^ (skip|you (decide|choose|pick)|any( one)?|next|i don ?t (know|mind|care)|whatever) $/.test(w)) { d.picks[d.at] = []; d.own[d.at] = ''; return next(m); }
      let l = q.l.flatMap((o, i) => w.includes(` ${low(o.t)} `) || low(t).length > 2 && ` ${low(o.t)} `.includes(w) ? [i] : []); if (!l.length && n >= 0 && q.l[n]) l = [n];
      d.picks[d.at] = q.many ? l : l.length === 1 ? l : []; d.own[d.at] = d.picks[d.at].length ? '' : t.slice(0, 500); next(m);
    },
    type(m, el) { const d = of(m), q = parts(m.choice)[d.at]; d.own[d.at] = el.value; if (!q.many && el.value.trim() && d.picks[d.at].length) { d.picks[d.at] = []; el.closest('.ask').querySelectorAll('[aria-pressed=true]').forEach(b => b.setAttribute('aria-pressed', 'false')); } el.closest('.ask').querySelector('[data-a=qnext]').disabled = !answer(q, d, d.at); },
  };
}
