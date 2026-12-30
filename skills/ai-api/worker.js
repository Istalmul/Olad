// A small server that holds the key and passes the model's answer on, word by word. For Cloudflare Workers.
// Settings: the secret AI_KEY, and the variables AI_URL (such as https://openrouter.ai/api/v1), AI_MODEL and SITE (the address of your website).
const RULES = 'You help visitors of … Answer in at most four sentences. If you do not know something, say so and give the phone number …';
const seen = new Map(); // visitor -> times. Each running copy of the server counts for itself, so also set a spending limit at the AI service.

const busy = ip => {
  const now = Date.now(), l = (seen.get(ip) || []).filter(t => now - t < 60e3);
  if (seen.size > 5000) seen.clear();
  l.push(now); seen.set(ip, l); return l.length > 10; // 10 questions a minute
};
const clean = list => Array.isArray(list) && list.length && list.slice(-12).every(m => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string' && m.content.length <= 4000)
  ? list.slice(-12).map(({ role, content }) => ({ role, content })) : null;

export default {
  async fetch(req, env) {
    const head = { 'Access-Control-Allow-Origin': env.SITE, 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
    const say = (status, error) => Response.json({ error }, { status, headers: head });
    if (req.method === 'OPTIONS') return new Response(null, { headers: head });
    if (req.method !== 'POST') return say(405, 'Send a POST request.');
    if (req.headers.get('Origin') !== env.SITE) return say(403, 'Not from here.');
    if (busy(req.headers.get('CF-Connecting-IP') || '')) return say(429, 'That was fast. Try again in a minute.');
    const messages = clean((await req.json().catch(() => null))?.messages); if (!messages) return say(400, 'The message is empty or too long.');
    const ask = () => fetch(env.AI_URL + '/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + env.AI_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.AI_MODEL, max_tokens: 800, stream: true, messages: [{ role: 'system', content: RULES }, ...messages] }) });
    let r;
    for (let i = 0; i < 3; i++) {
      r = await ask().catch(() => null); if (r?.ok) break;
      if (r && r.status !== 429 && r.status < 500) break; // trying again does not help
      if (i < 2) await new Promise(f => setTimeout(f, 800 * 2 ** i));
    }
    if (!r?.ok) { console.error('AI service', r?.status, (await r?.text().catch(() => ''))?.slice(0, 300)); return say(502, 'The assistant is not available now. Please try again later.'); }
    return new Response(r.body, { headers: { ...head, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } });
  },
};

/* In the page:

async function ask(messages, onText) {
  const r = await fetch('https://your-server.workers.dev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }) });
  if (!r.ok) throw new Error((await r.json()).error);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', all = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) return all;
    const lines = (rest + value).split('\n'); rest = lines.pop();
    for (const l of lines) if (l.startsWith('data: ') && !l.includes('[DONE]')) { const t = JSON.parse(l.slice(6)).choices?.[0]?.delta?.content; if (t) onText(all += t); }
  }
}
Show the answer with textContent, never with innerHTML. */
