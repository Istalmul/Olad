// The AI services Olad may call, and how. Used for passing on calls from the page and for replies written on the server.
export const SERVICES = {
  openrouter: 'https://openrouter.ai/api/v1',
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  mistral: 'https://api.mistral.ai/v1',
  deepseek: 'https://api.deepseek.com',
  xai: 'https://api.x.ai/v1',
};
export const goodKey = k => typeof k === 'string' && /^[\x21-\x7e]{8,400}$/.test(k);
const PATHS = { models: '/models', chat: '/chat/completions', images: '/images' };

// "body" is JSON text or bytes.
export function send(p, what, key, { body, signal } = {}) {
  const own = p === 'anthropic' && what === 'models';
  return fetch(SERVICES[p] + PATHS[what] + (own ? '?limit=1000' : ''), {
    method: body ? 'POST' : 'GET', body, signal, redirect: 'manual',
    headers: { ...(own ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : { Authorization: 'Bearer ' + key }), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  });
}
