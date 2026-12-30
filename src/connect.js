// Connects the AI to other systems: GitHub, calendars, Blender, the user's phone, and every service that has an MCP server (the common way
// for AI apps to use other apps). The user's tokens come with each request and are never stored here.
import { guide, nameless, stepsOf } from './apps.js';
import { createHash, randomBytes } from 'node:crypto';
import { publicUrl, resolves, AGENT } from './web.js';
import { between } from './ical.js';
import { outside } from '../public/web.js';
import { instant } from '../public/pick.js';

const VERSION = '2025-06-18', TIME = 60e3, FEW = 12;
const text = d => ({ type: 'string', description: d }), tool = (name, description, properties, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
const cut = (s, n) => s.length > n ? s.slice(0, n) + '\n… (cut)' : s;
export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'app';

// Every address comes from a user or from another server, so private ones are refused and redirects are not followed.
async function go(url, o = {}, self) {
  const u = publicUrl(url, self); if (!u || u.protocol !== 'https:' || !await resolves(u.hostname, AbortSignal.timeout(10e3))) throw 'This address cannot be used. It has to be a public https address.';
  let r; try { r = await fetch(u.href, { redirect: 'manual', signal: AbortSignal.timeout(TIME), ...o, headers: { 'User-Agent': AGENT, ...o.headers } }); } catch (e) { if (o.signal?.aborted) throw e; throw `${u.hostname} did not answer.`; }
  return r;
}
const form = x => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(Object.entries(x).filter(e => e[1])).toString() });
const b64url = b => Buffer.from(b).toString('base64url');

/* ---- MCP: one address with a list of tools ---- */
async function rpc(link, method, params, self, session, signal) {
  const note = method.startsWith('notifications/');
  const r = await go(link.url, { method: 'POST', ...(signal ? { signal: AbortSignal.any([signal, AbortSignal.timeout(TIME)]) } : {}), headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': session?.version || VERSION, ...(session?.id ? { 'Mcp-Session-Id': session.id } : {}), ...(link.token ? { Authorization: 'Bearer ' + link.token } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', ...(note ? {} : { id: 1 }), method, params }) }, self);
  if (r.status === 401) { const why = r.headers.get('WWW-Authenticate') || ''; await r.body?.cancel(); throw { login: true, why }; }
  if (note) { await r.body?.cancel(); return {}; }
  if (!r.ok) { const t = (await r.text().catch(() => '')).slice(0, 300); throw `${link.name || 'The service'} answered with error ${r.status}. ${/^[<{]/.test(t.trim()) ? '' : t}`.trim(); }
  let j;
  if (/event-stream/.test(r.headers.get('Content-Type') || '')) { // the answer can come after other messages
    const rd = r.body.getReader(), dec = new TextDecoder; let buf = '';
    for (;;) {
      const { done, value } = await rd.read(); buf += done ? dec.decode() : dec.decode(value, { stream: true }); if (buf.length > 8e6) throw 'The answer was too long.';
      const parts = buf.split(/\r?\n\r?\n/); buf = done ? '' : parts.pop();
      for (const p of parts) { const d = p.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n'); if (!d) continue; let m; try { m = JSON.parse(d); } catch { continue; } if (m.id === 1 && (m.result || m.error)) j = m; }
      if (j || done) break;
    }
    rd.cancel().catch(() => {});
  } else j = await r.json().catch(() => null);
  if (!j) throw 'The answer was not understood.'; if (j.error) throw String(j.error.message || 'The service reported an error.').slice(0, 500);
  return { result: j.result, session: r.headers.get('Mcp-Session-Id') };
}
async function begin(link, self, signal) {
  const { result, session } = await rpc(link, 'initialize', { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'Olad', version: '1.0' } }, self, null, signal), s = { id: session, version: result?.protocolVersion || VERSION };
  await rpc(link, 'notifications/initialized', {}, self, s, signal).catch(() => {}); return s;
}
async function mcpTools(link, self) {
  const s = await begin(link, self), all = []; let cursor;
  for (let i = 0; i < 5; i++) { const { result } = await rpc(link, 'tools/list', cursor ? { cursor } : {}, self, s); all.push(...(result?.tools || [])); cursor = result?.nextCursor; if (!cursor) break; }
  // A tool counts as reading only when the service says so. Everything else asks the user first.
  return all.filter(t => typeof t?.name === 'string').slice(0, 150).map(t => ({ name: t.name, about: String(t.description || t.title || '').slice(0, 600), input: JSON.stringify(t.inputSchema || {}).length < 6000 ? t.inputSchema : { type: 'object' }, read: t.annotations?.readOnlyHint === true }));
}
async function mcpCall(link, name, args, self, signal) {
  const s = await begin(link, self, signal), { result } = await rpc(link, 'tools/call', { name, arguments: args || {} }, self, s, signal), parts = result?.content || [];
  const said = parts.map(p => p.type === 'text' ? p.text : p.type === 'resource' ? p.resource?.text || p.resource?.uri || '' : p.type === 'resource_link' ? `${p.name || ''} ${p.uri}` : p.type === 'image' ? '[picture]' : '').filter(Boolean).join('\n') || (result?.structuredContent ? JSON.stringify(result.structuredContent) : 'Done.');
  const pic = parts.find(p => p.type === 'image' && /^image\/(png|jpeg|webp|gif)$/.test(p.mimeType) && p.data?.length < 4e6);
  return { text: outside((result?.isError ? 'It did not work: ' : '') + cut(said, 15000)), ...(pic ? { shot: `data:${pic.mimeType};base64,${pic.data}` } : {}) };
}

/* ---- Logging in to a service (OAuth). Olad registers itself where the service allows that. ---- */
const GOOGLE = { url: /^https:\/\/([a-z]+)mcp\.googleapis\.com\//, auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token' };
const wellKnown = (base, name) => { const u = new URL(base), p = u.pathname.replace(/\/$/, ''); return [...new Set([`${u.origin}/.well-known/${name}${p}`, `${u.origin}/.well-known/${name}`, ...(p ? [`${u.origin}${p}/.well-known/${name}`] : [])])]; };
async function meta(urls, self) { for (const u of urls) try { const r = await go(u, { headers: { Accept: 'application/json' } }, self); if (r.ok) { const j = await r.json(); if (j && typeof j === 'object') return j; } else await r.body?.cancel(); } catch {} return null; }
export async function login({ url, name, scope, client }, back, google, self) {
  const verifier = b64url(randomBytes(40)), state = b64url(randomBytes(18)), pkce = { code_challenge: b64url(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256' }, ask = (to, x) => { const u = new URL(to); for (const [k, v] of Object.entries(x)) if (v) u.searchParams.set(k, v); return u.href; };
  if (GOOGLE.url.test(url)) {
    if (!google.id) throw 'The owner of this Olad has not set up Google yet.';
    return { go: ask(GOOGLE.auth, { response_type: 'code', client_id: google.id, redirect_uri: back, scope, state, access_type: 'offline', prompt: 'consent', ...pkce }), pending: { url, name, state, verifier, back, app: 'google' } };
  }
  if (url === 'github') {
    if (!google.github) throw 'The owner of this Olad has not set up GitHub yet. You can use a token instead.';
    return { go: ask('https://github.com/login/oauth/authorize', { client_id: google.github.id, redirect_uri: back, state, prompt: 'select_account', ...pkce }), pending: { url, name, state, verifier, back, app: 'github' } };
  }
  let why = ''; try { await begin({ url, name }, self); return { open: true }; } catch (e) { if (!e?.login) throw e; why = e.why; }
  const hint = /resource_metadata="?([^",\s]+)/.exec(why)?.[1], res = await meta([...(hint ? [hint] : []), ...wellKnown(url, 'oauth-protected-resource')], self), base = res?.authorization_servers?.[0] || new URL(url).origin;
  const srv = await meta([...wellKnown(base, 'oauth-authorization-server'), ...wellKnown(base, 'openid-configuration')], self);
  if (!srv?.authorization_endpoint || !srv.token_endpoint) throw 'This service does not say how to log in. If it gives you a token or a key, paste that instead.';
  if (!/^https:/.test(srv.authorization_endpoint)) throw 'This service has no safe login page.';
  let app = client?.id ? { client_id: client.id, client_secret: client.secret } : null;
  if (!app) {
    if (!srv.registration_endpoint) throw 'This service only lets apps in that it has approved, so Olad cannot log in to it.';
    const r = await go(srv.registration_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ client_name: 'Olad', redirect_uris: [back], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }) }, self), j = await r.json().catch(() => null);
    if (!r.ok || !j?.client_id) throw 'This service did not let Olad register' + (j?.error_description ? `: ${String(j.error_description).slice(0, 200)}` : '. It may only allow apps that it has approved.');
    app = { client_id: j.client_id, client_secret: j.client_secret };
  }
  const scopes = scope || (res?.scopes_supported || []).join(' ');
  return { go: ask(srv.authorization_endpoint, { response_type: 'code', client_id: app.client_id, redirect_uri: back, scope: scopes, state, resource: res?.resource || url, ...pkce }), pending: { url, name, state, verifier, back, token: srv.token_endpoint, resource: res?.resource || url, ...app } };
}
async function tokens(at, x, self) {
  const r = await go(at, form(x), self), j = await r.json().catch(() => null);
  if (!r.ok || typeof j?.access_token !== 'string') throw { login: true, text: 'The login did not work' + (j?.error_description ? `: ${String(j.error_description).slice(0, 200)}` : '. Connect it again.') };
  return { token: j.access_token, refresh: j.refresh_token || x.refresh_token || '', until: j.expires_in ? Date.now() + j.expires_in * 1000 : 0 };
}
const appOf = (x, google) => x.app === 'github' ? { at: 'https://github.com/login/oauth/access_token', client_id: google.github?.id, client_secret: google.github?.secret } : x.app === 'google' ? { at: GOOGLE.token, client_id: google.id, client_secret: google.secret } : { at: x.token_url || x.token, client_id: x.client_id, client_secret: x.client_secret };
export async function finish(p, code, google, self) {
  const { at, ...app } = appOf(p, google), t = await tokens(at, { grant_type: 'authorization_code', code, redirect_uri: p.back, code_verifier: p.verifier, resource: p.resource, ...app }, self);
  if (p.app === 'github') { // the user signs in first, and picks the repositories the first time
    const l = { k: 'github', name: 'GitHub', app: 'github', slug: google.github.slug, ...t }; return { ...l, installed: (await ghj(l, '/user/installations')).total_count > 0 };
  }
  return { k: 'mcp', url: p.url, name: p.name, ...t, ...(p.app ? { app: p.app } : { token_url: p.token, client_id: p.client_id, client_secret: p.client_secret, resource: p.resource }) };
}
export async function renew(link, google, self) { const { at, ...app } = appOf(link, google); return tokens(at, { grant_type: 'refresh_token', refresh_token: link.refresh, resource: link.resource, ...app }, self); }

/* ---- GitHub ---- */
// Trades the code of a new GitHub app for its name and keys.
export async function newApp(code) {
  const r = await fetch(`https://api.github.com/app-manifests/${encodeURIComponent(code)}/conversions`, { method: 'POST', signal: AbortSignal.timeout(TIME), headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Olad' } }), j = await r.json().catch(() => null);
  return r.ok && j?.client_id && j.client_secret && j.slug ? { id: j.client_id, secret: j.client_secret, slug: j.slug } : null;
}
const REPO = /^[\w.-]{1,100}\/[\w.-]{1,100}$/, repo = text('owner/name');
const GITHUB = [
  tool('github_repos', 'List the user’s GitHub repositories, newest changes first.', { search: text('Only names with this in it') }),
  tool('github_read', 'Read a GitHub repository: the list of all its files, or one file.', { repo, path: text('A file. Leave out for the list of files.'), branch: text('Default: the main branch') }, ['repo']),
  tool('github_get_folder', 'Copy a GitHub repository into the user’s files, to read, run or change it there.', { repo, branch: text('Default: the main branch'), folder: text('Name for the folder. Default: the name of the repository.') }, ['repo']),
  tool('github_push', 'Save a folder of the user’s files to GitHub as one commit. Can make a new repository, a new branch and a pull request.', { repo, folder: text('The folder in the user’s files. What is in it goes to the top of the repository.'), message: text('What changed, in one line'), branch: text('Default: the main branch. A new name makes a new branch.'), new_repository: { type: 'boolean', description: 'true to make the repository first' }, public: { type: 'boolean', description: 'For a new repository. Default false, so private.' }, remove_missing: { type: 'boolean', description: 'true to also delete files on GitHub that are not in the folder' }, pull_request: text('A title, to open a pull request from the branch') }, ['repo', 'folder', 'message']),
  tool('github_issues', 'List the issues and pull requests of a repository, or read one with its comments.', { repo, number: { type: 'integer' }, state: { type: 'string', enum: ['open', 'closed', 'all'] } }, ['repo']),
  tool('github_write_issue', 'Open an issue, or add a comment to an issue or pull request.', { repo, title: text('For a new issue'), text: text('The text, in Markdown'), number: { type: 'integer', description: 'To comment on this one' } }, ['repo', 'text']),
];
async function gh(link, path, body, method) {
  const r = await fetch(path.startsWith('https:') ? path : 'https://api.github.com' + path, { method: method || (body ? 'POST' : 'GET'), signal: AbortSignal.timeout(TIME), headers: { Authorization: 'Bearer ' + link.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Olad', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }).catch(() => { throw 'GitHub did not answer.'; });
  if (r.ok) return r;
  const j = await r.json().catch(() => null), e = { 401: 'GitHub did not accept the token. The user has to connect GitHub again in Settings.', 403: 'The GitHub token is not allowed to do this. The user can give it more rights on GitHub.', 404: 'GitHub cannot find this, or the token has no access to it.' }[r.status] || `GitHub answered with error ${r.status}.`; throw Object.assign(new String(e + (j?.message ? ` (${j.message})` : '')), { status: r.status });
}
const ghj = async (...a) => (await gh(...a)).json(), enc = p => p.split('/').map(encodeURIComponent).join('/');
const DO_GITHUB = {
  async github_repos(l, { search }) { const all = await ghj(l, '/user/repos?per_page=100&sort=pushed'); return outside(all.filter(r => !search || r.full_name.toLowerCase().includes(String(search).toLowerCase())).slice(0, 60).map(r => `${r.full_name}${r.private ? ' (private)' : ''}: ${r.description || 'no description'}`).join('\n') || 'None found.'); },
  async github_read(l, { repo, path, branch }) {
    const ref = branch || (await ghj(l, '/repos/' + repo)).default_branch;
    if (!path) { const t = await ghj(l, `/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`); return outside(`Branch ${ref}\n` + cut(t.tree.filter(x => x.type === 'blob').map(x => `${x.path} ${x.size}`).join('\n'), 14000)); }
    const f = await ghj(l, `/repos/${repo}/contents/${enc(path)}?ref=${encodeURIComponent(ref)}`); if (Array.isArray(f)) return outside(f.map(x => `${x.path}${x.type === 'dir' ? '/' : ''}`).join('\n'));
    return outside(cut(Buffer.from(f.content || '', 'base64').toString('utf8'), 30000));
  },
  async github_get_folder(l, { repo, branch, folder }, c) {
    const r = await gh(l, `/repos/${repo}/zipball${branch ? '/' + encodeURIComponent(branch) : ''}`), size = +r.headers.get('Content-Length') || 0; if (size > 28e6) throw 'This repository is too big to copy.';
    const bytes = new Uint8Array(await r.arrayBuffer()); if (bytes.length > 28e6) throw 'This repository is too big to copy.';
    const x = await c.files('unpack', { bytes, folder: folder || repo.split('/')[1], strip: true }); if (x.error) throw x.error; c.got?.(x.folder); return `Copied ${repo} into the folder "${x.folder}": ${x.files} files.${x.skipped ? ` ${x.skipped} files were left out because they are too big.` : ''}`;
  },
  async github_push(l, x, c) {
    const d = await c.files('dump', { folder: x.folder }); if (d.error) throw d.error;
    let made = false;
    if (x.new_repository) {
      const [who, name] = x.repo.split('/'), me = (await ghj(l, '/user')).login, body = { name, private: x.public !== true, auto_init: true };
      try { await gh(l, who.toLowerCase() === me.toLowerCase() ? '/user/repos' : `/orgs/${who}/repos`, body); made = true; await new Promise(ok => setTimeout(ok, 1500)); } catch (e) { if (e?.status !== 422) throw e; } // it already exists
    }
    const info = await ghj(l, '/repos/' + x.repo), branch = x.branch || info.default_branch, at = b => ghj(l, `/repos/${x.repo}/git/ref/heads/${enc(b)}`).then(r => r.object.sha);
    let head; try { head = await at(branch); } catch (e) {
      if (![404, 409].includes(e?.status)) throw e;
      if (branch === info.default_branch) { await gh(l, `/repos/${x.repo}/contents/README.md`, { message: 'Start', content: Buffer.from('# ' + info.name + '\n').toString('base64') }, 'PUT'); head = await at(branch); } // the repository is still empty
      else { head = await at(info.default_branch); await gh(l, `/repos/${x.repo}/git/refs`, { ref: 'refs/heads/' + branch, sha: head }); }
    }
    const here = new Set(d.list.map(f => f.path)), gone = x.remove_missing ? (await ghj(l, `/repos/${x.repo}/git/trees/${head}?recursive=1`)).tree.filter(t => t.type === 'blob' && !here.has(t.path)).map(t => ({ path: t.path })) : [];
    const r = await ghj(l, '/graphql', { query: 'mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{url}}}', variables: { input: { branch: { repositoryNameWithOwner: x.repo, branchName: branch }, message: { headline: String(x.message || 'Update').slice(0, 200) }, expectedHeadOid: head, fileChanges: { additions: d.list.map(f => ({ path: f.path, contents: f.b64 })), ...(gone.length ? { deletions: gone } : {}) } } } });
    if (r.errors?.length) throw 'GitHub did not take the files: ' + r.errors[0].message;
    let pr = ''; if (x.pull_request && branch !== info.default_branch) try { pr = ` Pull request: ${(await ghj(l, `/repos/${x.repo}/pulls`, { title: String(x.pull_request), head: branch, base: info.default_branch })).html_url}`; } catch (e) { pr = ` The pull request was not opened: ${e}`; }
    return `${made ? 'Made the repository. ' : ''}Saved ${d.list.length} files${gone.length ? ` and deleted ${gone.length}` : ''} in ${x.repo}, branch ${branch}: ${r.data.createCommitOnBranch.commit.url}${pr}`;
  },
  async github_issues(l, { repo, number, state }) {
    if (!number) return outside((await ghj(l, `/repos/${repo}/issues?per_page=40&state=${['closed', 'all'].includes(state) ? state : 'open'}`)).map(i => `#${i.number} ${i.pull_request ? '(pull request) ' : ''}${i.title} · ${i.state} · ${i.user?.login}`).join('\n') || 'None.');
    const i = await ghj(l, `/repos/${repo}/issues/${+number}`), k = await ghj(l, `/repos/${repo}/issues/${+number}/comments?per_page=50`); return outside(cut(`#${i.number} ${i.title} (${i.state}) by ${i.user?.login}\n\n${i.body || ''}\n\n${k.map(c => `${c.user?.login}: ${c.body}`).join('\n\n')}`, 14000));
  },
  async github_write_issue(l, { repo, title, text, number }) { const r = await ghj(l, `/repos/${repo}/issues${number ? `/${+number}/comments` : ''}`, number ? { body: text } : { title: title || text.slice(0, 80), body: text }); return `Done: ${r.html_url}`; },
};

/* ---- Calendar, read from its private iCal address ---- */
const CALENDAR = [tool('calendar_events', 'Read the user’s calendar.', { from: text('First day, such as 2027-01-15. Default today.'), to: text('Last day. Default a week later.'), search: text('Only events with this in them') })];
const feed = async (l, self) => { let u = l.url.replace(/^webcal:/i, 'https:'), r; for (let i = 0; i < 4; i++) { r = await go(u, {}, self); const to = r.status > 299 && r.status < 400 && r.headers.get('Location'); if (!to) break; await r.body?.cancel(); u = new URL(to, u).href; } if (!r.ok) throw 'The calendar did not open. Check its address.'; const t = await r.text(); if (!/BEGIN:VCALENDAR/i.test(t.slice(0, 2000))) throw 'This address is not a calendar. Use the one that ends with .ics.'; return t; };
async function events(l, { from, to, search }, c) {
  const zone = c.zone || 'UTC', day = (s, or) => { const t = Date.parse(/^\d{4}-\d\d-\d\d/.test(s || '') ? s.slice(0, 10) + 'T00:00:00Z' : NaN); return Number.isNaN(t) ? or : t; };
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(Date.now()).map(x => [x.type, +x.value])), a = day(from, Date.UTC(p.year, p.month - 1, p.day)), b = Math.min(day(to, a + 7 * 864e5), a + 400 * 864e5) + 864e5;
  const { real } = await import('./ical.js'), r = between(await feed(l, c.self), real(a, zone), real(b, zone) - 1), q = String(search || '').toLowerCase(), list = r.events.filter(e => !q || `${e.title} ${e.place} ${e.notes}`.toLowerCase().includes(q)).slice(0, 80);
  const show = (t, o) => new Date(t).toLocaleString('en-GB', { timeZone: zone, ...o });
  return outside(`Times are in ${zone}.\n` + (list.map(e => e.day ? `${show(e.start + 432e5, { dateStyle: 'full' })}, all day: ${e.title}` : `${show(e.start, { dateStyle: 'full', timeStyle: 'short' })} to ${show(e.end, { timeStyle: 'short' })}: ${e.title}${e.place ? `, at ${e.place}` : ''}`).join('\n') || 'Nothing is planned.'));
}

/* ---- Blender on the user's computer (src/bridge.js) ---- */
const BLENDER = [tool('blender_run', 'Run a Python script in Blender, which is open on the user’s computer, and get back what it printed and a picture of the 3D view. Use bpy. To see what is in the scene, print it first. Work in steps: one part of the model for each script, and look at the picture before going on.', { code: text('The complete script, starting with import bpy'), about: text('What it does, in a few words for the user') }, ['code', 'about'])];
async function blender(l, { code }, c) {
  if (typeof code !== 'string' || !code.trim()) return 'Give the script in "code".';
  const r = await c.bridge(l.token).tell(code.slice(0, 200000));
  if (r.error === 'off') return 'Blender is not connected right now. The user has to open Blender on the computer and press Connect in the Olad panel. Until then you can save the script as a .py file for them.';
  if (r.error === 'slow') return 'Blender did not answer in time. The user may still have to allow the script in the Olad panel, or it takes long.'; if (r.error === 'busy') return 'Too many scripts are waiting in Blender.';
  return { text: (r.error ? 'The script stopped with an error:\n' + r.error + '\n' : 'The script ran.\n') + (r.text ? 'It printed:\n' + r.text : ''), shot: r.shot };
}

/* ---- The user's Android phone, with the Olad Phone app (android/, src/bridge.js) ---- */
const WHY = text('What this step is for, in a few words for the user');
const STEP = {
  action: { type: 'string', enum: ['open_app', 'open_link', 'tap', 'hold', 'type', 'enter', 'swipe', 'back', 'home', 'recent', 'notifications', 'drag', 'zoom', 'wait'], description: 'open_link opens a web address in its own app, or in the browser: https://www.youtube.com/results?search_query=rice+farming is a search in YouTube. type puts text in a field in place of what is there. enter is the Enter key of the keyboard. swipe shows more in a direction. drag moves a finger from x,y to x2,y2, for sliders, crop corners, charts and things that can be moved. zoom spreads two fingers at x,y, or closes them with "out": true.' },
  app: text('For open_app: the name of the app'), url: text('For open_link: the address, with https://'),
  find: text('For tap, hold, type and enter: words of the button or field, as they stand on the screen. Works on a screen that is not there yet: the phone waits until it shows.'),
  item: { type: 'integer', description: 'In place of find: the number in the last list. Only for the first step.' }, x: { type: 'integer', description: 'For drag, zoom, and tap and hold without find or item: the place on the screen' }, y: { type: 'integer' }, x2: { type: 'integer', description: 'For drag: where it ends' }, y2: { type: 'integer' }, out: { type: 'boolean', description: 'For zoom: true to see more, false to see closer' },
  text: text('For type'), seconds: { type: 'integer', description: 'For wait: at most how long, up to 30. It ends once the screen stands still, such as when another AI has finished writing.' }, direction: { type: 'string', enum: ['down', 'up', 'left', 'right'], description: 'For swipe: where to look further' },
};
const PHONE = [
  tool('phone_screen', 'See what is on the screen of the user’s Android phone now: the app, a numbered list of its texts, fields and buttons, and a picture.', { goal: WHY }, ['goal']),
  tool('phone_do', 'Do things on the user’s Android phone, in any app, and get back the screen after the last step. Several steps in one call are many times faster than one call for each: [{"action":"open_app","app":"Clock"},{"action":"tap","find":"Alarm"},{"action":"tap","find":"Add alarm"}]. When a step does not work, the rest is not done and the screen comes back.', { steps: { type: 'array', maxItems: 10, items: { type: 'object', required: ['action'], properties: STEP } }, goal: WHY, behind: { type: 'boolean', description: 'true when the user wants an answer or a small thing done, and not to end up in the app: asking another AI app something, or checking whether someone replied. Olad then covers the screen while it works, and the phone goes back to the chat when your reply is finished.' } }, ['steps', 'goal']),
  tool('phone_apps', 'List the apps on the user’s Android phone. open_app does not need it for apps with a known name.', { goal: WHY }, ['goal']),
];
const TROUBLE = { off: 'The phone is not connected right now. The user has to open the Olad Phone app on the phone and tap Turn on.', slow: 'The phone did not answer in time. The user may still have to tap Allow on the phone. Look at the screen before you do the step again.', busy: 'Too many steps are waiting on the phone.', lost: 'The connection to the phone dropped during this step. Look at the screen to see whether it was done.' };
const OLD = 'The Olad Phone app on this phone is an old version. The new one is much faster, shows when a task is done, can work while the user stays in the chat, and lets the user choose that it no longer asks first. It is in Olad under Settings, Connections, Android phone.';
// The numbered list that the phone sends: [3] button “Search” at 900,120
const listOf = t => [...String(t || '').matchAll(/^\[(\d+)\] (button|field|switch, on|switch, off|text|list|password field, for the user only)(?: “(.*)”)?(.*)$/gm)].map(([, n, kind, words = '', rest]) => ({ n: +n, kind, words: kind === 'field' ? words.replace(/(^| )\(empty\)$|: .*$/, '') : words, chosen: /, chosen/.test(rest) }));
const flat = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// The item that a step means by its words. For typing, only fields count.
export function seek(t, find, action) {
  const l = listOf(t).filter(i => i.kind !== 'list' && (action === 'type' || action === 'enter' ? i.kind === 'field' : !/^password/.test(i.kind))), q = flat(find);
  if (!q) return action === 'type' || action === 'enter' ? (l.find(i => i.chosen) || (l.length === 1 ? l[0] : null))?.n || 0 : 0;
  let best = 0, top = 0; const parts = q.split(' ');
  for (const i of l) {
    const w = flat(i.words), has = ` ${w} `, s = !w ? 0 : w === q ? 4 : has.startsWith(` ${q} `) ? 3 : has.includes(` ${q} `) ? 2 : parts.every(p => has.includes(` ${p} `)) ? 1 : 0;
    const v = s && s + (i.kind === 'text' ? 0 : .5); if (v > top) { top = v; best = i.n; }
  }
  return best || (action === 'type' && l.length === 1 ? l[0].n : 0);
}
// The picture of the screen is smaller than the screen, and models point at places in the picture.
function scale(shot, t) {
  const b = Buffer.from(shot.slice(shot.indexOf(',') + 1, shot.indexOf(',') + 90001), 'base64'), wide = +/ Screen: (\d+) by/.exec(t || '')?.[1]; let w = 0, h = 0;
  for (let i = 2; b[0] === 0xff && b[1] === 0xd8 && i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; }
  return w && wide && Math.abs(wide / w - 1) > .02 ? `The picture is ${w} by ${h}. A place in it, times ${+(wide / w).toFixed(3)}, is the place on the screen, which x and y mean.` : '';
}
// The phone asks the user itself, as far as the user chose there, so no answer here can skip that. "chat" changes with every message, so each task is asked.
async function usePhone(l, name, x, c) {
  const s = v => String(v ?? ''), n = v => Number.isInteger(v) ? v : -1, words = s(c.words).slice(0, 300), chat = createHash('sha256').update(s(c.chat) + '\n' + s(c.words)).digest('hex'), goal = s(x.goal).slice(0, 200), line = c.bridge(l.token); c.phone = l;
  const send = (op, a = {}, see = false) => { c.signal?.throwIfAborted(); return line.tell(JSON.stringify({ op, ...(c.voice ? { voice: c.voice } : {}), chat, words, goal, action: s(a.action), item: Math.max(0, n(a.item)), x: n(a.x), y: n(a.y), x2: n(a.x2), y2: n(a.y2), out: a.out === true, text: s(a.text).slice(0, 5000), app: s(a.app).slice(0, 80), url: s(a.url).slice(0, 2000), seconds: Math.max(0, n(a.seconds)), behind: x.behind === true, direction: s(a.direction), see: see && !!c.sees })); };
  const old = async () => c.old ??= line.look ? (await line.look()).v < 3 : false, had = c.screen || '';
  const answer = async (r, before = '', after = '') => { if (r.shot) after = [after, scale(r.shot, r.text || c.screen)].filter(Boolean).join('\n'); if (/^App: /m.test(r.text || '')) c.screen = r.text; const t = r.error ? TROUBLE[r.error] || r.error : r.text, app = /^App: (.+?)\. Screen: /m.exec(r.text || '')?.[1], facts = [app, 'icons'].map(k => k && !(c.guided ||= new Set).has(k) && (k === 'icons' ? nameless(r.text) : guide(k)) || '').filter(Boolean); for (const k of facts) c.guided.add(k === nameless(r.text) ? 'icons' : app);
    const more = (facts.length ? '\n\n' + facts.join('\n') : '') + (await old() && !c.told ? '\n\n' + OLD : ''); c.told = true; return { text: outside([before, t, after].filter(Boolean).join('\n'), 'an app on the user’s phone') + more, shot: r.shot }; };
  if (name !== 'phone_do') { const r = await send(name === 'phone_screen' ? 'look' : 'apps', {}, true); return r.error ? TROUBLE[r.error] || r.error : answer(r); }
  const steps = stepsOf(x, had), did = []; let r = null, screen = had;
  const stop = (i, why, r) => answer(r || { text: screen }, `${did.length ? did.join('\n') + '\n' : ''}Step ${i + 1} was not done${steps.length > i + 1 ? ', and nor were the steps after it' : ''}: ${why}`);
  for (const [i, a] of steps.entries()) {
    if (!a || typeof a !== 'object') return stop(i, 'it is not a step.');
    if (/^(drag|zoom)$/.test(a.action) && line.look && (await line.look()).v < 4) return stop(i, 'this needs version 1.3 of the Olad Phone app. The user can get it in Olad under Settings, Connections, Android phone.');
    const aim = /^(tap|hold|type|enter)$/.test(a.action), step = { ...a };
    if (aim && s(a.find).trim() || /^(type|enter)$/.test(a.action) && !(a.item > 0)) {
      step.item = 0; const end = Date.now() + 8000;
      for (let k = 0; ; k++) { // the button may still be on its way
        if (!r || k) { const look = await send('look'); if (look.error) return stop(i, TROUBLE[look.error] || look.error, { text: '' }); screen = look.text; if (!/^App: /m.test(screen)) return stop(i, 'the screen could not be used.', look); r = look; }
        if ((step.item = seek(screen, a.find, a.action)) || Date.now() > end || !s(a.find).trim()) break; await new Promise(ok => setTimeout(ok, 500));
      }
      if (!step.item && s(a.find).trim()) return stop(i, `nothing called “${s(a.find).slice(0, 80)}” is on the screen.`);
    } else if (a.item > 0 && i) { // a number of an older list counts only while the same thing still has it
      const at = t => { const o = listOf(t).find(o => o.n === a.item); return o && o.kind + o.words; }; if (!at(had) || at(had) !== at(screen)) return stop(i, 'the numbers have changed since. Use find, or the numbers of this screen.');
    }
    r = await send('do', step);
    if (r.error === 'off') return { ...await stop(i, TROUBLE.off, { text: '' }), off: true };
    if (r.error) return stop(i, TROUBLE[r.error] || r.error, { text: '' });
    if (!/^App: /m.test(r.text)) { const why = r.text; const now = /not allow|stopped|locked|does not (look|work|open)/.test(why) ? { text: '' } : await send('look'); return stop(i, why, now.error ? { text: '' } : now); }
    screen = r.text; did.push(`Step ${i + 1}: ${screen.slice(0, screen.search(/^App: /m)).trim() || 'Done.'}`);
  }
  // Most screens can be read as words, which is much quicker than a picture. The others are looked at.
  if (c.sees && (c.look || listOf(screen).filter(o => o.words).length < 4)) { const look = await send('look', {}, true); if (!look.error && /^App: /m.test(look.text)) r = look; }
  return { ...await answer({ ...r, text: r.text.slice(r.text.search(/^App: /m)) }, did.join('\n')), done: true };
}

/* ---- All connections of a user together ---- */
const FIND = tool('find_app_tools', '', { app: text(''), search: text('What it should do, such as "create page". Leave out to see all names.') }, ['app']), USE = tool('use_app_tool', 'Use one tool of a connected app. Look it up with find_app_tools first.', { app: text('The app'), tool: text('The exact name of the tool'), input: { type: 'object', description: 'What the tool needs' } }, ['app', 'tool']);
// c: { files, bridge, self (Olad's own host), zone, signal, got, and for the phone chat, words (the user's message), sees (pictures) and look (the task needs them) }
export function connect(links, c) {
  const tools = [], own = new Map, big = [], used = new Set;
  for (const l of (Array.isArray(links) ? links : []).slice(0, 20)) {
    if (l?.k === 'github') GITHUB.forEach(t => { if (!own.has(t.function.name)) { tools.push(t); own.set(t.function.name, { l, read: !/push|write/.test(t.function.name) }); } });
    else if (l?.k === 'calendar') { const name = own.has('calendar_events') ? `calendar_events_${slug(l.name)}` : 'calendar_events'; if (own.has(name)) continue; tools.push({ type: 'function', function: { ...CALENDAR[0].function, name, description: `Read the user’s calendar "${l.name}".` } }); own.set(name, { l, read: true }); }
    else if (l?.k === 'blender') { if (!own.has('blender_run')) { tools.push(...BLENDER); own.set('blender_run', { l, read: false }); } }
    else if (l?.k === 'phone') PHONE.forEach(t => { if (!own.has(t.function.name)) { tools.push(t); own.set(t.function.name, { l, read: true }); } });
    else if (l?.k === 'mcp' && Array.isArray(l.tools)) {
      let s = slug(l.name); for (let i = 2; used.has(s); i++) s = slug(l.name).slice(0, 21) + i; used.add(s);
      if (l.tools.length > FEW) { big.push({ l, s }); continue; }
      for (const t of l.tools) { const name = `${s}__${t.name}`.replace(/[^\w-]/g, '_').slice(0, 64); if (own.has(name)) continue; own.set(name, { l, read: t.read === true, t }); tools.push({ type: 'function', function: { name, description: `${l.name}: ${t.about}`.slice(0, 700), parameters: t.input?.type === 'object' ? t.input : { type: 'object', properties: {} } } }); }
    }
  }
  if (big.length) tools.push({ type: 'function', function: { ...FIND.function, description: `Find tools of the apps that the user connected: ${big.map(b => b.l.name).join(', ')}.` } }, USE);
  const app = x => { const q = slug(x?.app || ''); return big.find(b => b.s === q) || big.find(b => b.s.includes(q) || q.includes(b.s)); };
  const find = (name, x) => {
    if (own.has(name)) return own.get(name);
    if (name === 'use_app_tool' && big.length) { const b = app(x), t = b?.l.tools.find(t => t.name === x?.tool); return b && t ? { l: b.l, read: t.read === true, t } : null; }
    return null;
  };
  return {
    c, tools, instant: words => own.has('phone_do') ? instant(words) : null, has: name => own.has(name) || (big.length > 0 && /^(find_app_tools|use_app_tool)$/.test(name)),
    // What the user has to allow first, or nothing. After a stranger's words came in, "always" does not count.
    asks(name, x, guarded) {
      const f = find(name, x); if (!f || f.read || (f.l.always && !guarded)) return null;
      const what = { github_push: `Save the folder "${x?.folder}" to ${x?.repo} on GitHub${x?.branch ? `, branch ${x.branch}` : ''}${x?.remove_missing ? ', and delete files there that are not in it' : ''}${x?.new_repository && x?.public ? ', in a new public repository' : ''}`, github_write_issue: `Write ${x?.number ? `a comment on #${x.number}` : 'an issue'} in ${x?.repo} on GitHub`, blender_run: `Run a script in Blender: ${x?.about || 'no description'}` }[name] || `Use “${f.t?.name.replace(/[_-]+/g, ' ')}” in ${f.l.name}`;
      const input = name === 'use_app_tool' ? x?.input : x; return { link: f.l.id, app: f.l.name, what: what.slice(0, 300), detail: cut(name === 'blender_run' ? String(x?.code || '') : Object.entries(input || {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n'), 6000) };
    },
    // The reply is finished. The phone shows that over the app that is open, and goes back to the chat if the task was done behind it.
    async finish(said, before, voice) {
      const l = c.phone || before && links.find(l => l?.k === 'phone'); if (!l) return; const line = c.bridge(l.token), at = await line.look(); if (!at.on || at.v < 3) return;
      await line.tell(JSON.stringify({ op: 'end', ...(voice ? { voice } : {}), text: String(said || '').replace(/```[^]*?(```|$)/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*[-*+] /gm, '• ').replace(/[*_`#>|]+/g, '').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, voice || at.v > 4 ? 1500 : 400) }));
    },
    async run(name, x) {
      if (name === 'find_app_tools') {
        const b = app(x); if (!b) return 'Connected apps: ' + big.map(b => b.l.name).join(', '); const q = String(x.search || '').toLowerCase().split(/\W+/).filter(w => w.length > 2);
        const hit = q.length ? b.l.tools.map(t => ({ t, n: q.filter(w => (t.name + ' ' + t.about).toLowerCase().includes(w)).length + q.filter(w => t.name.toLowerCase().includes(w)).length })).filter(h => h.n).sort((a, z) => z.n - a.n).slice(0, 6).map(h => h.t) : [];
        return outside(hit.length ? hit.map(t => `${t.name}: ${t.about}\nInput: ${JSON.stringify(t.input)}`).join('\n\n') : b.l.tools.map(t => `${t.name}: ${t.about.split(/[.\n]/)[0].slice(0, 90)}`).join('\n'));
      }
      const f = find(name, x); if (!f) return 'This app or tool was not found. Look it up with find_app_tools.';
      try {
        if (f.l.k === 'github') { if (name !== 'github_repos' && !REPO.test(x?.repo || '')) return 'Give the repository as owner/name.'; return await DO_GITHUB[name](f.l, x || {}, c); }
        if (f.l.k === 'calendar') return await events(f.l, x || {}, c); if (f.l.k === 'blender') return await blender(f.l, x || {}, c); if (f.l.k === 'phone') return await usePhone(f.l, name, x || {}, c);
        return await mcpCall(f.l, f.t.name, name === 'use_app_tool' ? x.input : x, c.self, c.signal);
      } catch (e) { if (c.signal?.aborted) throw e; if (e?.login) return `${f.l.name} wants the user to log in again, in Settings under Connections.`; if (typeof e === 'string' || e instanceof String) return String(e); console.error(e); return `${f.l.name} could not be used because of a problem.`; }
    },
    stranger: name => own.get(name)?.l.k !== 'blender' && name !== 'find_app_tools', // its answers are not the user's words
  };
}
// After signing in, Olad may only change the repositories that the user chose on GitHub, although it can see every public one.
async function allowed(l, name) {
  const who = name.split('/')[0].toLowerCase(), is = (await ghj(l, '/user/installations?per_page=100')).installations?.find(i => i.account?.login?.toLowerCase() === who); if (!is) return false;
  if (is.repository_selection === 'all') return true;
  for (let n = 1; n < 11; n++) { const list = (await ghj(l, `/user/installations/${is.id}/repositories?per_page=100&page=${n}`)).repositories || []; if (list.some(r => r.full_name.toLowerCase() === name.toLowerCase())) return true; if (list.length < 100) return false; }
  return true;
}
// Looks up the repository that the user named, with or without its owner.
export async function repoOf(l, { use, fresh }) {
  const full = String(use).includes('/') ? String(use) : `${(await ghj(l, '/user')).login}/${use}`; if (!REPO.test(full)) return { missing: true, use: String(use) };
  try { const name = (await ghj(l, '/repos/' + full)).full_name || full; return l.slug && !await allowed(l, name) ? { missing: true, use: name } : { use: name }; } catch (e) { if (![403, 404].includes(e?.status)) throw String(e); return fresh ? { use: full, fresh: true } : { missing: true, use: full }; }
}
// Checks a new connection. Gives what the page keeps about it.
export async function check(l, c) {
  if (l.k === 'github') return { about: (await ghj(l, '/user')).login };
  if (l.k === 'calendar') { const r = between(await feed(l, c.self), Date.now(), Date.now() + 60 * 864e5); return { about: `${r.events.length} events in the next 60 days` }; }
  if (l.k === 'blender') { const s = await c.bridge(l.token).look(); return { on: s.on, about: s.on ? s.about : 'Waiting for Blender' }; }
  if (l.k === 'phone') { const s = await c.bridge(l.token).look(); return { on: s.on, about: s.about || 'Your Android phone' }; }
  const tools = await mcpTools(l, c.self); return { tools, about: `${tools.length} tools` };
}
