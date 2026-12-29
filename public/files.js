// Pictures, videos and files. This browser keeps them in IndexedDB; the account keeps an encrypted copy.
import { frames } from './video.js';
const PART = 1.5e6;
export const LIMIT = 20e6;
let db, who = '';
const memory = new Map(), urls = new Map();
const open = () => db ??= new Promise((ok, no) => {
  const r = indexedDB.open('olad', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error);
});
async function idb(mode, fn) {
  const store = (await open()).transaction('files', mode).objectStore('files'), r = fn(store);
  return new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
const at = id => who + '/' + id, mine = () => IDBKeyRange.bound(who + '/', who + '/\uffff');
const keep = async (id, rec) => { memory.set(id, rec); try { await idb('readwrite', s => s.put(rec, at(id))); } catch {} };

export const use = user => { who = user; memory.clear(); urls.clear(); };
export const newId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// "up" says whether the account has it too.
export async function put(id, blob) { await keep(id, { blob, up: false }); }
export async function local(id) {
  if (memory.has(id)) return memory.get(id);
  try { const r = await idb('readonly', s => s.get(at(id))); if (r) memory.set(id, r); return r; } catch {}
}
async function call(what, q, body) {
  let r;
  try { r = await fetch(`/api/file/${what}?` + new URLSearchParams({ user: who, ...q }), { method: 'POST', body, signal: AbortSignal.timeout(120000) }); }
  catch { throw { error: 'Could not reach Olad. Check your internet connection and try again.' }; }
  if (!r.ok) throw await r.json().catch(() => ({ error: 'Something went wrong with this file.' }));
  return r;
}
const loading = new Map();
export async function get(f) {
  const have = await local(f.id);
  if (have) return have.blob;
  if (!loading.has(f.id)) loading.set(f.id, (async () => {
    const parts = [];
    for (let n = 1, i = 0; i < n; i++) { const r = await call('get', { id: f.id, part: i }); n = +r.headers.get('X-Parts'); parts.push(await r.arrayBuffer()); }
    const blob = new Blob(parts, { type: f.type });
    await keep(f.id, { blob, up: true });
    return blob;
  })().finally(() => loading.delete(f.id)));
  return loading.get(f.id);
}
export async function url(f) {
  if (!urls.has(f.id)) { const b = await get(f); if (!urls.has(f.id)) urls.set(f.id, URL.createObjectURL(b)); }
  return urls.get(f.id);
}
export async function upload(id) {
  const rec = await local(id);
  if (!rec || rec.up) return;
  const parts = Math.max(1, Math.ceil(rec.blob.size / PART));
  for (let i = 0; i < parts; i++) await call('put', { id, part: i, parts }, rec.blob.slice(i * PART, (i + 1) * PART));
  await keep(id, { ...rec, up: true });
}
export async function drop(ids) {
  for (const id of ids) {
    if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
    urls.delete(id); memory.delete(id);
    try { await idb('readwrite', s => s.delete(at(id))); } catch {}
  }
}
export const dropRemote = ids => call('delete', { id: ids.join() });
export async function localIds() { try { return (await idb('readonly', s => s.getAllKeys(mine()))).map(k => k.slice(who.length + 1)); } catch { return []; } }
export async function forget() { try { await idb('readwrite', s => s.delete(mine())); } catch {} }

export const dataUrl = blob => new Promise((ok, no) => { const r = new FileReader; r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
export async function toImage(blob, type = 'image/jpeg', max = 1600) {
  const b = await createImageBitmap(blob), k = Math.min(1, max / Math.max(b.width, b.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  const g = c.getContext('2d');
  if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(b, 0, 0, c.width, c.height); b.close();
  const out = await new Promise(ok => c.toBlob(ok, type, .87));
  if (!out) throw 0;
  return Object.assign(out, { w: c.width, h: c.height });
}
const VIDEO = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mpeg: 'video/mpeg', mpg: 'video/mpeg' };
// Works out what a picked file is, and makes big pictures smaller. Throws a sentence to show if it can't be used.
export async function read(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  const done = (kind, blob, type) => ({ id: newId(), name: file.name || 'file', kind, type, size: blob.size, blob: blob.type === type ? blob : new Blob([blob], { type }) });
  const big = () => { if (file.size > LIMIT) throw `${file.name} is ${Math.round(file.size / 1e6)} MB. The limit is ${LIMIT / 1e6} MB for each file.`; };
  if (!file.size) throw `${file.name} is empty.`;
  if (ext === 'svg' || file.type === 'image/svg+xml') { big(); return done('text', file, 'text/plain'); }
  if (file.type.startsWith('image/')) {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.type) && file.size < 5e5) return done('image', file, file.type);
    try { const b = await toImage(file); const f = done('image', b, 'image/jpeg'); f.name = f.name.replace(/\.\w+$/, '') + '.jpg'; return f; }
    catch { throw `This browser can’t open ${file.name}. Save it as JPG or PNG first.`; }
  }
  if (file.type.startsWith('video/') || VIDEO[ext]) {
    const type = VIDEO[ext] || file.type;
    if (file.size > LIMIT) { // too big to send or keep, so only still frames of it are kept
      let x; try { x = await frames(file); } catch { throw `This browser can’t open ${file.name}, and it is over ${LIMIT / 1e6} MB. Send a shorter one, or save it as MP4.`; }
      return done('frames', new Blob([JSON.stringify(x)]), 'application/json');
    }
    if (!Object.values(VIDEO).includes(type)) throw `${file.name} is a kind of video AI models can’t read. Use MP4, WebM or MOV.`;
    return done('video', file, type);
  }
  big();
  if (ext === 'pdf' || file.type === 'application/pdf') return done('pdf', file, 'application/pdf');
  if (ext === 'docx') return done('word', file, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  if (/^(xlsx|xls|ods|pptx|zip|sqlite|db|parquet)$/.test(ext)) return done('data', file, 'application/octet-stream'); // code can open these
  const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  let text = !head.includes(0);
  if (text) try { new TextDecoder('utf-8', { fatal: true }).decode(head, { stream: true }); } catch { text = false; }
  if (!text) throw `Olad can’t read ${ext ? '.' + ext : 'this kind of'} files yet. Use a picture, video, PDF, Word, Excel, PowerPoint, zip or text file.`;
  return done('text', file, 'text/plain');
}
export function save(blob, name) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
