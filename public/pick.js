// Olad's automatic choice: works out what kind of message this is, and which models should answer it, best first.
export const AUTO = { p: 'auto', id: 'auto', name: 'Automatic' };
const MAKE = /\b(make|build|create|design|write|code|develop|generate|clone|copy|like|same|want|need|give|exactly|fix|change|add|improve|redesign)\b/i;
const SITE = /\b(web ?sites?|web ?pages?|landing page|home ?page|web ?apps?|html|portfolio|online (store|shop)|dashboard|games?|calculator|apps?)\b/i;
const CODE = /```|\b(code|coding|program(ming)?|python|javascript|typescript|java|php|sql|css|react|node|api|function|bug|debug|script|regex|algorithm|compile[rs]?|c\+\+)\b/i;
const HARD = /\b(prove|solve|calculate|equation|integral|derivative|physics|chemistry|analy[sz]e|compare|strategy|business plan|essay|thesis|step by step|research|report|presentation|slides|power ?point|pitch deck|proposal)\b/i;
const PHOTO = /\b(photos?|photograph|realistic|pictures?|images?|pics?|paintings?|wallpapers?|art|artwork|portrait)\b/i, EXACT = /\b(charts?|graphs?|diagrams?|logos?|icons?|svg|python|code|text|flyers?|banners?)\b/i;

// page: the last reply had a web page in it. picture: the user asks for a picture.
export function kindOf(text, { deep, page, picture } = {}) {
  if (deep) return 'hard';
  if (picture) return PHOTO.test(text) && !EXACT.test(text) ? 'draw' : 'code';
  if (SITE.test(text) && MAKE.test(text)) return 'site';
  if (CODE.test(text)) return 'code';
  if (page && MAKE.test(text)) return 'site';
  return HARD.test(text) || text.length > 1500 ? 'hard' : 'chat';
}
// The same model often has a slightly different name at another service.
export const plain = id => id.toLowerCase().replace(/^.*\//, '').replace(/:.*$/, '').replace(/[._]/g, '-').replace(/-(\d{8}|\d{4}-\d\d-\d\d|latest|versatile|instant|instruct|preview|it)(?=-|$)/g, '');

/* picks: from /api/picks. need: 'image' or 'video' when the chat has them. paid: may cost credit.
   router: has an OpenRouter key. others: { service: its models } for the user's other keys, used only when paid is on. */
export function choose(picks, kind, { need = '', paid, router, others = {} }) {
  const fits = m => !need || m.sees.includes(need), out = [], add = (p, m) => { if (!out.some(x => x.p === p && x.id === m.id)) out.push({ ...m, p }); };
  const from = (pay, k) => (picks?.[pay]?.[k] || []).filter(fits);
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
