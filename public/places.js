// Where Olad works in a connected app, such as one repository on GitHub. Olad asks for it in the chat, the user writes it,
// and it is kept with the connection ("use", and "fresh" for one that does not exist yet). Used by the page and by the server.
const PLACES = { GitHub: 'repository', Notion: 'page or database', Todoist: 'project', Linear: 'team or project', Airtable: 'base', Netlify: 'site', Cloudflare: 'website or Worker', Supabase: 'project', Neon: 'project', Sentry: 'project' };
export const placeIn = app => Object.hasOwn(PLACES, app) ? PLACES[app] : '';
export const question = app => app === 'GitHub'
  ? 'Which GitHub repository should I use? Write its name here, such as `yourname/my-website`, or paste its link.\n\nIf you do not have one yet, write `new` and a name, and I will make it.'
  : `Which ${placeIn(app)} in ${app} should I use? Write its name here, or paste its link. For a new one, write \`new\` and a name.`;
const named = (app, use, fresh) => `${fresh ? `a new ${placeIn(app)} called ` : ''}**${use.replace(/[*\\]/g, '')}**`;
// What Olad says beside the button. how: "setup" (the owner has to set up GitHub first), "token" (GitHub is not set up), or nothing.
export function signIn(app, { use, fresh } = {}, how = '') {
  const got = use ? `Got it, I will use ${named(app, use, fresh)} in ${app}. ` : '', after = ' Then I go on here by myself.';
  if (['Calendar', 'Android phone', 'Blender'].includes(app)) return `Tap the button to connect ${app === 'Calendar' ? 'your calendar' : app === 'Blender' ? 'Blender' : 'your phone'}. It shows you the steps.${after}`;
  if (app === 'GitHub' && how === 'setup') return `${got}Signing in with GitHub is not set up in Olad yet. Only you can do that, once for everyone. Tap the button, tap **Create GitHub App** on GitHub, and sign in.${after}`;
  if (app === 'GitHub' && how === 'token') return `${got}Tap the button to connect GitHub. It shows you how to make a token, which is a key that lets me in.${after}`;
  return `${got}Now tap the button and sign in to ${app}. You do this only once.${after}`;
}
export const missing = use => `I cannot find **${use.replace(/[*\\]/g, '')}** in your GitHub, or I am not allowed to use it yet.\n\nIf you have it, tap the button and allow it. If not, write \`new\` and a name and I will make it, or write the name of another repository.`;

const LINK = /(?:https?:\/\/)?(?:www\.)?github\.com[/:]([\w-]{1,39})\/([\w.-]{1,100})\S*/i, FULL = /(?:^|[\s"'`(“])@?([a-z\d][a-z\d-]{0,38})\/([\w.-]{1,100})(?=$|[\s"'`),!?”])/i;
const tidy = s => s.replace(/\.git$/i, '').replace(/[.,!?]+$/, '');
const repoIn = t => { const m = LINK.exec(t) || FULL.exec(t); return m && tidy(m[2]) ? { use: `${m[1]}/${tidy(m[2])}`, was: m[0] } : null; };
const NEW = /\b(new|create|make)\b/i, NOT = /^(no|nope|not|cancel|stop|never ?mind|yes|yeah|ok|okay|sure|any|all|none|idk|i do ?n[o']?t|don'?t|whatever|hi|hey|hello|why|what|how|where|who|which|when|can|could|wait|thanks?|you)\b/i;
const LEAD = /^(it'?s|it is|its|please|pls|use|with|in|on|to|put it|save it|this one|my|the|a|an|new|create|make|one|repo|repository|project|page|site|website|database|base|team|worker|name|named|called|is|that is|for me|and|call it|name it)(?=[\s:]|$)[\s:]*/i;
// Reads the user's answer to the question. Gives nothing when it is something else, and then the model answers.
// folder: the name for a new repository when the user only writes "new".
export function answerOf(app, text, folder = '') {
  let t = text.trim(); if (!t || t.length > 200 || /\n/.test(t) || t.endsWith('?')) return null; const fresh = NEW.test(t);
  if (app === 'GitHub') { const r = repoIn(t); if (r) return { use: r.use, ...(fresh ? { fresh } : {}) }; }
  if (NOT.test(t)) return null;
  while (LEAD.test(t)) t = t.replace(LEAD, ''); t = t.replace(/^["'`“]+|["'`”.!,]+$/g, '').trim();
  if (app !== 'GitHub') return t && t.length <= 120 && t.split(/\s+/).length <= 8 ? { use: t, ...(fresh ? { fresh } : {}) } : null;
  const words = (t || (fresh ? folder : '')).split(/\s+/).filter(Boolean); if (!words.length || words.length > (fresh ? 4 : 1)) return null;
  const use = tidy(words.join('-')); return /^[\w.-]{1,100}$/.test(use) ? { use, ...(fresh ? { fresh } : {}) } : null;
}
// "Connect it to my GitHub": the app that such a message names. Longer wishes go to the model.
export function wantedApp(text, apps) {
  let t = text.trim(); if (t.length > 250 || /\n/.test(t)) return null; const r = repoIn(t); if (r) t = t.replace(r.was, r.was.includes('github.com') ? ' GitHub ' : ' ').trim();
  const names = [...apps].sort((a, b) => b.length - a.length).map(n => n.replace(/^Android phone$/, '(?:android )?phone').replace(/^GitHub$/, 'git ?hub'));
  const m = new RegExp(`^\\W*(?:(?:please|pls|now|ok|okay|so|and|then|hey|olad|can|could|will|would|you|i|want|need|to|let'?s|help|me|also|kindly)[\\s,]+)*(?:connect|link|hook up)\\s+(?:[\\w'’-]+\\s+){0,6}?(${names.join('|')})(?:\\s+(?:git ?hub|account|app|repo|repository|profile|to|you|please|pls|now|too|also|for me))*\\W*$`, 'i').exec(t); if (!m) return null;
  const said = m[1].toLowerCase().replace(/^git hub$/, 'github'), app = apps.find(n => n.toLowerCase() === said || n === 'Android phone' && /phone$/.test(said));
  return app ? { app, ...(r && app === 'GitHub' ? { use: r.use, ...(/\bnew\b/i.test(t) ? { fresh: true } : {}) } : {}) } : null;
}
// Did the user write this name? Models like to make one up.
export const wasSaid = (use, texts) => { const all = texts.join('\n').toLowerCase(), n = use.toLowerCase(); return all.includes(n) || n.includes('/') && all.includes(n.split('/').pop()); };
