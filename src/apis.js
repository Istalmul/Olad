// Services that the owner adds with a name, a base URL and a key (public/admin.js). They have to speak the way OpenAI's
// chat API does, as most services do: GET {base}/models and POST {base}/chat/completions, with the key as a Bearer token.
// Each one gets an id of its own, which stands wherever the name of a built-in service does.
export const OWN = /^own[a-z]{8}$/;
export const newId = () => 'own' + [...crypto.getRandomValues(new Uint8Array(8))].map(n => String.fromCharCode(97 + n % 26)).join('');
const MAX = 4e6;

// The base URL as typed, or a whole address copied from the documents of the service. self: Olad's own host name.
export function baseOf(text, self) {
  let u; try { u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : 'https://' + text); } catch { return { error: 'url' }; }
  const h = u.hostname.replace(/\.$/, '').toLowerCase();
  if (u.protocol === 'http:') return { error: 'http' };
  if (u.protocol !== 'https:' || u.username || u.password || u.search || !h.includes('.') || h.includes(':') || /^[\d.]+$/.test(h) || h === self || /\.(local|localhost|internal|lan|home|test|invalid|onion|arpa)$/.test(h)) return { error: 'url' };
  return { url: u.origin + u.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models|responses|messages)$/, '') };
}
// Model names, one in a line or with commas between them.
export const namesIn = t => [...new Set(String(t || '').split(/[\n,]+/).map(s => s.trim()).filter(s => s && s.length <= 200))].slice(0, 200);

async function ask(url, key, body) {
  try {
    const r = await fetch(url, { method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(9e3), headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    const dec = new TextDecoder; let text = '', size = 0;
    if (r.body) for await (const b of r.body) { text += dec.decode(b, { stream: true }); if ((size += b.length) > MAX) break; }
    let j = null; try { j = JSON.parse(text); } catch {}
    return { status: r.status, ok: r.ok, j };
  } catch { return { status: 0, ok: false, j: null }; }
}
const listIn = j => { const l = Array.isArray(j) ? j : j?.data || j?.models; return Array.isArray(l) && l.length > 0 && l.every(m => typeof (m?.id || m?.name) === 'string'); };
const refused = r => r.status === 401 || r.status === 403;

// Finds out whether the service answers there with this key. "/v1" is tried too, because it is easily forgotten.
// models: names that the owner typed, for services that give no list. Gives { url } or { error }.
export async function probe(url, key, models) {
  const all = /\/v\d+[a-z\d]*(\/|$)/.test(new URL(url).pathname) ? [url] : [url, url + '/v1']; let no = false, seen = false;
  for (const at of all) {
    if (models.length) { // the smallest message there is. A wish about its settings still shows that the key and the address are right.
      const r = await ask(at + '/chat/completions', key, { model: models[0], max_tokens: 1, messages: [{ role: 'user', content: 'Hi' }] });
      if (r.ok && r.j?.choices || r.j && [400, 402, 422, 429].includes(r.status)) return { url: at };
      no ||= refused(r); seen ||= r.status > 0; continue;
    }
    const r = await ask(at + '/models', key);
    if (r.ok && listIn(r.j)) {
      // Some lists are open to everybody and say nothing about the key. A message to a model that does not exist does, for free.
      const open = await ask(at + '/models');
      if (open.ok && listIn(open.j) && (await ask(at + '/chat/completions', key, { model: 'olad-key-check', max_tokens: 1, messages: [{ role: 'user', content: 'Hi' }] })).status === 401) return { error: 'badkey' };
      return { url: at };
    }
    no ||= refused(r); seen ||= r.status > 0;
  }
  return { error: no ? 'badkey' : !seen ? 'reach' : models.length ? 'chat' : 'list' };
}
