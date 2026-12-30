// The coding agent's page: a chat beside a workspace with files, a preview and a terminal. The workspace is a folder in
// the user's files (src/drive.js). Its programs run in this browser (shell.js), so commands need this page to be open.
import * as shell from './shell.js';

const TEXT = /\.(html?|css|s[ac]ss|less|[cm]?[jt]sx?|json|md|txt|py|php|rb|go|rs|java|kts?|swift|cs|dart|lua|c|cc|cpp|h|hpp|sql|sh|bash|ya?ml|toml|ini|xml|svg|csv|tsv|vue|svelte|astro|env|example|gitignore|lock|log|conf|dockerfile|makefile|mod|sum|gradle|properties|r|pl|ex|exs|hs|scala|zig|graphql|prisma|tex)$|(^|\/)(\.\w+|dockerfile|makefile|license|readme|procfile|gemfile|rakefile)$/i, PIC = /\.(png|jpe?g|webp|avif|gif|svg|ico)$/i;
const EXT = { html: 'html', xhtml: 'html', svg: 'svg', css: 'css', scss: 'scss', js: 'js', javascript: 'js', mjs: 'mjs', jsx: 'jsx', ts: 'ts', typescript: 'ts', tsx: 'tsx', json: 'json', python: 'py', py: 'py', php: 'php', ruby: 'rb', rb: 'rb', go: 'go', golang: 'go', rust: 'rs', rs: 'rs', java: 'java', kotlin: 'kt', swift: 'swift', csharp: 'cs', cs: 'cs', 'c#': 'cs', c: 'c', cpp: 'cpp', 'c++': 'cpp', lua: 'lua', sql: 'sql', bash: 'sh', sh: 'sh', shell: 'sh', yaml: 'yml', yml: 'yml', toml: 'toml', xml: 'xml', markdown: 'md', md: 'md', dart: 'dart', dockerfile: 'Dockerfile', text: 'txt', txt: 'txt' };
const NAMED = { html: 'index.html', css: 'style.css', js: 'script.js' }, MOST = 5e6;
export const extOf = lang => EXT[lang] || (/^[a-z]\w{0,9}$/.test(lang || '') ? lang : 'txt');
const b64 = b => { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const raw = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b.buffer; };
const both = (t, n) => t.length > n ? `${t.slice(0, n * 0.4)}\n… (${t.length - n} letters left out) …\n${t.slice(-n * 0.6)}` : t;

export const TOOL = { type: 'function', function: {
  name: 'run_command',
  description: 'Run a command in the terminal of the workspace, and get what it printed, its exit code and the files it changed. It is a Bash shell that starts in the workspace folder each time and has 60 seconds. Use it to run programs and tests, and to look through files. Examples: "node --test", "python3 main.py < input.txt", "gcc -O2 main.c -o main && ./main", "go run .", "php index.php", "ruby app.rb", "sqlite3 shop.db < schema.sql", "grep -rn price src". No internet, no servers, nothing can be installed.',
  parameters: { type: 'object', properties: { command: { type: 'string', description: 'The command line. Several commands can be joined with && or put on several lines.' } }, required: ['command'] } } };

export function coding(x) {
  const { $, ICON, esc, toast, drive, count, size, show, nav } = x;
  const tabs = $('codeTabs'), work = $('work'), wide = matchMedia('(min-width:1100px)');
  const logs = new Map, dirs = new Map; // what each terminal shows, and where the user's own terminal is
  let tab = 'chat', list = null, file = null, seen = '', shut = new Set, at = '', fault = '', phone = false, frame = null, mine = null, past = [], back = 0, asked = 0;
  const on = () => x.chat?.code, folder = () => on()?.folder, live = () => !!folder() && x.chat.msgs.length + (on().old ? 1 : 0) > 0;

  /* ---- A new session ---- */
  const START = [['web', 'Premium website', 'Build a premium website for '], ['star', 'Game', 'Build a browser game: '], ['run', 'Program', 'Write and test a program in Python that '], ['chat', 'App', 'Build a web app that ']];
  function home() {
    return `<div class="hello"><h2><em>Coding agent.</em><br>What should we build?</h2><div class="starts">${START.map(([i, t, s]) => `<button data-s="${esc(s)}">${ICON[i]}${t}</button>`).join('')}<button data-w="open">${ICON.box}Open a folder</button></div>
      <div class="btns">${x.setup.admin ? '<button class="line" data-w="key">Add API key</button>' : ''}<button class="line" data-w="skill">Add a skill</button></div>
      <p class="hint">Olad writes the files, runs them, looks at the result and repairs it. It runs JavaScript, TypeScript, Python, PHP, Ruby, Go, C, C++, Lua, SQL and Bash here. It can write other languages too, but can’t run them here.</p></div>`;
  }
  // The folder of a session gets its name from the first message.
  function begin(c, words) {
    if (c.code.folder) return; const w = words.toLowerCase().replace(/^\s*(please |can you |could you )?(build|make|create|write|design|code|develop)( and test)?( me| us)?( a| an| the)?\s+/, '').replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean).slice(0, 4).join('-').slice(0, 32);
    c.code = { folder: `${w || 'code'}-${c.id.slice(-4)}` };
  }
  async function pick(b) {
    let r; try { r = await drive('tops'); } catch (e) { return toast(e.error); }
    const l = (r.folders || []).slice(0, 12); if (!l.length) return toast('There are no folders in your files yet.');
    x.menu(b, l.map(f => [f.site ? 'web' : 'box', f.folder, () => { const c = x.chat; if (c.msgs.length) return; c.code = { folder: f.folder, old: true }; tab = 'files'; x.draw(); }, `${count(f.files, 'file', 'files')} · ${size(f.bytes)}`]));
  }

  /* ---- Running commands ---- */
  async function exec(c, line, { cwd = '', signal, note, by }) {
    const dir = c.code.folder, r = await drive('dump', { folder: dir, all: true }); if (r.error && !/no folder/.test(r.error)) return { out: '', err: r.error, code: 1, cwd, made: [], gone: [] };
    const out = await shell.run({ line, cwd, signal, note, files: (r.list || []).map(f => ({ name: f.path, data: raw(f.b64) })) });
    // What the command changed goes back to the user's files, a few megabytes at a time.
    let part = [], n = 0; const send = async gone => { if (!part.length && !gone.length) return; const r = await drive('save', { folder: dir, files: part, gone }); part = []; n = 0; if (r.error) out.err += `\nNot everything was saved: ${r.error}`; }; let gone = out.gone;
    for (const f of out.made) { const len = f.data.byteLength; if (len > MOST) { out.err += `\n${f.name} is over 5 MB, so it was not kept.`; continue; } if (n + len > MOST || part.length >= 300) { await send(gone); gone = []; } part.push({ path: f.name, b64: b64(f.data) }); n += len; }
    await send(gone); if (out.made.length || out.gone.length) changed(c, out.made.map(f => f.name)); out.by = by; return out;
  }
  const log = c => { if (!logs.has(c.id)) logs.set(c.id, c.msgs.flatMap(m => (m.web?.steps || []).filter(s => s.k === 'cmd').map(s => ({ line: s.q, out: s.out || '', code: s.code, by: 'olad' })))); return logs.get(c.id); };
  // Models often write the workspace's own name in a path, though commands already start inside it.
  const here = (line, dir) => line.replace(new RegExp(`(^|[\\s"'=:(/])${dir.replace(/[^\w-]/g, '\\$&')}(?=/|[\\s"';&|)]|$)`, 'g'), '$1.');
  // The run_command tool. Gives the text that the model gets back.
  async function command({ command: line } = {}, msg, c, r) {
    if (typeof line !== 'string' || !line.trim()) return 'Give the command line in "command".';
    const w = msg.web ||= { steps: [], found: [] }, l = log(c), step = { k: 'cmd', q: line.trim().slice(0, 400), out: '' }, row = { line: step.q, out: '', by: 'olad', busy: true }; w.steps.push(step); l.push(row); terminal(); const note = t => { r.note = t; x.live(); }; note('Running ' + step.q.split('\n')[0].slice(0, 60));
    let o; try { o = await exec(c, here(line, c.code.folder), { signal: r.ctl.signal, note, by: 'olad' }); }
    catch (e) { if (r.ctl.signal.aborted) { row.busy = false; row.code = step.code = 130; terminal(); throw e; } o = { out: '', err: typeof e === 'string' ? e : e?.error || e?.message || String(e), code: 124, made: [], gone: [] }; }
    const all = [o.out.trimEnd(), o.err.trimEnd()].filter(Boolean).join('\n'); step.code = row.code = o.code ?? 1; step.out = both(all, 1200); row.out = both(all, 20000); row.busy = false; terminal(); r.note = ''; x.live();
    const names = l => l.slice(0, 30).join(', ') + (l.length > 30 ? ` and ${l.length - 30} more` : '');
    return [`Exit code ${step.code}.`, o.out.trim() ? 'Output:\n' + both(o.out.trimEnd(), 12000) : 'It printed nothing.', o.err.trim() && 'Error output:\n' + both(o.err.trimEnd(), 8000), o.made.length && 'New or changed files: ' + names(o.made.map(f => f.name)), o.gone.length && 'Deleted files: ' + names(o.gone)].filter(Boolean).join('\n');
  }
  async function typed(line) {
    const c = x.chat, l = log(c); if (mine || !line.trim()) return; if (line.trim() === 'clear') { l.length = 0; return terminal(); }
    past = [...past.filter(p => p !== line), line].slice(-50); back = 0; const row = { line, out: '', busy: true, at: dirs.get(c.id) || '' }; l.push(row); mine = new AbortController; terminal();
    try { const o = await exec(c, line, { cwd: row.at, signal: mine.signal, note: t => { row.note = t; terminal(); }, by: 'user' }); row.out = both([o.out.trimEnd(), o.err.trimEnd()].filter(Boolean).join('\n'), 40000); row.code = o.code; dirs.set(c.id, o.cwd); }
    catch (e) { row.out = mine.signal.aborted ? 'Stopped.' : e?.error || e?.message || String(e); row.code = 130; }
    row.busy = false; mine = null; terminal(); $('tIn')?.focus();
  }

  /* ---- The panel ---- */
  const panes = () => wide.matches ? ['files', 'preview', 'terminal'] : ['chat', 'files', 'preview', 'terminal'], NAME = { chat: 'Chat', files: 'Files', preview: 'Preview', terminal: 'Terminal' };
  function draw() {
    const has = live(); document.body.classList.toggle('coding', !!on()); document.body.classList.toggle('working', has); tabs.hidden = !has;
    $('codeBtn').innerHTML = on() ? ICON.chat + 'Back to chat' : ICON.run + 'Code'; $('new').innerHTML = ICON.chat + (on() ? 'New coding session' : 'New chat'); $('seek').placeholder = on() ? 'Search coding sessions' : 'Search chats'; if (on()) $('box').placeholder = 'What should Olad build or change?';
    if (!has) { work.hidden = true; work.replaceChildren(); list = file = null; at = ''; return; }
    if (!panes().includes(tab)) tab = wide.matches ? 'files' : 'chat'; if (list && list.folder !== folder()) { list = file = null; at = ''; fault = ''; }
    tabs.innerHTML = panes().map(t => `<button data-t="${t}" aria-pressed="${t === tab}">${NAME[t]}</button>`).join('');
    document.body.classList.toggle('panel', tab !== 'chat'); work.hidden = tab === 'chat'; pane();
  }
  const open = t => { tab = t; if (live()) draw(); };
  function pane() {
    if (work.dataset.t !== tab + folder()) { work.dataset.t = tab + folder(); work.replaceChildren(); frame = null; }
    if (tab === 'files') return files(); if (tab === 'preview') return preview(); if (tab === 'terminal') return terminal();
  }
  async function load() { const f = folder(), n = ++asked; let r; try { r = await drive('list', { folder: f, max: 3000 }); } catch (e) { r = { error: e.error, list: [] }; } if (n !== asked || f !== folder()) return; list = { folder: f, bytes: r.bytes || 0, files: (r.list || []).map(o => ({ path: o.path.slice(f.length + 1), size: o.size })) }; if (tab === 'files') files(); }

  /* Files */
  const short = p => p.split('/').pop();
  function tree() {
    const rows = [], add = (base, depth) => {
      const here = list.files.filter(f => f.path.startsWith(base)), sub = new Set, own = []; for (const f of here) { const r = f.path.slice(base.length), k = r.indexOf('/'); if (k < 0) own.push(f); else sub.add(r.slice(0, k)); }
      for (const d of [...sub].sort()) { const p = base + d, off = shut.has(p); rows.push(`<button data-d="${esc(p)}" aria-expanded="${!off}" class="d${Math.min(depth, 6)}">${ICON.go}<span>${esc(d)}</span></button>`); if (!off) add(p + '/', depth + 1); }
      for (const f of own.sort((a, b) => a.path < b.path ? -1 : 1)) rows.push(`<button data-f="${esc(f.path)}" ${file?.path === f.path ? 'aria-current="true"' : ''} class="d${Math.min(depth, 6)}">${ICON[PIC.test(f.path) ? 'pic' : 'doc']}<span>${esc(short(f.path))}</span><small>${size(f.size)}</small></button>`);
    }; add('', 0); return rows.join('');
  }
  function files() {
    if (!list) { work.innerHTML ||= '<p class="none">Opening…</p>'; return load(); }
    if (!work.querySelector('.ide')) work.innerHTML = '<div class="ide"><div class="side"><div class="bar"><small></small><button class="icon" data-w="new" aria-label="New file" title="New file"></button><button class="icon" data-w="up" aria-label="Add files" title="Add files"></button><button class="icon" data-w="zip" aria-label="Download everything" title="Download everything"></button></div><div class="list"></div></div><div class="edit"></div><input type="file" multiple hidden></div>';
    for (const [w, i] of [['new', 'plus'], ['up', 'box'], ['zip', 'save']]) work.querySelector(`[data-w=${w}]`).innerHTML = ICON[i];
    work.querySelector('.bar small').textContent = list.files.length ? `${count(list.files.length, 'file', 'files')}` : 'No files yet';
    work.querySelector('.list').innerHTML = tree() || `<p class="none">${x.runs.has(x.chat) ? 'Olad is working. Files show up here as they are written.' : 'Files that Olad writes show up here.'}</p>`; work.querySelector('.ide').classList.toggle('one', !!file); if (!file) work.querySelector('.edit').innerHTML = '<p class="none">Choose a file to read or change it.</p>';
  }
  async function see(path) {
    if (file?.dirty && file.path !== path && !confirmed()) return; const me = file = { path }; files(); const box = work.querySelector('.edit'), full = `${folder()}/${path}`;
    box.innerHTML = `<div class="bar"><button class="icon back" data-w="back" aria-label="All files">${ICON.go}</button><b>${esc(path)}</b><button class="icon" data-w="copy" aria-label="Copy">${ICON.copy}</button><button class="icon" data-w="get" aria-label="Download this file">${ICON.save}</button><button class="line" data-w="del">Delete</button><button class="solid" data-w="keep" hidden>Save</button></div><div class="body"><p class="none">Opening…</p></div>`; const body = box.querySelector('.body');
    try {
      if (PIC.test(path) && !/\.svg$/i.test(path)) { box.querySelector('[data-w=copy]').hidden = true; const s = await drive('see', { folder: folder() }); if (file !== me) return; const i = new Image; i.alt = path; i.src = s.url + path.split('/').map(encodeURIComponent).join('/'); return body.replaceChildren(i); }
      const r = await drive('read', { path: full, max: 400000 }); if (file !== me) return; if (r.error || !TEXT.test(path) && /\uFFFD|\0/.test(r.text.slice(0, 4000))) { box.querySelector('[data-w=copy]').hidden = true; return body.innerHTML = `<p class="none">${esc(r.error || 'This kind of file can’t be shown here. You can download it.')}</p>`; }
      const t = document.createElement('textarea'); t.value = me.text = r.text; t.spellcheck = false; t.wrap = 'off'; t.autocapitalize = 'off'; t.setAttribute('aria-label', 'Text of ' + path); t.readOnly = r.length > r.text.length; body.replaceChildren(t);
      t.oninput = () => { me.dirty = t.value !== me.text; box.querySelector('[data-w=keep]').hidden = !me.dirty; };
      t.onkeydown = e => { if (e.key === 'Tab' && !e.shiftKey && !t.readOnly) { e.preventDefault(); t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end'); t.oninput(); } if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (me.dirty) keep(); } };
    } catch (e) { if (file === me) body.innerHTML = `<p class="none">${esc(e.error || 'This could not be opened.')}</p>`; }
  }
  let sure = 0; const confirmed = () => { if (Date.now() - sure < 4000) return true; sure = Date.now(); toast('This file has changes that are not saved. Tap again to leave them.'); return false; };
  async function keep() { const me = file, t = work.querySelector('.edit textarea'); if (!t) return; try { const r = await drive('write', { path: `${folder()}/${me.path}`, content: t.value }); if (r.error) return toast(r.error); me.text = t.value; me.dirty = false; work.querySelector('[data-w=keep]').hidden = true; toast('Saved'); changed(x.chat, []); } catch (e) { toast(e.error || 'This could not be saved.'); } }
  // Something wrote files: the list and the preview are old now.
  function changed(c, names) { if (c !== x.chat) return; seen = ''; if (list) load(); if (file && !file.dirty && names.includes(file.path) && tab === 'files') see(file.path); if (tab === 'preview' && !x.runs.has(c)) { at = ''; preview(); } }

  /* Preview */
  async function preview() {
    if (!work.querySelector('.show')) { work.innerHTML = `<div class="show"><div class="bar"><small></small><button class="icon" data-w="phone" aria-pressed="${phone}" aria-label="Phone size" title="Phone size">${ICON.phone}</button><button class="icon" data-w="again" aria-label="Load again" title="Load again">${ICON.again}</button><button class="line" data-w="full">Full screen</button></div><div class="stage"></div><div class="oops" role="alert" hidden><span></span><button data-w="fix">Ask Olad to fix it</button></div></div>`; at = ''; }
    if (at) return; const f = folder(), stage = work.querySelector('.stage'), say = work.querySelector('.bar small'), none = t => { stage.innerHTML = `<p class="none">${t}</p>`; say.textContent = ''; frame = null; }; at = f; fault = ''; work.querySelector('.oops').hidden = true; if (!frame) none('Opening…');
    let r; try { r = await drive('see', { folder: f, watch: true }); } catch (e) { return none(esc(e.error || 'This could not be opened.')); } if (tab !== 'preview' || f !== folder() || !stage.isConnected) return;
    if (r.error || !r.site) return none(x.runs.has(x.chat) ? 'Olad is still building. The page shows up here.' : r.error ? 'There is nothing to show yet.' : 'There is no web page in this workspace. Programs run in the Terminal.');
    frame = document.createElement('iframe'); frame.title = 'Preview'; frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock'); frame.allow = 'fullscreen'; frame.classList.toggle('phone', phone); frame.src = r.url + r.home.split('/').map(encodeURIComponent).join('/'); say.textContent = r.home; stage.replaceChildren(frame);
  }
  addEventListener('message', e => { if (!frame || e.source !== frame.contentWindow || typeof e.data?.oladError !== 'string' || fault) return; fault = e.data.oladError.slice(0, 400); const o = work.querySelector('.oops'); if (o) { o.firstElementChild.textContent = 'This page has an error: ' + fault; o.hidden = false; } });

  /* Terminal */
  let drawn = 0;
  function terminal() {
    if (tab !== 'terminal' || !live()) return; const c = x.chat, l = log(c);
    if (!work.querySelector('.term')) { work.innerHTML = `<div class="term"><div class="out" tabindex="0" role="log" aria-label="Terminal"></div><form><label for="tIn">$</label><input id="tIn" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="Type a command, such as ls or python3 main.py" aria-label="Command"><button class="icon" type="submit"></button></form></div>`; drawn = 0; }
    const out = work.querySelector('.out'), stick = !drawn || out.scrollHeight - out.scrollTop - out.clientHeight < 60; drawn = 1;
    out.innerHTML = l.map(r => `<div><b>${r.by ? '<i>Olad</i>' : esc(r.at || '') + ' '}$ ${esc(r.line)}</b>${r.out ? `<pre>${esc(r.out)}</pre>` : ''}${r.busy ? `<small>${esc(r.note || 'Running')}…</small>` : r.code ? `<small class="bad">Exit code ${r.code}</small>` : ''}</div>`).join('') || '<p class="none">Commands that Olad runs show up here. You can run your own too. Programs run in this browser, without internet, and the languages load the first time you use them.</p>';
    const b = work.querySelector('form button'); b.innerHTML = mine ? ICON.stop : ICON.send; b.setAttribute('aria-label', mine ? 'Stop' : 'Run'); if (stick) out.scrollTop = out.scrollHeight;
  }

  /* ---- Taps ---- */
  tabs.onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.t); };
  work.onsubmit = e => { e.preventDefault(); if (mine) return mine.abort(); const i = $('tIn'), v = i.value; i.value = ''; typed(v); };
  work.onkeydown = e => { if (e.target.id !== 'tIn' || !/^Arrow(Up|Down)$/.test(e.key) || !past.length) return; e.preventDefault(); back = Math.min(past.length, Math.max(0, back + (e.key === 'ArrowUp' ? 1 : -1))); e.target.value = back ? past.at(-back) : ''; };
  work.onchange = async e => { const l = e.target.type === 'file' && [...e.target.files]; if (!l) return; e.target.value = ''; const f = folder(); for (const o of l) { if (o.size > MOST) { toast(`${o.name} is over 5 MB.`); continue; } const r = await drive('save', { folder: f, files: [{ path: o.name, b64: b64(await o.arrayBuffer()) }] }).catch(x => x); if (r.error) toast(r.error); } changed(x.chat, []); };
  work.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, w = d.w, f = folder();
    if (d.d) { shut.has(d.d) ? shut.delete(d.d) : shut.add(d.d); return files(); } if (d.f) return see(d.f);
    if (w === 'back') { if (file?.dirty && !confirmed()) return; file = null; files(); }
    else if (w === 'keep') keep(); else if (w === 'copy') x.copy(work.querySelector('.edit textarea')?.value || '', b);
    else if (w === 'get') x.getPack({ folder: f }, `${f}/${file.path}`, 'file'); else if (w === 'zip') { if (list.files.length) x.getPack({ folder: f, fmt: 'zip' }); else toast('There are no files yet.'); }
    else if (w === 'up') work.querySelector('input[type=file]').click();
    else if (w === 'new') { const l = work.querySelector('.list'); if (l.querySelector('input')) return; const i = document.createElement('input'); i.placeholder = 'Such as src/main.py'; i.setAttribute('aria-label', 'Path of the new file'); i.autocapitalize = 'off'; l.prepend(i); i.focus(); i.onkeydown = async k => { if (k.key === 'Escape') return i.remove(); if (k.key !== 'Enter' || !i.value.trim()) return; const p = i.value.trim().replace(/^[./]+/, ''); if (list.files.some(o => o.path === p)) return toast('This file is already there.'); const r = await drive('save', { folder: f, files: [{ path: p, b64: '' }] }).catch(x => x); if (r.error) return toast(r.error); await load(); see(r.saved[0].path.slice(f.length + 1)); }; }
    else if (w === 'del') { if (!b.classList.contains('bad')) { b.classList.add('bad'); b.textContent = 'Delete?'; return setTimeout(() => { if (b.isConnected) { b.classList.remove('bad'); b.textContent = 'Delete'; } }, 3000); } const r = await drive('save', { folder: f, gone: [file.path] }).catch(x => x); if (r.error) return toast(r.error); file = null; changed(x.chat, []); files(); }
    else if (w === 'phone') { phone = !phone; b.setAttribute('aria-pressed', phone); frame?.classList.toggle('phone', phone); } else if (w === 'again') { at = ''; preview(); }
    else if (w === 'full') { const r = await drive('info', { folder: f }).catch(x => x); r.error ? toast('There is nothing to show yet.') : x.openSite({ ...r, fmt: 'zip', own: true }); }
    else if (w === 'fix') { if (x.runs.has(x.chat)) return toast('Olad is still working.'); x.say(x.chat, { content: `The preview shows this error: ${fault}\nPlease find the cause and fix it.` }); open(wide.matches ? tab : 'chat'); }
  };
  wide.addEventListener('change', () => { if (on()) draw(); });
  $('codeBtn').onclick = () => { nav(false); tab = 'chat'; x.go(on() ? x.blank() : x.blank('', { folder: '' })); $('box').focus(); };

  return {
    TOOL, home, begin, command, draw, open,
    tap(e) { const b = e.target.closest('[data-w=open],[data-w=key],[data-w=skill]'), w = b?.dataset.w; if (!b || !on()) return false; if (w === 'open') pick(b); else if (w === 'key') x.admin('keys'); else x.setup.admin ? x.admin('skills') : x.settings('skill'); return true; },
    entered() { tab = 'chat'; at = ''; },
    // While a reply is written: shows new files as they come.
    live(m) { if (!live()) return; const n = (m.web?.steps || []).filter(s => s.k === 'file').length + ' ' + m.run?.id; if (n !== seen) { seen = n; if (tab === 'files') load(); else list &&= null; } },
    // Files that came with a message are put into the workspace, so that programs and pages can use them.
    async attach(c, l, files) {
      for (const f of l) if (!f.work && !f.folder && f.size < MOST && f.kind !== 'frames') try { const p = `assets/${f.name.replace(/[^\w.() -]+/g, '_')}`, r = await drive('save', { folder: c.code.folder, files: [{ path: p, b64: b64(await (await files.get(f)).arrayBuffer()) }] }); if (!r.error) f.work = r.saved[0].path.slice(c.code.folder.length + 1); } catch {}
    },
    // Some models write code into the reply instead of a file. Then it is saved here, and the text names the file.
    async rescue(c, msg) {
      const used = new Set, out = []; let text = msg.content.replace(/(?:^|\n)([^\n]*)\n+(`{3,})([\w+#-]*)[^\n]*\n([^]*?)(?:\n\2(?=\n|$)|$)/g, (all, before, q, lang, code) => {
        lang = lang.toLowerCase(); const lines = code.split('\n').length, name = (before.match(/([\w@.-]+\/)*[\w@.-]+\.[a-z]\w{0,9}\b|\b(Dockerfile|Makefile)\b/i) || code.split('\n')[0].match(/^\s*(?:\/\/|#|\/\*|<!--|--)\s*((?:[\w@.-]+\/)*[\w@.-]+\.[a-z]\w{0,9})\b/i)?.slice(1))?.[0];
        if (!name && lines < 12 || /^(bash|sh|shell|console|text|txt)?$/.test(lang) && !name) return all; let p = (name || NAMED[extOf(lang)] || 'main.' + extOf(lang)).replace(/^[./]+/, ''), n = 1; while (used.has(p)) p = p.replace(/(-\d+)?(\.\w+)?$/, (m, a, b) => `-${++n}${b || ''}`); used.add(p); out.push({ path: p, b64: b64(new TextEncoder().encode(code + '\n')) });
        return (name && before.replace(/[`*#:\s]/g, '').endsWith(name) && before.length < name.length + 30 ? '' : `\n${before}`) + `\n\nSaved \`${p}\`.`;
      });
      if (!out.length) return; const r = await drive('save', { folder: c.code.folder, files: out }).catch(e => e); if (r.error) return void (msg.err = 'The files could not be saved: ' + r.error);
      msg.content = text.trim(); (msg.web ||= { steps: [], found: [] }).steps.push(...r.saved.map(f => ({ k: 'file', path: f.path.slice(c.code.folder.length + 1), n: f.size })));
    },
    // The reply is finished: one card for the workspace, and the result on screen.
    async done(c, msg) {
      if (!(msg.web?.steps || []).some(s => /^(file|cmd)$/.test(s.k))) return; const r = await drive('info', { folder: c.code.folder }).catch(() => null); if (!r || r.error) return; const { error, busy, ...card } = r; msg.sent = [...(msg.sent || []).filter(s => s.folder !== c.code.folder), { ...card, fmt: 'zip', own: true }];
      if (c !== x.chat) return; list = null; at = ''; const wrote = msg.web.steps.some(s => s.k === 'file'); if (card.site && wrote && !document.hidden && !document.querySelector('dialog[open]')) tab = 'preview';
    },
  };
}
