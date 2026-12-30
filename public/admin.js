// The page of the owner: API keys, the model for everyone, the overall instructions, skills and limits. The server checks
// for every request that it comes from the owner (src/shared.js), so hiding this from others is only for a clean page.
import { SPARE } from './pick.js';
export function adminPage(x) {
  const { $, S, ICON, SERVICES, KEYED, esc, api, toast, show, nav, count, ownKeys, setKeys } = x;
  let listAt = 0; // where the list of skills was before one was opened
  let A = null, tab = 'over', skill = null, timer = 0;
  let adding = null; // the open form for an API: { p } or { id } of one to change
  const dying = new Set(); let queue1 = Promise.resolve(); // skills that are being deleted
  const got = r => { r.skills = r.skills.filter(s => !dying.has(s.id)); A = r; x.setup = { ...r.setup, admin: true }; if ($('adm').open) draw(); }, run = async (what, body = {}) => { try { got(await api('admin/' + what, body)); return true; } catch (e) { toast(e?.error || 'This could not be saved. Try again.'); return false; } };
  const set = async (v, say = 'Saved for all users.') => { if (await run('set', v)) say && toast(say); };
  for (const [id, icon, text] of [['admBtn', 'key', 'Admin settings'], ['toUser', 'eye', 'Open the user page'], ['toAdmin', 'key', 'Admin']]) $(id).innerHTML = ICON[icon] + `<span>${text}</span>`;
  $('admBtn').onclick = () => open(); $('toUser').onclick = () => { location.href = '/'; }; $('toAdmin').onclick = () => { location.href = '/admin'; };
  async function open(t = 'over', p) {
    if (!x.setup.admin) return; nav(false); tab = t; skill = null; adding = p ? { p } : null; $('admBody').innerHTML = '<p class="none">Opening…</p>'; show($('adm')); tabs(); if (await run('show')) test(...A.apis.map(a => a.id).filter(p => !A.works[p])); // added before there was a test
  }
  const NAMES = { over: 'Admin settings', keys: 'API keys', models: 'Models', train: 'Training', skills: 'Skills', apps: 'Connections' };
  const tabs = () => { $('admTitle').textContent = NAMES[tab]; };
  // The overview lists the pages. Each one is a step deeper, and Back returns.
  function to(t) { const was = tab, y = $('adm').scrollTop, turn = (t, y) => { flush(); tab = t; skill = adding = null; tabs(); if (A) draw(); $('adm').scrollTop = y; }; turn(t, 0); $('admTitle').focus({ preventScroll: true }); x.step($('adm'), () => turn(was, y)); }
  // Lists often hold models that a key may not use. This sends each one a tiny message with the owner's key, and keeps
  // those that answer. It starts by itself when a key is added. queue: services that wait for their turn.
  let testing = null, tested = null, queue = []; // { p, n, all, good } while it runs, { p, all, good, why } after
  const progress = () => !testing.all ? 'Loading the models…' : `Checked ${testing.n} of ${testing.all}, ${testing.good} work`;
  const canTest = p => SERVICES[p] && !/^(pollinations|classic|cloudflare)$/.test(p) && !!A?.keys[p]?.length;
  // Does this model answer? Throws when it does not.
  async function hello(p, id) {
    const go = k => x.shared(p, { model: id, [k]: 16, messages: [{ role: 'user', content: 'Say hi' }] }, AbortSignal.timeout(25e3)).then(r => r.text());
    try { await go(p === 'openai' ? 'max_completion_tokens' : 'max_tokens'); }
    catch (e) { if (e?.status !== 400 || !/max_(completion_)?tokens|output limit/i.test(e.shown)) throw e; if (!/reached|could not finish/i.test(e.shown)) await go(p === 'openai' ? 'max_tokens' : 'max_completion_tokens'); }
  }
  const entry = (m, on) => ({ id: m.id, name: m.name, sees: m.sees, tools: m.tools !== false, quick: !!m.quick, ...(m.ms ? { ms: m.ms } : {}), pay: m.p === 'openrouter' ? m.note !== 'Free' : m.p !== 'cloudflare' && !SERVICES[m.p].own, on });
  const keep = async (p, list, full) => { A = await api('admin/set', { works: { p, list, full } }); x.setup = { ...A.setup, admin: true }; };
  function test(...ps) { for (const p of ps) if (canTest(p) && testing?.p !== p && !queue.includes(p)) queue.push(p); if (!testing) nextTest(); else if ($('adm').open) draw(); }
  async function nextTest() {
    const p = queue.shift(); if (!p) return; if (!canTest(p)) return nextTest();
    tested = null; testing = { p, n: 0, all: 0, good: 0 }; const paint = () => { for (const b of $('admBody').querySelectorAll('[data-now]')) b.textContent = progress(); };
    if ($('adm').open) draw(); const good = [], whys = {}; let over = '';
    try {
      let l = await x.loadList(p), pause = null, tired = 0; const free = p === 'openrouter';
      if (free) { // hundreds of models, and few free messages a day: only the best free ones are tried
        const top = ['chat', 'code', 'site', 'hard'].map(k => x.facts.picks?.free?.[k] || []), ids = [...new Set(Array.from({ length: 12 }, (_, i) => top.map(t => t[i]?.id)).flat())];
        l = l.filter(m => m.note === 'Free' && m.makes.includes('text') && m.id !== 'openrouter/free'); l = [...ids.map(id => l.find(m => m.id === id)).filter(Boolean), ...l.filter(m => !ids.includes(m.id))].slice(0, 10);
      }
      const cut = l.length > 150; l = l.slice(0, 150); const todo = [...l]; testing.all = l.length; paint();
      const one = async m => {
        for (let i = 0; ; i++) {
          await pause; if (over) return;
          const t = Date.now(); try { await hello(p, m.id); m.ms = Date.now() - t; return good.push(m); }
          catch (e) {
            if (e?.status === 429 && i < 3) { pause ??= new Promise(ok => setTimeout(ok, 20e3)).then(() => { pause = null; }); continue; } // the limit for a minute
            if (e?.code === 'many' || e?.status === 429 && ++tired >= (good.length ? 3 : 1)) { over = e.shown; todo.length = 0; return; }
            const why = e?.shown || 'No answer came.', k = why.replace(/[\w-]*\d[\w-]*/g, '#'); (whys[k] ||= { why, n: 0 }).n++; return;
          }
        }
      };
      await Promise.all(Array.from({ length: 5 }, async () => { while (todo.length) { await one(todo.shift()); testing.n++; testing.good = good.length; paint(); } }));
      // What the owner turned on or off stays so. New ones are shown to users, unless they cost credit.
      const was = A.works[p]?.list || [], order = m => l.indexOf(m), list = good.sort((a, b) => order(a) - order(b)).map(m => { const e = entry(m, false), old = was.find(o => o.id === m.id); return { ...e, on: old ? old.on : !e.pay || A.paid }; });
      // What was not reached this time is not lost.
      for (const o of was) if ((free || over || cut) && !list.some(m => m.id === o.id) && (over || !l.some(m => m.id === o.id))) list.push(o);
      if (canTest(p)) await keep(p, list, !free && !over && !cut); // else the key was removed meanwhile
      tested = { p, all: l.length, good: good.length, on: list.filter(m => m.on).length, pay: list.some(m => m.pay && !m.on), why: over || Object.values(whys).sort((a, b) => b.n - a.n)[0]?.why || '', over: !!over, free };
    } catch (e) { tested = { p, all: 0, good: 0, why: e?.shown || e?.error || 'The test did not work. Try again.' }; }
    testing = null; const name = SERVICES[p]?.name;
    if (!$('adm').open || tab !== 'keys' || adding) name && toast(tested.good ? `${name}: ${tested.good} of ${tested.all} models work.` : `${name}: no model answered. See Admin settings, API keys.`);
    if ($('adm').open && !timer && (tab === 'keys' ? !adding : tab === 'models')) draw();
    nextTest();
  }
  // One more model for users, from the list of all models. It has to answer first.
  async function addOne(m) {
    const w = A.works[m.p], old = w?.list.find(o => o.id === m.id);
    if (old && !old.down) return run('set', { open: { p: m.p, id: m.id, on: !old.on } });
    toast(`Checking ${m.name}…`);
    try { await hello(m.p, m.id); await keep(m.p, [...(w?.list || []).filter(o => o.id !== m.id), entry(m, true)], !!w?.full); if ($('adm').open) draw(); toast(`${m.name} works. Users can choose it now.`); return true; }
    catch (e) { toast(e?.shown || e?.error || `${m.name} did not answer, so it was not added.`); return false; }
  }
  const result = () => {
    if (testing) return `<div class="ask" role="status"><b>Finding the models of ${esc(SERVICES[testing.p]?.name || '')} that work</b><p data-now>${progress()}</p><p class="hint">Keep Olad open until this is done. Each model gets one tiny message.</p></div>`;
    if (!tested || !SERVICES[tested.p]) return ''; const t = tested, n = esc(SERVICES[t.p].name);
    return t.good ? `<div class="ask"><b>${n}: ${t.good} of ${t.all} ${t.free ? 'free models tried' : 'models'} work</b><p>${t.on ? `Users can choose ${t.on} of them now, and Automatic uses them.` : 'Users do not see them yet.'}${t.pay ? ' Models that may cost credit stay off until you turn them on.' : ''}${t.over ? ' The test stopped early, because the limit of the service was reached.' : ''}</p><div class="btns"><button class="solid" data-go="models">Choose what users see</button><button class="line" data-try="${t.p}">Try in a test chat</button></div></div>`
      : `<div class="ask"><b>${n}: no model answered</b><p>${esc(t.why)}</p><p class="hint">Check that you copied the right key, that your account there is verified, and that the key may use the models.</p></div>`; };
  const apiOf = p => A.apis.find(a => a.id === p), OTHER = 'other';
  // Shows the fields that fit the chosen service. What was typed stays.
  const link = () => {
    if (!$('kSvc')) return; const p = $('kSvc').value, s = SERVICES[p], other = p === OTHER;
    $('kName').closest('div').hidden = $('kHelp').hidden = !other; $('kMods').hidden = !other || !$('kNames').value && !$('kMods').dataset.on;
    $('kUrl').readOnly = !other; if (other) $('kUrl').value = $('kUrl').dataset.v || ''; else $('kUrl').value = apiOf(p)?.url || A.bases[p] || '';
    if (!$('kLink')) return; $('kLink').parentElement.hidden = !s?.link; if (s?.link) { $('kLink').href = s.link; $('kLink').textContent = `Get a key from ${s.name}`; }
  };
  function apiForm() {
    const old = adding.id && apiOf(adding.id), p = SERVICES[adding.p] ? adding.p : OTHER;
    return `<form id="kAdd" class="ask" novalidate><h3>${old ? `Change ${esc(old.name)}` : 'Add API'}</h3>
      <div ${old ? 'hidden' : ''}><label for="kSvc">Service</label><select id="kSvc"><option value="${OTHER}">Any API, with a base URL</option>${KEYED.map(k => `<option value="${k}" ${k === p ? 'selected' : ''}>${esc(SERVICES[k].name)}</option>`).join('')}</select></div>
      <div><label for="kName">Name</label><input id="kName" maxlength="40" autocomplete="off" placeholder="For example: Arena" value="${esc(old?.name || '')}"></div>
      <label for="kUrl">Base URL</label><input id="kUrl" type="url" inputmode="url" maxlength="500" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://api.example.com/v1" value="${esc(old?.url || '')}" data-v="${esc(old?.url || '')}" aria-describedby="kHelp kErr">
      <p class="hint" id="kHelp">The API documents of the service show it. The service has to be “OpenAI-compatible”, as most are.</p>
      ${old ? '' : '<label for="kText">API key</label><input id="kText" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="kErr"><p class="hint"><a id="kLink" target="_blank" rel="noopener"></a></p>'}
      <div id="kMods" ${old ? 'data-on="1"' : ''}><label for="kNames">Model names</label><textarea id="kNames" rows="3" autocapitalize="off" spellcheck="false" placeholder="One in each line">${esc((old?.models || []).join('\n'))}</textarea><p class="hint">Only for a service that gives no list of its models. Otherwise leave this empty.</p></div>
      <p class="err" id="kErr" role="alert" hidden></p><div class="btns"><button class="solid" id="kOk">${old ? 'Save' : 'Add API'}</button><button type="button" class="line" id="kNo">Cancel</button></div></form>`;
  }
  const sw = (k, on, name, about) => `<label class="switch"><input type="checkbox" role="switch" data-k="${k}" ${on ? 'checked' : ''}><span><b>${name}</b><small>${about}</small></span></label>`;
  // Which limits were reached lately, and when they end.
  function limits() {
    const now = Date.now(), day = 864e5, west = () => { const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles' }).split(':'); return now + day - (h * 60 + +m) * 6e4; }, clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), end = Math.ceil(now / day) * day;
    const all = Object.entries(A.limits || {}); if (A.stats.spent >= 1 && !all.some(([k, x]) => k.startsWith('cloudflare') && x.t > end - day)) all.push(['cloudflare chat', { status: 429, day: true, t: now }]);
    const rows = all.filter(([k, x], i) => !(x.day && k.startsWith('cloudflare') && all.findIndex(([o, y]) => y.day && o.startsWith('cloudflare')) < i) && (x.day ? x.t > (/^(cloudflare|openrouter) /.test(k) ? end - day : now - day) : x.status === 429 ? x.t > now - 36e5 : x.t > now - 7 * day)).sort((a, b) => b[1].t - a[1].t).map(([k, x]) => {
      const [p, what] = k.split(' '), n = SERVICES[p]?.name.replace(', free', '') || 'Free pictures without a key';
      const text = x.day ? `Today’s ${p === 'openrouter' ? 'free messages are' : 'free amount is'} used up. ${p === 'google' ? `It starts again at ${clock(west())}` : /^(cloudflare|openrouter)$/.test(p) ? `It starts again at ${clock(end)}` : 'It comes back within a day'}.` : x.status === 429 ? 'Too many requests at once. This is usually over in a minute.' : x.status === 402 ? `There was not enough credit on your ${n} account. Add credit there to use it again.` : `${n} refused the key. Check it under API keys.`;
      return `<li><span><b>${n}, ${p === 'cloudflare' && x.day ? 'chat and pictures' : what === 'images' ? 'pictures' : 'chat'}</b><small>${text}</small><small>Last time: ${new Date(x.t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</small></span></li>`; });
    return rows.length ? `<h3>Limits reached</h3><ul class="rows">${rows.join('')}</ul>` : '';
  }
  // The services whose free models can help out when the others have none left.
  const helpers = () => `<h3>Free backups</h3><p>When a model has reached its limit, Olad goes on with these by itself. Each one needs its own free key.</p>${Object.entries(SPARE).map(([p, s]) => {
    const has = !!A.keys[p]?.length, on = A.spare.includes(p), n = SERVICES[p].name, get = `<a href="${SERVICES[p].link}" target="_blank" rel="noopener">Get a free key</a>, then add it above.`;
    return has && !s.always ? `<label class="switch"><input type="checkbox" role="switch" data-spare="${p}" ${on ? 'checked' : ''}><span><b>${n}</b><small>${s.about} Turn this on only if that is so.</small></span></label>` : `<p><b>${n}</b>${has ? ' is on' : ''}<br><small>${s.about} ${has ? '' : get}</small></p>`; }).join('')}`;
  const VIEW = {
    over() {
      const s = A.stats, n = Object.values(A.keys).flat().length;
      return `<div class="stats"><div><b>${s.users}</b><small>${s.users === 1 ? 'account' : 'accounts'}${s.week ? `, ${s.week} new this week` : ''}</small></div><div><b>${s.messages}</b><small>messages today from ${count(s.today, 'user', 'users')}</small></div><div><b>${Math.round(s.spent * 100)}%</b><small>of today’s free Cloudflare amount is used</small></div></div>${limits()}
        <div class="list">${[['keys', 'API keys', n ? count(n, 'key', 'keys') + ' for all users' : 'None yet. Users get Cloudflare’s free models.'], ['models', 'Model for users', A.main.name + (A.paid ? ', with paid models' : '')], ['train', 'Training', A.instructions.trim() ? 'Your overall instructions are on' : 'No overall instructions yet'], ['skills', 'Skills', `${A.skills.filter(s => s.on).length} of ${A.skills.length} are on`], ['apps', 'Connections', A.google.id ? 'Google is set up' : 'Google is not set up yet']].map(([t, a, b]) => `<button data-go="${t}">${ICON[{ keys: 'key', models: 'spark', train: 'edit', skills: 'book', apps: 'plug' }[t]]}<span>${a}<small>${esc(b)}</small></span>${ICON.go}</button>`).join('')}</div>
        <p class="hint">Users see none of this, apart from the names of the models that you let them choose. To try Olad, close this and write in a test chat. Test chats show the model, its thoughts and the cost, and stay out of the user page.</p>`;
    },
    keys() {
      const own = KEYED.filter(p => ownKeys(p).length), move = own.flatMap(p => ownKeys(p)).length, list = Object.entries(A.keys).filter(([p]) => SERVICES[p]);
      return `<p>These keys answer every user, so their use is charged to you. Free models cost nothing. Paid models, web search and pictures stay off for users until you turn them on under Models. After you add a key, Olad finds the models that work by itself.</p>
        ${move ? `<div class="ask"><b>${move === 1 ? 'A key is' : `${move} keys are`} still only in your own account</b><p>${own.map(p => SERVICES[p].name).join(', ')}. Move ${move === 1 ? 'it' : 'them'} here to let ${move === 1 ? 'it' : 'them'} answer all users.</p><button class="solid" id="kMove">Move ${move === 1 ? 'the key' : 'the keys'} here</button></div>` : ''}
        ${result()}
        ${adding ? apiForm() : `<button class="solid" id="kNew">${ICON.plus}<span>Add API</span></button>`}
        ${list.length ? `<h3>APIs for all users</h3><ul class="rows apis">${list.flatMap(([p, l]) => l.map((k, i) => `<li><span><b>${esc(SERVICES[p].name)}</b><small>${esc((apiOf(p)?.url || A.bases[p] || '').replace('https://', ''))}</small><small>Key ends in ${esc(k)}${i ? ' · used when the one above can’t be' : ''}</small></span>${apiOf(p) && !i ? `<button class="line" data-edit="${p}">Change</button>` : ''}<button class="bad" data-drop="${p}" data-i="${i}" aria-label="Remove ${esc(SERVICES[p].name)} key ending in ${esc(k)}">Remove</button>${canTest(p) && !i ? `<button class="line" data-test="${p}" ${testing?.p === p || queue.includes(p) ? 'disabled' : ''}>Find the models that work</button>` : ''}</li>`)).join('')}</ul>` : ''}
        ${helpers()}
        <p class="hint">The keys are stored on this Olad’s server, where only this Cloudflare account can reach them. They are never sent to a user, and here you see only the last letters.</p>`;
    },
    models() {
      const all = Object.entries(A.works).filter(([p, w]) => SERVICES[p] && w.list.length && (p === 'cloudflare' || A.keys[p]?.length));
      return `<h3>Models that users can choose</h3><p>${all.length ? 'Only models that answered a test are here. Turn on as many as you want. Automatic picks the best of them for each task.' : 'None yet, so users see no model names. Add an API key, and Olad puts the models that work here.'}</p>${testing ? `<p class="hint" role="status" data-now>${progress()}</p>` : ''}
        ${all.map(([p, w]) => { const n = w.list.filter(m => m.on && !m.down).length; return `<div class="svc"><h3>${esc(SERVICES[p].name)}<br><small>${n} of ${w.list.length} on</small></h3><button class="line" data-all="${p}">${n ? 'Turn all off' : 'Turn all on'}</button></div><ul class="rows">${w.list.map(m => `<li><span><b>${esc(m.name)}</b><small>${m.down ? 'Stopped working. Users do not see it.' : [m.pay ? 'may cost credit' : '', m.sees.includes('image') ? 'understands pictures' : ''].filter(Boolean).join(' · ')}</small></span><label class="switch"><input type="checkbox" role="switch" data-open="${p}" data-m="${esc(m.id)}" aria-label="${esc(m.name)}" ${m.on && !m.down ? 'checked' : ''} ${m.down ? 'disabled' : ''}></label></li>`).join('')}</ul>`; }).join('')}
        <button class="line" id="mMore">Add another model</button><h3>First model</h3><p>Users get this one until they choose another.</p><ul class="rows"><li><span><b>${esc(A.main.name)}</b><small>${A.main.p === 'auto' ? 'Olad picks the best model for each task, and another when one fails' : esc(SERVICES[A.main.p]?.name || A.main.p)}</small></span><button class="line" id="mPick">Change</button></li></ul>
        <ul class="rows"><li><span><b>Coding agent: ${esc(A.coder?.name || 'the same model')}</b><small>A stronger model writes better code and long projects. ${A.coder ? esc(SERVICES[A.coder.p]?.name || 'Olad picks the best model') : 'Free models often stop in the middle of big jobs'}</small></span>${A.coder ? '<button class="line" id="cSame">Use the same</button>' : ''}<button class="line" id="cPick">Change</button></li></ul>
        ${sw('paid', A.paid, 'Let Automatic use paid models', 'Better answers, above all for websites and code. It spends the credit of the keys for all users.')}
        ${sw('search', A.search, 'Web search for users', 'Uses your OpenRouter credit, about $0.01 for each search. Opening websites is always free.')}
        ${sw('paint', A.paint, 'Pictures from Pollinations for users', 'Uses your Pollinations balance. When this is off, users get Cloudflare’s free picture model.')}
        <label for="aDaily">Messages a day for each user</label><input id="aDaily" type="number" min="1" max="10000" inputmode="numeric" value="${A.daily}"><p class="hint">You have no limit yourself. All users together also share Cloudflare’s free amount, which starts again at midnight UTC.</p>`;
    },
    train() {
      return `<p>Olad follows this in every chat, with every user. Only you can see it. Changes work from the next message on.</p><label for="aText">Overall instructions</label><textarea id="aText" rows="14" maxlength="40000" placeholder="For example: who Olad is, how it speaks, what it knows about your business, and what it should always or never do.">${esc(A.instructions)}</textarea><p class="hint"><span id="aSaved" role="status"></span></p>
        <label for="aCode">For the coding agent only</label><textarea id="aCode" rows="8" maxlength="20000" placeholder="For example: the design style you like, the languages to prefer, and how to name things.">${esc(A.codeText || '')}</textarea><p class="hint">Olad already has a coding guide of its own. This comes on top of it, and only in coding sessions.</p>
        <p class="hint">This trains how Olad behaves. It does not change the AI model itself. Users can add their own instructions on top, for their own chats.</p><button class="line" data-go="skills">Skills: know-how for special tasks</button>`;
    },
    skills() {
      if (skill) return `<button class="back" id="sBack">${ICON.go}<span>Skills</span></button><form id="sForm"><label for="sName">Name</label><input id="sName" maxlength="80" value="${esc(skill.name)}"><label for="sWhen">When should Olad use it?</label><input id="sWhen" maxlength="400" value="${esc(skill.when)}" placeholder="For example: Writing invoices for my shop"><label for="sText">What should it know or do?</label><textarea id="sText" rows="14" maxlength="60000">${esc(skill.text)}</textarea><div class="btns"><button class="solid">Save skill</button>${skill.own ? `<button type="button" class="line" id="sGone">${skill.built ? 'Back to the original' : 'Delete skill'}</button>` : ''}</div></form>`;
      return `<p>Olad opens a skill by itself when a task needs it. Turn them off, change them, or write your own.</p><button class="line" id="sNew">Write a skill</button>${x.skills.box(true)}<h3>All skills (<span id="sN">${A.skills.length}</span>)</h3>${x.skills.filter(A.skills.length)}<ul class="rows">${A.skills.map(s => `<li><button data-skill="${esc(s.id)}"><b>${esc(s.name)}</b><small>${esc(s.when)}${s.own ? s.built ? ' · changed by you' : ' · yours' : ''}</small></button><label class="switch"><input type="checkbox" role="switch" data-on="${esc(s.id)}" aria-label="${esc(s.name)}" ${s.on ? 'checked' : ''}></label><button class="bad" data-del="${esc(s.id)}" aria-label="Delete ${esc(s.name)}">Delete</button></li>`).join('')}</ul>${A.skills.length > 1 ? '<button class="bad" id="sWipe">Delete all</button>' : ''}${A.hidden ? `<button class="line" id="sBring">Bring back Olad’s own skills (${A.hidden})</button>` : ''}`;
    },
    apps() {
      return `<p>Calendars, Blender and most other apps need nothing here. Each user connects their own in Settings, under Connections.</p><h3>GitHub</h3>
        ${A.github ? `<p>GitHub is set up. Users tap Connect, sign in, and choose the repositories Olad may use. <a href="https://github.com/apps/${esc(A.github)}" target="_blank" rel="noopener">See the app</a></p><button class="bad" id="ghGone">Remove</button>` : '<p>Do this once, and every user can connect GitHub by signing in. GitHub opens with everything filled in. Tap <b>Create GitHub App</b> there, and you come back here.</p><button class="solid" id="ghMake">Set up GitHub</button>'}${google()}`;
    },
  };
  // One client from Google is enough for logging in and for connecting Gmail, Calendar and Drive.
  function google() {
    const g = A.google, to = (path, name) => `<a href="https://console.cloud.google.com/${path}" target="_blank" rel="noopener">${name}</a>`;
    return `<h3>Google</h3><p>${g.id && g.secret ? '<b>Continue with Google</b> is on. People can sign up and log in with their Google account.' : 'Let people sign up and log in with their Google account. It is free, and you set it up once.'}</p>
      <details ${g.id ? '' : 'open'}><summary>How to set it up</summary><ol><li>${to('projectcreate', 'Make a project')} with the name Olad, and tap Create.</li><li>Open ${to('auth/overview', 'Google Auth Platform')} and tap <b>Get started</b>. Write Olad as the app name and choose your email. Under Audience choose <b>External</b>. Write your email once more, agree, and tap Create.</li><li>Open ${to('auth/clients', 'Clients')} and tap <b>Create client</b>. Choose <b>Web application</b>. Under Authorized redirect URIs tap <b>Add URI</b>, paste this address, and tap Create.<br><code>${esc(location.origin)}/</code> <button type="button" class="line" id="gCopy">Copy address</button></li><li>Copy the client ID and the client secret into the fields below. Google shows the secret only once.</li><li>Open ${to('auth/branding', 'Branding')} and fill in, then tap Save:<br>Home page <code>${esc(location.origin)}</code><br>Privacy policy <code>${esc(location.origin)}/privacy</code><br>Terms of service <code>${esc(location.origin)}/terms</code><br>Authorized domain <code>${esc(location.hostname.split('.').slice(-3).join('.'))}</code></li><li>Open ${to('auth/audience', 'Audience')} and tap <b>Publish app</b>, then Confirm. Without this, only people on your test list can log in.</li></ol></details>
      <form id="gForm" novalidate><label for="gId">Client ID</label><input id="gId" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" placeholder="….apps.googleusercontent.com" value="${esc(g.id)}" aria-describedby="gErr"><label for="gSecret">Client secret</label><input id="gSecret" type="password" autocomplete="off" maxlength="300" placeholder="${g.secret ? 'Saved. Leave empty to keep it.' : ''}" aria-describedby="gErr">
        <label class="switch"><input type="checkbox" role="switch" id="gApps" ${g.apps ? 'checked' : ''}><span><b>Users can also connect Gmail, Calendar and Drive</b><small>For this, also turn on the ${to('apis/library', 'APIs')} for them, with their MCP servers. Google shows a warning until it has checked your app.</small></span></label>
        <p class="err" id="gErr" role="alert" hidden></p><button class="solid" id="gOk">Save</button></form>${g.id ? '<p class="hint" style="margin-top:14px">If you empty the client ID, people who signed up with Google cannot log in until you add it again.</p>' : ''}`;
  }
  function draw() { if (timer) return; const y = $('adm').scrollTop; $('admBody').innerHTML = VIEW[tab](); $('adm').scrollTop = y; if (tab === 'keys') link(); if (tab === 'skills') x.skills.sift(); }
  function flush() { if (!timer) return; clearTimeout(timer); timer = 0; const v = $('aText')?.value, c = $('aCode')?.value; if (v !== undefined && (v !== A.instructions || c !== A.codeText)) return api('admin/set', { instructions: v, codeText: c }).then(r => { A = r; if ($('aSaved')) $('aSaved').textContent = 'Saved for all users.'; }, e => toast(e?.error || 'The instructions could not be saved. Try again.')); }
  $('adm').addEventListener('close', flush);
  $('admBody').addEventListener('input', e => {
    if (e.target.id === 'aText' || e.target.id === 'aCode') { $('aSaved').textContent = ''; clearTimeout(timer); timer = setTimeout(flush, 900); }
    if (e.target.id === 'kUrl') e.target.dataset.v = e.target.value;
    if (e.target.id === 'kText' && !$('kName').value && !$('kUrl').dataset.v) { const p = KEYED.find(p => SERVICES[p].like?.test(e.target.value.trim())); if (p) { $('kSvc').value = p; link(); } }
  });
  $('admBody').addEventListener('change', e => {
    const t = e.target; if (t.id === 'kSvc') link(); else if (t.dataset.open) run('set', { open: { p: t.dataset.open, id: t.dataset.m, on: t.checked } }); else if (t.dataset.spare) set({ spare: { p: t.dataset.spare, on: t.checked } }); else if (t.dataset.k) set({ [t.dataset.k]: t.checked }); else if (t.dataset.on) set({ skill: { id: t.dataset.on, on: t.checked } }, '');
    else if (t.id === 'aDaily') { const n = Math.round(+t.value); n > 0 && n <= 10000 ? set({ daily: n }) : (t.value = A.daily); }
  });
  $('admBody').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (b.id === 'kNew') { adding = {}; draw(); $('kSvc').focus(); }
    else if (b.id === 'kNo') { adding = null; draw(); }
    else if (d.edit) { adding = { id: d.edit }; draw(); $('adm').scrollTop = 0; $('kName').focus(); }
    else if (d.test) test(d.test);
    else if (d.try) { if (!x.lab) { try { sessionStorage.setItem('olad.try', d.try); } catch {} location.href = '/admin'; return; } $('adm').close(); x.openModels('', d.try); }
    else if (d.go) to(d.go);
    else if (b.id === 'mPick') x.openModels('', '', true); else if (b.id === 'mMore') x.openModels('', '', 'add'); else if (b.id === 'cPick') x.openModels('', '', 'coder'); else if (b.id === 'cSame') set({ coder: null });
    else if (d.all) run('set', { open: { p: d.all, on: !A.works[d.all].list.some(m => m.on && !m.down) } });
    else if (d.drop) { if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Remove?'; setTimeout(() => { b.classList.remove('armed'); b.textContent = 'Remove'; }, 3000); } else if (await run('unkey', { p: d.drop, i: +d.i })) toast('Removed.'); }
    else if (b.id === 'kMove') {
      b.disabled = true; let n = 0; const own = KEYED.filter(p => ownKeys(p).length);
      for (const p of KEYED) for (const k of [...ownKeys(p)]) { try { A = await api('admin/key', { p, key: k }); } catch (x) { if (!A.keys[p]?.includes(k.slice(-4))) { toast(x?.error || 'A key could not be moved.'); continue; } } setKeys(p, ownKeys(p).filter(o => o !== k)); n++; }
      got(A); test(...own); toast(`Moved ${count(n, 'key', 'keys')}. They answer all users now.`);
    }
    else if (b.id === 'ghGone') { if (b.classList.contains('armed')) set({ github: null }, 'Removed. Users who connected this way have to connect again.'); else { b.classList.add('armed'); b.textContent = 'Tap again to remove it'; } }
    else if (b.id === 'ghMake') github(); else if (b.id === 'gCopy') x.copy(location.origin + '/', b);
    else if (b.id === 'sNew') { listAt = 0; skill = { id: 'own-' + Math.random().toString(36).slice(2, 9), name: '', when: '', text: '' }; draw(); $('sName').focus(); }
    else if (d.skill) { const s = A.skills.find(s => s.id === d.skill); b.disabled = true; api('admin/skill', { id: s.id }).then(r => { if (tab !== 'skills') return; listAt = $('adm').scrollTop; skill = { ...s, text: r.text }; draw(); $('adm').scrollTop = 0; }, e => { b.disabled = false; toast(e?.error || 'This skill could not be opened. Try again.'); }); }
    else if (b.id === 'sBack') { skill = null; draw(); $('adm').scrollTop = listAt; }
    else if (d.del) {
      // Its row goes at once and the list stays where it is. The server hears of one after the other.
      const id = d.del, li = b.closest('li'), next = li.nextElementSibling || li.previousElementSibling; dying.add(id); A.skills = A.skills.filter(s => s.id !== id); li.remove(); $('sN').textContent = A.skills.length; next?.querySelector('[data-del]')?.focus({ preventScroll: true });
      queue1 = queue1.then(() => api('admin/set', { skill: { id, hide: true } })).then(r => { A.hidden = r.hidden; if (!dying.delete(id) || dying.size) return; got(r); }, e => { dying.delete(id); toast(e?.error || 'This skill could not be deleted. Try again.'); return run('show'); });
    }
    else if (b.id === 'sWipe') { if (x.skills.armed(b, `Tap again to delete all ${A.skills.length} for everyone`)) set({ allSkills: 'gone' }, 'All skills are deleted.'); }
    else if (b.id === 'sBring') set({ allSkills: 'back' }, 'Olad’s own skills are back.');
    else if (b.id === 'sGone') { const id = skill.id; skill = null; set({ skill: { id, gone: true } }, '').then(() => { $('adm').scrollTop = listAt; }); }
  });
  $('admBody').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target;
    if (f.id === 'gForm') {
      $('gOk').disabled = true; $('gOk').textContent = 'Checking with Google…'; $('gErr').hidden = true;
      try { got(await api('admin/google', { id: $('gId').value, secret: $('gSecret').value, apps: $('gApps').checked })); toast(A.google.id ? 'Saved. Continue with Google is on.' : 'Google is off.'); }
      catch (e) { if ($('gErr')) { $('gErr').textContent = e?.error || 'This could not be saved. Try again.'; $('gErr').hidden = false; $('gOk').disabled = false; $('gOk').textContent = 'Save'; } }
      return;
    }
    if (f.id === 'sForm') { const v = { id: skill.id, name: $('sName').value.trim(), when: $('sWhen').value.trim(), text: $('sText').value }; if (!v.name || !v.when || !v.text.trim()) return toast('Fill in all three fields.'); const was = skill; skill = null; if (!await run('set', { skill: v })) skill = was; else { $('adm').scrollTop = listAt; toast('The skill is saved.'); } return; }
    if (f.id !== 'kAdd') return;
    const id = adding?.id || '', p = $('kSvc').value, k = $('kText')?.value.trim(), bad = t => { if (!$('kErr')) return toast(t); $('kErr').textContent = t; $('kErr').hidden = false; }; $('kErr').hidden = true;
    if (id || p === OTHER || apiOf(p)) { // a service with a base URL. The server asks it for its models before it is saved.
      const more = !id && p !== OTHER, v = more ? { id: p, key: k } : { ...(id ? { id } : { key: k }), name: $('kName').value.trim(), url: $('kUrl').value.trim(), models: $('kNames').value };
      if (!more && !v.name) return bad('Give this API a name.'); if (!more && !v.url) return bad('Paste the base URL first.');
      if (!id && !/^[\x21-\x7e]{8,400}$/.test(k)) return bad('Paste your whole key first.'); if (more && A.keys[p]?.length > 9) return bad(`You can keep up to 10 keys for ${SERVICES[p].name}.`);
      const say = $('kOk').textContent; $('kOk').disabled = true; $('kOk').textContent = 'Checking…';
      try { const r = await api('admin/api', v); adding = null; got(r); test(id || r.added || p); $('adm').scrollTop = 0; toast(id ? 'Saved.' : more ? `The key for ${SERVICES[p].name} is added.` : `${v.name} is added.`); }
      catch (e) { if (e?.code === 'list' && $('kMods')) { $('kMods').dataset.on = 1; $('kMods').hidden = false; } bad(e?.error || 'Could not check this API. Try again.'); }
      finally { if ($('kOk')) { $('kOk').disabled = false; $('kOk').textContent = say; } }
      return;
    }
    const n = SERVICES[p].name;
    if (!/^[\x21-\x7e]{8,400}$/.test(k)) return bad('Paste your whole key first.'); if ((A.keys[p] || []).length > 9) return bad(`You can keep up to 10 keys for ${n}.`);
    $('kOk').disabled = true;
    try {
      // Z.ai is asked with a tiny message, because its list of models is not in its documents.
      if (p === 'zai') await x.call(p, 'chat', { key: k, body: { model: SPARE.zai.models[0].id, max_tokens: 1, messages: [{ role: 'user', content: 'Hi' }] } }).catch(e => { if (e?.status !== 429) throw e; });
      else await x.call(p, p === 'openrouter' || p === 'pollinations' ? 'key' : 'models', { key: k }); A = await api('admin/key', { p, key: k }); adding = null; got(A); test(p); $('adm').scrollTop = 0; toast(p === 'pollinations' ? 'Pollinations is added. Turn on its pictures for users under Models.' : `${n} is added.`); }
    catch (x) { bad([400, 401, 403].includes(x.status) ? `${n} did not accept this key. Check the service, and that you copied all of the key.` : x.code === 'request' ? 'You already added this key.' : x.shown || x.error || 'Could not check this key. Try again.'); }
    finally { if ($('kOk')) $('kOk').disabled = false; }
  });
  // Opens GitHub with a new app filled in. chat: the chat that asked for it, which goes on with signing in afterwards.
  function github(chat = '') {
    const state = crypto.randomUUID(), o = location.origin, f = document.createElement('form'); try { localStorage.setItem('olad.ghapp', state); localStorage.setItem('olad.ghchat', chat); } catch { return toast('This browser does not let Olad remember this step. Turn off private browsing and try again.'); }
    const app = { name: 'Olad ' + Math.random().toString(36).slice(2, 7), url: o, description: 'Lets Olad work with the repositories you choose.', redirect_url: o + '/admin', callback_urls: [o + '/'], setup_url: o + '/', setup_on_update: true, public: true, default_permissions: { contents: 'write', pull_requests: 'write', issues: 'write', administration: 'write', workflows: 'write', metadata: 'read' }, default_events: [] };
    f.method = 'post'; f.action = 'https://github.com/settings/apps/new?state=' + state; f.innerHTML = '<input type="hidden" name="manifest">'; f.firstChild.value = JSON.stringify(app); document.body.append(f); f.submit();
  }
  // GitHub sends the owner back here after they made the app.
  async function made() {
    const p = new URLSearchParams(location.search), code = p.get('code'); if (!code || !x.lab) return; let was = ''; try { was = localStorage.getItem('olad.ghapp'); localStorage.removeItem('olad.ghapp'); } catch {}
    if (!was || was !== p.get('state')) return; history.replaceState(history.state, '', '/admin'); let next = ''; try { next = localStorage.getItem('olad.ghchat') || ''; localStorage.removeItem('olad.ghchat'); } catch {}
    try { got(await api('admin/github', { code })); toast('GitHub is set up. Users can connect it now.'); const c = next && x.chats.find(c => c.id === next); c ? await x.links.connect(c, 'GitHub') : open('apps'); } catch (e) { toast(e?.error || 'GitHub could not be set up. Try again.'); }
  }
  return {
    open, set, made, github, run, addOne, skills() { if ($('adm').open && tab === 'skills' && !skill) draw(); },
    // The instructions that the owner wrote before there was an admin page become the overall ones. This happens once,
    // without showing them, and the owner's own chats go on following them.
    async first() {
      $('toAdmin').hidden = !x.setup.admin || x.lab; $('admBtn').hidden = $('toUser').hidden = !x.lab;
      // "Try in a test chat" was tapped on the user page. Test chats are here.
      if (x.lab) try { const p = sessionStorage.getItem('olad.try'); sessionStorage.removeItem('olad.try'); if (SERVICES[p]) x.openModels('', p); } catch {}
      if (!x.setup.admin || !x.setup.fresh) return; const text = S.persona.text;
      try { A = await api('admin/set', { instructions: text, first: true }); x.setup = { ...A.setup, admin: true }; if (text.trim() && A.instructions === text) x.change('persona', { ...S.persona, text: '' }); } catch (e) { console.error(e?.error || 'not saved'); }
    },
  };
}
