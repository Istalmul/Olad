// The AI services Olad may call, and how. Used for passing on calls from the page and for replies written on the server.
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
  pollinations: 'https://gen.pollinations.ai',
};
export const goodKey = k => typeof k === 'string' && /^[\x21-\x7e]{8,400}$/.test(k);
const PATHS = { models: '/models', key: '/key', chat: '/chat/completions', images: '/images' };
// Pollinations is used for pictures only. Its list of models is public, so "key" checks a key.
const OWN = { cloudflare: { models: 1, chat: 1, images: 1 }, pollinations: { models: '/image/models', key: '/account/key', images: '/v1/images/generations', edits: '/v1/images/edits' } };
export const can = (p, what) => what === 'models' || (OWN[p] ? what in OWN[p] : what === 'chat');

// "body" is JSON text or bytes. env: the bindings of the Worker.
export function send(env, p, what, key, { body, signal } = {}) {
  if (p === 'cloudflare') return run(env, what, { body, signal });
  const own = p === 'anthropic' && what === 'models';
  return fetch(SERVICES[p] + (OWN[p] || PATHS)[what] + (own ? '?limit=1000' : p === 'openrouter' && what === 'models' ? '?output_modalities=all&limit=1000' : ''), {
    method: body ? 'POST' : 'GET', body, signal, redirect: 'manual',
    headers: { ...(own ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : { Authorization: 'Bearer ' + key }), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  });
}
