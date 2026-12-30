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
// Apps that people name, with the address of their search where a link opens it.
const APPS = {
  YouTube: 'https://www.youtube.com/results?search_query=', Google: 'https://www.google.com/search?q=', Chrome: 'https://www.google.com/search?q=', 'Play Store': 'https://play.google.com/store/search?c=apps&q=', Maps: 'https://www.google.com/maps/search/?api=1&query=', Spotify: 'https://open.spotify.com/search/', TikTok: 'https://www.tiktok.com/search?q=', Facebook: 'https://www.facebook.com/search/top?q=', X: 'https://x.com/search?q=', Jumia: '',
  WhatsApp: '', Instagram: '', Messenger: '', Telegram: '', Snapchat: '', Threads: '', LinkedIn: '', Pinterest: '', Discord: '', Gmail: '', Messages: '', Phone: '', Contacts: '', Camera: '', Gallery: '', Photos: '', Files: '', Settings: '', Clock: '', Calendar: '', Calculator: '', Netflix: '', Boomplay: '', Audiomack: '', Truecaller: '',
  ChatGPT: '', Gemini: '', Claude: '', Copilot: '', DeepSeek: '', Grok: '', Perplexity: '', 'Meta AI': '', Canva: '', CapCut: '', Picsart: '', Lightroom: '', Snapseed: '', Photoroom: '', Remini: '', InShot: '', TradingView: '', 'MetaTrader 5': '', 'MetaTrader 4': '', Exness: '', Deriv: '',
};
const ALIAS = { yt: 'YouTube', 'you tube': 'YouTube', browser: 'Chrome', 'google chrome': 'Chrome', 'google play': 'Play Store', playstore: 'Play Store', 'google maps': 'Maps', 'tik tok': 'TikTok', twitter: 'X', 'whats app': 'WhatsApp', ig: 'Instagram', insta: 'Instagram', fb: 'Facebook', 'chat gpt': 'ChatGPT', chatgbt: 'ChatGPT', 'chat gbt': 'ChatGPT', 'trading view': 'TradingView', mt5: 'MetaTrader 5', mt4: 'MetaTrader 4', metatrader: 'MetaTrader 5', 'cap cut': 'CapCut', 'google photos': 'Photos', sms: 'Messages' };
const KNOWN = new Map([...Object.keys(APPS).map(n => [n.toLowerCase(), n]), ...Object.entries(ALIAS)]), NAMED = [...KNOWN.keys()].sort((a, b) => b.length - a.length).join('|');
const PHONE = /\b(phone|screen|android|apps?|whats ?app|youtube|tik ?tok|instagram|facebook|messenger|telegram|snapchat|twitter|spotify|gmail|chrome|maps|play ?store|contacts|camera|gallery|settings|alarm|clock|sms|jumia)\b/i, DO = /\b(open|launch|start|go to|use|tap|click|press|scroll|swipe|type|send|call|play|search|find|check|look|read|reply|message|turn (on|off)|set|close|stop|go back)\b/i;
// "in Canva", "on my phone", "analyze my trading app": the work is in an app, also when it is making or changing something.
const WITHIN = new RegExp(`\\b(in|on|with|using|use|open|check|analy[sz]e|look at|read)\\s+(the\\s+|my\\s+)?((${NAMED})\\b(?!\\s+(api|clone|website|page))|(\\w+\\s+){0,2}app\\b|(phone|screen)\\b)`, 'i'), WORK = /\b(edit|design|draw|crop|make|create|write|analy[sz]e|analysis|reply|respond|answer|tell|check|read|what|post|add|remove|change|look|find|send|open)\b/i;
const BUILDS = /\b(build|code|develop|websites?|web ?pages?|web ?apps?|html|essay|article|poem)\b/i;
export const onPhone = text => !BUILDS.test(text) && (PHONE.test(text) && DO.test(text) && !/\b(create|design|logo|write me)\b/i.test(text) || WITHIN.test(text) && WORK.test(text));
// Work where the words on the screen are not enough: photos, designs, charts. Then only models that see pictures can help.
export const byEye = text => /\b(photos?|pictures?|images?|videos?|selfie|edit|crop|design|flyer|poster|draw|charts?|graphs?|candles?|trading|trades?|forex|canva|capcut|picsart|lightroom|snapseed|photoroom|remini|inshot|tradingview|trading view|metatrader|mt[45]|exness|deriv|looks? like|colou?rs?)\b/i.test(text);

// Words that point at something on the screen, so what to search for has to be read there first.
const POINTS = /\b(this|that|these|those) (word|phrase|sentence|name|song|thing|person|man|woman|place|product|text)s?$|\bthe (word|phrase|sentence|text)$|(^|\b(of|is|are|about|does|do|for) )(it|this|that|these|those)( means?)?$/i;
export const points = text => POINTS.test(String(text || '').replace(/[\s.!?]+$/, ''));

const PLAIN = /^(Phone|X|Photos|Files|Messages|Camera|Settings|Calendar|Clock|Google|Threads|Contacts|Gallery|Maps|Claude|Chrome)$/; // words that also mean something else

/* What the phone can start with before any model has answered. Gives { steps, goal, behind } for phone_do, and "say" when
   that is all the user asked for, so that no model is needed. Null when the message is not clear enough. */
export function instant(text) {
  let t = String(text || '').replace(/\s+/g, ' ').replace(/[.!\s]+$/, '').trim(); if (!t || t.length > 400) return null;
  const polite = /^(hey|hi|hello|ok(ay)?|please|pls|olad|now|just|can you|could you|will you|i want you to|i need you to|help me( to)?|go and|use my phone (to|and)|on my phone)\b[, ]*/i; while (polite.test(t)) t = t.replace(polite, '');
  if (/^(how|why|what|when|where|who|is|are|do|does|did|should|which|if)\b/i.test(t) || /\b(don['’]?t|do not|never|without opening)\b/i.test(t) || /\b(tomorrow|tonight|every (day|morning|evening|hour|week)|later|at \d{1,2}([:.]\d\d)? ?(am|pm)?|in \d+ (minutes?|hours?))\b/i.test(t)) return null;
  t = t.replace(/[, ]+(please|pls|for me|now|on (my|the) phone)$/i, '').replace(/[, ]+(please|pls|for me|now|on (my|the) phone)$/i, '').trim();
  const app = s => KNOWN.get(s.toLowerCase().replace(/^(the|my) /, '').replace(/ app$/, '').trim()), behind = /\b(tell me|let me know|come back|whether|has .{1,40} replied|summar\w+|what (it|they|he|she) (says?|said))\b/i.test(t);
  const A = `(?:the |my )?(?:${NAMED})(?: app)?`, more = /,? (?:and then|and|then) (?=(?:open|click|tap|press|play|tell|send|let|show|give|pick|choose|select|subscribe|like|share|save|download|read|come|reply|write|copy|scroll|watch|buy|add|summari[sz]e|compare|find out)\b)/i;
  const look = (name, q) => {
    let [query, ...rest] = q.split(more); query = query.replace(/^(for|up)\s+/i, '').replace(/^["“'‘](.*)["”'’]$/, '$1').trim(); const to = APPS[name]; if (!query || points(query)) return null;
    if (!to) return { steps: [{ action: 'open_app', app: name }], goal: `Open ${name}`, behind };
    return { steps: [{ action: 'open_link', url: to + encodeURIComponent(query) }], goal: `Search ${name} for ${query}`.slice(0, 150), behind, ...(rest.length || behind ? {} : { say: `${name} is open with the results for “${query}”.` }) };
  };
  let m;
  if (m = t.match(new RegExp(`^(?:open|launch|start|go to|use) (${A})(?:,? (?:and then|and|then|to)|,) (?:search|look|find)(?: for| up)? (.+)$`, 'i'))) return look(app(m[1]), m[2]);
  if (m = t.match(new RegExp(`^(?:search|look up|look for|find)(?: for)? (.+?) (?:on|in|with|using) (${A})$`, 'i'))) return look(app(m[2]), m[1]);
  if (m = t.match(new RegExp(`^search (${A}) for (.+)$`, 'i'))) return look(app(m[1]), m[2]);
  if (m = t.match(new RegExp(`^(?:play|watch) (.+?) (?:on|in) (youtube|spotify)$`, 'i'))) { const { say, ...x } = look(app(m[2]), m[1]) || {}; return x.steps ? x : null; }
  if (/^(go )?(to )?(the |my )?home ?(screen)?$/i.test(t) && /home/i.test(t)) return { steps: [{ action: 'home' }], goal: 'Go to the home screen', say: 'Your phone is on the home screen.' };
  if (/^go back$/i.test(t)) return { steps: [{ action: 'back' }], goal: 'Go back', say: 'Went back.' };
  if (m = t.match(/^scroll (down|up)$/i)) return { steps: [{ action: 'swipe', direction: m[1].toLowerCase() }], goal: `Scroll ${m[1].toLowerCase()}`, say: `Scrolled ${m[1].toLowerCase()}.` };
  if (/^(open|show|check|read)( me)? (my |the )?notifications$/i.test(t)) return { steps: [{ action: 'notifications' }], goal: 'Open the notifications', behind: false, ...(/^open/i.test(t) ? { say: 'Your notifications are open.' } : {}) };
  // The whole message is "open" and a name, which may be an app that is not in the list above.
  if ((m = t.match(/^(?:open|launch) (?:the |my )?([\p{L}\p{N}][\p{L}\p{N}+&' -]{0,30}?)(?: app)?$/iu)) && m[1].split(' ').length < 4 && !/\b(and|then|to|new|chat|file|files? .*|project|link|website|page|account|it|this|that|image|picture|document|trading)\b/i.test(m[1])) { const name = app(m[1]) || m[1]; return { steps: [{ action: 'open_app', app: name }], goal: `Open ${name}`, say: `${name} is open.` }; }
  // Asking another AI, or reading something, where the name can only be the app: the app is opened, and a model goes on from there.
  if (m = t.match(new RegExp(`^(?:open|launch|start|go to|use|ask|check|read|look at) (${A})(?=[ ,:]).+$`, 'i'))) { const name = app(m[1]); return PLAIN.test(name) ? null : { steps: [{ action: 'open_app', app: name }], goal: `Open ${name}`, behind: behind || /^(ask|check|read)\b/i.test(t) }; }
  if (onPhone(t) && (m = t.match(new RegExp(`\\b(?:on|in|with|using) (${A})(?=$|[ ,:.])`, 'i')))) { const name = app(m[1]); return PLAIN.test(name) ? null : { steps: [{ action: 'open_app', app: name }], goal: `Open ${name}`, behind: behind || /^(ask|check|read)\b/i.test(t) }; }
  return null;
}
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
  const slow = m => kind !== 'phone' ? 0 : m.tools === false ? 4e4 : m.ms > 5000 || !m.ms && (big(m.id) > 200 || /\b(ultra|pro|max|large|reasoning|thinking|preview)\b/i.test(m.id) && !/\b(nano|lightning|flash)\b/i.test(m.id)) ? 2e4 : m.ms > 0 && m.ms < 2000 || !m.ms && /\b(flash|lightning|mini|nano|small|turbo|instant|fast|lite)\b/i.test(m.id) ? -100 : 0; // without a measured time, the name tells
  const at = m => { const i = l.indexOf(plain(m.id)); return i >= 0 ? i : 1e4 - Math.min(big(m.id), 2000) - (/^(code|site)$/.test(kind) && /cod(e|er|ing)\b/i.test(m.id) ? 3000 : 0); };
  const weak = m => kind === 'phone' && need && big(m.id) > 0 && big(m.id) < 20 ? 15e3 : 0; // small models misread charts and miss buttons in a picture
  return models.filter(m => !need || m.sees.includes(need)).map(m => [at(m) + slow(m) + weak(m), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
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
