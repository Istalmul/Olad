// Olad's automatic choice: works out what kind of message this is, and which models should answer it, best first.
export const AUTO = { p: 'auto', id: 'auto', name: 'Automatic' };
const MAKE = /\b(make|build|create|design|write|code|develop|generate|clone|copy|like|same|want|need|give|exactly|fix|change|add|improve|redesign)\b/i;
const SITE = /\b(web ?sites?|web ?pages?|landing page|home ?page|web ?apps?|html|portfolio|online (store|shop)|dashboard|games?|calculator|apps?)\b/i;
const CODE = /```|\b(code|coding|program(ming)?|python|javascript|typescript|java|php|sql|css|react|node|api|function|bug|debug|script|regex|algorithm|compile[rs]?|c\+\+)\b/i;
const HARD = /\b(prove|solve|calculate|equation|integral|derivative|physics|chemistry|analy[sz]e|compare|strategy|business plan|essay|thesis|step by step|research|report|presentation|slides|power ?point|pitch deck|proposal)\b/i;
const PHOTO = /\b(photos?|photograph|realistic|pictures?|images?|pics?|paintings?|wallpapers?|art|artwork|portrait)\b/i, EXACT = /\b(charts?|graphs?|diagrams?|logos?|icons?|svg|python|code|text|flyers?|banners?)\b/i;

// phone: a task on the user's phone. page: the last reply had a web page in it. picture: the user asks for a picture.
export function kindOf(text, { deep, page, picture, phone } = {}) {
  if (phone && !deep) return 'phone';
  if (deep) return 'hard';
  if (picture) return PHOTO.test(text) && !EXACT.test(text) ? 'draw' : 'code';
  if (SITE.test(text) && MAKE.test(text)) return 'site';
  if (CODE.test(text)) return 'code';
  if (page && MAKE.test(text)) return 'site';
  return HARD.test(text) || text.length > 1500 ? 'hard' : 'chat';
}
// Work on the user's phone, for those who connected it: many small steps, where a quick model matters most.
const PHONE = /\b(phone|screen|android|apps?|whats ?app|youtube|tik ?tok|instagram|facebook|messenger|telegram|snapchat|twitter|spotify|gmail|chrome|maps|play ?store|contacts|camera|gallery|settings|alarm|clock|sms|jumia)\b/i, DO = /\b(open|launch|start|go to|use|tap|click|press|scroll|swipe|type|send|call|play|search|find|check|look|read|reply|message|turn (on|off)|set|close|stop|go back)\b/i;
export const onPhone = text => PHONE.test(text) && DO.test(text) && !/\b(build|create|design|code|develop|websites?|web ?pages?|web ?apps?|html|logo|write me)\b/i.test(text);
// Services with models that are free with a key, checked 2026-12-29, best first. sees: understands pictures.
// always: these models cost nothing in any account. The others are free only while the account has no billing, so the owner turns them on.
export const SPARE = {
  google: { about: 'Free while billing is off in your Google project. Google may use what is written there to improve its products.', models: [{ id: 'gemini-3.8-flash', sees: true }, { id: 'gemini-3.6-flash', sees: true }, { id: 'gemini-3.5-flash-lite', sees: true }] },
  zai: { always: true, about: 'Its Flash models are free.', models: [{ id: 'glm-4.7-flash' }, { id: 'glm-4.6v-flash', sees: true }, { id: 'glm-4.5-flash' }] },
  groq: { about: 'Free while there is no card in your Groq account. About 100 messages a day for each model, and only short chats.', models: [{ id: 'openai/gpt-oss-120b' }, { id: 'qwen/qwen3.8-27b' }, { id: 'openai/gpt-oss-20b' }] },
};
// on: the services that may be used this way. need: the chat has pictures. Gives the models in the order to try them.
export const spares = (on, need) => Object.entries(SPARE).filter(([p]) => on.includes(p)).flatMap(([p, s]) => s.models.filter(m => !need || m.sees).map(m => ({ p, m: m.id })));
export const isSpare = (p, id) => !!SPARE[p]?.models.some(m => m.id === id);
export const blind = (p, id) => SPARE[p]?.models.some(m => m.id === id && !m.sees) || false;
// The same model often has a slightly different name at another service.
export const plain = id => id.toLowerCase().replace(/^.*\//, '').replace(/:.*$/, '').replace(/[._]/g, '-').replace(/-(\d{8}|\d{4}-\d\d-\d\d|latest|versatile|instant|instruct|preview|it)(?=-|$)/g, '');

// Sorts the models that the owner tested, best first for this kind of message. A model without scores comes after the
// others: the ones made for code first when code is asked, then the bigger ones, as far as the names tell.
export function best(models, picks, kind, need = '') {
  const l = picks?.order?.[kind] || picks?.order?.[kind === 'phone' ? 'chat' : kind] || [], big = id => Math.max(0, ...[...id.matchAll(/(\d+(?:\.\d+)?)b\b/gi)].map(m => +m[1]));
  const slow = m => kind === 'phone' && m.ms > 5000 ? 2e4 : kind === 'phone' && m.tools === false ? 4e4 : 0;
  const at = m => { const i = l.indexOf(plain(m.id)); return i >= 0 ? i : 1e4 - Math.min(big(m.id), 2000) - (/^(code|site)$/.test(kind) && /cod(e|er|ing)\b/i.test(m.id) ? 3000 : 0); };
  return models.filter(m => !need || m.sees.includes(need)).map(m => [at(m) + slow(m), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}

/* picks: from /api/picks. need: 'image' or 'video' when the chat has them. paid: may cost credit.
   router: has an OpenRouter key. others: { service: its models } for the user's other keys, used only when paid is on. */
export function choose(picks, kind, { need = '', paid, router, others = {} }) {
  const fits = m => !need || m.sees.includes(need), out = [], add = (p, m) => { if (!out.some(x => x.p === p && x.id === m.id)) out.push({ ...m, p }); };
  const from = (pay, k) => (picks?.[pay]?.[k] || picks?.[pay]?.[k === 'phone' ? 'chat' : k] || []).filter(fits);
  const collect = (pay, k) => { for (const m of from(pay, k)) {
    if (pay === 'paid') for (const p in others) { const same = others[p].find(x => plain(x.id) === plain(m.id)); if (same) add(p, { ...m, ...same, sees: same.sees, tools: m.tools, quick: false }); }
    if (router) add('openrouter', m);
  } };
  if (paid) collect('paid', kind);
  if (router && (!paid || !out.length)) collect('free', kind);
  // Without a model that draws photos, a good one draws with code.
  if (!out.length && kind === 'draw') return choose(picks, 'code', { need, paid, router, others });
  return out.slice(0, 3);
}
