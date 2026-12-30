// Talking with Olad on its page: the microphone beside Send, answers read aloud if the user wants both to talk, and Olad's questions
// by voice. What the user told the Olad Phone app and belongs in a chat, such as a website, comes in here too (#say=).
const KEEP = 'olad.talk', Ear = window.SpeechRecognition || window.webkitSpeechRecognition, mouth = window.speechSynthesis;
// What a reply sounds like: no code, links or signs.
export const aloud = t => String(t || '').replace(/```[^]*?(```|$)/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, ' ').replace(/^\s*\|.*$/gm, ' ').replace(/[*_`#>|]+/g, '').replace(/\s+/g, ' ').trim();
export function voice(x) {
  const { $, ICON, toast, api, S } = x, get = () => { try { return localStorage.getItem(KEEP) || ''; } catch { return ''; } }, put = v => { try { localStorage.setItem(KEEP, v); } catch {} };
  let ear = null, state = '', of = null, turn = 0, given = '', then = null; // of: the chat that is spoken with. then: waits for a tap
  $('mic').innerHTML = ICON.mic; $('mic').hidden = !Ear; $('talkX').innerHTML = ICON.x;
  const bar = (text, yes = '', no = '') => { $('talkBar').hidden = !text; $('talkText').textContent = text; for (const [id, t] of [['talkYes', yes], ['talkNo', no]]) { $(id).textContent = t; $(id).hidden = !t; } };
  function draw() { $('mic').classList.toggle('on', state === 'hear'); $('mic').setAttribute('aria-label', state ? 'Stop talking' : 'Talk to Olad'); bar({ hear: 'Olad is listening.', talk: 'Olad is speaking.', wait: 'Olad is working on it.' }[state] || '', state ? get() === 'both' ? 'Answer in text' : 'Talk back' : ''); }
  function end() { turn++; ear?.abort(); ear = null; mouth?.cancel(); state = ''; of = then = null; draw(); }
  const hints = { 'not-allowed': 'Olad may not use the microphone. Allow it for this site in your browser’s settings.', 'service-not-allowed': 'This browser does not let Olad listen. Try Chrome.', 'audio-capture': 'No microphone was found.', network: 'Listening needs the internet.' };
  function hear() {
    const c = x.chat, my = ++turn, r = ear = new Ear, before = $('box').value; let said = '', why = ''; of = c; r.lang = navigator.language || 'en-US'; r.interimResults = true; r.maxAlternatives = 1; state = 'hear'; draw();
    r.onresult = e => { said = [...e.results].map(l => l[0].transcript).join(' ').replace(/\s+/g, ' ').trim(); if (my === turn && !x.question()) { $('box').value = [before, said].filter(Boolean).join(' '); x.fit(); } };
    r.onerror = e => { why = e.error; };
    r.onend = async () => {
      if (my !== turn) return; ear = null; if (hints[why]) toast(hints[why]); if (!said || c !== x.chat) return end(); if (/^(stop|cancel|never ?mind)[.!]?$/i.test(said)) { $('box').value = before; x.fit(); return end(); }
      state = 'wait'; draw(); if (x.question()) { x.reply(said); if (x.question()) ask(); return; } await x.submit(); if (my === turn && state === 'wait' && !x.runs.has(c)) end(); // done() goes on from here
    };
    try { r.start(); } catch (e) { console.error(e); end(); }
  }
  function speak(text, after) {
    const my = ++turn; if (!mouth || !text) return after?.(); state = 'talk'; draw(); mouth.cancel(); const parts = text.match(/[^.!?]+[.!?]*\s*|[.!?]+/g) || [text], l = []; for (const p of parts) l.length && (l.at(-1) + p).length < 220 ? l[l.length - 1] += p : l.push(p); // Chrome stops in the middle of long ones
    let heard = false; const next = () => {
      if (my !== turn) return; const p = l.shift(); if (!p) return after ? after() : end(); const u = new SpeechSynthesisUtterance(p); u.lang = document.documentElement.lang === 'en' && /^[\x00-\x7f“”‘’–—…]*$/.test(p) ? (/^en/.test(navigator.language) ? navigator.language : 'en-US') : navigator.language;
      u.onstart = () => { heard = true; }; u.onend = next; u.onerror = e => { if (my !== turn || e.error === 'interrupted' || e.error === 'canceled') return; heard ? next() : wait(text, after); }; mouth.speak(u); };
    next(); setTimeout(() => { if (my === turn && state === 'talk' && !heard) wait(text, after); }, 2500);
  }
  // A browser speaks only after a tap on the page.
  function wait(text, after) { turn++; mouth.cancel(); state = ''; draw(); then = () => speak(text, after); bar('Olad has an answer for you.', 'Hear it'); }
  // The question that is open now, with its answers.
  function ask() { const q = x.question(); if (!q) return end(); if (get() !== 'both') { state = ''; of = null; return draw(); } speak(`${q.q} ${q.l.map(o => o.t).join(', ')}${q.l.length ? '?' : ''}`, hear); }
  $('mic').onclick = () => { if (state) return end(); then = null; if (x.runs.has(x.chat)) return; if (!get()) return bar('Should Olad also talk?', 'Yes, both of us', 'No, answer in text'); mouth?.cancel(); hear(); };
  $('talkYes').onclick = () => { if (then) { const f = then; then = null; return f(); } if (!state) { put('both'); return hear(); } put(get() === 'both' ? 'text' : 'both'); if (state === 'talk') { mouth.cancel(); end(); } else draw(); };
  $('talkNo').onclick = () => { put('text'); hear(); };
  $('talkX').onclick = () => end();
  function take() { const id = location.hash.match(/^#say=([a-z0-9]{16,40})$/)?.[1]; if (id) { given = id; history.replaceState(history.state, '', location.pathname + location.search); } return !!id; }
  take(); addEventListener('hashchange', () => { if (take() && x.user) back(); });
  // The phone app opened Olad with the name of what the user said. Only the phone that this account knows can have it.
  async function back() {
    const id = given; given = ''; if (!id) return;
    for (const l of S.links.filter(l => l.k === 'phone')) { const r = await api('link/said?' + new URLSearchParams({ user: x.user.id }), { link: { token: l.token }, id }).catch(() => null); if (!r?.words) continue;
      end(); put(r.aloud ? 'both' : 'text'); x.go(x.blank()); of = x.chat; state = 'wait'; draw(); $('box').value = r.words; const my = turn; await x.submit(); if (my === turn && state === 'wait' && !x.runs.has(of)) end(); return; }
    toast('Olad could not find what you said. Say it again.');
  }
  return {
    back,
    // A reply is finished.
    done(c, m) {
      if (of !== c || state !== 'wait') return; if (c !== x.chat || document.hidden) return end(); if (get() !== 'both') { state = ''; of = null; return draw(); }
      const text = m.err ? aloud(m.err) : aloud(m.content).slice(0, 1500); if (x.question()) return text ? speak(text, ask) : ask(); speak(text || 'It is ready.', hear);
    },
  };
}
