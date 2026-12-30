// Skills that users add for themselves, and the box that gets skills from GitHub. The admin page uses the box too.
// The list is with the user's settings. The text of each skill is a file of the account, so there is room for many.
import { rank } from './know.js';
const MOST = 500;
export function ownSkills(x) {
  const { $, S, esc, api, toast, change, count } = x; let found = null, busy = false, shown = -1, seek = '';
  const q = () => '?' + new URLSearchParams({ user: x.user.id });
  const left = k => (found?.list || []).filter(s => !s[k]), all1 = (k, t) => left(k).length > 1 ? `<button class="solid" data-pack="${k}">${t}</button>` : '';
  // all: only for all users (the admin page). Otherwise the owner can choose.
  const box = all => `<form class="getSkill" data-all="${all ? 1 : ''}"><label>Link from GitHub</label><div class="inline"><input type="url" inputmode="url" placeholder="https://github.com/…" aria-label="Link from GitHub" value="${esc(/^files:/.test(found?.link) ? '' : found?.link || '')}"><button class="solid">Find</button></div><p class="hint">A repository, or a folder in it with a SKILL.md. Add only skills from people you trust, because Olad follows them.</p><p class="err" role="alert" hidden></p></form>
    ${found?.list ? `${found.list.length > 1 ? `<div class="btns found">${all ? '' : all1('mine', x.setup.admin ? `Add all ${left('mine').length} for me` : `Add all ${left('mine').length}`)}${x.setup.admin ? all1('every', `Add all ${left('every').length} for everyone`) : ''}</div>` : ''}<ul class="rows found">${found.list.map((s, i) => `<li><button data-look="${i}" aria-expanded="${shown === i}"><b>${esc(s.name)}</b><small>${esc(s.when)}</small></button>${all ? '' : `<button class="line" data-mine="${i}" ${s.mine ? 'disabled' : ''}>${s.mine ? 'Added' : x.setup.admin ? 'For me' : 'Add'}</button>`}${x.setup.admin ? `<button class="line" data-every="${i}" ${s.every ? 'disabled' : ''}>${s.every ? 'Added' : 'For all'}</button>` : ''}</li>${shown === i ? `<li><pre class="skillText">${esc(s.text)}${s.files.length ? esc('\n\nFiles: ' + s.files.map(f => f.path).join(', ')) : ''}</pre></li>` : ''}`).join('')}</ul>` : ''}`;
  const redraw = () => { if ($('set').open && !$('p-skill').hidden) draw(); else x.admSkills(); sift(); };
  // A field to search a long list, which comes right after it.
  const filter = n => n > 12 ? `<input type="search" class="sift" placeholder="Search skills" aria-label="Search skills" value="${esc(seek)}">` : '';
  const sift = () => { for (const f of document.querySelectorAll('.sift')) for (const li of f.nextElementSibling.children) li.hidden = !!seek && !li.innerText.toLowerCase().includes(seek.toLowerCase()); };
  function draw() {
    $('p-skill').innerHTML = `<p>A skill is know-how for one kind of task. Olad opens it by itself when a task needs it. To be sure of it, write “use the … skill” with its name, or tap one below.</p>${box(false)}<h3>Your skills${S.skills.length ? ` (${S.skills.length})` : ''}</h3>`
      + (S.skills.length ? `${filter(S.skills.length)}<ul class="rows">${S.skills.map(s => `<li><button data-go="${esc(s.id)}" aria-label="Use ${esc(s.name)}"><b>${esc(s.name)}</b><small>${esc(s.when)}</small></button><label class="switch"><input type="checkbox" role="switch" data-sk="${esc(s.id)}" aria-label="${esc(s.name)}" ${s.off ? '' : 'checked'}></label><button class="bad" data-out="${esc(s.id)}">Remove</button></li>`).join('')}</ul>` : '<p class="hint">You have not added any. Olad already has skills of its own.</p>');
    sift();
  }
  async function find(link) {
    if (busy) return; busy = true; found = { link }; shown = -1; redraw(); const say = t => { for (const f of document.querySelectorAll('.getSkill')) { const e = f.querySelector('.err'); e.textContent = t; e.hidden = !t; } }, b = [...document.querySelectorAll('.getSkill .solid')]; b.forEach(b => { b.disabled = true; b.textContent = 'Looking…'; });
    try { found = { link, list: (await api('link/skill' + q(), { link })).skills }; if (found.list.length === 1) shown = 0; busy = false; redraw(); } catch (e) { busy = false; redraw(); say(e?.error || 'The skill could not be read. Try again.'); }
  }
  const file = ({ text, files }) => new Blob([JSON.stringify({ text, files })], { type: 'application/json' });
  const src = s => String(s.from || '').replace(/\/tree\/[^/]+/, ''); // the same skill, whichever link it came from
  // Adds skills for this user. Skills from before their texts were files are moved along.
  async function addMine(l) {
    const old = S.skills.filter(s => s.text !== undefined), ids = await x.keepFiles([...old, ...l].map(file));
    const now = S.skills.map(s => { const i = old.indexOf(s); if (i < 0) return s; const { text, files, ...r } = s; return { ...r, f: ids[i] }; }), gone = []; let n = 0;
    for (const [i, s] of l.entries()) {
      let id = ('my-' + s.id).slice(0, 40), at = now.findIndex(o => o.id === id); if (at >= 0 && src(now[at]) !== src(s)) { for (let k = 2; (at = now.findIndex(o => o.id === id)) >= 0 && src(now[at]) !== src(s); k++) id = `${('my-' + s.id).slice(0, 36)}-${k}`; } // another one with the same name
      if (at < 0 && now.length >= MOST) break; const v = { id, name: s.name, when: s.when, from: s.from, f: ids[old.length + i] };
      if (at < 0) now.push(v); else { gone.push(now[at].f); now[at] = v; } s.mine = true; n++;
    }
    const used = new Set(now.map(s => s.f)); x.sendFiles(ids.filter(id => used.has(id))); change('skills', now); x.dropFiles([...gone, ...ids.filter(id => !used.has(id))]); return n;
  }
  // Adds skills for all users, in parts that are not too big to send.
  async function addEvery(l) {
    for (let i = 0; i < l.length;) {
      const part = []; let size = 0; while (i < l.length && part.length < 50 && (!part.length || size < 1e6)) { const { id, name, when, text, files, from } = l[i++]; part.push({ id: ('gh-' + id).slice(0, 40), name, when, text, files, from }); size += JSON.stringify(part.at(-1)).length; }
      if (l.length > 1) toast(`Adding ${count(l.length, 'skill', 'skills')}…`);
      if (!await x.everyone(part)) return false; for (const s of l.slice(i - part.length, i)) s.every = true;
    }
    return true;
  }
  document.addEventListener('submit', e => { const f = e.target.closest?.('.getSkill'); if (!f) return; e.preventDefault(); e.stopPropagation(); const v = f.querySelector('input').value.trim(); if (v) find(v); }, true);
  document.addEventListener('click', async e => {
    const b = e.target.closest('.found button,[data-out],#p-skill [data-go]'); if (!b) return; const d = b.dataset;
    if (d.out) { const s = S.skills.find(s => s.id === d.out); change('skills', S.skills.filter(o => o !== s)); x.dropFiles([s?.f]); return draw(); }
    if (d.go) { const s = S.skills.find(s => s.id === d.go); if (s.off) change('skills', S.skills.map(o => o === s ? { ...o, off: false } : o)); return x.write(`Use the ${s.name} skill: `); }
    if (d.look) { shown = shown === +d.look ? -1 : +d.look; return redraw(); }
    if (busy) return; busy = true; const mine = d.mine !== undefined || d.pack === 'mine', l = d.pack ? left(d.pack) : [found.list[d.mine ?? d.every]], what = l.length > 1 ? `${l.length} skills are` : `${l[0].name} is`; b.disabled = true;
    try {
      if (mine) { const n = await addMine(l); toast(n < l.length ? `${n ? `${count(n, 'skill is', 'skills are')} added. ` : ''}You have ${MOST} skills now, which is the most Olad can hold for you. Remove some to add others.` : `${what} added. Olad knows ${l.length > 1 ? 'them' : 'it'} from your next message on.`); }
      else if (await addEvery(l)) toast(`${what} added for all users.`);
      if (d.pack && !left(d.pack).length) { found = null; shown = -1; } // the list of the user is what counts now
    } catch (e) { console.error(e); toast('This could not be added. Try again.'); } finally { busy = false; }
    redraw();
  });
  document.addEventListener('input', e => { if (e.target.matches('.sift')) { seek = e.target.value; sift(); } });
  document.addEventListener('change', e => { const id = e.target.dataset?.sk; if (id) change('skills', S.skills.map(s => s.id === id ? { ...s, off: !e.target.checked } : s)); });
  return {
    draw, box, find, filter, sift,
    // What goes with a message: the list, and the text only where the account does not have it yet. A scheduled task (pack) takes the
    // texts of the skills that fit it along, because it runs without the user's login.
    async forJob(words, pack) {
      const on = S.skills.filter(s => !s.off); if (!on.length) return []; const out = []; let room = 3e5;
      for (const [i, { s }] of rank(on, words).entries()) {
        const { id, name, when, f, text, files } = s, head = { id, name, when: i < 40 ? when : when.slice(0, 60) };
        if (f && !pack && (i > 9 || !x.waits(f))) { out.push({ ...head, f }); continue; } if (pack && i > 19) break;
        try { const b = f ? JSON.parse(await (await x.files.get({ id: f })).text()) : { text, files }, size = JSON.stringify(b).length; if (pack && size > room) continue; room -= size; out.push({ ...head, ...b }); } catch (e) { console.error(e); }
      }
      return out;
    },
  };
}
