// Runs the code of one drawing or calculation while the user's page is closed. Cloudflare's browser opens this page for the server
// (src/alone.js), with the name of the reply and a secret for this one job behind the #. The code runs in the same sandbox as on the user's page.
import { run, compute } from './draw.js';
import { toImage } from './files.js';
const [reply, token] = decodeURIComponent(location.hash.slice(1)).split('|'); history.replaceState(null, '', location.pathname);
const ask = async (what, x) => { const r = await fetch('/api/work/' + what, { method: 'POST', body: JSON.stringify({ reply, token, ...x }) }); if (!r.ok) throw 'gone'; return r.json(); };
const pack = async b => { const a = new Uint8Array(b instanceof Blob ? await b.arrayBuffer() : b); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), signal = new AbortController().signal;
(async () => {
  const { draw, lang, code, width, height, files, kit } = await ask('get'); let out;
  try {
    out = draw ? await run({ lang, code, width, height, pictures: await Promise.all(files.map(f => toImage(new Blob([bytes(f.data)], { type: f.type }), 'image/png', 3000))), kit, signal }) : await compute({ lang, code, files: files.map(f => ({ name: f.name, data: bytes(f.data).buffer })), kit, signal });
    const small = draw && out.pictures.length ? await toImage(out.pictures.at(-1), 'image/jpeg', 768) : null;
    out = { text: out.text, pictures: await Promise.all(out.pictures.map(async b => ({ type: b.type, data: await pack(b) }))), files: await Promise.all((out.files || []).map(async f => ({ name: f.name, data: await pack(f.bytes) }))), small: small && await pack(small) };
  } catch (e) { if (typeof e !== 'string') console.error(e); out = { error: typeof e === 'string' ? e : '', shown: e?.shown || '' }; }
  await ask('done', { out });
})().catch(() => {}).finally(() => document.documentElement.setAttribute('data-done', ''));
