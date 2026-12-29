// Projects: chats that share instructions, files and notes. The files sit in one folder of the user's files (src/drive.js).
const list = n => n.length < 200 ? n : n.slice(0, 200);
export function projects(x) {
  const { $, S, ICON, esc, toast, change, drive, count, size, show, nav } = x;
  const find = id => S.projects.find(p => p.id === id), of = c => c?.project ? find(c.project) : null, chatsOf = p => x.chats.filter(c => c.project === p.id);
  const put = p => change('projects', S.projects.some(o => o.id === p.id) ? S.projects.map(o => o.id === p.id ? p : o) : [p, ...S.projects]);
  let open = null, timer = 0, busy = false;

  // Where a chat of the project stands, in words.
  function state(c) {
    const m = c.msgs.at(-1); if (x.runs.has(c)) return ['live', 'Working'];
    if (m?.asks?.some(a => !a.state) || m?.choice && m.choice.picked === undefined) return ['wait', 'Waiting for you'];
    return m?.err ? ['bad', 'Stopped'] : m?.role === 'assistant' ? ['done', 'Answered'] : ['', 'Not answered'];
  }
  function home(p) {
    const l = chatsOf(p);
    return `<div class="proj"><h2>${esc(p.name)}</h2><div class="starts"><button data-p="edit">${ICON.edit}Instructions${p.instructions ? '' : ': none yet'}</button><button data-p="files">${ICON.doc}${p.files?.length ? count(p.files.length, 'file', 'files') : 'Add files'}</button><button data-p="notes">${ICON.mind}${p.notes?.length ? count(p.notes.length, 'note', 'notes') : 'Notes'}</button></div>
      ${l.length ? `<ul class="rows">${l.map(c => { const [k, t] = state(c); return `<li><button data-c="${esc(c.id)}"><b>${esc(c.title || 'New chat')}</b><small class="${k}">${t}</small></button></li>`; }).join('')}</ul>` : '<p class="hint">Write below to start the first chat of this project. Every chat here follows its instructions and knows its files and notes.</p>'}</div>`;
  }
  function side() { $('projs').innerHTML = x.lab ? '' : S.projects.map(p => `<button class="row" data-id="${esc(p.id)}" ${x.chat?.project === p.id ? 'aria-current="true"' : ''}>${ICON.proj}<span>${esc(p.name)}</span>${chatsOf(p).some(c => x.runs.has(c)) ? '<i class="live" role="img" aria-label="Working"></i>' : ''}</button>`).join(''); }
  function saved() { clearTimeout(timer); timer = 0; if (!open) return; const p = find(open.id), v = { name: $('prName').value.trim() || p.name, instructions: $('prText').value }; if (p && (p.name !== v.name || p.instructions !== v.instructions)) { put({ ...p, ...v }); } }
  function edit(p, at) {
    if (!p) return; open = p; nav(false); $('prName').value = p.name; $('prText').value = p.instructions || ''; fill(); show($('projDlg'));
    if (at === 'files') $('prFiles').scrollIntoView({ block: 'center' }); else if (at === 'notes') $('prNotes').scrollIntoView({ block: 'center' }); else if (at === 'new') $('prName').select();
  }
  function fill() {
    const p = find(open.id); if (!p) return;
    $('prNotes').innerHTML = (p.notes || []).map((t, i) => `<li><span>${esc(t)}</span><button class="bad" data-n="${i}" aria-label="Delete note">Delete</button></li>`).join('') || '<li><span class="hint">Olad saves decisions and facts here while you work. You can add some too.</span></li>';
    $('prFiles').innerHTML = (p.files || []).map((f, i) => `<li><span>${esc(f.name)}<small>${size(f.size)}</small></span><button class="bad" data-n="${i}" aria-label="Delete ${esc(f.name)}">Delete</button></li>`).join('') || '<li><span class="hint">No files yet. Every chat of this project can read what you add.</span></li>';
  }
  $('newProj').innerHTML = ICON.plus + 'New project';
  $('newProj').onclick = () => {
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), p = { id, name: 'New project', instructions: '', folder: 'project-' + id.slice(-6), notes: [], files: [] };
    put(p); x.go(x.blank(id)); edit(p, 'new');
  };
  $('projs').onclick = e => { const b = e.target.closest('button'); if (b) x.go(x.blank(b.dataset.id)); };
  $('prName').oninput = $('prText').oninput = () => { clearTimeout(timer); timer = setTimeout(saved, 700); };
  $('projDlg').addEventListener('close', () => { saved(); open = null; if (!x.chat.msgs.length) x.draw(); });
  $('prAdd').onsubmit = e => { e.preventDefault(); const t = $('prNote').value.trim(), p = find(open.id); if (!t) return; put({ ...p, notes: [...(p.notes || []), t].slice(-60) }); $('prNote').value = ''; fill(); };
  $('prNotes').onclick = e => { const b = e.target.closest('button'), p = find(open.id); if (b) { put({ ...p, notes: p.notes.filter((n, i) => i !== +b.dataset.n) }); fill(); } };
  $('prFiles').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const p = find(open.id), f = p.files[b.dataset.n]; b.disabled = true;
    try { await drive('delete', { paths: f.paths }); put({ ...find(p.id), files: find(p.id).files.filter(o => o.paths[0] !== f.paths[0]) }); if (open) fill(); } catch (x) { b.disabled = false; toast(x.error || 'This file could not be deleted.'); }
  };
  $('prUp').onclick = () => $('prPick').click();
  $('prPick').onchange = async () => {
    const id = open.id, l = [...$('prPick').files]; $('prPick').value = ''; if (busy) return; busy = true; $('prUp').disabled = true; $('prUp').textContent = 'Adding…';
    for (const file of l) try {
      if (file.size > 5.5e6) { toast(`${file.name} is over 5.5 MB, which is too big for a project.`); continue; }
      const f = await x.files.read(file), dir = find(id).folder, bytes = async b => new Uint8Array(await b.arrayBuffer()), r = await drive('put', { path: `${dir}/${f.name}`, bytes: await bytes(f.blob) }); if (r.error) { toast(r.error); break; } const paths = [r.path];
      // The words of a document go into a text file beside it, because the AI reads text.
      if (/^(pdf|word)$/.test(f.kind)) { const t = await x.docs.textOf(f.blob, f.kind).catch(() => ''); if (t.trim()) { const w = await drive('put', { path: `${dir}/${f.name}.txt`, bytes: new TextEncoder().encode(t.slice(0, 2e6)) }); if (w.path) paths.push(w.path); } }
      const p = find(id); put({ ...p, files: [...(p.files || []), { name: r.path.slice(dir.length + 1), size: f.size, paths }] }); if (open) fill();
    } catch (e) { toast(typeof e === 'string' ? e : e?.error || `Could not add ${file.name}.`); }
    busy = false; $('prUp').disabled = false; $('prUp').textContent = 'Add files';
  };
  $('prGone').onclick = async () => {
    const b = $('prGone'), p = find(open.id); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again: this deletes its chats and files too'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Delete project'; }, 4000); return; }
    clearTimeout(timer); const l = chatsOf(p); open = null; $('projDlg').close(); for (const c of l) { x.runs.get(c)?.ctl.abort(); x.drop(c); } change('projects', S.projects.filter(o => o.id !== p.id)); x.go(x.blank());
    drive('delete', { paths: [p.folder] }).catch(() => {});
  };
  return {
    of, home, side, edit, has: id => !!find(id),
    tap(e) {
      const b = e.target.closest('[data-p],[data-c]'), p = of(x.chat); if (!b || !p) return false;
      if (b.dataset.c) { const c = x.chats.find(c => c.id === b.dataset.c); if (c) x.go(c); } else edit(p, b.dataset.p); return true;
    },
    // What the AI is told about the project in each of its chats.
    about(p) {
      const l = list((p.files || []).flatMap(f => f.paths.at(-1)));
      return [`This chat is part of the user's project "${p.name}".`, p.instructions?.trim() && `Instructions for this project:\n${p.instructions.trim()}`, l.length && `Files of this project, which you can open with read_file when they matter:\n${l.map(f => '- ' + f).join('\n')}`, p.notes?.length && `Notes from this project:\n${p.notes.map(n => '- ' + n).join('\n')}`].filter(Boolean).join('\n\n');
    },
    // When a reply is finished: keeps its notes, and starts the chats that it asked for.
    after(c, msgs, asked) {
      const p = of(c); if (!p) return;
      const notes = msgs.flatMap(m => m.notes || []).filter(n => !(p.notes || []).includes(n)); if (notes.length) put({ ...p, notes: [...(p.notes || []), ...notes].slice(-60) });
      for (const m of msgs) {
        const l = m.spawn || []; delete m.spawn; if (c.helper) continue;
        for (const [i, s] of l.slice(0, 3).entries()) { // the name comes from the reply, so that two devices do not start it twice
          const id = asked.get(m).id.slice(1, 12) + i; (m.spawned ||= []).push({ id, title: s.title }); if (x.chats.some(o => o.id === id)) continue;
          const n = { ...x.blank(p.id), id, title: s.title, helper: true, msgs: [{ role: 'user', content: s.task }] }; x.save(n); x.ask(n);
        }
      }
    },
  };
}
