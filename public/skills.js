// Skills that users add for themselves, and the box that gets skills from GitHub. The admin page uses the box too.
export function ownSkills(x) {
  const { $, S, esc, api, toast, change, count } = x; let found = null, busy = false, shown = -1;
  const q = () => '?' + new URLSearchParams({ user: x.user.id }), idOf = s => ('my-' + s.id).slice(0, 40);
  // all: only for all users (the admin page). Otherwise the owner can choose.
  const box = all => `<form class="getSkill" data-all="${all ? 1 : ''}"><label>Link from GitHub</label><div class="inline"><input type="url" inputmode="url" placeholder="https://github.com/…" aria-label="Link from GitHub" value="${esc(found?.link || '')}"><button class="solid">Find</button></div><p class="hint">A repository, or a folder in it with a SKILL.md. Add only skills from people you trust, because Olad follows them.</p><p class="err" role="alert" hidden></p></form>
    ${found?.list ? `<ul class="rows found">${found.list.map((s, i) => `<li><button data-look="${i}" aria-expanded="${shown === i}"><b>${esc(s.name)}</b><small>${esc(s.when)}</small></button>${all ? '' : `<button class="line" data-mine="${i}" ${s.mine ? 'disabled' : ''}>${s.mine ? 'Added' : x.setup.admin ? 'For me' : 'Add'}</button>`}${x.setup.admin ? `<button class="line" data-every="${i}" ${s.every ? 'disabled' : ''}>${s.every ? 'Added' : 'For all'}</button>` : ''}</li>${shown === i ? `<li><pre class="skillText">${esc(s.text)}${s.files.length ? esc('\n\nFiles: ' + s.files.map(f => f.path).join(', ')) : ''}</pre></li>` : ''}`).join('')}</ul>` : ''}`;
  let where = null; // the element that shows the box, and how to draw it again
  const redraw = () => { if ($('set').open && !$('p-skill').hidden) draw(); else x.admSkills(); };
  function draw() {
    $('p-skill').innerHTML = `<p>A skill is know-how for one kind of task. Olad opens it by itself when a task needs it.</p>${box(false)}<h3>Your skills</h3>`
      + (S.skills.length ? `<ul class="rows">${S.skills.map(s => `<li><span><b>${esc(s.name)}</b><small>${esc(s.when)}</small></span><label class="switch"><input type="checkbox" role="switch" data-sk="${esc(s.id)}" aria-label="${esc(s.name)}" ${s.off ? '' : 'checked'}></label><button class="bad" data-out="${esc(s.id)}">Remove</button></li>`).join('')}</ul>` : '<p class="hint">You have not added any. Olad already has skills of its own.</p>');
  }
  async function find(link) {
    if (busy) return; busy = true; found = { link }; shown = -1; redraw(); const say = t => { for (const f of document.querySelectorAll('.getSkill')) { const e = f.querySelector('.err'); e.textContent = t; e.hidden = !t; } }, b = [...document.querySelectorAll('.getSkill .solid')]; b.forEach(b => { b.disabled = true; b.textContent = 'Looking…'; });
    try { found = { link, list: (await api('link/skill' + q(), { link })).skills }; if (found.list.length === 1) shown = 0; busy = false; redraw(); } catch (e) { busy = false; redraw(); say(e?.error || 'The skill could not be read. Try again.'); }
  }
  document.addEventListener('submit', e => { const f = e.target.closest?.('.getSkill'); if (!f) return; e.preventDefault(); e.stopPropagation(); const v = f.querySelector('input').value.trim(); if (v) find(v); }, true);
  document.addEventListener('click', async e => {
    const b = e.target.closest('.found button,[data-out]'); if (!b) return; const d = b.dataset;
    if (d.out) { change('skills', S.skills.filter(s => s.id !== d.out)); return draw(); }
    if (d.look) { shown = shown === +d.look ? -1 : +d.look; return redraw(); }
    const s = found.list[d.mine ?? d.every], { id, name, when, text, files, from } = s;
    if (d.mine) {
      const l = [...S.skills.filter(o => o.id !== idOf(s)), { id: idOf(s), name, when, text, files, from }];
      if (l.length > 30 || JSON.stringify(l).length > 6e5) return toast('There is no room for more skills. Remove one first.');
      change('skills', l); s.mine = true; toast(`${name} is added. Olad knows it from your next message on.`);
    } else { b.disabled = true; if (!await x.everyone({ id: ('gh-' + id).slice(0, 40), name, when, text, files, from })) { b.disabled = false; return; } s.every = true; toast(`${name} is added for all users.`); }
    redraw();
  });
  document.addEventListener('change', e => { const id = e.target.dataset?.sk; if (id) change('skills', S.skills.map(s => s.id === id ? { ...s, off: !e.target.checked } : s)); });
  return { draw, box, find, forJob: () => S.skills.filter(s => !s.off).map(({ from, off, ...s }) => s) };
}
