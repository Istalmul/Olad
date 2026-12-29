// Which models suit which kind of message, for Olad's automatic choice. OpenRouter publishes test scores, prices and
// how fast each model answers right now. This sorts them once, so that no page has to load the long lists.
import { SERVICES } from './services.js';
import { plain } from '../public/pick.js';

export const KINDS = ['chat', 'code', 'site', 'hard', 'phone', 'draw'];
const FRESH = 6 * 3600e3;
// good: how much good answers count against quick ones. arena: the kinds of Design Arena votes that tell. cap: the most
// dollars that a million tokens of reply may cost.
const RULES = {
  chat: { good: .6, arena: ['codecategories'], cap: 3 }, code: { good: .75, arena: ['codecategories', 'fullstack'], cap: 20 }, site: { good: .8, arena: ['website', 'fullstack'], cap: 20 },
  phone: { good: .4, arena: ['codecategories'], cap: 3 }, // many short steps, so quick answers count more
  hard: { good: .8, arena: ['codecategories'], cap: 20 }, draw: { good: .8, arena: ['image'], cap: 60 },
};
// Models that do not hold a conversation: safety filters, search helpers, and one that only picks tools.
const NOT_CHAT = /guard|safety|moderation|embed|rerank|toolcall/i;
const tiny = id => { const b = id.match(/\b(\d+(?:\.\d+)?)b\b/i); return !!b && b[1] < 8; }; // under 8 billion parameters, too weak for most messages

// all: OpenRouter's list of models. fast: their ids, quickest first.
export function rank(all, fast, now = Date.now()) {
  const byId = new Map(all.map(m => [m.id, m])), speed = new Map(fast.map((id, i) => [id, 1 - i / fast.length]));
  const paidOne = m => byId.get(m.id.replace(/:free$/, ''));
  const score = (m, k) => { const v = (m.benchmarks?.artificial_analysis ? m : paidOne(m))?.benchmarks?.artificial_analysis?.[k]; return typeof v === 'number' ? v : null; };
  const votes = (m, kinds) => { // from 0 to 1. Nearly all models are between 1000 and 1450
    const l = (m.benchmarks?.design_arena?.length ? m : paidOne(m))?.benchmarks?.design_arena || [], x = kinds.map(k => l.find(d => d.category === k && d.elo > 0)?.elo).filter(Boolean);
    return x.length ? Math.min(1, Math.max(0, (x.reduce((a, b) => a + b) / x.length - 1000) / 450)) : null;
  };
  const top = Math.max(1, ...all.map(m => score(m, 'intelligence_index') || 0));
  // How good the answers are, from 0 to 1. Many models have no scores. Then what the paid version costs is a hint, but never beats a good score.
  const quality = (m, kind) => {
    const smart = score(m, 'intelligence_index'), v = votes(m, RULES[kind].arena), think = /^(chat|hard|phone)$/.test(kind);
    if (think && smart !== null) return smart / top;
    if (v !== null) return think ? v * .7 : v;
    if (smart !== null && kind !== 'draw') return smart / top;
    return Math.min(.35, .1 + (+paidOne(m)?.pricing?.completion || 0) * 1e6 * .4);
  };
  // Names with "~" stand for another model in the list, and ":batch" models answer hours later. Other endings repeat the same model.
  const usable = all.filter(m => !/^(openrouter\/|~)/.test(m.id) && /^[^:]+(:free)?$/.test(m.id) && !NOT_CHAT.test(m.id) && !tiny(m.id) && !(m.expiration_date && Date.parse(m.expiration_date) < now + 864e5) && (m.architecture?.output_modalities || ['text']).includes('text'));
  // order: short names of all models, best first, to sort the ones that other services have too.
  const out = { free: {}, paid: {}, order: {} };
  for (const kind of KINDS) if (kind !== 'draw') out.order[kind] = [...new Set(usable.filter(m => !(m.architecture?.output_modalities || []).includes('image')).map(m => ({ s: RULES[kind].good * quality(m, kind) + (1 - RULES[kind].good) * (speed.get(m.id) ?? .3), m })).sort((x, y) => y.s - x.s).map(({ m }) => plain(m.id)))].slice(0, 250);
  for (const kind of KINDS) for (const pay of ['free', 'paid']) {
    const { good, cap } = RULES[kind], draw = kind === 'draw';
    out[pay][kind] = usable.filter(m => {
      const a = +m.pricing?.prompt, b = +m.pricing?.completion, makes = (m.architecture?.output_modalities || []).includes('image');
      if (pay === 'free' ? a !== 0 || b !== 0 : !(b > 0 && b * 1e6 <= cap)) return false;
      if (draw) return makes;
      const most = m.top_provider?.max_completion_tokens;
      return !makes && m.supported_parameters?.includes('tools') && m.context_length >= 32000 && !(!/^(chat|phone)$/.test(kind) && most && most < 8000);
    }).map(m => ({ score: good * quality(m, kind) + (1 - good) * (speed.get(m.id) ?? .3), m })).sort((x, y) => y.score - x.score).slice(0, pay === 'free' ? 12 : 30).map(({ m }) => {
      const r = m.reasoning;
      return { id: m.id, name: m.name || m.id, sees: m.architecture?.input_modalities || ['text'], makes: m.architecture?.output_modalities || ['text'], tools: !draw && true, quick: !!r && r.default_enabled !== false && (r.supported_efforts === null || !!r.supported_efforts?.includes('low')) };
    });
  }
  return out;
}
// Keeps the answer for some hours. An old answer is better than none.
export async function picks(storage) {
  const had = await storage.get('picks4');
  if (had && Date.now() - had.at < FRESH) return had.picks;
  try {
    const list = async q => { const r = await fetch(SERVICES.openrouter + '/models?limit=1000&' + q, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('models ' + r.status); return (await r.json()).data; };
    const [all, fast] = await Promise.all([list('output_modalities=all'), list('sort=latency-low-to-high').then(l => l.map(m => m.id), () => [])]);
    const now = { at: Date.now(), picks: rank(all, fast) }; await storage.put('picks4', now); return now.picks;
  } catch (e) { console.error(e); return had?.picks || null; }
}
