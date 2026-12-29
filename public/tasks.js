// Scheduled tasks: the page for them, and the chats that their answers go into. src/tasks.js runs them on the server.
import { DAYS, good, say, today } from './when.js';
const OFTEN = [['day', 'Every day'], ['work', 'Every weekday'], ['week', 'Every week'], ['month', 'Every month'], ['hour', 'Every hour'], ['once', 'Once']];
const WHY = { away: 'Paused, because Olad was not opened for 14 days', daily: 'Skipped last time: the limit of messages for that day was reached', failed: 'Did not start last time' };

export function schedule(x) {
  const { $, S, ICON, esc, toast, api, show, nav } = x, zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let all = null, form = null, busy = false, timer = 0, asking = null, got = [], last = 0;
  const ask = async (op, body = {}) => { const r = await api(`tasks/${op}?` + new URLSearchParams({ user: x.user.id }), body); all = r.tasks; collect(r); wait(r.now); return r; };
  const time = t => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // Puts the answers of runs into chats. The name of a chat comes from its run, so that two devices make the same one.
  function collect(r) {
    for (const d of r.runs) {
      const id = d.t.toString(36) + d.id.slice(-4); got.push(d.id); if (x.chats.some(c => c.id === id) || x.wasDropped(id)) continue;
      const c = { ...x.blank(S.projects.some(p => p.id === d.project) ? d.project : ''), id, title: d.name, task: d.task, unread: true, msgs: [{ role: 'user', content: d.text }, { role: 'assistant', content: '', run: { id: d.id, p: d.p, m: d.m, next: [] } }] };
      x.save(c); x.wait(c);
    }
    if (r.runs.length) x.side();
  }
  // Asks again when the next task has started. "now" is the server's clock.
  function wait(now) {
    clearTimeout(timer); const l = all.map(t => t.next).filter(Boolean); if (l.length) timer = setTimeout(() => { if (!document.hidden) news(true); }, Math.min(2 ** 31 - 1, Math.max(3000, Math.min(...l) - now + 4000)));
  }
  // What the server needs to run the task without this page. It is made again now and then, because models and instructions change.
  async function put(t, renew) { return ask('put', { task: t, job: await x.pack(t), ...(renew ? { renew: true } : {}) }); }
  async function news(now) {
    if (x.lab || asking || !now && Date.now() - last < 6e4) return asking; last = Date.now();
    return asking = (async () => {
      try {
        const old = got.splice(0); await ask('list', { got: old }).catch(e => { got.push(...old); throw e; });
        for (const t of all.filter(t => t.on && Date.now() - t.made > 2 * 864e5)) await put(t, true);
        if ($('tasks').open && !form) draw();
      } catch (e) { if (!e?.error) console.error(e); } finally { asking = null; }
    })();
  }

  const input = (id, label, html) => `<div class="field"><label for="${id}">${label}</label>${html}</div>`;
  const pick = (id, l, v) => `<select id="${id}">${l.map(([k, t]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  function draw() {
    const b = $('tasksBody'); $('tasksTitle').textContent = form ? form.old ? 'Change task' : 'New task' : 'Scheduled';
    if (!form) {
      b.innerHTML = `<p>Olad does these by itself, also when it is closed. Each answer waits for you in a new chat.</p><button id="tNew" class="solid">New task</button>${x.bell.html()}`
        + (all === null ? '<p class="hint">Loading…</p>' : all.length ? `<ul class="rows">${all.map(t => `<li><button data-t="${esc(t.id)}"><b>${esc(t.name)}</b><small>${esc(say(t.when))}</small><small class="${t.why ? 'bad' : ''}">${esc(WHY[t.why] || (t.on ? 'Next: ' + time(t.next) : t.when.every === 'once' && t.last ? 'Done' : 'Paused'))}</small></button><button class="line" data-now="${esc(t.id)}">Run now</button></li>`).join('')}</ul>` : '<p class="hint">No tasks yet. For example: “Every weekday at 7, open the news site I like and give me the five main stories.” You can also ask for one in a chat.</p>');
      return;
    }
    const t = form, w = t.when;
    b.innerHTML = `<form id="tForm">${input('tText', 'What should Olad do?', `<textarea id="tText" rows="5" maxlength="12000" required placeholder="Write it as you would in a chat">${esc(t.text)}</textarea>`)}
      ${input('tName', 'Name', `<input id="tName" type="text" maxlength="60" autocomplete="off" value="${esc(t.name)}">`)}
      <div class="two">${input('tEvery', 'How often', pick('tEvery', OFTEN, w.every))}${input('tAt', w.every === 'hour' ? 'Minutes past the hour, as 00:15' : 'Time', `<input id="tAt" type="time" required value="${esc(w.at)}">`)}</div>
      ${w.every === 'week' ? input('tDay', 'Day', pick('tDay', [1, 2, 3, 4, 5, 6, 0].map(d => [d, DAYS[d]]), w.day)) : w.every === 'month' ? input('tDay', 'Day of the month', pick('tDay', Array.from({ length: 31 }, (_, i) => [i + 1, i + 1]), w.day)) : w.every === 'once' ? input('tDate', 'Date', `<input id="tDate" type="date" required min="${today(zone)}" value="${esc(w.date)}">`) : ''}
      ${S.projects.length ? input('tProj', 'Project', pick('tProj', [['', 'None'], ...S.projects.map(p => [p.id, p.name])], t.project)) : ''}
      <label class="switch"><input id="tReach" type="checkbox" ${t.reach ? 'checked' : ''}><span><b>Use my files and connected apps</b><small>The server then keeps a key to them for this task, which your password does not lock. Changes in apps still wait for your OK, unless you chose Always. Apps whose login has to be renewed, and Blender, cannot be used.</small></span></label>
      <label class="switch"><input id="tOn" type="checkbox" ${t.on ? 'checked' : ''}><span><b>On</b><small>Turn this off to pause the task.</small></span></label>
      <p id="tErr" class="err" role="alert" hidden></p><div class="btns"><button class="solid">Save</button><button type="button" class="line" id="tBack">Cancel</button></div>
      ${t.old ? '<button type="button" id="tGone" class="bad">Delete task</button>' : ''}<p class="hint">The time is in ${esc(zone.replace(/_/g, ' '))}. The task’s words and your instructions are kept on the server so that it can run without you. Each run counts as one message.</p></form>`;
  }
  function read() {
    const w = { ...form.when, every: $('tEvery').value, at: $('tAt').value.slice(0, 5), zone }; if ($('tDay')) w.day = +$('tDay').value; if ($('tDate')) w.date = $('tDate').value;
    return Object.assign(form, { text: $('tText').value, name: $('tName').value, project: $('tProj')?.value || '', reach: $('tReach').checked, on: $('tOn').checked, when: w });
  }
  const fresh = (t = {}) => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: '', text: '', project: '', reach: false, on: true, ...t, when: { every: 'day', at: '08:00', day: 1, date: '', zone, ...t.when } });
  function open(t) { nav(false); form = t ? fresh(t) : null; draw(); show($('tasks')); if (!all) news(true); }
  const say2 = e => e?.error || 'That did not work. Try again.';

  $('tasksBtn').innerHTML = ICON.clock + 'Scheduled'; $('tasksBtn').onclick = () => { open(); news(true); };
  $('tasks').addEventListener('close', () => { form = null; });
  $('tasksBody').addEventListener('change', e => { if (e.target.id !== 'tEvery') return; read(); const w = form.when; if (w.every === 'week' && !(w.day >= 0 && w.day < 7)) w.day = 1; if (w.every === 'month' && !(w.day > 0)) w.day = 1; if (w.every === 'once') w.date ||= today(zone); draw(); $('tEvery').focus(); });
  $('tasksBody').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || busy) return;
    if (b.id === 'tNew') { form = fresh(); draw(); return $('tText').focus(); } if (b.id === 'tBack') { form = null; return draw(); }
    if (b.dataset.t) { const t = all.find(t => t.id === b.dataset.t); form = { ...structuredClone(t), old: true }; form.when.zone = zone; return draw(); }
    if (b.id === 'tGone' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete it'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete task'; } }, 4000); return; }
    if (b.id !== 'tGone' && !b.dataset.now) return;
    busy = true; b.disabled = true;
    try { if (b.dataset.now) { await ask('now', { id: b.dataset.now }); toast('It is running. The answer comes in a new chat.'); } else { await ask('drop', { id: form.id }); form = null; } draw(); } catch (x) { b.disabled = false; toast(say2(x)); } finally { busy = false; }
  });
  $('tasksBody').addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return; const t = read(), b = e.target.querySelector('.solid'), bad = m => { $('tErr').textContent = m; $('tErr').hidden = false; };
    if (!t.text.trim()) return bad('Write what Olad should do.'); if (!good(t.when)) return bad('Pick a time.');
    t.name = t.name.trim() || t.text.trim().split('\n')[0].slice(0, 50); busy = true; b.disabled = true; b.textContent = 'Saving…';
    try { const { old, ...v } = t; await put(v); form = null; draw(); toast(v.on ? say(v.when) : 'Saved. The task is paused.'); } catch (x) { if (!x?.error) console.error(x); b.disabled = false; b.textContent = 'Save'; bad(say2(x)); } finally { busy = false; }
  });
  return { news, open, text: t => `${say(t.when)} · Set up` };
}
