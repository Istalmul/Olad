// What the user says or writes to the Olad Phone app (android/, Voice.java). The phone has only its code and no login, so these replies use
// the owner's keys, and nothing of them is stored: the answer goes to the phone over its bridge, to be shown or read aloud.
import { best, byEye, kindOf, onPhone, instant, points } from '../public/pick.js';
import { outside } from '../public/web.js';
import { clock } from '../public/when.js';
import { hear as whisper } from './workersai.js';

const BACKUP = { p: 'cloudflare', m: '@cf/google/gemma-4-26b-a4b-it' }, SHARED = 'olad-shared';
const MAKE = /\b(make|build|create|design|write|code|develop|generate|draw)\b/i, THING = /\b(web ?sites?|web ?pages?|landing page|web ?apps?|pdf|documents?|word file|presentation|slides|power ?point|pictures?|images?|logos?|flyers?|posters?)\b/i;
const OPEN = /\b(the|this|that|my) (pictures?|images?|photos?)\b/i, DRAW = /^(please |can you )?draw (me )?an? /i; // a picture that is there already is changed in its own app
const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const PIC = /^[\w+/=]{1000,2000000}$/, READ = /\b(messages?|chats?|repl(y|ies|ied)|texted)\b/i;
export const goodId = id => /^[a-z0-9]{16,40}$/.test(id || '');
// Websites, files and pictures belong to a chat with the user's login, so those words go to Olad's page.
export const forPage = words => !instant(words) && !onPhone(words) && (kindOf(words) === 'site' || DRAW.test(words) || MAKE.test(words) && THING.test(words) && !OPEN.test(words));

// "Google the meaning of ephemeral" opens Google right away. "Google that word" has to be read on the screen first.
export function search(words) {
  const m = words.replace(/^((please|can you|could you|just|go and)\b[, ]*)+/i, '').match(/^(?:do a |go to |open )?google(?: search)?(?: and search)?(?: for| about)?[,: ]+(.+?)[\s.!?]*$/i);
  return m && !points(m[1]) && !/^(play|maps|drive|photos|docs|chrome|calendar|translate|pay|lens|meet|sheets|home|assistant|app)\b/i.test(m[1]) ? `search Google for ${m[1]}` : words;
}
// The job for src/run.js. cfg: from Shared.forWriting. x: { id, words, past, zone, aloud, typed, screen }
// screen: what the phone showed when the user asked about it, { text, picture }, so that the first model can answer at once.
export function spoken(x, code, cfg) {
  const words = search(str(x.words, 2000)), seen = str(x.screen?.text, 12000), shot = seen && PIC.test(x.screen.picture || '') && !(READ.test(words) && seen.split('\n').length > 5) ? x.screen.picture : '', eye = !!shot || byEye(words), zone = (() => { try { clock(x.zone); return x.zone; } catch { return 'UTC'; } })();
  const ready = (cfg.models || []).filter(m => (!m.pay || cfg.paid) && (m.p === 'cloudflare' || cfg.keys[m.p]?.length)), see = eye ? ready.filter(m => m.sees?.includes('image')) : [];
  const blind = see.length ? best(ready.filter(m => !m.sees?.includes('image')), null, 'phone').slice(0, 3).map(m => ({ p: m.p, m: m.id, dark: true })) : []; // they go on with the words of the screen when none that sees pictures answers
  const line = [...best(shot || see.length ? see : ready, null, 'phone', eye && see.length ? 'image' : '').slice(0, 5).map(m => ({ p: m.p, m: m.id })), ...blind, BACKUP].filter((m, i, l) => l.findIndex(o => o.p === m.p && o.m === m.m) === i);
  const past = (Array.isArray(x.past) ? x.past : []).slice(-6).flatMap(t => [{ role: 'user', content: str(t?.u, 600) }, { role: 'assistant', content: str(t?.a, 1200) }]).filter(m => m.content);
  const how = x.typed ? 'The user writes to you in the Olad Phone app on their Android phone, in a bar over the app that they are in.' : 'The user talks to you by voice through the Olad Phone app on their Android phone, and speech recognition wrote down their words, so some may be misheard.';
  const sys = `${how} Your reply is ${x.aloud ? 'read aloud to them' : 'shown to them on a small card over the app that they are in'}. You have tools that see and use this phone. It is now ${clock(zone)} (${zone}).`;
  const ask = seen ? `${words}\n\n[The app added what the phone showed when the user asked this${shot ? ', with a picture' : ''}.]\n${outside(seen, 'an app on the user’s phone')}` : words;
  const messages = [...past, { role: 'user', content: shot ? [{ type: 'text', text: ask }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + shot } }] : ask }], [first, ...next] = line;
  return {
    p: first.p, model: first.m, next: next.map(m => ({ p: m.p, model: m.m, ...(m.dark ? { dark: true } : {}) })), keys: Object.fromEntries(line.map(m => [m.p, [m.p === 'cloudflare' ? 'workers-ai' : SHARED]])),
    messages, base: messages.length, sys: { tools: [sys, sys], plain: [sys, sys] }, sees: line.slice(0, -1).every(m => m.dark || ready.find(r => r.p === m.p && r.id === m.m)?.sees?.includes('image')) ? ['text', 'image'] : ['text'],
    able: true, on: false, fast: true, look: eye, words, guarded: !!seen, texts: [...past.filter(m => m.role === 'user').map(m => m.content), words], links: [], pageTools: [], chat: x.id, skills: [], offers: [], linked: {}, how: '', asked: [], folders: [], got: [],
    apps: [{ k: 'phone', id: 'phone', token: code, name: 'Android phone' }], zone, voice: true, bring: {}, msg: { content: '', n: 1 },
  };
}
// Turns a short recording into words, for phones that cannot do it themselves.
export async function hear(env, x) {
  if (typeof x.wav !== 'string' || !/^[\w+/=]{100,700000}$/.test(x.wav)) return { error: 'request' };
  const r = await whisper(env, x.wav, /^[a-z]{2}$/.test(x.lang) ? x.lang : '');
  return r.spent ? { code: 'spent', error: '“Hey Olad” can’t hear you now, because today’s free amount for speech is used up. Tap the microphone beside the eye instead.' } : r.failed ? { code: 'failed', error: 'Olad’s speech service did not answer. Tap the microphone beside the eye instead.' } : { text: r.text };
}
