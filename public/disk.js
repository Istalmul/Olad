// The user's own files and folders, as tools for the AI: download a website, write, read, move and send files.
// The files are kept by src/drive.js. talk.js uses this, on the server and in the page.
import { typed, outside as strange } from './web.js';

export const ROUNDS = 24, CODING = 60;
const text = d => ({ type: 'string', description: d });
const top = p => String(p || '').replace(/^[./]+/, '').split('/')[0].toLowerCase();
const tool = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
const FORMATS = ['zip', 'tar', 'tar.gz'];
const format = { type: 'string', enum: FORMATS, description: 'The archive that the card downloads. Default zip.' };
const DOWNLOAD = tool('download_website', 'Download a whole public website into the user’s files: its pages, styles, scripts, pictures and fonts, up to hundreds of files. Follows links and redirects, sorts the files into folders, and changes the links so that it works from the folder. When it is done, the user gets a card in the chat that opens it as a preview and downloads it as an archive. Takes up to some minutes.', {
  url: text('The address to start at. All pages of this website that can be reached from there are downloaded.'), folder: text('The name for its folder. Default: the name of the website.'),
  pages: { type: 'integer', description: 'The most pages to take. Default 500, which is the limit. 1 takes only this page with all that it needs.' },
  layout: { type: 'string', enum: ['by_type', 'original'], description: 'by_type (default): folders css, js, images, fonts, media and files. original: the folders of the website itself.' }, format }, ['url']);
const REST = [
  tool('list_files', 'List the user’s folders, or the files in one folder with their sizes. These files stay from chat to chat.', { folder: text('Leave out to see all folders.') }, []),
  tool('read_file', 'Read a text file from the user’s files, such as the HTML or CSS of a downloaded website.', { path: text('Such as example.com/index.html'), from: { type: 'integer', description: 'The character to start at, for long files. Each read gives up to 12000.' } }, ['path']),
  tool('write_file', 'Create or replace one file in the user’s files. This builds websites of several files: write each page, style sheet and script in full, in one folder with an index.html, and link them with relative paths. The user gets a card that opens the folder as a working website, full screen, and downloads it. The code does not need to be in the reply too.', { path: text('Folder and name, such as my-site/css/style.css'), content: text('The complete text of the file') }, ['path', 'content']),
  tool('edit_file', 'Change parts of a text file in the user’s files without writing all of it again. Use this for fixes and small changes.', { path: text('The file'), edits: { type: 'array', items: { type: 'object', properties: { find: text('Text that is in the file, copied exactly, with enough around it to be there only once'), replace: text('What comes in its place'), all: { type: 'boolean', description: 'true to change every place' } }, required: ['find', 'replace'] } } }, ['path', 'edits']),
  tool('search_files', 'Find text in all files of a folder. Gives the file and the line number.', { folder: text('Leave out for all folders'), text: text('The words or code to find') }, ['text']),
  tool('move_files', 'Move or rename files and folders. Links in pages, styles and scripts that point at them are changed too.', { moves: { type: 'array', items: { type: 'object', properties: { from: text('A file, a folder, or a pattern such as site/*.png or site/**/*.css'), to: text('The new path. End it with / to put things into that folder.') }, required: ['from', 'to'] } } }, ['moves']),
  tool('delete_files', 'Delete files or folders for good.', { paths: { type: 'array', items: { type: 'string' }, description: 'Files, folders, or patterns such as site/**/*.mp4' } }, ['paths']),
  tool('send_files', 'Give the user a card in the chat for a folder: it opens the folder, shows a website in it full screen, and downloads everything as one archive with its folders.', { folder: text('The folder to send'), format }, ['folder']),
];
const LOOK = tool('look_at_website', 'Open a website from the user’s files in a real browser and see it: a picture of the whole page, the errors of its code, and files that are missing. Use it after building or changing a website, then fix what is wrong and look again.', { folder: text('The folder of the website'), page: text('Default index.html'), screen: { type: 'string', enum: ['phone', 'computer'], description: 'Default phone' }, steps: { type: 'array', description: 'To test what the page does: up to 12 things to do on it, in order, before the picture is taken. You get what each one did and the text of the page afterwards.', items: { type: 'object', properties: { do: { type: 'string', enum: ['tap', 'type', 'choose', 'key', 'wait'] }, on: text('The words on the button or link, the label or placeholder of the field, or a CSS selector'), text: text('For type and choose: what to enter. For key: such as Enter or ArrowLeft') }, required: ['do'] } } }, ['folder']);
export const SEER = '@cf/google/gemma-4-26b-a4b-it';
const size = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
const WANTS = /\b(download|zip|tar|archive|scrape|crawl|mirror|rip|save|copy|clone|get|grab)\b/i, WHOLE = /\b(zip|tar|archive|assets?|(all|every)( of)? (the |its |their )?(files?|pages?|images?|pictures?)|(whole|entire|full|complete) (web ?)?(site|page)|crawl|scrape|mirror|rip|download)\b/i;

export function use({ job, msg, state, io, gate, web, step }) {
  // The coding agent works in one folder, its workspace, so it can leave the name of the folder out.
  const root = job.code?.folder, inside = p => { if (!root) return p; const q = String(p ?? '').replace(/^(\.?\/)+/, '').replace(/^work(\/|$)/, ''), t = top(q); return !q ? root : t === root.toLowerCase() || mine.includes(t) ? q : `${root}/${q}`; };
  // The words of a file are a stranger's, unless the coding agent works with files that it or the user wrote.
  const name = p => root && p.startsWith(root + '/') ? p.slice(root.length + 1) : p; // as commands and the user see it
  const outside = t => root && !(state.got || job.got || []).length ? t : strange(t);
  const ask = async (op, x) => { state.files = true; const r = await io.files(op, x); if (r.error) throw r.error; return r; };
  // Once a stranger's words are in the conversation, they could ask for harm. Then files can be replaced, moved or deleted
  // only in folders that this chat made or that the user named.
  const mine = state.mine ||= (job.folders || []).map(top), said = job.texts.join('\n').toLowerCase();
  const own = p => mine.includes(top(p)) || (top(p).length > 2 && said.includes(top(p))), safe = paths => !state.guarded || paths.every(own);
  const REFUSED = 'This reply has read text from a website, so for safety it can only change folders from this chat, or folders that the user names. Ask the user to name the folder.';
  const stranger = p => { if (!mine.includes(top(p)) || (state.got || []).includes(top(p)) || (job.got || []).map(top).includes(top(p))) state.guarded = true; }; // text from a downloaded website
  const made = p => { const t = top(p); if (!mine.includes(t)) mine.push(t); };
  async function send(folder, fmt) {
    const { error, busy, ...c } = await ask('info', { folder }), old = (msg.sent ||= []).findIndex(x => x.folder === c.folder), s = { ...c, fmt: FORMATS.includes(fmt) ? fmt : old >= 0 ? msg.sent[old].fmt : 'zip', own: ![...(state.got || []), ...(job.got || []).map(top)].includes(top(c.folder)), ...(old >= 0 && msg.sent[old].one ? { one: msg.sent[old].one, bytes: msg.sent[old].bytes } : {}) };
    if (old >= 0) msg.sent[old] = s; else msg.sent.push(s); io.change();
    return `The user has a card for "${c.folder}" (${c.files} files, ${size(c.bytes)}) that ${c.site ? 'opens it as a website and ' : ''}downloads it as ${s.fmt}. Do not add a link.`;
  }
  async function crawl(x) {
    const url = gate.check(x.url); if (!url) return 'This address was not given by the user and was not shown by a search or an opened page, so it cannot be downloaded. Ask the user for the address.';
    let { job } = await ask('crawl', { url, folder: x.folder, pages: x.pages, layout: x.layout }), stamp; const { id } = job, s = step({ k: 'site', url }, 'Opening the website'), until = Date.now() + 12 * 6e4;
    made(job.folder); (state.got ||= []).push(top(job.folder));
    while (job.state === 'run' && Date.now() < until) {
      io.note(job.step === 'link' ? `Linking the pages of ${job.folder}` : `Downloading ${job.folder}: ${job.files} files, ${size(job.bytes)}`); s.n = job.files;
      try { const r = await ask('wait', { stamp }); if (r.job?.id !== id) break; ({ stamp, job } = r); }
      catch (e) { if (io.signal.aborted) io.files('stop', {}).catch(() => {}); throw e; }
    }
    s.n = job.files; state.guarded = true; // names of files are a stranger's words too
    if (!job.files) return s.err = 'Nothing could be downloaded: ' + (job.errs[0]?.why || job.note || 'the website did not answer') + '.';
    const { list } = await ask('list', { folder: job.folder, max: 120 }), card = await send(job.folder, x.format);
    return strange([`Downloaded ${url} into the folder "${job.folder}": ${job.files} files, ${size(job.bytes)}, ${job.pages} pages. Start page: ${job.home || 'none'}.`, job.state === 'run' ? 'It is still going on.' : '', job.note,
      job.failed ? `${job.failed} addresses did not work: ${job.errs.slice(0, 6).map(e => `${e.url} (${e.why})`).join(', ')}` : '', `Files${job.files > list.length ? ' (first part)' : ''}:\n${list.map(f => `${f.path} ${size(f.size)}`).join('\n')}`].filter(Boolean).join('\n')) + '\n' + card;
  }
  // What a real browser shows. A model that cannot see pictures gets a description from one that can.
  async function look({ folder, page, screen, steps }, intent) {
    folder = inside(folder); if ((state.looks = (state.looks || 0) + 1) > (root ? 10 : 7)) return { text: 'You have looked often enough for this reply. Finish with what you know.' };
    const phone = screen !== 'computer', c = await ask('info', { folder }); if (!c.site) return { text: 'There is no web page in this folder.' };
    io.note(`Looking at ${c.folder} on a ${phone ? 'phone' : 'computer'}`); stranger(c.folder); if (!steps?.length) { state.looked = true; state[phone ? 'onPhone' : 'onWide'] = true; }
    const [r, m] = await Promise.all([io.look({ folder: c.folder, page: page || c.home, phone, steps: Array.isArray(steps) && steps.length ? steps.slice(0, 12) : undefined }), ask('missing', { folder: c.folder })]), faults = [...(r.errors || []).map(e => 'Error on the page: ' + e), ...m.missing.map(f => 'Missing file: ' + f)];
    step({ k: 'look', path: c.folder, n: faults.length, phone, ...(r.error ? { err: r.error } : {}) }, 'Checking the page');
    let seen = r.error || ''; const sees = job.sees.includes('image');
    if (r.shot && !sees) try {
      const j = await (await io.call('cloudflare', 'chat', { signal: io.signal, body: { model: SEER, stream: false, max_tokens: 700, messages: [{ role: 'user', content: [{ type: 'text', text: `This is a ${phone ? 'phone' : 'computer'} screenshot of a whole web page${intent ? `. The page was made for this request: "${intent.slice(0, 600)}"` : ''}. Describe for its developer, from top to bottom, what is there and what looks wrong: text that is cut off, overlaps or is hard to read, broken or empty pictures, large empty areas, things out of line, weak design. Be exact about where. Only what you can see.` }, { type: 'image_url', image_url: { url: r.shot } }] }] } })).json(), t = j.choices?.[0]?.message?.content; if (t) seen = 'What the page looks like, described by a model that can see it:\n' + t; else seen = 'The picture could not be described.';
    } catch (e) { if (io.signal.aborted) throw e; seen = 'The picture could not be described.'; }
    return { text: strange([r.did ? 'What the steps did:\n' + r.did : '', faults.length ? faults.join('\n') : 'No errors and no missing files were found.', seen].filter(Boolean).join('\n\n')), faults: faults.length, ok: !r.error, ...(r.shot && sees ? { shot: r.shot, about: `The page ${page || c.home} of "${c.folder}" on a ${phone ? 'phone' : 'computer'}:` } : {}) };
  }
  const DO = {
    async look_at_website(x) { return look(x); },
    async edit_file({ path, edits }) {
      path = inside(path); if (!safe([path])) return REFUSED; const r = await ask('edit', { path, edits }), folder = r.path.split('/')[0]; stranger(path);
      if (!(state.wrote ||= []).includes(folder)) state.wrote.push(folder); step({ k: 'file', path: root ? r.path.slice(root.length + 1) : r.path, n: r.size }, `Changing ${r.path}`); return `Changed ${r.changed} ${r.changed === 1 ? 'place' : 'places'} in ${name(r.path)}.`;
    },
    async search_files({ folder, text }) { if (root) folder = inside(folder); const r = await ask('search', { folder, text }); if (folder) stranger(folder); else state.guarded ||= (state.got || job.got || []).length > 0; return r.n ? outside(`Found in ${r.n} lines${r.n > r.list.length ? ', the first are' : ''}:\n${r.list.join('\n')}`) : 'Nothing was found.'; },
    async download_website(x) { return web ? crawl(x) : 'The user has turned the web off with the Web button, so websites cannot be downloaded.'; },
    async list_files({ folder }) {
      if (root) folder = folder === '/' ? '' : inside(folder);
      if (!folder) { const r = await ask('tops', {}); return r.folders.length ? outside(r.folders.map(f => `${f.folder}/ (${f.files} files, ${size(f.bytes)}${f.site ? ', website' : ''})`).join('\n')) : 'There are no files yet.'; }
      const r = await ask('list', { folder }); stranger(folder); return outside(`${r.files} files, ${size(r.bytes)}${r.files > r.list.length ? ', the first are' : ''}:\n${r.list.map(f => `${name(f.path)} ${size(f.size)}`).join('\n')}`);
    },
    async read_file({ path, from }) { path = inside(path); const r = await ask('read', { path, from, ...(root ? { max: 30000 } : {}) }); stranger(path); return outside(`${name(r.path)}, characters ${r.from} to ${r.from + r.text.length} of ${r.length}:\n${r.text}`); },
    async write_file({ path, content }) {
      if (typeof content !== 'string') return 'Give the complete text in "content".'; path = inside(path);
      const r = await ask('write', { path, content, fresh: !safe([path]) }), folder = r.path.split('/')[0];
      if (!state.guarded || (await ask('list', { folder, max: 1 })).files < 2) made(r.path); // a new folder is this reply's own
      if (!(state.wrote ||= []).includes(folder)) state.wrote.push(folder); step({ k: 'file', path: root ? r.path.slice(root.length + 1) : r.path, n: r.size }, `Writing ${folder}`); return `Saved ${name(r.path)}, ${size(r.size)}.`;
    },
    async move_files({ moves }) {
      if (root && Array.isArray(moves)) moves = moves.map(m => ({ from: inside(m?.from), to: inside(m?.to) }));
      if (!Array.isArray(moves) || !safe(moves.map(m => m?.from))) return Array.isArray(moves) ? REFUSED : 'Give a list of moves.';
      const r = await ask('move', { moves }); for (const m of r.list) { made(m.to); if ((state.got || []).includes(top(m.from))) state.got.push(top(m.to)); }
      const f = r.list[0]?.to.split('/')[0]; if (f && !(state.wrote ||= []).includes(f)) state.wrote.push(f);
      return outside(`Moved ${r.moved} files${r.fixed ? ` and changed the links in ${r.fixed}` : ''}.${r.missed.length ? ` Nothing was found for: ${r.missed.join(', ')}.` : ''}\n${r.list.map(m => `${name(m.from)} is now ${name(m.to)}`).join('\n')}`);
    },
    async delete_files({ paths }) { const l = [paths].flat().filter(p => typeof p === 'string' && (!root || p.replace(/[./]/g, ''))).map(inside); if (!l.length) return 'Say what to delete.'; if (!safe(l)) return REFUSED; return `Deleted ${(await ask('delete', { paths: l })).deleted} files.`; },
    async send_files({ folder, format }) { return send(inside(folder), format); },
  };
  return {
    tools: [...(web ? [DOWNLOAD] : []), ...REST, ...(io.look ? [LOOK] : [])],
    // A folder that another tool filled, such as a copy of a repository: its text is a stranger's.
    came(folder) { state.files = true; made(folder); (state.got ||= []).push(top(folder)); (state.wrote ||= []).push(folder); state.guarded = true; },
    // One look at a new website before the reply ends, so that the model can repair what it could not know.
    async review(intent) {
      const f = (state.wrote || []).filter(f => !(state.got || []).includes(top(f))).at(-1); if (!io.look || !f) return null;
      // The coding agent has to have seen its page on both kinds of screen.
      const wide = !!root && !!state.onPhone; if (root ? state.onPhone && state.onWide : state.looked) return null;
      try { const x = await look({ folder: f, ...(wide ? { screen: 'computer' } : {}) }, intent); return x.ok || x.faults ? { ...x, folder: f, wide } : null; } catch (e) { if (io.signal.aborted) throw e; return null; }
    },
    async run(name, x) {
      if (!Object.hasOwn(DO, name)) return '';
      try { return await DO[name](x || {}); } catch (e) { if (io.signal.aborted || typeof e !== 'string') throw e; return e; }
    },
    // Saves a finished picture as a file. Returns nothing when that is not possible.
    async keep(path, url) {
      const m = /^data:image\/([\w.+-]+);base64,(.+)$/s.exec(url || ''); if (!m) return '';
      const ext = m[1].replace('jpeg', 'jpg').replace(/\W.*/, ''), raw = atob(m[2]), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      path = inside(path); const r = await io.files('put', { path: path.replace(/\.\w{2,5}$/, '') + '.' + ext, bytes }); if (r.error) return '';
      state.files = true; if (!state.guarded) made(r.path); step({ k: 'file', path: r.path, n: r.size }, 'Saving the picture'); return `The picture is saved as ${name(r.path)}. Use exactly this name in the page.`;
    },
    // Models without tools cannot ask for a download, so a clear request is carried out before they answer.
    async ahead(t) {
      const u = web && t.length < 1500 && WANTS.test(t) && WHOLE.test(t) && typed(t)[0]; if (!u) return '';
      try { return `The app did this for the message. Tell the user in a few words.\n\n${await crawl({ url: u.href, format: /\btar\.gz|tgz\b/i.test(t) ? 'tar.gz' : /\btar\b/i.test(t) ? 'tar' : 'zip' })}`; } catch (e) { if (io.signal.aborted || typeof e !== 'string') throw e; return `The app could not download the website: ${e} Tell the user.`; }
    },
    // What was written or changed always reaches the user, and every card shows the folder as it is at the end.
    async finish() { for (const f of new Set([...(state.wrote || []), ...(msg.sent || []).map(s => s.folder)])) if ((msg.sent || []).some(s => s.folder === f) || !(msg.sent || []).some(s => s.folder.startsWith(f + '/'))) try { await send(f); } catch (e) { if (io.signal.aborted) throw e; msg.sent = (msg.sent || []).filter(s => s.folder !== f); } },
  };
}
