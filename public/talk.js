// Gets one reply from an AI model, with the web searches and pages it asks for on the way.
// This runs on Olad's server (src/run.js), so that a reply goes on when the page is closed. The page runs the same
// code itself only when a message is too big for the server.
import * as web from './web.js';
import * as disk from './disk.js';
import { shelf, fitting, named, choice, isTask, allowed } from './know.js';
import { plan } from './plan.js';
import { asksUser, lead, choiceOf, FIND } from './question.js';
import { blind } from './pick.js';
import { filesDone } from './made.js';

export const NAMES = { cloudflare: 'Cloudflare', openrouter: 'OpenRouter', openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google Gemini', groq: 'Groq', mistral: 'Mistral', deepseek: 'DeepSeek', xai: 'xAI', zai: 'Z.ai', classic: 'Pollinations’ free picture service', pollinations: 'Pollinations' };
// Services that the owner added with a base URL. Users are not told their names.
export const learn = apis => { for (const a of apis || []) NAMES[a.id] = a.name || 'Olad'; };
// Cloudflare's own models: no key, and a free amount for each day that everyone on this Olad shares.
const CLOUD = {
  403: 'Cloudflare keeps this model for its paid plan. Pick another model.', 404: 'Cloudflare no longer has this model. Pick another model.', 413: 'This chat is too long for this model. Start a new chat, or pick another model.',
  429: 'Today’s free Cloudflare amount is used up. It starts again at midnight UTC. Until then, pick a model from another service. The owner can add one with a key in Admin settings, under API keys.', 503: 'This model is busy right now. Try again, or pick another model.',
};
export function explain(p, status, msg) {
  if (p === 'cloudflare' && CLOUD[status]) return CLOUD[status];
  const n = NAMES[p], or = p === 'openrouter';
  const why = {
    401: `${n} did not accept your key. Check it in Settings, under API keys.`, 403: `${n} did not allow this with your key.`,
    402: `Your ${n} account is out of credit for this model. Add credit, or pick ${or ? 'a free' : 'another'} model.`,
    404: 'This model is not available with your key. Pick another model.', 413: 'The files in this chat are too big for this model. Start a new chat, or send a smaller file.',
    429: `Too many requests, or your ${n} limit is used up. Wait a little, or pick another model.`,
    502: 'This model is down right now. Try again, or pick another model.', 503: 'This model is busy right now. Try again, or pick another model.', 504: 'This model took too long to answer. Try again, or pick another model.', 524: 'This model took too long to answer. Try again, or pick another model.' }[status];
  if (p === 'pollinations' && status === 402) return `Your Pollinations balance can’t pay for this picture. Add credit or earn free Quest credit at enter.pollinations.ai, or pick a cheaper picture model in the model list.${msg ? ` Pollinations says: ${msg}` : ''}`;
  return [why, msg && `${n} says: ${msg}`].filter(Boolean).join(' ') || `${n} returned error ${status}.`;
}

// The free amounts start again at midnight UTC. This is that time where the user is.
function midnight(zone) {
  try { return new Date(Math.ceil(Date.now() / 864e5) * 864e5).toLocaleTimeString('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }) + (zone ? '' : ' UTC'); } catch { return 'midnight UTC'; }
}

// Users of this Olad are not told which services and models are behind it. This says the same problems without the names.
// zone: the user's time zone, to say when a limit for the day ends.
export function plainly(t, zone) {
  if (!t) return t; const kept = /written so far is kept/.test(t) ? ' What was written so far is kept.' : '';
  if (/cut off at the model/.test(t)) return 'The reply got very long and was cut off. Ask Olad to go on.';
  if (/today’s free|used up for today|per[- ]day|daily/i.test(t)) return `Olad has used up its free amount for today. It starts again at ${midnight(zone)}.` + kept;
  if (/too many requests/i.test(t)) return 'Olad is very busy right now. Try again in a minute.' + kept;
  if (/used up|credit|balance|limit/i.test(t)) return 'Olad has reached its limit for now. Try again later.' + kept;
  if (/too (big|long)/i.test(t)) return 'This chat or its files are too big. Start a new chat, or send a smaller file.';
  if (/picture/i.test(t)) return 'The picture could not be made right now. Try again, or describe it in another way.';
  return /restarted|this page|this file|hold|^This picture/i.test(t) ? t : 'Olad could not finish this reply. Try again in a moment.' + kept;
}

// Makes the function that calls a service. "send" does the request itself, and "keysOf" gives the user's keys for it.
// With several keys for a service, the next one is tried when a key is refused, out of credit or over its limit.
export function caller(send, keysOf) {
  const works = {}; // the key that worked last
  async function once(p, what, key, o) {
    let r;
    try { r = await send(p, what, key, o); }
    catch (e) { if (e?.name === 'AbortError' || e?.shown) throw e; throw { again: true, shown: `Could not reach ${NAMES[p]}. Check your internet connection and try again.` }; }
    if (r.ok) return r;
    let j = await r.json().catch(() => null); if (Array.isArray(j)) j = j[0];
    throw { status: r.status, again: r.status === 408 || r.status >= 500, shown: explain(p, r.status, typeof j?.error === 'string' ? j.error : j?.error?.message || j?.message || (typeof j?.detail === 'string' ? j.detail : '')) };
  }
  async function call(p, what, { key, ...o } = {}) {
    const all = key !== undefined ? [key] : [...keysOf(p)], at = all.indexOf(works[p]);
    if (at > 0) all.unshift(...all.splice(at, 1));
    let first;
    for (const k of all.length ? all : ['']) {
      try { const r = await once(p, what, k, o); if (key === undefined) works[p] = k; return r; }
      catch (e) { if (![401, 402, 403, 429].includes(e?.status)) throw e; first ??= e; }
    }
    throw first;
  }
  call.forget = p => delete works[p];
  call.last = p => works[p];
  return call;
}

// Puts the rest of a reply behind the part that was already written. Models often start again a little before
// the place where they stopped, or open the code block once more.
export function stitch(head, more) {
  if ((head.match(/^\s*```/gm) || []).length % 2) more = more.replace(/^[^`]{0,200}```[\w-]*\n/, '');
  for (let k = Math.min(400, head.length, more.length); k > 11; k--) if (head.endsWith(more.slice(0, k))) return head + more.slice(k);
  return head + more;
}
const CONTINUE = 'Your reply was cut off. Go on from exactly where it stopped. Do not repeat anything, do not start again, and do not say anything about this.';

// Sends one request and reads the reply as it is written. Text goes into msg; requests for tools are returned.
// Throws { again: true } when the service stopped by itself, so that trying again makes sense.
async function listen(p, body, msg, io, state, first, patience) {
  const ctl = new AbortController(), stop = () => ctl.abort(io.signal.reason), head = msg.content; io.signal.throwIfAborted(); io.signal.addEventListener('abort', stop);
  let timer; const wait = ms => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), ms); }; wait(first);
  try { return await hear(p, body, msg, io, state, ctl.signal, head, () => wait(patience)); }
  catch (e) { if (io.signal.aborted || e?.shown) throw e; throw { again: true, silent: ctl.signal.aborted, shown: ctl.signal.aborted ? 'The model stopped answering.' : 'The connection to the model dropped.' }; }
  finally { clearTimeout(timer); io.signal.removeEventListener('abort', stop); ctl.abort(); }
}
// Backups do not all take what another model left in the chat: some see no pictures, and Google wants a sign on requests for tools.
// The thinking behind a request for tools goes back to the service that it came from. Without it, a model that thinks plans the whole task again
// after every result. Services that refuse it are in "bare"; DeepSeek always wants it.
const THINKS = /^(own|zai$|deepseek$)/;
function fit(p, body, bare) {
  const no = blind(p, body.model);
  return { ...body, messages: body.messages.map(m => {
    if (m.thought || m.reasoning_details) { const { thought: t, reasoning_details: d, ...rest } = m; m = { ...rest, ...(d && p === 'openrouter' ? { reasoning_details: d } : {}), ...(t && (p === 'deepseek' ? { reasoning_content: t.text } : t.p === p && THINKS.test(p) && !bare ? { [t.as]: t.text } : {})) }; }
    if (no && Array.isArray(m.content) && m.content.some(x => x.type !== 'text')) m = { ...m, content: m.content.map(x => x.type === 'text' ? x.text : '[A picture that you cannot see]').join('\n') };
    if (p === 'google' && m.tool_calls) m = { ...m, tool_calls: m.tool_calls.map((c, i) => i || c.extra_content?.google?.thought_signature ? c : { ...c, extra_content: { google: { thought_signature: 'skip_thought_signature_validator' } } }) };
    return m;
  }) };
}
// The chat without its pictures, for a model that takes none.
const unseen = l => l.map(m => Array.isArray(m.content) && m.content.some(x => x.type !== 'text') ? { ...m, content: m.content.map(x => x.type === 'text' ? x.text : '[A picture that you cannot see]').join('\n') } : m);
// Some models write a call for a tool as text, such as <tool_call>{"name":"phone_do","arguments":{…}}</tool_call>. It is used like any other.
function written(got, own, tools) {
  const t = own.content, at = t.search(/(<tool_call>\s*|```(json)?\s*)?\{\s*"(name|function)"\s*:/); if (at < 0 || !tools?.length) return;
  let j; try { j = JSON.parse(t.slice(t.indexOf('{', at), t.lastIndexOf('}') + 1)); } catch { return; }
  const name = j.name || j.function?.name || j.function, args = j.arguments ?? j.parameters ?? j.function?.arguments ?? {}; if (!tools.some(x => x.function.name === name)) return;
  got.calls = [{ id: `call_${Date.now().toString(36)}`, type: 'function', function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) } }]; own.content = t.slice(0, at).trim();
}
// A failure that can be over in a moment, unlike a refusal or an amount for the day that is used up.
const passing = e => !e?.status ? !!e?.again : e.status === 408 || e.status >= 500 || e.status === 429 && !/per[- ]day|daily|free (cloudflare )?amount|credit/i.test(e.shown || '');
async function hear(p, body, msg, io, state, signal, head, wait) {
  let res; try { res = await io.call(p, 'chat', { signal, body: fit(p, body, state.bare?.[p]) }); }
  catch (e) { if (![400, 422].includes(e?.status) || state.bare?.[p] || p === 'deepseek' || !THINKS.test(p) || !body.messages.some(m => m.thought?.p === p)) throw e; (state.bare ||= {})[p] = true; res = await io.call(p, 'chat', { signal, body: fit(p, body, true) }); }
  const rd = res.body.getReader(), dec = new TextDecoder, calls = [], details = [];
  let buf = '', done = false, cut = false, think = '', as = 'reasoning_content', more = '';
  const line = s => {
    if (!s.startsWith('data:')) return;
    s = s.slice(5).trim(); if (s === '[DONE]') { done = true; return; }
    let j; try { j = JSON.parse(s); } catch { return; }
    if (j.error) { const code = +j.error.code || 0; throw { again: !code || code === 408 || code === 429 || code >= 500, shown: explain(p, code, j.error.message) }; }
    wait();
    if (j.model) msg.model = j.model;
    if (p === 'openrouter' && j.usage?.cost) state.cost += +j.usage.cost || 0;
    const ch = j.choices?.[0]; if (!ch) return;
    const d = ch.delta || ch.message || {};
    if (typeof d.content === 'string') { more += d.content; msg.content = head && more.length < 1000 ? stitch(head, more) : msg.content + d.content; }
    const th = d.reasoning ?? d.reasoning_content; if (typeof th === 'string') { if (th) as = typeof d.reasoning === 'string' ? 'reasoning' : 'reasoning_content'; think += th; msg.think = (msg.think || '') + th; }
    for (const x of d.images || []) io.picture(x?.image_url?.url || x?.url);
    for (const t of d.tool_calls || []) {
      let c = t.index === undefined ? calls.at(-1) : calls.findLast(c => c.index === t.index);
      if (!c || (t.id && c.id && t.id !== c.id)) calls.push(c = { type: 'function', index: t.index, function: { name: '', arguments: '' } });
      const { index, function: f, ...rest } = t; // some services add fields of their own, and want them back
      Object.assign(c, rest); c.function.name ||= f?.name || ''; c.function.arguments += f?.arguments || '';
      // A whole file can take minutes to write, so the user sees how far it is.
      if (c.function.name === 'edit_file') { const file = c.function.arguments.match(/"path"\s*:\s*"([^"\\]{1,120})"/)?.[1]; if (file) io.note(`Changing ${file}`); }
      if (c.function.name === 'write_file') { const a = c.function.arguments, file = a.match(/"path"\s*:\s*"([^"\\]{1,120})"/)?.[1]; if (file) io.note(`Writing ${file}: ${a.split('\\n').length} lines`); }
    }
    // Some models need their own thinking back together with the results.
    for (const t of d.reasoning_details || []) {
      const o = details.find(o => o.index === t.index && o.type === t.type); if (!o || t.index === undefined) { details.push({ ...t }); continue; }
      for (const k in t) if (t[k] != null) o[k] = ['text', 'summary', 'data'].includes(k) ? (o[k] || '') + t[k] : t[k];
    }
    if (ch.finish_reason) { if (ch.finish_reason === 'error') throw { again: true, shown: 'The model stopped because of an error.' }; done = true; cut = ch.finish_reason === 'length'; }
    io.change();
  };
  for (;;) {
    const { done: end, value } = await rd.read();
    buf += end ? dec.decode() : dec.decode(value, { stream: true });
    const parts = buf.split(/\r?\n/); buf = end ? '' : parts.pop();
    parts.forEach(line);
    if (end) break;
  }
  if (!done) throw { again: true, shown: 'The connection to the model dropped before the reply finished.' };
  // Of a reply that was cut off, only the tools that were asked for completely are used.
  const whole = c => { try { JSON.parse(c.function.arguments); return true; } catch { return false; } };
  return { cut, details, thought: think ? { p, as, text: think } : null, calls: calls.filter(c => c.function.name && (!cut || whole(c))).map(({ index, ...c }, i) => ({ ...c, id: c.id || `call_${Date.now().toString(36)}_${i}` })) };
}

// How a service is asked to answer without thinking first, in the order to try. Nearly all the time of a phone task went into thinking.
export const calm = p => ({ openrouter: [{ reasoning: { enabled: false } }, { reasoning: { effort: 'low' } }, {}], zai: [{ thinking: { type: 'disabled' } }, {}], google: [{ reasoning_effort: 'low' }, {}], groq: [{ reasoning_effort: 'low' }, {}], cloudflare: [{ reasoning: { effort: 'low' } }, {}] })[p]
  || (/^own/.test(p) ? [{ chat_template_kwargs: { enable_thinking: false, thinking: false } }, { reasoning_effort: 'low' }, {}] : [{}]);

// Web searches use a cheap model, because its reply is not used.
export function cheapest(all) {
  return all.map(m => ({ id: m.id, cost: +(m.cost ?? m.pricing?.prompt) })).filter(m => m.cost > 0 && /^(google\/gemini-[\d.]+-flash-lite|openai\/gpt-[\d.]+-nano|mistralai\/mistral-small[\w.-]*)$/.test(m.id)).sort((a, b) => a.cost - b.cost)[0]?.id;
}
// One web search, always through OpenRouter: its web plugin searches for the message and lists the pages it found.
async function search(q, job, io) {
  job.cheap ||= await io.call('openrouter', 'models', { signal: io.signal }).then(r => r.json()).then(j => cheapest(j.data), e => { if (io.signal.aborted) throw e; }) || 'openrouter/auto';
  const j = await (await io.call('openrouter', 'chat', { signal: io.signal, body: { model: job.cheap, messages: [{ role: 'user', content: q }], plugins: [{ id: 'web', engine: 'exa', max_results: 5 }], max_tokens: 32, stream: false } })).json();
  if (j.error) throw { status: +j.error.code || 0, shown: explain('openrouter', +j.error.code || 0, j.error.message) };
  const seen = new Set, found = [];
  for (const x of j.choices?.[0]?.message?.annotations || []) { const c = x.url_citation; if (c?.url && !seen.has(c.url)) { seen.add(c.url); found.push({ url: c.url, title: c.title || c.url, text: (c.content || '').slice(0, 1800) }); } }
  return { found, cost: +j.usage?.cost || 0 };
}

/* ---- Pictures from an AI picture model ---- */
export const paintTool = (refs, disk) => ({ type: 'function', function: {
  name: 'generate_picture',
  description: 'Make a real picture for the user with an AI picture model, from a description in words: photos, people, places, scenes, paintings, art, wallpapers and more. The finished picture appears in the chat by itself, where the user can open and download it, so do not add a link. Use this whenever the user wants a picture, unless it needs exact words, numbers or shapes, such as a chart or a diagram, or the user asks for code. Each picture costs the user a little money, so make one unless more are asked for.'
    + (refs.length ? ` It can also change pictures from this chat: ${refs.map((r, i) => `${i + 1} is "${r.name}"`).join(', ')}.` : ''),
  parameters: { type: 'object', required: ['prompt'], properties: {
    prompt: { type: 'string', description: 'A full description in English: the subject, setting, style, light and colours. To change a picture, say what to change and what to keep.' },
    shape: { type: 'string', enum: ['square', 'wide', 'tall'], description: 'Default square.' },
    ...(disk ? { file: { type: 'string', description: 'Only for a picture that belongs in a website in the user\u2019s files: its path there, such as my-site/images/hero.jpg. Then it is saved there and not shown in the chat.' } } : {}),
    ...(refs.length ? { change: { type: 'array', items: { type: 'integer' }, description: 'The numbers of the pictures from this chat to change or build on. Leave out for a new picture.' } } : {}),
  } } } });
const SIZE = { square: '1024x1024', wide: '1280x720', tall: '720x1280' };
const KIND = { '/9j/': 'image/jpeg', iVBO: 'image/png', UklG: 'image/webp', R0lG: 'image/gif' };
export const CLOUD_PAINTER = '@cf/black-forest-labs/flux-1-schnell';
// Asks a service for one picture and hands it to the page. Pictures to change are given as data addresses.
async function paint(p, { model, prompt, refs = [], shape, quiet }, io) {
  const own = p === 'pollinations', change = refs.length > 0, signal = AbortSignal.any([io.signal, AbortSignal.timeout(180e3)]);
  const body = own ? { model, prompt: prompt.slice(0, 30000), response_format: 'b64_json', size: change ? 'auto' : SIZE[shape] || SIZE.square, seed: Math.floor(Math.random() * 2 ** 31), ...(change ? { image: refs.map(u => ({ image_url: u })) } : {}) }
    : { model, prompt, response_format: 'b64_json', ...(p === 'classic' ? { size: SIZE[shape] || SIZE.square } : {}), ...(change ? { input_references: refs.map(url => ({ type: 'image_url', image_url: { url } })) } : {}) };
  let j;
  try { j = await (await io.call(p, own && change ? 'edits' : 'images', { signal, body })).json(); }
  catch (e) {
    if (io.signal.aborted) throw e;
    // Without credit or an answer from Pollinations, Cloudflare's free picture model makes it.
    // When that has none left, a free service without a key does, smaller and with a mark on the picture.
    const then = own ? 'cloudflare' : p === 'cloudflare' ? 'classic' : '';
    if (then && !change && e?.status !== 400) try { return await paint(then, { model: own ? CLOUD_PAINTER : 'classic', prompt, shape, quiet }, io); } catch (x) { if (io.signal.aborted) throw x; if (e?.shown && x?.shown) throw { ...e, shown: `${e.shown} Another picture service did not answer either: ${x.shown}` }; }
    if (e?.shown) throw e; throw { shown: `${NAMES[p]} did not send the picture. Try again.` };
  }
  const all = (j.data || []).map(d => d.b64_json ? `data:${d.media_type || KIND[d.b64_json.slice(0, 4)] || 'image/png'};base64,${d.b64_json}` : d.url).filter(Boolean);
  if (!all.length) throw { shown: `${NAMES[p]} sent no picture. Try again, or describe it in another way.` };
  if (!quiet) all.forEach(u => io.picture(u)); return Object.assign(all.map(() => prompt.slice(0, 600)), { model, all });
}

// A coding session can write and read hundreds of thousands of letters. What lies far back is shortened, so that it still
// fits into the model: files can be read again, and old output is no longer needed.
// Cloudflare's free amount is counted by what is read, again in every round, so there it happens much sooner. Skills stay whole.
// Files that are there to be run, and not only shown on a page.
const RUNS = /(^|\/)(tests?|spec)\/|[._-](test|spec)\.\w+$|(^|\/)test_[^/]+$|\.(py|rb|php|go|c|cc|cpp|lua|sql|sh|ts)$/i;
const FULL = 24e4, LEAN = 6e4;
function shorten(l, from, FULL) {
  const know = new Set(l.flatMap(m => m.tool_calls || []).filter(c => c.function.name === 'use_skill').map(c => c.id));
  const long = () => l.reduce((n, m) => n + (typeof m.content === 'string' ? m.content.length : 0) + (m.tool_calls || []).reduce((n, c) => n + c.function.arguments.length, 0), 0); if (long() < FULL) return;
  for (let i = from; i < l.length - 8 && long() > FULL * 0.6; i++) {
    const m = l[i]; if (m.role === 'tool' && typeof m.content === 'string' && m.content.length > 700 && !know.has(m.tool_call_id)) m.content = m.content.slice(0, 500) + '\n… (shortened. Do it again if you need the rest.)';
    if (m.tool_calls) m.tool_calls = m.tool_calls.map(c => { if (c.function.arguments.length < 900) return c; let x; try { x = JSON.parse(c.function.arguments); } catch { return c; } for (const k of ['content', 'command']) if (typeof x[k] === 'string' && x[k].length > 400) x[k] = '(shortened: read the file to see it)'; if (Array.isArray(x.edits)) x.edits = [{ find: '(shortened)', replace: '(shortened)' }]; return { ...c, function: { ...c.function, arguments: JSON.stringify(x) } }; });
  }
}

const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
const NEEDS_WEB = /\b(search|google|look ?up|browse|online|internet|latest|news|today|tonight|yesterday|current(ly)?|right now|this (week|month|year)|price of|who won|score)\b/i;
export const SPENT = 'The limit for this reply is reached. Answer now with what you have.';

// Only the last screens of the phone matter. Without the older ones, a task of many steps stays short enough for the model.
const SCREEN = 'The phone’s screen now:';
export function oldScreens(messages) {
  const ids = new Set(messages.flatMap(m => m.tool_calls || []).filter(c => /^phone_(do|screen)$/.test(c.function.name)).map(c => c.id));
  messages.filter(m => m.role === 'tool' && ids.has(m.tool_call_id) && m.content.length > 400).slice(0, -2).forEach(m => { m.content = m.content.slice(0, 300) + '\n… (an older screen, left out)'; });
  for (let i = messages.length; i--;) if (messages[i].role === 'user' && messages[i].content[0]?.text === SCREEN) messages.splice(i, 1);
}

/* Gets the reply. The model may search and open websites first: each round runs what it asked for and sends back the results.
   job: what to ask, as plain JSON, made by answer() in app.js.
     p, model, messages, sees   the service, the model, the chat, and what the model can see
     sys                        the system message with tools and without, each before and after a website's words came in
     able, on, research         may use tools, may use the web, is deep research
     canSearch, cheap           has an OpenRouter key, and the model to search with
     fast                       a phone task: models answer without thinking first, and when one is slow, another one goes on. 'own': the user chose the model
     look                       the task needs eyes (photos, charts), so pictures of the screen come along
     quick                      asks a model that thinks first to think less
     next                       models that take over, in order, when one fails: [{ p, model, quick }]
     words, texts, links        the user's message, and what decides which addresses may be opened
     pageTools                  tools that only the page can run
     base, state                how many of the messages are the chat itself, and where an earlier part of this reply got to
     image                      for a model that only makes pictures: { model, prompt, refs, shape }
     drive, folders, got        may use the user's files and folders (disk.js), those in this chat, and which of them were downloaded
     ask                        the user is there, so questions become buttons (question.js)
     work, project, helper      a bigger task, a chat in a project, and one that another chat started (plan.js)
     code                       a coding session: { folder }, the workspace. It may take many rounds
     quiet                      the user is not told about services and models
     guarded                    the last message holds a stranger's words, such as the answer of a connected app
     painter                    makes pictures when the model asks for them: { p, model, edit, refs: [{ name, url }], asked }
                                asked: the user's own words, used when no chat model answers: { model, prompt, refs, shape }
   io.apps: the user's connections (src/connect.js). io.skills: know-how the model can open. io.look: a picture of a page in the user's files.
   msg: the reply, filled in here. io: call, read (a website), files (the user's own), picture, note, change and signal.
     used, answers              skills that the last answer used, and whether this message answers its question
   Returns { done: true }, or what the page has to do before the reply can go on: { calls, kit (files of skills for the code), messages, after, state }, or { frames }, with { broke } when whole videos need credit. */
export async function talk(job, msg, io) {
  const { sys, messages } = job, { signal } = io;
  if (job.image) {
    io.note('Making your picture');
    msg.painted = await paint(job.p, job.image, io);
    msg.model = msg.painted.model; return { done: true };
  }
  const lim = web.LIMITS[job.research ? 'deep' : 'on'], state = job.state || { round: 0, search: 0, open: 0, guarded: !!job.guarded, cost: 0 }, body = { stream: true };
  // The model at work, and those that can take over.
  let { p } = job, next = state.next || job.next || [];
  const use = m => { p = m.p; body.model = m.model; if (m.quick) body.reasoning = { effort: 'low' }; else delete body.reasoning; }; use(state.use || job);
  let able = job.able, sent = 0, there = '';
  if (job.draws) body.modalities = ['image', 'text'];
  const gate = web.gate(job.texts, [...job.links, ...(msg.web?.found || [])]);
  const w = msg.web ||= { steps: [], found: [] }, noted = l => { for (const x of l) { gate.add(x.url); if (w.found.length < 80) w.found.push(x.url); } };
  const box = job.drive && io.files ? disk.use({ job, msg, state, io, gate, web: job.on, step: (s, note) => step(s, note) }) : null;
  const apps = able && io.apps, kept = shelf({ code: !!job.code, skills: allowed(io.skills || [], job), openSkill: io.openSkill, msg, state, change: io.change, note: io.note, save: box && ((path, content) => box.run('write_file', { path, content })) }), plans = able ? plan({ msg, kept, words: [...(job.texts || []).slice(-3), job.words].join('\n').slice(-6000), work: job.work, ask: job.ask, project: job.project, helper: job.helper, dates: job.dates, plans: job.plans && !!job.zone, zone: job.zone, offers: job.offers, linked: job.linked, asked: job.asked, how: job.how, texts: job.texts, skill: (/github\.com\/|githubusercontent/i.test(job.words || '') && /\b(skills?|add|install|learn)\b/i.test(job.words) || box && /\bskills?\b/i.test([...(job.texts || []).slice(-4), job.words].join('\n'))) && io.skill, change: io.change }) : null;
  if (apps) apps.c.got = f => box?.came(f);
  const step = (s, note) => { w.steps.push(s); io.note(note); return s; };
  async function find(q) {
    if (state.search++ >= lim.search) return SPENT;
    const s = step({ k: 'search', q: q.slice(0, 200) }, `Searching for ${q.slice(0, 60)}`);
    try {
      const { found, cost } = await search(q.slice(0, 400), job, io);
      state.cost += cost; s.n = found.length; noted(found); if (found.length) state.guarded = true;
      return found.length ? web.outside(found.map(x => `${x.title}\n${x.url}\n${x.text}`).join('\n\n')) : 'No results. Try other words.';
    } catch (e) {
      if (signal.aborted) throw e;
      s.err = 'Search did not work'; if ([401, 402, 403].includes(e?.status)) { state.search = lim.search; w.note = job.quiet ? 'Web search is not available right now. Opening websites still works.' : e.status === 402 ? 'Web search needs credit on your OpenRouter account, also with free models. Opening websites still works.' : e.shown; }
      return 'The search did not work: ' + (job.quiet ? 'it is not available now.' : e?.shown || 'unknown problem') + ' Tell the user that you could not search.';
    }
  }
  async function visit(link, look) {
    const url = gate.check(link);
    if (!url) return 'This address was not given by the user and was not shown by a search or an opened page, so it cannot be opened. Use an address exactly as shown, or open the home page of the site.';
    if (state.open++ >= lim.open) return SPENT;
    const s = step({ k: 'page', url }, `${look ? 'Studying' : 'Reading'} ${host(url)}`);
    try {
      const x = await io.read(url, { look, max: lim.text });
      state.guarded = true; s.title = x.title; s.url = x.url; noted([x, ...x.links]);
      return { text: web.outside(web.show(x)), shot: job.sees.includes('image') ? x.shot : '', url: x.url };
    } catch (e) { if (signal.aborted) throw e; if (typeof e !== 'string') console.error(e); return s.err = typeof e === 'string' ? e : 'The website could not be read.'; }
  }
  async function make(x) {
    const { p: q, model, edit, refs } = job.painter, prompt = typeof x?.prompt === 'string' ? x.prompt.trim() : '';
    if (!prompt) return 'Describe the picture in "prompt".';
    if ((state.painted = (state.painted || 0) + 1) > 4) return SPENT;
    const from = (Array.isArray(x.change) ? x.change : []).map(n => refs[n - 1]?.url).filter(Boolean);
    msg.drawing = 'Making your picture'; io.change();
    try {
      const file = box && typeof x.file === 'string' && x.file.trim(), words = await paint(q, { model: from.length ? edit : model, prompt, refs: from, shape: x.shape, quiet: !!file }, io);
      if (file) { const said = await box.keep(file, words.all[0]); if (said) return said; words.all.forEach(u => io.picture(u)); }
      (msg.painted ||= []).push(...words); state.made = true; return 'The picture is finished and the user can see it. Make another one only if the user asked for several in their last message.';
    } catch (e) {
      if (signal.aborted || !e?.shown) throw e;
      if ([401, 402, 403].includes(e.status)) { state.painted = 9; if (!job.quiet) msg.err = e.shown; } // the user has to act, so it is shown to them as it is
      return 'The picture was not made: ' + (job.quiet ? plainly(e.shown, job.zone) : e.shown);
    } finally { delete msg.drawing; io.change(); }
  }
  const pictureOf = x => [{ type: 'text', text: x.about || `Picture of ${x.url}, taken by the open_website tool:` }, { type: 'image_url', image_url: { url: x.shot } }];
  // Models without tools cannot ask, so the app looks up what the message needs before sending it.
  async function ahead() {
    const t = job.words, got = [], saved = box && await box.ahead(t);
    if (saved) return tell(saved);
    const links = web.typed(t).filter(u => /^www\.|\.(com|org|net|io|co|app|dev|ng|gov|edu|uk|me|ai|shop|store|site|xyz)$/.test(u.hostname) || t.includes(u.protocol + '//')).slice(0, 3);
    for (const u of links) got.push(await visit(u.href, /\b(like|looks?|design|style|clone|copy|similar|build|built|works?|website|site)\b/i.test(t)));
    if (job.canSearch && t && (job.research || (!links.length && NEEDS_WEB.test(t)))) { got.push(await find(t)); if (job.research) for (const u of w.found.slice(-5, -1)) got.push(await visit(u)); }
    if (got.length) tell('From the web, looked up by the app for this message:\n\n' + got.map(x => x.text || x).join('\n\n'), got);
  }
  // Uses a tool of a connected app. What changes something there waits for the user's tap.
  async function useApp(name, x) {
    const phone = name.startsWith('phone_');
    if (phone) { if (state.tapped === state.round) return 'Not done: only one call for the phone at a time, because each one changes the screen. Look at the result of the first one, then go on.'; state.tapped = state.round; state.phone = true; }
    const q = apps.asks(name, x, state.guarded);
    if (q) { if ((msg.asks ||= []).length > 5) return 'Too many things wait for the user. Stop here.'; msg.asks.push({ ...q, name, args: x || {} }); io.change(); return { stop: true, text: 'This waits for the user, who sees a card with what you want to do and the buttons Allow and Don’t allow. It has not happened yet. Stop here, and say in one short sentence what you are about to do.' }; }
    const s = step({ k: 'app', q: phone ? 'Phone: ' + (typeof x?.goal === 'string' && x.goal.trim() || name.slice(6)).slice(0, 90) : name.replace(/__/g, ': ').replace(/_/g, ' ') }, phone ? 'Using your phone' : name === 'blender_run' ? 'Working in Blender' : `Using ${name.split('_')[0]}`);
    const r = await apps.run(name, x || {}); signal.throwIfAborted(); if (apps.stranger(name)) state.guarded = true; s.ok = true;
    if (typeof r === 'string') return r; if (r.shot && name === 'blender_run') io.picture(r.shot);
    return { text: r.text, done: r.done, off: r.off, ...(r.shot && job.sees.includes('image') ? { shot: r.shot, about: phone ? SCREEN : 'The picture that the tool gave:' } : {}) };
  }
  function tell(said, got = []) {
    const m = messages.findLast(m => m.role === 'user'), parts = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content;
    parts.push({ type: 'text', text: '\n' + said });
    for (const x of got) if (x.shot) parts.push(...pictureOf(x));
    m.content = parts.every(x => x.type === 'text') ? parts.map(x => x.text).join('\n') : parts;
  }
  // One request, and more of them when the model stops too early. What it wrote stays, and the next one goes on from there.
  async function ask(from) {
    if (job.fast) return race(from);
    const base = body.messages; let fails = 0, cuts = 0;
    for (;;) {
      sent++; const free = p === 'openrouter' && /(^openrouter\/free|:free)$/.test(body.model), think = msg.think, said = msg.content.slice(from);
      body.messages = said ? [...base, { role: 'assistant', content: said }, { role: 'user', content: CONTINUE }] : base;
      try {
        const got = await listen(p, body, msg, io, state, next.length ? state.phone ? 15e3 : job.wait ? 75e3 : 30e3 : free ? 60e3 : 240e3, free ? 60e3 : 240e3);
        if (!got.cut || got.calls.length) return got;
        if (msg.content.length - from - said.length < 200 || ++cuts > 3) { msg.err = 'The reply was cut off at the model’s length limit. Ask it to go on, or pick a model that can write longer replies.'; return got; }
        io.note('Writing the rest');
      } catch (e) {
        // The free models of one key share a limit for the day, so another one would not help.
        if (e?.status === 429 && free && /per[- ]day|daily/i.test(e.shown || '')) state.spent = e.shown;
        if (p === 'cloudflare' && e?.shown && !signal.aborted) state.cloud = e.shown;
        const spent = !!state.spent, other = next.find(m => !spent || !/(^openrouter\/free|:free)$/.test(m.model));
        // Both reasons are told, because the last one alone can hide what went wrong before it.
        if (spent && !other && e?.shown && !signal.aborted && (free || p === 'cloudflare' && !e.again)) throw { shown: state.cloud ? /free Cloudflare amount/.test(state.cloud) ? `Today’s free AI is used up, at OpenRouter and at Cloudflare. It starts again at ${midnight(job.zone)}. To have more for each day, add a free Google Gemini key in Admin, under API keys, and turn it on there under Free backups.` : `Your free messages at OpenRouter are used up for today. They start again at ${midnight(job.zone)}. Cloudflare’s free models did not answer either: ${state.cloud}` : `Your free messages at OpenRouter are used up for today. They start again at ${midnight(job.zone)}. Until then, pick a model under “Cloudflare, free”.` };
        if (signal.aborted || !e?.shown || !(other || (!spent && (e.again || (free && e.status === 429))))) throw e;
        msg.think = think; // thoughts that led nowhere
        const kept = msg.content.length > from;
        if (++fails > (job.painter?.asked ? 2 : other ? 12 : 2)) throw { shown: (kept ? `The model stopped ${fails} times before it finished. What was written so far is kept. ` : `No answer came after ${fails} tries. `) + (free ? (kept ? 'Free models often stop in the middle of big jobs, such as a whole website.' : 'Free models are often busy.') + ' A stronger model can do it: tap the model name at the top to choose one, or to let Automatic use paid models.' : 'Try again, or pick another model.') + ` (${body.model.split('/').pop()}: ${e.shown})` };
        if (other) {
          if (kept && msg.content.length - from > said.length) msg.before = [...(msg.before || []), msg.model || body.model];
          next = next.slice(next.indexOf(other) + 1); use(other); if (!w.steps.length) io.note('Trying another model');
        } else { io.note('The model stopped. Trying again'); await new Promise(ok => setTimeout(ok, 1000 * fails)); }
        state.use = { p, model: body.model, quick: !!body.reasoning }; state.next = next;
      }
    }
  }
  // A task on the phone takes several answers, and each should come at once. A model that has not answered after some
  // seconds gets company: the next one is asked the same, and the first to finish goes on with the task. A slow one is not
  // given up while nobody else has answered, and one that only failed for the moment is asked again, also in later steps.
  async function race(from) {
    const id = m => m.p + ' ' + m.model, me = { p, model: body.model, quick: !!body.reasoning, ...(state.use?.dark ? { dark: true } : {}) }, seen = new Set, head = msg.content.slice(0, from), thought = msg.think || '';
    const whole = [me, ...next].filter(m => !seen.has(id(m)) && seen.add(id(m)) && !state.out?.[id(m)]), errs = new Map, pictures = body.messages.some(m => Array.isArray(m.content) && m.content.some(x => x.type !== 'text'));
    const { reasoning, ...plain } = body, after = job.fast === 'own' ? 1e4 : 3500; // a model that the user chose gets more time
    let got = null, won = null, line = whole;
    for (let turn = 0; line.length && turn < 3; turn++) {
      if (turn) await new Promise((ok, no) => { const t = setTimeout(ok, line.some(m => errs.get(id(m))?.status === 429) ? 8000 * turn : 1500 * turn); signal.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });
      [got, won] = await heat(line); if (got) break;
      line = line.filter(m => passing(errs.get(id(m))));
    }
    if (!got) throw lost(whole, errs);
    // The one that answered goes on. Those that failed for the moment come last.
    const rest = whole.filter(m => m !== won && !state.out?.[id(m)]); next = [...rest.filter(m => !errs.has(id(m))), ...rest.filter(m => errs.has(id(m)))]; use(won);
    state.use = { p, model: body.model, quick: !!body.reasoning, ...(won.dark ? { dark: true } : {}) }; state.next = next; return got;

    async function heat(line) {
      const began = [], stops = line.map(() => new AbortController), dead = new Set, t0 = Date.now(); let won = -1, timer;
      const lead = i => { won = i; clearTimeout(timer); stops.forEach((c, k) => { if (k !== i) c.abort(); }); };
      const got = await new Promise((ok, no) => {
        const go = i => {
          clearTimeout(timer); if (won >= 0 || i >= line.length || signal.aborted) return;
          // No more than four at once. One that sees no pictures waits longer for those that do.
          const busy = began.length - dead.size, early = line[i].dark && busy ? t0 + 12e3 - Date.now() : 0; if (busy > 3 || early > 0) { timer = setTimeout(() => go(i), Math.max(early, 1000)); return; }
          began[i] = Date.now(); timer = setTimeout(() => go(began.length), after);
          const m = line[i], key = id(m), own = { content: '', think: '' }, show = () => { msg.content = head + own.content; io.change(); }, ways = calm(m.p);
          const its = { ...io, note() {}, signal: AbortSignal.any([signal, stops[i].signal]), change() { if (won < 0 && state.phone && own.content.length > 160) lead(i); if (won === i) show(); } };
          (async () => {
            let k = state.calm?.[key] || 0, dark = !pictures || m.dark || state.dark?.[key];
            for (;;) try { const got = await listen(m.p, { ...plain, messages: dark ? unseen(plain.messages) : plain.messages, model: m.model, ...ways[k] }, own, its, state, 60e3, 30e3); if (!got.calls.length) written(got, own, plain.tools); if (!got.calls.length && !own.content.trim()) throw { again: true, shown: 'The model sent nothing.' }; return got; }
            catch (e) {
              const s = e?.status, last = k + 1 >= ways.length; if (its.signal.aborted) throw e;
              // Many models take no pictures, or only small ones, whatever the list says. The words of the screen are enough to go on.
              if (!dark && (s === 413 || s === 415 || [400, 404, 422, 500].includes(s) && (last || /image|picture|vision|modal/i.test(e.shown || '')))) { dark = true; if (s !== 500) (state.dark ||= {})[key] = true; }
              else if ([400, 422].includes(s) && !last) (state.calm ||= {})[key] = ++k; // not every model lets its thinking be turned off
              else throw e;
            }
          })().then(got => {
            if (won >= 0 && won !== i) return;
            // Some models say that they cannot use a phone, without trying.
            if (won < 0 && !got.calls.length && !state.round && dead.size + 1 < line.length && /\b(can(no|['’])t|unable|not able|don['’]t have|do not have)\b/i.test(own.content.slice(0, 300))) throw { again: true, shown: 'The model did not try.' };
            if (won < 0) lead(i); if (own.model) msg.model = own.model; msg.think = [thought, own.think].filter(Boolean).join('') || undefined; show(); ok(got);
          }).catch(e => {
            if (signal.aborted) return no(signal.reason); if (won >= 0 && won !== i) return; // it was stopped, because another one was quicker
            if (!e?.shown) return no(e);
            dead.add(i); errs.set(key, e); if ([504, 524].includes(e.status) || e.silent) io.pace?.(m.p, m.model, 9e4); // next time, quicker ones go first
            if (!passing(e) && whole.length > 1) (state.out ||= {})[key] = true;
            if (won === i) { msg.content = head; won = -1; return ok(null); } if (dead.size >= line.length) return ok(null);
            if (dead.size >= began.length) go(began.length);
          });
        };
        signal.addEventListener('abort', () => { clearTimeout(timer); no(signal.reason); }, { once: true }); go(0);
      }).finally(() => clearTimeout(timer));
      const now = Date.now(); line.forEach((m, i) => { if (began[i] && !dead.has(i) && (i === won || now - began[i] > 5000)) io.pace?.(m.p, m.model, now - began[i]); });
      return [got, line[won]];
    }
  }
  // What to say when no model answered: the reasons of the user's own models, not only that of the last backup.
  function lost(line, errs) {
    const all = line.map(m => ({ ...m, e: errs.get(m.p + ' ' + m.model) })).filter(x => x.e), mine = all.filter(x => !/^(openrouter|cloudflare)$/.test(x.p)), some = (mine.length ? mine : all).slice(0, 3);
    if (line.length === 1 && all.length) return all[0].e;
    if (!all.length) return { shown: 'No model could go on with this task. Try again, or pick another model.' };
    if (!mine.length && all.every(x => !passing(x.e))) return { shown: `Today’s free AI is used up. It starts again at ${midnight(job.zone)}. (${all.at(-1).e.shown})` };
    return { shown: `No model answered, so the task stopped here. ${some.map(x => `${x.model.split('/').pop()}: ${x.e.shown}`).join(' ')}${mine.length && all.length > mine.length ? ' The free backup models did not answer either.' : ''}` };
  }
  // A model that asks in plain text, without the tool for it: its questions become buttons too. If that fails, the text stays.
  async function buttons() {
    const t = msg.content.trim(); if (!job.ask || job.draws || msg.err || msg.choice || msg.asks || msg.connect || msg.sent || msg.spawn || !asksUser(t)) return;
    io.note('Preparing the answers to tap');
    try {
      const j = await (await io.call(p, 'chat', { signal: AbortSignal.any([signal, AbortSignal.timeout(25e3)]), body: { model: body.model, messages: [{ role: 'user', content: FIND(t) }], stream: false, ...(body.reasoning ? { reasoning: body.reasoning } : {}) } })).json();
      if (p === 'openrouter' && j.usage?.cost) w.cost = state.cost += +j.usage.cost || 0;
      const said = j.choices[0].message.content.replace(/<think>[^]*<\/think>/, ''), c = choiceOf(JSON.parse(said.match(/\{[^]*\}/)[0]));
      if (c) { msg.choice = c; msg.content = lead(t); io.change(); }
    } catch {}
  }
  // A skill that the user names, or that clearly fits, is opened by the app itself: not every model thinks of it. When others may fit, the model is told.
  // The skill of the last answer stays at hand when it ended with a question.
  let handed = 0;
  async function know() {
    const picked = [...new Set((Array.isArray(job.picked) ? job.picked : []).filter(x => typeof x === 'string').map(kept.find).filter(Boolean))].slice(0, 3);
    if (job.fast && !picked.length || job.draws || state.round || state.kit || state.chose || !kept.skills.length) return;
    const t = job.words || '', f = fitting(kept.skills, t), was = (job.used || []).map(kept.find).filter(Boolean), one = named(kept.skills, t) || (job.answers && was.at(-1)) || (f.sure && f.list[0]);
    let l = picked.length ? [...new Set([...picked, ...(named(kept.skills, t) ? [one] : [])])] : one ? [one] : null;
    if (!l && was.length && !f.list.length && t.length < 120 && /\b(it|this|that|them|these|those|again|more)\b/i.test(t)) l = [was.at(-1)]; // it goes on with the same work
    if (!l && !job.research && job.skillUse !== 'need' && (f.list.length || isTask(t) || t.trim().split(/\s+/).length > 7)) l = await best(t);
    state.chose = true; let left = picked.length ? 60000 : 24000, n = 0;
    for (const s of l || []) {
      const x = await kept.open(s, able, n ? left : 0); if (!x || !state.kit?.includes(s.id)) continue;
      const know = able ? x : x.slice(0, left); left -= know.length; const id = `skill000${++n}`;
      if (able) { messages.push({ role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: 'use_skill', arguments: JSON.stringify({ skill: s.id }) } }] }, { role: 'tool', tool_call_id: id, content: know }); handed = messages.length; }
      else tell(`[From the app: know-how for this task, from the skill "${s.name}". Follow what fits. You have no tools in this reply, so where it names a tool, write the result yourself.]\n\n${know}`);
    }
    if (!l && able) { const m = [...new Set([...f.list, ...was])].slice(0, 3); if (m.length) tell(`[From the app: ${m.length > 1 ? 'these skills' : 'this skill'} may fit: ${m.map(s => s.id).join(', ')}. If so, open ${m.length > 1 ? 'the best one' : 'it'} with use_skill before you start.]`); }
  }
  // Asks a model which skills are best. When one is slow or busy, the next one is asked too, and the first answer counts. Null when none answers in time.
  async function best(t) {
    const q = choice(kept.skills, t, (job.texts || []).slice(2, -1).filter(Boolean).slice(-2)), end = new AbortController, sig = AbortSignal.any([signal, end.signal, AbortSignal.timeout(10e3)]);
    io.note('Choosing the best skill');
    const ask = async m => {
      const j = await (await io.call(m.p, 'chat', { signal: sig, body: { model: m.model, messages: [{ role: 'user', content: q.ask }], stream: false, ...(m.quick ? { reasoning: { effort: 'low' } } : {}) } })).json();
      if (m.p === 'openrouter' && j.usage?.cost) w.cost = state.cost += +j.usage.cost || 0;
      const l = q.read(j.choices?.[0]?.message?.content || ''); if (!l) throw 'no choice'; return l;
    };
    const line = [{ p, model: body.model, quick: !!body.reasoning }, ...next].slice(0, 4);
    try {
      const l = await new Promise((ok, no) => {
        let begun = 0, dead = 0, timer; const go = () => {
          clearTimeout(timer); if (begun >= line.length) return; const i = begun++; timer = setTimeout(go, 4000);
          ask(line[i]).then(ok, () => { if (++dead === line.length) no('none'); else if (i === begun - 1) go(); });
        };
        sig.addEventListener('abort', () => { clearTimeout(timer); no('late'); }, { once: true }); go();
      });
      return l.map(kept.find).filter(Boolean);
    } catch { if (signal.aborted) throw signal.reason; return null; } finally { end.abort(); io.note(''); }
  }
  await know();
  const most = job.code ? disk.CODING : box ? disk.ROUNDS : lim.rounds, over = () => state.stop || state.round >= (state.phone && !job.code ? 40 : state.files || job.work || apps ? Math.max(most, lim.rounds) : lim.rounds); // building a website takes many steps
  if (job.on && !able) await ahead();
  if (job.code && box) { const r = await io.files('list', { folder: job.code.folder, max: 300 }), l = r.list || []; there = l.length ? `The workspace now has ${r.files} files${r.files > l.length ? ', the first are' : ''}:\n${l.map(f => f.path.slice(job.code.folder.length + 1) + ' ' + f.size).join('\n')}` : 'The workspace is still empty.'; }
  // What is clear from the user's words is done on the phone at once, before a model has read them. Often that is all.
  const first = job.fast && apps?.instant && !state.round && !state.phone && apps.instant(job.words);
  if (first) {
    const { say, ...x } = first, r = await useApp('phone_do', x); delete state.tapped;
    if (r.off || r.done && say && !/App: Android( System)?\./.test(r.text)) { msg.content = r.off ? 'Your phone is not connected right now. Open Olad on it, tap the eye, and tap Turn on. Then ask me again.' : say; return { done: true }; }
    messages.push({ role: 'assistant', content: null, tool_calls: [{ id: 'phone0001', type: 'function', function: { name: 'phone_do', arguments: JSON.stringify(x) } }] }, { role: 'tool', tool_call_id: 'phone0001', content: r.text || r });
    if (r.shot) messages.push({ role: 'user', content: pictureOf(r) });
  }
  const made = filesDone(messages.slice(job.base)), pageTools = made ? job.pageTools.filter(t => t.function.name !== 'make_file') : job.pageTools; // this reply has its file
  // A long list of other tools makes small models slow and confuses them, so a phone task gets those only when its words ask for them.
  const slim = job.fast && !/\b(files?|folders?|pdf|docx?|documents?|slides?|code|website|github|notion|calendar|blender|remind\w*|schedul\w*|every)\b/i.test(job.words || '');
  for (; ; state.round++) {
    // One run on the server may only make so many requests, so a long job goes on in a new one. The page starts it.
    if (job.code && sent > 28 && !over()) return { calls: [], messages: messages.slice(job.base), after: [], state };
    if (job.code) shorten(messages, job.base, p === 'cloudflare' ? LEAN : FULL);
    if (able && slim) { body.tools = [...apps?.tools.filter(t => t.function.name.startsWith('phone_')) || [], ...(job.on && NEEDS_WEB.test(job.words || '') ? web.tools(job.canSearch) : []), ...(job.painter ? [paintTool(job.painter.refs, false)] : [])]; if (!body.tools.length) delete body.tools; else if (over()) body.tool_choice = 'none'; }
    else if (able) { body.tools = [...(job.on ? web.tools(job.canSearch) : []), ...(job.painter ? [paintTool(job.painter.refs, !!box)] : []), ...(box ? box.tools : []), ...(apps ? apps.tools : []), ...plans.tools, ...pageTools]; if (!body.tools.length) delete body.tools; else if (over()) body.tool_choice = 'none'; } else delete body.tools;
    const system = [sys[able ? 'tools' : 'plain'][state.guarded ? 1 : 0], there].filter(Boolean).join('\n\n');
    body.messages = system ? [{ role: 'system', content: system }, ...messages] : messages;
    io.note(!w.steps.length ? '' : /^(file|look|cmd)$/.test(w.steps.at(-1).k) ? job.code ? 'Working on it' : 'Working on the files' : w.steps.at(-1).k === 'app' ? 'Thinking' : 'Thinking about what was found');
    let got; const from = msg.content.length;
    try { got = await ask(from); }
    catch (e) {
      if (state.final && !signal.aborted) { msg.content = state.final; delete msg.err; await box?.finish(); return { done: true }; } // the website is finished, only the check was not
      const refused = !state.round && [400, 404, 413, 415, 422].includes(e?.status);
      // Not every place that runs a model takes videos the way the list says. Then it gets still frames instead, which only the page can make.
      if (refused && job.video) return { frames: true };
      // OpenRouter takes whole videos only from accounts with a balance, also for free models. Still frames need none.
      if (!state.round && e?.status === 402 && job.video) return { frames: true, broke: true };
      if (refused && body.reasoning && /reason|effort|think/i.test(e.shown || '')) { delete body.reasoning; state.round = -1; continue; }
      // The model list can be wrong about tools. Then the same message goes again without them.
      if (refused && able && /tool|function/i.test(e.shown || '')) { able = false; if (handed) { messages.splice(handed - 2, 2); handed = 0; delete state.kit; } await know(); if (job.on) await ahead(); state.round = -1; continue; }
      // The picture does not depend on a chat model. If none answers, the user's own words are used.
      const asked = job.painter?.asked;
      if (asked && e?.shown && !signal.aborted && !msg.content && !msg.err) {
        if (!state.made) { io.note('Making your picture'); msg.painted = await paint(job.painter.p, asked, io); msg.model = msg.painted.model; }
        delete msg.think; if (!w.steps.length) delete msg.web; return { done: true };
      }
      throw e;
    } finally { if (state.cost) w.cost = state.cost; }
    if (!got.calls.length || !able || over()) {
      const said = msg.content.slice(from), more = able && !over() && !got.cut && box;
      // Small models like to say that tests pass without having run them.
      if (more && job.code && state.untried && !state.told) {
        state.told = true; state.final = said.trim(); msg.content = msg.content.slice(0, from);
        messages.push({ role: 'assistant', content: said || 'The files are written.' }, { role: 'user', content: `[This is the app’s own check, not the user. You wrote or changed ${state.untried} after the last command, and did not run it.]\n\nRun the tests or the program now with run_command, and repair what fails. If it is in a language that cannot run here, do not try. Then write your final message for the user, with what really happened, without mentioning this check.` }); continue;
      }
      const seen = more ? await box.review(job.words) : null;
      if (seen) {
        state.final = said.trim(); msg.content = msg.content.slice(0, from); messages.push({ role: 'assistant', content: said || 'The files are written.' });
        messages.push({ role: 'user', content: [{ type: 'text', text: `[This is the app’s own check, not the user. It opened the website in "${seen.folder}" in a browser on a ${seen.wide ? 'computer' : 'phone'}.]\n\n${seen.text}\n\nCompare it with what the user asked for. Repair errors, missing files and what looks weak with edit_file or write_file. If nothing needs repair, leave the files alone. Then write your final message for the user, without mentioning this check.` }, ...(seen.shot ? [{ type: 'image_url', image_url: { url: seen.shot } }] : [])] });
        if (!seen.shot) messages.at(-1).content = messages.at(-1).content[0].text;
        continue;
      }
      if (!msg.content.trim() && state.final) msg.content = state.final;
      await box?.finish(); if (!got.cut) await buttons(); if (!w.steps.length) delete msg.web; return { done: true }; }
    // What the model wrote on the way ("Let me look that up") belongs with its thoughts, not in the answer.
    const said = msg.content.slice(from); msg.content = msg.content.slice(0, from);
    if (said.trim()) msg.think = [msg.think, said.trim()].filter(Boolean).join('\n\n');
    if (msg.think) msg.think += '\n\n';
    messages.push({ role: 'assistant', content: said || null, tool_calls: got.calls, ...(got.details.length ? { reasoning_details: got.details } : {}), ...(got.thought ? { thought: got.thought } : {}) });
    // The same request three times in a row leads nowhere. On the phone it can be right, such as scrolling on.
    const now = JSON.stringify(got.calls.map(c => c.function)); state.same = now === state.last ? (state.same || 0) + 1 : 0; state.last = now; if (state.same > 1 && !state.phone) state.stop = true;
    if (job.code) for (const c of got.calls) { if (c.function.name === 'run_command') delete state.untried; else if (/^(write|edit)_file$/.test(c.function.name)) { const f = /"path"\s*:\s*"([^"]+)"/.exec(c.function.arguments)?.[1] || ''; if (RUNS.test(f)) state.untried = f; } }
    const forPage = got.calls.filter(c => pageTools.some(t => t.function.name === c.function.name)), mine = got.calls.filter(c => !forPage.includes(c));
    const results = await Promise.all(mine.map(async c => {
      let x; try { x = JSON.parse(c.function.arguments || '{}'); } catch { return 'The request was not valid JSON.'; }
      if (made && c.function.name === 'make_file') { state.stop = true; return 'The file is there already. Tell the user in one short sentence that it is ready.'; }
      if (job.on && c.function.name === 'search_web' && job.canSearch && typeof x?.query === 'string' && x.query.trim()) return find(x.query.trim());
      if (job.on && c.function.name === 'open_website') return visit(x?.url, x?.design === true);
      if (job.painter && c.function.name === 'generate_picture') return make(x);
      if (apps?.has(c.function.name)) return useApp(c.function.name, x);
      const said = plans.run(c.function.name, x) || box && await box.run(c.function.name, x); if (said) return said;
      return 'There is no such tool, or something is missing in the request.';
    }));
    mine.forEach((c, i) => messages.push({ role: 'tool', tool_call_id: c.id, content: results[i].text || results[i] }));
    if (state.phone) oldScreens(messages);
    const shots = results.filter(x => x.shot), after = shots.length ? [{ role: 'user', content: shots.flatMap(pictureOf) }] : [];
    if (results.some(x => x.stop)) { // it waits for the user now
      if (!forPage.length) { const words = results.map(x => x.say).filter(Boolean); msg.content += words.length ? words.at(-1) : msg.choice && asksUser(said) ? lead(said) : said.trim(); await box?.finish(); return { done: true }; }
      state.stop = true;
    }
    if (forPage.length) return { kit: forPage.some(c => /^(run_code|draw_picture)$/.test(c.function.name)) ? await kept.kit() : [], calls: forPage, messages: messages.slice(job.base), after, state: { ...state, round: state.round + 1 } };
    messages.push(...after);
  }
}
