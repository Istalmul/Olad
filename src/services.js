// The AI services Olad may call, and how. Used for passing on calls from the page and for replies written on the server.
import { Buffer } from 'node:buffer';
import { run } from './workersai.js';

export const SERVICES = {
  cloudflare: 'binding', // not an address: src/workersai.js
  openrouter: 'https://openrouter.ai/api/v1',
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  mistral: 'https://api.mistral.ai/v1',
  deepseek: 'https://api.deepseek.com',
  xai: 'https://api.x.ai/v1',
  zai: 'https://api.z.ai/api/paas/v4',
  classic: 'https://image.pollinations.ai/prompt/', // free pictures without a key, one at a time
  pollinations: 'https://gen.pollinations.ai',
};
export const goodKey = k => typeof k === 'string' && /^[\x21-\x7e]{8,400}$/.test(k);
const PATHS = { models: '/models', key: '/key', chat: '/chat/completions', images: '/images' };
// Pollinations is used for pictures only. Its list of models is public, so "key" checks a key.
const OWN = { cloudflare: { models: 1, chat: 1, images: 1 }, classic: { images: 1 }, pollinations: { models: '/image/models', key: '/account/key', images: '/v1/images/generations', edits: '/v1/images/edits' } };
export const can = (p, what) => what === 'models' && p !== 'classic' || (OWN[p] ? what in OWN[p] : what === 'chat');

// Pollinations' free picture address takes one picture every 45 seconds from one place. Olad waits for its turn once.
async function classic({ prompt, size }, signal) {
  const [w, h] = /^\d+x\d+$/.test(size) ? size.split('x') : [768, 768], url = `${SERVICES.classic}${encodeURIComponent(prompt.slice(0, 1500))}?width=${w}&height=${h}&seed=${Math.floor(Math.random() * 2 ** 31)}`;
  for (let i = 0; ; i++) {
    const r = await fetch(url, { signal, headers: { 'User-Agent': 'Olad' } }), type = r.headers.get('Content-Type') || '';
    if (r.ok && /^image\//.test(type)) return Response.json({ data: [{ b64_json: Buffer.from(await r.arrayBuffer()).toString('base64'), media_type: type.split(';')[0] }] });
    const wait = +r.headers.get('Retry-After') || 45; await r.body?.cancel();
    if (i || ![402, 429].includes(r.status) || wait > 50) return Response.json({ error: { message: r.ok ? 'It sent no picture.' : 'error ' + r.status } }, { status: r.ok ? 502 : r.status === 402 ? 429 : r.status });
    await new Promise((ok, no) => { const t = setTimeout(ok, wait * 1000 + 500); signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });
  }
}

// The address of a service: a built-in one, or one that the owner added (src/apis.js), which is in "apis".
export const known = (p, apis) => Object.hasOwn(SERVICES, p) || !!apis?.some(a => a.id === p);

// "body" is JSON text or bytes. env: the bindings of the Worker.
export function send(env, p, what, key, { body, signal, apis } = {}) {
  if (p === 'cloudflare') return run(env, what, { body, signal });
  if (p === 'classic') return classic(JSON.parse(typeof body === 'string' ? body : new TextDecoder().decode(body)), signal);
  const added = apis?.find(a => a.id === p), own = p === 'anthropic' && what === 'models';
  if (added?.models?.length && what === 'models') return Response.json({ data: added.models.map(id => ({ id })) });
  return fetch((added?.url || SERVICES[p]) + (OWN[p] || PATHS)[what] + (own ? '?limit=1000' : p === 'openrouter' && what === 'models' ? '?output_modalities=all&limit=1000' : ''), {
    method: body ? 'POST' : 'GET', body, signal, redirect: 'manual',
    headers: { ...(own ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : { Authorization: 'Bearer ' + key }), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  });
}
