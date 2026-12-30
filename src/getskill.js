// Reads skills from a public GitHub repository. A skill is a folder with a SKILL.md, whose first lines give its name and
// when to use it. The repository comes as one archive, so this is one request, and only the needed files are kept.
const MAX = 60e6, KEEP = 8e6, FILE = 4e4, SKILL = 6e4;
const TEXT = /\.(md|txt|py|js|mjs|ts|tsx|jsx|css|html|json|ya?ml|toml|csv|sh|sql|xml|svg)$/i;
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34);

export function parts(link) {
  let u; try { u = new URL(/^https?:/i.test(link) ? link : 'https://' + link); } catch { return null; }
  const p = u.pathname.split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch { return s; } }), ok = s => /^[\w.-]{1,100}$/.test(s || '') && !/^\.+$/.test(s);
  const at = u.hostname === 'raw.githubusercontent.com' ? { ref: p[2], path: p.slice(3) } : /^(www\.)?github\.com$/.test(u.hostname) ? /^(tree|blob|raw)$/.test(p[2]) ? { ref: p[3], path: p.slice(4) } : { path: [] } : null;
  if (!at || !ok(p[0]) || !ok(p[1])) return null; if (at.path[0] === 'heads' && at.ref === 'refs') { at.ref = at.path[1]; at.path = at.path.slice(2); }
  return { repo: `${p[0]}/${p[1].replace(/\.git$/, '')}`, ref: at.ref && /^[\w.-]+$/.test(at.ref) ? at.ref : 'HEAD', path: at.path.join('/') };
}
// Goes through a .tar while it arrives. want(path, size) says which files to keep.
async function untar(stream, want) {
  const rd = stream.getReader(), out = new Map; let buf = Buffer.alloc(0), total = 0, long = '', kept = 0;
  const need = async n => { const l = [buf]; let have = buf.length; while (have < n) { const { done, value } = await rd.read(); if (done) break; l.push(Buffer.from(value)); have += value.length; total += value.length; if (total > MAX) throw 'This repository is too big. Send the link of the folder with the skill, from a smaller repository.'; } buf = l.length > 1 ? Buffer.concat(l) : buf; return buf.length >= n; };
  const take = async n => { if (!await need(n)) throw 'The repository did not arrive completely. Try again.'; const b = buf.subarray(0, n); buf = buf.subarray(n); return b; };
  const skip = async n => { while (n > 0) { if (!buf.length && !await need(1)) return; const k = Math.min(n, buf.length); buf = buf.subarray(k); n -= k; } };
  const str = (b, a, n) => b.subarray(a, a + n).toString('utf8').replace(/\0.*$/s, '');
  try {
    while (await need(512)) {
      const h = await take(512); if (!h[0]) break; const size = parseInt(str(h, 124, 12), 8) || 0, type = String.fromCharCode(h[156] || 48), pad = (512 - size % 512) % 512, pre = str(h, 345, 155);
      if (type === 'x' || type === 'L') { if (size > 1e5) throw 'This repository could not be read.'; const t = (await take(size)).toString('utf8'); long = type === 'L' ? t.replace(/\0.*$/s, '') : /\d+ path=([^\n]+)\n/.exec(t)?.[1] || long; await skip(pad); continue; }
      const path = (long || (pre ? pre + '/' : '') + str(h, 0, 100)).split('/').slice(1).join('/'); if (type !== 'g') long = '';
      if (type === '0' && size && want(path, size) && kept + size < (/(^|\/)SKILL\.md$/i.test(path) ? KEEP * 1.5 : KEEP)) { out.set(path, Buffer.from(await take(size)).toString('utf8')); kept += size; await skip(pad); } else await skip(size + pad);
    }
  } finally { rd.cancel().catch(() => {}); }
  return out;
}
// The few kinds of YAML that the first lines of a SKILL.md use.
export function head(md) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(md), x = {}; if (!m) return { x, text: md.trim() };
  let key = ''; for (const l of m[1].split(/\r?\n/)) { const k = /^([\w-]+):\s*(.*)$/.exec(l); if (k) { key = k[1].toLowerCase(); x[key] = /^[>|][+-]?\s*$/.test(k[2]) ? '' : k[2]; } else if (key && /^\s+\S/.test(l)) x[key] = `${x[key]} ${l.trim()}`.trim(); }
  for (const k in x) { const q = /^(["'])([\s\S]*)\1$/.exec(x[k].trim()); x[k] = q ? q[1] === '"' ? q[2].replace(/\\(["\\])/g, '$1') : q[2].replace(/''/g, "'") : x[k].trim(); }
  return { x, text: md.slice(m[0].length).trim() };
}
export async function getSkills(link) {
  const at = parts(String(link || '').trim()); if (!at) throw 'This is not a link to GitHub. Copy the address of the repository or of the folder with the skill.';
  const r = await fetch(`https://codeload.github.com/${at.repo}/tar.gz/${at.ref}`, { signal: AbortSignal.timeout(60e3), headers: { 'User-Agent': 'Olad' } }).catch(() => { throw 'GitHub did not answer. Try again.'; });
  if (!r.ok) { await r.body?.cancel(); throw r.status === 404 ? 'GitHub cannot find this. Check the link, and that the repository is public.' : `GitHub answered with error ${r.status}.`; }
  const one = /\.md$/i.test(at.path) ? at.path : '', base = one ? one.split('/').slice(0, -1).join('/') : at.path, inside = p => !base || p.startsWith(base + '/');
  const all = await untar(r.body.pipeThrough(new DecompressionStream('gzip')), (p, size) => inside(p) && size <= FILE && TEXT.test(p) && !/(^|\/)(node_modules|\.git|dist)\//.test(p));
  return skillsIn(all, { one, name: at.repo, from: dir => `https://github.com/${at.repo}${dir ? `/tree/${at.ref}/${dir}` : ''}` });
}
// Skills that were written in Olad: a folder of the user's files with a SKILL.md. ask: how the files are reached.
export async function fromFiles(folder, ask) {
  const l = await ask('list', { folder, max: 300 }), all = new Map; if (l.error || !l.list?.length) throw `There is no folder "${folder}" in the files.`;
  for (const f of l.list.filter(f => f.size <= FILE && TEXT.test(f.path)).slice(0, 60)) { const r = await ask('read', { path: f.path, max: FILE }); if (!r.error) all.set(f.path, r.text); }
  return skillsIn(all, { name: folder, from: dir => 'files:' + dir });
}
function skillsIn(all, { one, name: or, from }) {
  let heads = [...all.keys()].filter(p => /(^|\/)SKILL\.md$/i.test(p)); if (one) heads = all.has(one) ? [one] : [];
  if (!heads.length) throw 'There is no skill here. A skill is a folder with a file named SKILL.md.';
  const dirs = heads.map(p => p.split('/').slice(0, -1).join('/')), skills = [];
  for (const [i, p] of heads.entries()) {
    const { x, text } = head(all.get(p)), dir = dirs[i], name = (x.name || (dir || or).split('/').pop()).slice(0, 80); if (!text) continue;
    let room = SKILL - text.length, left = 0; const files = [];
    if (/SKILL\.md$/i.test(p)) for (const [q, t] of all) {
      if (q === p || dir && !q.startsWith(dir + '/') || dirs.some(d => d !== dir && d.startsWith(dir ? dir + '/' : '') && q.startsWith(d + '/')) || !dir && !/^(references?|scripts?|assets|templates?|examples?)\//i.test(q)) continue;
      if (t.length > room || files.length > 29) { left++; continue; } room -= t.length; files.push({ path: dir ? q.slice(dir.length + 1) : q, text: t });
    }
    skills.push({ id: slug(name) || 'skill', name, when: (x.description || `Tasks about ${name}`).slice(0, 400), text: text.slice(0, SKILL), files, ...(left ? { left } : {}), from: from(dir) });
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 300);
}
// Is this a skill that a page may save? Used for the owner's and for users' own.
export const okFiles = l => l === undefined || Array.isArray(l) && l.length <= 30 && l.every(f => typeof f?.path === 'string' && f.path.length < 300 && typeof f.text === 'string') && l.reduce((n, f) => n + f.text.length, 0) <= SKILL;
export const okSkill = s => s && /^[\w-]{1,40}$/.test(s.id) && typeof s.name === 'string' && s.name.length <= 80 && typeof s.when === 'string' && s.when.length <= 400 && typeof s.text === 'string' && s.text.length <= SKILL && okFiles(s.files);
// The same for the short form that comes with a message: with its text, or with the name of the file that holds it.
export const okHead = s => s && (s.text !== undefined ? okSkill(s) : /^[\w-]{1,40}$/.test(s.f) && okSkill({ ...s, text: '', files: undefined }));
