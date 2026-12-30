// Settings, Connections: the other systems that Olad can use for the user, and the cards that ask before it changes
// something there. The tokens are saved encrypted in the user's account, and src/connect.js uses them.
import { save as saveFile } from './files.js';
import { inApp, CONTROLS } from './inapp.js';
import { placeIn, question, signIn, missing, answerOf, wantedApp } from './places.js';
const G = s => 'https://www.googleapis.com/auth/' + s;
// Services with a login of their own. "key" ones want a token instead.
const APPS = [
  { name: 'Notion', about: 'Pages and databases', url: 'https://mcp.notion.com/mcp' },
  { name: 'Todoist', about: 'Tasks', url: 'https://ai.todoist.net/mcp' },
  { name: 'Linear', about: 'Issues and projects', url: 'https://mcp.linear.app/mcp' },
  { name: 'Airtable', about: 'Tables', url: 'https://mcp.airtable.com/mcp' },
  { name: 'Gamma', about: 'Presentations', url: 'https://mcp.gamma.app/mcp' },
  { name: 'Netlify', about: 'Websites', url: 'https://netlify-mcp.netlify.app/mcp' },
  { name: 'Cloudflare', about: 'Websites and Workers', url: 'https://mcp.cloudflare.com/mcp' },
  { name: 'Supabase', about: 'Databases', url: 'https://mcp.supabase.com/mcp' },
  { name: 'Neon', about: 'Databases', url: 'https://mcp.neon.tech/mcp' },
  { name: 'Sentry', about: 'Errors in apps', url: 'https://mcp.sentry.dev/mcp' },
  { name: 'Stripe', about: 'Payments', url: 'https://mcp.stripe.com/' },
  { name: 'Calendly', about: 'Bookings', url: 'https://mcp.calendly.com' },
  { name: 'Hugging Face', about: 'AI models and data', url: 'https://hf.co/mcp' },
];
const GOOGLE = [
  { name: 'Google Calendar', about: 'Read and add events', url: 'https://calendarmcp.googleapis.com/mcp/v1self', scope: ['calendar.calendarlist.readonly', 'calendar.events.freebusy', 'calendar.events'].map(G).join(' ') },
  { name: 'Gmail', about: 'Read emails and write drafts', url: 'https://gmailmcp.googleapis.com/mcp/v1self', scope: ['gmail.readonly', 'gmail.compose', 'gmail.modify'].map(G).join(' ') },
  { name: 'Google Drive', about: 'Find and read files', url: 'https://drivemcp.googleapis.com/mcp/v1self', scope: ['drive.readonly', 'drive.file'].map(G).join(' ') },
];
const TOKEN = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'Olad', description: 'Lets Olad work with my repositories', contents: 'write', pull_requests: 'write', issues: 'write', administration: 'write' });

const HUB = { name: 'GitHub', url: 'github' };
export function connections(x) {
  const { $, S, ICON, esc, api, toast, change, copy, count } = x, q = () => '?' + new URLSearchParams({ user: x.user.id });
  const ask = (what, body) => api(`link/${what}${q()}`, body), id = () => Math.random().toString(36).slice(2, 10);
  const put = l => change('links', [...S.links.filter(o => o.id !== l.id), l]), at = () => `olad.${x.user.id}.login`;
  let form = '', after = '', busy = false, wait = 0, code = '';
  // The Olad app opens Olad with its code behind the #. It leaves the address bar at once, and nothing is connected before the user taps.
  const CODE = /^[a-z0-9]{40}$/, KEEP = 'olad.phone'; let given = '';
  function take() { const c = location.hash.match(/^#phone=([a-z0-9]{40})$/)?.[1]; if (c) { given = c; history.replaceState(history.state, '', location.pathname + location.search); } try { c ? sessionStorage.setItem(KEEP, c) : given = sessionStorage.getItem(KEEP) || ''; } catch {} return !!c; }
  take(); addEventListener('hashchange', () => { if (take() && x.user) show(); });
  const show = () => { form = 'phone'; x.settings('link'); draw(); };
  const icon = l => ICON[{ github: 'run', calendar: 'cal', blender: 'box', phone: 'phone' }[l.k] || 'plug'];
  const field = (id, label, more = '') => `<label for="${id}">${label}</label><input id="${id}" autocomplete="off" autocapitalize="off" spellcheck="false" ${more}>`;
  const FORMS = {
    github: () => `<p>Olad can read your repositories, change code, open pull requests and make new repositories.${x.setup.admin && !x.setup.github ? ' To connect by signing in instead, open Admin, Connections, and set up GitHub once.' : ''}</p><ol><li><a href="${esc(TOKEN)}" target="_blank" rel="noopener">Open GitHub and make a token</a>. The rights are already filled in.</li><li>Under Repository access, choose the repositories Olad may use.</li><li>Tap Generate token, copy it, and paste it here.</li></ol>${field('lToken', 'GitHub token', 'type="password"')}`,
    calendar: () => `<p>Olad can read your calendar and tell you what is planned. It cannot change it this way, but it gives you cards to add events with one tap.</p><ol><li>On a computer, open <a href="https://calendar.google.com/calendar/r/settings" target="_blank" rel="noopener">Google Calendar settings</a> and pick your calendar on the left.</li><li>Under Integrate calendar, copy the <b>Secret address in iCal format</b>.</li><li>Paste it here. Apple and Outlook calendars have such an address too.</li></ol>${field('lUrl', 'Calendar address', 'type="password" placeholder="https://…/basic.ics"')}`,
    blender: () => `<p>Olad can build and change 3D models in Blender on your computer.</p><ol><li>On the computer with Blender 4.2 or newer, <a href="/olad-blender.py" download>download the add-on</a>.</li><li>In Blender: Edit, Preferences, Add-ons, the arrow at the top right, Install from Disk. Choose the file.</li><li>In the 3D view press N, open the Olad tab, paste this code and press Connect. Blender asks you before each script, until you untick that there.</li></ol><p class="code1"><code>${code ||= [...crypto.getRandomValues(new Uint8Array(32))].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('')}</code><button type="button" class="line" data-copy>Copy code</button></p><p class="hint">Whoever has this code can run scripts in your Blender while it is connected, so keep it to yourself.</p>`,
    phone: () => given ? `<p>The Olad app on this phone wants to connect to your Olad, <b>${esc(x.user.email)}</b>.</p><p>Go on only if you just tapped Connect in that app. Afterwards your chats can ask to use the phone while you have it turned on there. The app asks you before each task, unless you choose there that it doesn’t.</p>${field('lToken', 'Code from the app', `value="${given}" readonly`)}`
      : inApp ? `<p>Olad can use the other apps on this phone for you, and answer questions about what is on your screen.</p><ol><li>Tap <b>Eye and voice</b> below. There, tap Connect.</li><li>You come back here. Tap <b>Connect this phone</b>.</li><li>Under Eye and voice, give the right and tap Turn on.</li></ol><p><a class="line" href="${CONTROLS}">Eye and voice</a></p>${field('lToken', 'Another phone? Copy the code in its app and paste it here', 'type="password"')}`
      : `<p>Olad can use the apps on your Android phone for you: see the screen, tap, type and scroll. It works on Android 11 and newer, not on an iPhone.</p><ol><li>On the phone, <a href="/olad.apk" download="olad.apk">download the Olad app</a> and open the file. Android asks whether your browser may install apps. It is not from Google Play, so Android warns you.</li><li>In the app, tap Connect. Olad opens and asks you to confirm.</li><li>Tap Open Accessibility, choose Olad and turn it on. If Android says “Restricted setting”, the app shows what to do.</li><li>Tap Turn on in the app, and ask Olad in a chat, such as “Open YouTube on my phone and find a video about rice farming”.</li></ol><p>The phone asks you before each task, and again before Olad taps things like Send, Pay or Delete. In the app, under “When should it ask you?”, you can choose that it asks less or never. A small eye shows at the top of the phone the whole time. Tap it to ask about what is on your screen, or to turn Olad off.</p><p>In the app, under “Help you write”, Olad can also suggest replies and better words while you write in other apps. It is off until you choose it there.</p><p>Olad stays out of bank, money and password apps that it knows. What is on the screen goes to the AI service that writes the reply.</p>${field('lToken', 'On another device? Copy the code in the app and paste it here', 'type="password"')}<p class="hint">Whoever has the code can ask to use the phone while it is on, so keep it to yourself.</p>`,
    mcp: () => `<p>Any app with an MCP server can be connected. Its help pages say the address.</p>${field('lUrl', 'MCP address', 'type="url" placeholder="https://…/mcp"')}${field('lName', 'Name', 'maxlength="30"')}${field('lToken', 'Token or key, if it gave you one', 'type="password"')}`,
  };
  const tile = (key, name, about, ic) => `<button data-add="${esc(key)}">${ICON[ic]}<span><b>${esc(name)}</b><small>${esc(about)}</small></span></button>`;
  function draw() {
    const el = $('p-link'); if (!el) return;
    if (form) {
      el.innerHTML = `<button class="back" data-back>${ICON.go}<span>Connections</span></button><form id="lForm">${FORMS[form]()}<p class="err" id="lErr" role="alert" hidden></p><button class="solid">${form === 'blender' ? 'Save connection' : form === 'phone' && given ? 'Connect this phone' : 'Connect'}</button></form>`;
      return;
    }
    el.innerHTML = `<p>Connect Olad to your other apps, so that it can work in them for you. It always asks before it changes something there.</p>`
      + (S.links.length ? `<ul class="rows">${S.links.map(l => `<li><i>${icon(l)}</i><span><b>${esc(l.name)}</b><small>${esc([l.about, l.use].filter(Boolean).join(' · '))}${l.always ? ' · changes without asking' : ''}</small></span>${l.k === 'phone' ? (inApp ? `<a class="line" href="${CONTROLS}">Eye and voice</a>` : '') + '<a class="line" href="/olad.apk" download="olad.apk">Update app</a>' : ''}${l.slug ? `<a class="line" href="${esc(repos(l))}">Repositories</a>` : ''}${l.always ? `<button class="line" data-ask="${l.id}">Ask me</button>` : ''}<button class="bad" data-gone="${l.id}" aria-label="Remove ${esc(l.name)}">Remove</button></li>`).join('')}</ul>` : '')
      + `<h3>Add a connection</h3><div class="tiles">${tile('github', 'GitHub', 'Code and repositories', 'run')}${tile('calendar', 'Calendar', 'See what is planned', 'cal')}${tile('phone', 'Android phone', 'Use the apps on it', 'phone')}${tile('blender', 'Blender', '3D models', 'box')}`
      + (x.setup.google ? GOOGLE.map(a => tile('g:' + a.name, a.name, a.about, 'plug')).join('') : '') + APPS.map(a => tile('a:' + a.name, a.name, a.about, 'plug')).join('') + tile('mcp', 'Another app', 'With an MCP address', 'plus') + '</div>';
  }
  const forget = () => { given = ''; try { sessionStorage.removeItem(KEEP); } catch {} };
  const bad = t => { const e = $('lErr'); if (e) { e.textContent = t; e.hidden = false; } else toast(t); };
  async function save({ installed, ...l }, chat = after) {
    const r = await ask('check', { link: l }), old = l.k === 'github' && S.links.find(o => o.k === 'github'); put({ id: old ? old.id : id(), ...(old?.use ? { use: old.use, fresh: old.fresh } : {}), ...l, ...r, about: r.about || '' }); form = ''; after = ''; draw(); toast(`${l.name} is connected.`);
    if (installed === false) { try { localStorage.setItem(at(), JSON.stringify({ step: 'repos', chat, lab: x.lab, t: Date.now() })); } catch {} await x.sync(); location.href = repos(l); return; } // now the user picks the repositories
    await goOn(chat, l.name);
  }
  const repos = l => `https://github.com/apps/${encodeURIComponent(l.slug)}/installations/new`;
  // The connection was asked for in a chat, so Olad goes on there.
  async function goOn(id, name) {
    const c = id && x.chats.find(c => c.id === id); if (!c || !!c.lab !== x.lab || x.runs.has(c)) return; if ($('set').open) $('set').close(); if (c !== x.chat) x.go(c);
    const p = c.msgs.findLast(m => m.place?.app === name && m.place.use)?.place; if (p && !await settle(c, p)) return; const l = linkOf(name), folder = lastFolder(c);
    if (l?.use) return x.say(c, { content: `[From the app: ${name} is connected now, and you have its tools. The user chose the ${placeIn(name)} ${l.use}${l.fresh ? `. It does not exist yet, so make it${name === 'GitHub' ? ' with new_repository' : ''}` : ''}. Do not ask for it again.${name === 'GitHub' && folder ? ` If the user wanted what you made in this chat to be there, save the folder "${folder}" to it with github_push now.` : ''} Go on with what the user asked.]`, auto: `${name} is connected: ${l.use}` });
    x.say(c, { content: `[From the app: ${name} is connected now, and you have its tools.${name === 'GitHub' ? ' If the user did not say which repository, list them and let the user pick.' : ''} Go on with what the user asked.]`, auto: `${name} is connected` });
  }
  const linkOf = name => S.links.find(l => l.name === name || name === 'GitHub' && l.k === 'github'), lastFolder = c => c.msgs.flatMap(m => m.sent || []).at(-1)?.folder || '';
  // Keeps the place that the user named with the connection. On GitHub Olad looks first whether it is there, and says so in the chat if not.
  async function settle(c, p) {
    const l = linkOf(p.app); if (!l || l.use === p.use && !p.fresh) return !!l; let r = { use: p.use, fresh: p.fresh };
    if (l.k === 'github') try { const list = [{ ...l }]; await freshen(list); r = await ask('repo', { link: list[0], use: p.use, fresh: p.fresh }); } catch (e) { x.tell(c, { err: `${e?.error || 'GitHub could not be reached.'} Write the name again to try once more.`, place: { app: p.app, ask: true, use: p.use } }); return false; }
    if (r.missing) { x.tell(c, { content: missing(r.use), place: { app: p.app, ask: true, use: r.use, gone: true } }); return false; }
    put({ ...linkOf(p.app), use: r.use, fresh: !!r.fresh }); return true;
  }
  // Logins that end soon are made new before a message is sent. Where that fails, the app says so when it is used.
  async function freshen(list) {
    await Promise.all(list.filter(l => l.refresh && l.until && l.until < Date.now() + 5 * 6e4).map(async l => {
      try { const t = await ask('renew', { link: { ...l, tools: undefined } }); Object.assign(l, t); const mine = S.links.find(o => o.id === l.id); if (mine) put({ ...mine, ...t }); } catch (e) { console.error(e); }
    }));
  }
  const names = () => ['GitHub', ...(x.setup.google ? GOOGLE : []).map(a => a.name), 'Calendar', 'Android phone', 'Blender', ...APPS.map(a => a.name)];
  const how = () => x.setup.github ? '' : x.setup.admin ? 'setup' : 'token';
  // The service shows its own login page and sends the user back to Olad, where back() goes on.
  async function login(a, client, chat = '') {
    const r = await ask('login', { ...a, client }); if (r.open) return save({ k: 'mcp', name: a.name, url: a.url }, chat);
    try { localStorage.setItem(at(), JSON.stringify({ ...r.pending, chat, lab: x.lab, t: Date.now() })); } catch { throw { error: 'This browser does not let Olad remember the login. Turn off private browsing and try again.' }; }
    location.href = r.go;
  }
  document.addEventListener('click', async e => {
    if (e.target.closest('a[href="/olad-blender.py"]')) { // the add-on, with the address of this Olad in it
      e.preventDefault(); try { const r = await fetch('/olad-blender.py'); if (!r.ok) throw 0; saveFile(new Blob([(await r.text()).replace('SITE = "https://"', `SITE = "${location.origin}"`)], { type: 'text/x-python' }), 'olad-blender.py'); } catch { toast('The add-on could not be downloaded. Try again.'); } return;
    }
    const b = e.target.closest('#p-link button'); if (!b || busy || b.closest('form') && !('copy' in b.dataset)) return; const d = b.dataset;
    if ('copy' in d) return copy(code, b); if ('back' in d) { form = ''; forget(); return draw(); }
    if (d.gone) { if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Remove?'; return setTimeout(() => { if (b.isConnected) draw(); }, 3000); } change('links', S.links.filter(l => l.id !== d.gone)); return draw(); }
    if (d.ask) { const l = S.links.find(l => l.id === d.ask); put({ ...l, always: false }); return draw(); }
    if (!d.add) return; if (FORMS[d.add] && !(d.add === 'github' && x.setup.github)) { form = d.add; draw(); return $('p-link').querySelector('input')?.focus(); }
    const a = [...APPS, ...GOOGLE].find(a => a.name === d.add.slice(2)) || HUB; busy = true; b.disabled = true; b.querySelector('small').textContent = 'Opening the login…';
    try { await login(a); } catch (x) { draw(); toast(x.error || 'This app could not be connected. Try again.'); } finally { busy = false; }
  });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'lForm') return; e.preventDefault(); if (busy) return; const v = i => $(i)?.value.trim() || '', b = e.target.querySelector('.solid'); $('lErr').hidden = true;
    if (form !== 'blender' && !v('lToken') && !v('lUrl')) return bad('Fill in the field first.');
    busy = true; b.disabled = true; b.textContent = 'Checking…';
    try {
      if (form === 'github') await save({ k: 'github', name: 'GitHub', token: v('lToken') });
      else if (form === 'calendar') await save({ k: 'calendar', name: S.links.some(l => l.k === 'calendar') ? 'Calendar ' + (S.links.filter(l => l.k === 'calendar').length + 1) : 'Calendar', url: v('lUrl') });
      else if (form === 'blender') { S.links = S.links.filter(l => l.k !== 'blender'); await save({ k: 'blender', name: 'Blender', token: code }); code = ''; }
      else if (form === 'phone') { if (!CODE.test(v('lToken'))) throw { error: 'This is not a code from the Olad app. It has 40 letters and numbers.' }; const old = S.links.filter(l => l.k === 'phone'); S.links = S.links.filter(l => l.k !== 'phone'); try { await save({ k: 'phone', name: 'Android phone', token: v('lToken') }); } catch (e) { S.links = [...S.links, ...old]; throw e; } forget(); if (inApp) location.href = CONTROLS; }
      else { const a = { name: v('lName') || new URL(v('lUrl')).hostname.split('.').slice(-2)[0], url: v('lUrl') }; v('lToken') ? await save({ k: 'mcp', ...a, token: v('lToken') }) : await login(a); }
    } catch (x) { bad(x?.error || 'This did not work. Check what you pasted.'); }
    finally { busy = false; if (b.isConnected) { b.disabled = false; b.textContent = form === 'phone' && given ? 'Connect this phone' : 'Connect'; } }
  });

  const pad = n => String(n).padStart(2, '0'), local = s => new Date(s.length > 10 ? s : s + 'T00:00'), flat = s => s.replace(/[-:]/g, '').replace(/(T\d{4})$/, '$100');
  // When an event ends: as given, or an hour (a day) after its start.
  function until(d) { const day = d.start.length < 11, t = local(d.end && (d.end.length > 10) !== day ? d.end : d.start); if (day) t.setDate(t.getDate() + 1); else if (!d.end || d.end.length < 11) t.setHours(t.getHours() + 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}${day ? '' : `T${pad(t.getHours())}:${pad(t.getMinutes())}`}`; }
  return {
    draw,
    open() { if (!after && !given) form = ''; },
    phone(ask) { if (given || ask) { after = ''; show(); } }, // from the Olad app, or to get it
    dateText: d => local(d.start).toLocaleString([], d.start.length > 10 ? { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { weekday: 'short', day: 'numeric', month: 'short' }) + (d.place ? ' · ' + d.place : ''),
    addDate(b, d) {
      const range = `${flat(d.start)}/${flat(until(d))}`, line = s => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
      x.menu(b, [
        ['cal', 'Google Calendar', () => window.open('https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: d.title, dates: range, location: d.place, details: d.notes }), '_blank', 'noopener')],
        ['save', 'Another calendar', () => x.files.save(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Olad//EN', 'BEGIN:VEVENT', `UID:${id()}${Date.now()}@olad`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, ...(d.start.length > 10 ? [`DTSTART:${range.split('/')[0]}`, `DTEND:${range.split('/')[1]}`] : [`DTSTART;VALUE=DATE:${range.split('/')[0]}`, `DTEND;VALUE=DATE:${range.split('/')[1]}`]), `SUMMARY:${line(d.title)}`, ...(d.place ? [`LOCATION:${line(d.place)}`] : []), ...(d.notes ? [`DESCRIPTION:${line(d.notes)}`] : []), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')], { type: 'text/calendar' }), x.slug(d.title) + '.ics')],
      ]);
    },
    // Which apps are connected, for the model.
    about: (l = S.links) => l.length ? `Apps that the user connected to you: ${l.map(l => l.name + (l.use ? ` (use the ${placeIn(l.name) || 'place'} ${l.use}${l.fresh ? ', which does not exist yet, so make it' : ''}, unless the user names another)` : l.k === 'github' ? ' (no repository chosen yet: when you need one, ask the user which)' : '')).join(', ')}.` : 'The user has not connected other apps to you yet.',
    forJob: () => S.links.map(({ about, ...l }) => l),
    freshen,
    // The apps that a chat can offer to connect, and what happens after a tap on such a card.
    offers: () => names().filter(n => placeIn(n) || !linkOf(n)),
    linked: () => Object.fromEntries(S.links.map(l => [l.k === 'github' ? 'GitHub' : l.name, l.use || ''])), how,
    keep: (c, p) => { if (p?.use && !p.ask && linkOf(p.app)) settle(c, p); }, // the model was told another place
    // "Connect it to my GitHub", or the answer to Olad's question which repository. Olad does this itself, so it is quick and works when no model has time.
    // Gives nothing for other messages. "mark" goes with the user's message, and run() says what comes next. After "next" the model goes on.
    hear(c, text) {
      const q = c.msgs.at(-1)?.role === 'assistant' && c.msgs.at(-1).place, a = q?.ask && answerOf(q.app, text, x.slug(lastFolder(c))), w = a ? { app: q.app, ...a } : wantedApp(text, names()); if (!w) return null;
      const l = linkOf(w.app), P = placeIn(w.app); if (l && !w.use && (l.use || !P)) return null; const mark = w.use ? { place: { app: w.app, use: w.use, ...(w.fresh ? { fresh: true } : {}) } } : {}; if (a) mark.picked = true;
      return { mark, async run() {
        if (P && !w.use) return x.tell(c, { content: question(w.app), place: { app: w.app, ask: true } });
        if (!l) return x.tell(c, { content: signIn(w.app, w, how()), connect: [w.app] });
        if (await settle(c, w)) { x.toast(`${w.app}: ${linkOf(w.app).use}`); return 'next'; }
      } };
    },
    // To the page of GitHub where the user chooses what Olad may use. back() goes on in the chat.
    async allow(c) {
      const l = linkOf('GitHub'); if (!l?.slug) { window.open('https://github.com/settings/tokens?type=beta', '_blank', 'noopener'); return; }
      const p = c.msgs.at(-1).place; if (p?.gone) { p.ask = false; x.save(c); } try { localStorage.setItem(at(), JSON.stringify({ step: 'repos', chat: c.id, lab: x.lab, t: Date.now() })); } catch {} await x.sync(); location.href = repos(l);
    },
    async connect(c, name, b) {
      if (busy) return; const has = S.links.find(l => l.name === name || name === 'GitHub' && l.k === 'github'); if (has) return goOn(c.id, has.name);
      if (name === 'GitHub' && how() === 'setup') { await x.sync(); return x.adm.github(c.id); }
      const key = name === 'Android phone' ? 'phone' : name.toLowerCase(); if (FORMS[key] && !(key === 'github' && x.setup.github)) { form = key; after = c.id; return x.settings('link'); }
      busy = true; if (b) b.disabled = true; toast('Opening the login…'); try { await x.sync(); await login(key === 'github' ? HUB : [...APPS, ...GOOGLE].find(a => a.name === name), null, c.id); } catch (e) { toast(e?.error || 'This app could not be connected. Try again.'); } finally { busy = false; if (b) b.disabled = false; }
    },
    // The user came back from the login page of a service.
    async back() {
      const p = new URLSearchParams(location.search), state = p.get('state');
      // Asked for in a test chat of the owner, which is on the admin page.
      if (!x.lab && ['code', 'error', 'installation_id', 'setup_action'].some(k => p.has(k))) try { const w = JSON.parse(localStorage.getItem(at())); if (w?.lab && (w.step === 'repos' || w.state === state)) return location.replace('/admin' + location.search); } catch {}
      if (p.has('installation_id') || p.has('setup_action')) { // from choosing repositories on GitHub
        let w; try { w = JSON.parse(localStorage.getItem(at())); if (w?.step === 'repos') localStorage.removeItem(at()); } catch {}
        history.replaceState(history.state, '', location.pathname); toast('Your repositories are saved.'); return w?.step === 'repos' ? goOn(w.chat, 'GitHub') : undefined;
      }
      if (!state || !(p.has('code') || p.has('error'))) return;
      let was; try { was = JSON.parse(localStorage.getItem(at())); localStorage.removeItem(at()); } catch {}
      history.replaceState(history.state, '', location.pathname); if (was?.state !== state) return;
      if (p.has('error')) return toast(`${was.name} was not connected.`);
      toast(`Connecting ${was.name}…`);
      try { await save((await ask('finish', { pending: was, code: p.get('code') })).link, was.chat); } catch (e) { toast(e?.error || `${was.name} could not be connected. Try again.`); }
    },
    // A tap on Allow, Always or Don't allow. When everything on the card is decided, Olad goes on with the results.
    async decide(c, m, n, how) {
      const a = m.asks[n]; if (a.state || a.busy || x.runs.has(c)) return; const l = S.links.find(l => l.id === a.link);
      if (how === 'deny') { a.state = 'no'; a.result = 'The user did not allow this.'; }
      else if (!l) { a.state = 'no'; a.result = 'This connection was removed.'; }
      else {
        if (how === 'always') put({ ...l, always: true }); a.busy = true; toast(a.name === 'blender_run' ? 'Working in Blender…' : 'Working on it…');
        try {
          const list = [{ ...l }]; await freshen(list);
          const r = await fetch(`/api/link/call${q()}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ link: list[0], name: a.name, args: a.args, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }) }).then(r => r.json());
          a.state = 'yes'; a.result = r.text || r.error || 'No answer came back.'; if (r.shot) a.shot = r.shot; a.stranger = !!r.stranger; if (a.name === 'github_push' && /Saved \d+ files/.test(r.text || '')) put({ ...linkOf('GitHub'), use: a.args.repo, fresh: false }); // it exists now
        } catch { delete a.busy; return toast('Olad could not be reached. Try again.'); }
        delete a.busy;
      }
      x.save(c); if (c === x.chat) x.draw(); if (m.asks.some(a => !a.state) || c.msgs.at(-1) !== m) return;
      const pics = []; for (const a of m.asks) if (a.shot) { const b = await (await fetch(a.shot)).blob(), f = x.files.newId(); await x.files.put(f, b); pics.push({ id: f, name: `${a.app} ${pics.length + 1}.${b.type.split('/')[1]}`, kind: 'image', type: b.type, size: b.size }); delete a.shot; }
      const yes = m.asks.filter(a => a.state === 'yes').length, content = m.asks.map(a => `${a.what}\n${a.result}`).join('\n\n');
      for (const a of m.asks) { delete a.result; delete a.args; }
      x.say(c, { content: `[From the app, about what you wanted to do:]\n\n${content}\n\n[Go on with the task.]`, auto: yes === m.asks.length ? 'You allowed this' : yes ? 'You allowed part of this' : 'You did not allow this', stranger: m.asks.some(a => a.stranger), ...(pics.length ? { files: pics } : {}) });
    },
  };
}
