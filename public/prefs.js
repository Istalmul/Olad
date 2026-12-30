// Settings: one list of pages, each a step deeper, with a field that searches them. The pages themselves are in index.html,
// and the ones for skills and connections are drawn by skills.js and links.js.
const THEMES = [['', 'System', 'phone'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']];
const ACCENTS = [['', 'Classic'], ['gold', 'Gold'], ['blue', 'Blue'], ['purple', 'Purple'], ['pink', 'Pink'], ['green', 'Green'], ['orange', 'Orange']];
const NAMES = { root: 'Settings', cust: 'Customize Olad', gen: 'General', act: 'Personality', mem: 'Memory', skill: 'Skills', link: 'Connections', bell: 'Notifications', acc: 'Account' };
// What people may look for, the page that has it, and other words for it.
const FIND = [['Appearance', 'gen', 'dark mode light theme system colour color look'], ['Accent color', 'gen', 'colour pink gold black blue theme'], ['Your name', 'gen', 'nickname call me'], ['Web search', 'gen', 'internet browse'], ['Read answers aloud', 'gen', 'voice speak talk sound'],
  ['Personality', 'act', 'instructions prompt act reply behave rules'], ['Memory', 'mem', 'remember forget facts about me'], ['Skills', 'skill', 'github add'], ['Connections', 'link', 'connect apps github google gmail calendar drive notion blender android phone'], ['Notifications', 'bell', 'notify alerts'], ['Account', 'acc', 'email api keys'], ['Log out', 'acc', 'sign out logout']];
const TALK = 'olad.talk'; // voice.js reads it
export function prefs(x) {
  const { $, S, ICON, esc, menu, change, step } = x, set = $('set'), look = window.look; let at = 'root';
  const nameOf = (l, v) => (l.find(o => o[0] === v) || l[0])[1], initials = () => (S.persona.name.trim() || x.user?.email || 'O').split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(w => [...w][0]).join('').toUpperCase();
  for (const b of set.querySelectorAll('[data-ic]')) b.insertAdjacentHTML('afterbegin', ICON[b.dataset.ic]);
  for (const b of set.querySelectorAll('.list button,.list a')) b.insertAdjacentHTML('beforeend', ICON[b.id === 'pTheme' || b.id === 'pAccent' ? 'down' : 'go']);
  $('setFind').insertAdjacentHTML('beforebegin', ICON.find);
  const say = (k, t) => { for (const e of set.querySelectorAll(`[data-say="${k}"]`)) e.textContent = t; };
  // What each row says at its right end.
  function rows() {
    const n = S.skills.filter(s => !s.off).length;
    say('acc', S.persona.name.trim() || x.user.email); say('act', S.persona.text.trim() ? 'Yours' : 'Default'); say('mem', S.memory.on ? S.memory.list.length ? `${S.memory.list.length} saved` : 'On' : 'Off');
    say('skill', n ? `${n} added` : ''); say('link', S.links.length ? `${S.links.length} connected` : 'Connect'); say('bell', x.bell.on ? 'On' : 'Off'); say('model', x.modelName()); say('dev', x.dev.on ? 'On' : 'Off');
    say('theme', nameOf(THEMES, look.get('theme'))); say('accent', nameOf(ACCENTS, look.get('accent')));
    $('setModel').hidden = !x.lab && !x.setup.models?.length; $('pWeb').checked = S.web === 'on'; $('pAloudRow').hidden = $('mic').hidden; try { $('pAloud').checked = localStorage.getItem(TALK) === 'both'; } catch {}
    for (const e of set.querySelectorAll('.face1')) e.textContent = initials();
  }
  function page(to) {
    at = to; $('setTitle').textContent = NAMES[to]; for (const s of set.querySelectorAll(':scope>section')) s.hidden = s.id !== 'p-' + to;
    $('setFind').value = ''; found(); set.scrollTop = 0; x.drawSet(true);
  }
  // Goes one page deeper. Back, also the phone's own, returns to where the user was.
  function deeper(to) { const was = at, y = set.scrollTop; page(to); $('setTitle').focus({ preventScroll: true }); step(set, () => { page(was); set.scrollTop = y; set.querySelector(`#p-${was} [data-to="${to}"]`)?.focus({ preventScroll: true }); }); }
  function found() {
    const q = $('setFind').value.trim().toLowerCase().split(/\s+/).filter(Boolean), l = FIND.filter(f => q.every(w => (f[0] + ' ' + f[2]).toLowerCase().includes(w)));
    $('setAll').hidden = !!q.length; $('setHits').hidden = !q.length;
    $('setHits').innerHTML = q.length ? l.length ? `<div class="list">${l.map(f => `<button data-to="${f[1]}"><span>${esc(f[0])}</span><em>${f[0] === NAMES[f[1]] ? '' : NAMES[f[1]]}</em>${ICON.go}</button>`).join('')}</div>` : '<p class="none">No settings match. Try another word.</p>' : '';
  }
  $('setFind').oninput = found;
  set.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) deeper(b.dataset.to); });
  $('pTheme').onclick = () => menu($('pTheme'), THEMES.map(([v, t, i]) => [i, t, () => { look.set('theme', v); rows(); }, '', look.get('theme') === v]));
  $('pAccent').onclick = () => menu($('pAccent'), ACCENTS.map(([v, t]) => [null, t, () => { look.set('accent', v); rows(); }, '', look.get('accent') === v, v || 'ink']));
  $('pWeb').onchange = () => { change('web', $('pWeb').checked ? 'on' : 'off'); x.drawWeb(); };
  $('pAloud').onchange = () => { try { localStorage.setItem(TALK, $('pAloud').checked ? 'both' : 'text'); } catch {} };
  $('setModel').onclick = () => x.openModels(); $('setDev').onclick = () => $('dev').click();
  $('modDlg').addEventListener('close', () => { if (set.open) rows(); }); $('devDlg').addEventListener('close', () => { if (set.open) rows(); });
  return { rows, page, initials, get at() { return at; } };
}
