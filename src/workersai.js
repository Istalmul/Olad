// Cloudflare's own AI models (Workers AI). They need no key: the "AI" binding in wrangler.jsonc uses the Cloudflare account
// that Olad runs on. Every account gets 10,000 "neurons" a day for free, counted from midnight UTC, and all users of this
// Olad share them. Olad counts along and stops before the end, so that an account on Cloudflare's paid plan is not charged.
const DAILY = 9500;
// in, out: neurons for a million tokens. room: the most tokens of a reply. Prices: developers.cloudflare.com/workers-ai/platform/pricing
// Models that Cloudflare keeps for its paid plan (DeepSeek, Kimi, GLM 5) are left out.
// Llama 3.3 does not ask for tools reliably while its reply is streamed, so it is used without them.
export const MODELS = [
  { id: '@cf/google/gemma-4-26b-a4b-it', name: 'Gemma 4 26B', in: 9091, out: 27273, room: 16000, sees: ['text', 'image'], tools: true },
  { id: '@cf/zai-org/glm-4.7-flash', name: 'GLM 4.7 Flash', in: 5500, out: 36400, room: 16000, sees: ['text'], tools: true },
  { id: '@cf/openai/gpt-oss-20b', name: 'GPT-OSS 20B', in: 18182, out: 27273, room: 16000, sees: ['text'], tools: true, quick: true },
  { id: '@cf/openai/gpt-oss-120b', name: 'GPT-OSS 120B', in: 31818, out: 68182, room: 16000, sees: ['text'], tools: true, quick: true },
  { id: '@cf/meta/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout 17B', in: 24545, out: 77273, room: 8000, sees: ['text', 'image'], tools: true },
  { id: '@cf/mistralai/mistral-small-3.1-24b-instruct', name: 'Mistral Small 3.1 24B', in: 31876, out: 50488, room: 8000, sees: ['text', 'image'], tools: true },
  { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', name: 'Llama 3.3 70B', in: 26668, out: 204805, room: 4096, sees: ['text'], tools: false },
  { id: '@cf/qwen/qwen2.5-coder-32b-instruct', name: 'Qwen2.5 Coder 32B', in: 60000, out: 90909, room: 8000, sees: ['text'], tools: false },
];
const PAINTER = '@cf/black-forest-labs/flux-1-schnell', PICTURE = 4 * 4.8 + 4 * 9.6; // 1024 x 1024 in 4 steps
const cost = (m, a, b) => (a * m.in + b * m.out) / 1e6;
// A usual message: 2,500 tokens to read, with the tools and what Olad remembers, and 500 to write.
const LIST = MODELS.map(m => ({ id: m.id, name: m.name, sees: m.sees, tools: m.tools, quick: !!m.quick, day: Math.floor(DAILY / cost(m, 2500, 500) / 10) * 10 }));

const answer = (x, status = 200) => Response.json(x, { status });
const refuse = (status, message) => answer({ error: { code: status, message } }, status);
// Workers AI throws its errors, with a number of its own in the text.
const STATUS = { 3036: 429, 4006: 429, 3040: 503, 3041: 503, 5035: 403, 3042: 404, 5007: 404, 5028: 404, 3006: 413, 3007: 408, 3008: 408, 5004: 400, 5005: 400, 5006: 400 };
function broke(e) {
  const t = String(e?.message || e), n = t.match(/\b([345]\d{3})\b/)?.[1];
  return refuse(/context (window|length)|too many tokens|maximum context/i.test(t) ? 413 : STATUS[n] || 502, t.slice(0, 300));
}

// Older models stream { response, tool_calls }, newer ones what OpenAI does. This makes one kind of it, and counts.
function tidy(stream, m, max, used) {
  const rd = stream.getReader(), dec = new TextDecoder, enc = new TextEncoder; let buf = '', out = 0, usage, ended = false, asked = false, spent = false;
  const pay = () => { if (!spent) { spent = true; return used(usage, out); } };
  const line = s => {
    if (!s.startsWith('data:')) return '';
    const t = s.slice(5).trim(); if (!t || t === '[DONE]') return '';
    let j; try { j = JSON.parse(t); } catch { return ''; }
    if (j.usage) usage = j.usage;
    if (j.error || j.errors) return `data: ${JSON.stringify({ error: { code: 502, message: String(j.error?.message || j.errors?.[0]?.message || j.error || 'stopped') } })}\n\n`;
    let ch = j.choices?.[0];
    if (!ch) {
      const calls = (Array.isArray(j.tool_calls) ? j.tool_calls : []).filter(c => c.function?.name || c.name || c.function?.arguments).map((c, i) => {
        const f = c.function || c, args = f.arguments ?? '';
        return { index: c.index ?? i, ...(c.id ? { id: c.id } : {}), type: 'function', function: { name: f.name || '', arguments: typeof args === 'string' ? args : JSON.stringify(args) } };
      });
      ch = { delta: { ...(j.response != null && j.response !== '' ? { content: String(j.response) } : {}), ...(calls.length ? { tool_calls: calls } : {}) }, ...(j.finish_reason ? { finish_reason: j.finish_reason } : {}) };
    }
    const d = ch.delta || {}; out += (d.content?.length || 0) + ((d.reasoning_content ?? d.reasoning)?.length || 0);
    if (d.tool_calls?.length) { asked = true; for (const c of d.tool_calls) out += c.function?.arguments?.length || 0; }
    // The end is told once, after everything else, because some models go on after it.
    const { finish_reason: end, ...rest } = ch; if (end) ended = end;
    return Object.keys(d).length ? `data: ${JSON.stringify({ model: m.id, choices: [{ ...rest, delta: d }] })}\n\n` : '';
  };
  return new ReadableStream({
    async pull(c) {
      for (;;) {
        const { done, value } = await rd.read();
        buf += done ? dec.decode() : dec.decode(value, { stream: true });
        const parts = buf.split(/\r?\n/); buf = done ? '' : parts.pop();
        const text = parts.map(line).join('');
        if (text) c.enqueue(enc.encode(text));
        if (done) {
          const end = usage?.completion_tokens >= max ? 'length' : ended || (asked ? 'tool_calls' : 'stop');
          c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: end }] })}\n\ndata: [DONE]\n\n`));
          await pay(); return c.close();
        }
        if (text) return;
      }
    },
    async cancel(why) { await rd.cancel(why).catch(() => {}); await pay(); },
  });
}

// Speech to text: 47 neurons for a minute. wav: base64. { text }, which is empty when nothing was understood, { spent } when the free amount of the day is used up, or { failed }.
export async function hear(env, wav, language) {
  const db = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts')); if (await db.spent() >= DAILY) return { spent: true };
  try { const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: wav, vad_filter: true, initial_prompt: 'Hey Olad, open WhatsApp.', ...(language ? { language } : {}) }); await db.spend(Math.ceil(wav.length * .75 / 32000 / 60 * 47)); return { text: String(r?.text || '').trim().slice(0, 2000) }; }
  catch (e) { console.error(e); return /4006|neurons|daily|limit/i.test(String(e?.message || e)) ? { spent: true } : { failed: true }; }
}

// Answers like the other services do. db keeps the count: spent() and spend(neurons).
export async function run(env, what, { body, signal } = {}) {
  if (what === 'models') return answer({ data: LIST });
  let q; try { q = JSON.parse(typeof body === 'string' ? body : new TextDecoder().decode(body)); } catch { return refuse(400, 'Not JSON.'); }
  const db = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts')), spend = n => db.spend(Math.ceil(n)).catch(e => console.error(e));
  if (await db.spent() >= DAILY) return refuse(429, '');
  try {
    if (what === 'images') {
      const { image } = await env.AI.run(PAINTER, { prompt: String(q.prompt || '').slice(0, 2048), steps: 4 }, { signal });
      await spend(PICTURE); return answer({ data: image ? [{ b64_json: image }] : [] });
    }
    const m = MODELS.find(m => m.id === q.model); if (!m) return refuse(404, '');
    const max = Math.min(+q.max_tokens || m.room, m.room), messages = (q.messages || []).map(x => ({ ...x, content: x.content ?? '' }));
    const ask = { messages, max_tokens: max, stream: q.stream === true, ...(q.tools?.length ? { tools: q.tools, ...(q.tool_choice ? { tool_choice: q.tool_choice } : {}) } : {}), ...(q.reasoning?.effort && m.quick ? { reasoning_effort: q.reasoning.effort } : {}) };
    // Tokens are guessed from the letters when Cloudflare does not say how many there were. A picture counts as 1,000.
    let pics = 0; const sent = JSON.stringify([messages, q.tools || []], (k, v) => typeof v === 'string' && v.startsWith('data:') ? (pics++, '') : v).length;
    const used = (u, out) => spend(u?.neurons || cost(m, u?.prompt_tokens || sent / 3.5 + pics * 1000, u?.completion_tokens || out / 3.5));
    const r = await env.AI.run(m.id, ask, { signal });
    if (r instanceof ReadableStream) return new Response(tidy(r, m, max, used), { headers: { 'Content-Type': 'text/event-stream' } });
    const text = r.choices?.[0]?.message?.content ?? r.response ?? '', said = typeof text === 'string' ? text : JSON.stringify(text);
    await used(r.usage, said.length); return answer({ model: m.id, choices: [{ message: { role: 'assistant', content: said }, finish_reason: 'stop' }] });
  } catch (e) {
    if (signal?.aborted) throw e; const r = broke(e);
    if (r.status === 429) await spend(Math.max(0, DAILY - await db.spent())); return r; // the account used some of it outside this Olad
  }
}
