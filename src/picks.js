// Which models suit which kind of message, for Olad's automatic choice. OpenRouter publishes test scores, prices and
// how fast each model answers right now. This sorts them once, so that no page has to load the long lists.
import { SERVICES } from './services.js';

export const KINDS = ['chat', 'code', 'site', 'hard', 'draw'];
const FRESH = 6 * 3600e3;
// How much good answers count against quick ones, the test that tells, and the most that a million words' pieces may cost.
const RULES = {
  chat: { good: .45, test: 'intelligence_index', cap: 3 }, code: { good: .75, test: 'coding_index', cap: 20 }, site: { good: .8, test: 'coding_index', cap: 20 },
  hard: { good: .8, test: 'intelligence_index', cap: 20 }, draw: { good: .5, test: 'intelligence_index', cap: 60 },
};

// all: OpenRouter's list of models. fast: their ids, quickest first.
export function rank(all, fast, now = Date.now()) {
  const byId = new Map(all.map(m => [m.id, m])), speed = new Map(fast.map((id, i) => [id, 1 - i / fast.length]));
  const test = (m, k) => { const v = (m.benchmarks || byId.get(m.id.replace(/:free$/, ''))?.benchmarks)?.artificial_analysis?.[k]; return typeof v === 'number' ? v : null; };
  const web = m => { const l = (m.benchmarks || byId.get(m.id.replace(/:free$/, ''))?.benchmarks)?.design_arena, x = Array.isArray(l) && l.find(d => /web|html|ui/i.test(d.category || '') && d.elo > 0); return x ? x.elo : null; };
  const top = k => Math.max(1, ...all.map(m => test(m, k) || 0)), tops = { intelligence_index: top('intelligence_index'), coding_index: top('coding_index') };
  const usable = all.filter(m => !m.id.startsWith('openrouter/') && !/guard|safety|moderation|embed/i.test(m.id) && !(m.expiration_date && Date.parse(m.expiration_date) < now + 864e5) && (m.architecture?.output_modalities || ['text']).includes('text'));
  const out = { free: {}, paid: {} };
  for (const kind of KINDS) for (const pay of ['free', 'paid']) {
    const { good, test: key, cap } = RULES[kind], draw = kind === 'draw';
    out[pay][kind] = usable.filter(m => {
      const a = +m.pricing?.prompt, b = +m.pricing?.completion, makes = (m.architecture?.output_modalities || []).includes('image');
      if (pay === 'free' ? a !== 0 || b !== 0 : !(b > 0 && b * 1e6 <= cap)) return false;
      if (draw) return makes;
      const most = m.top_provider?.max_completion_tokens;
      return !makes && m.supported_parameters?.includes('tools') && m.context_length >= 32000 && !(kind !== 'chat' && most && most < 8000);
    }).map(m => {
      const elo = kind === 'site' ? web(m) : null, t = test(m, key), q = elo ? Math.min(1, Math.max(0, (elo - 800) / 600)) : t === null ? .25 : t / tops[key], s = speed.get(m.id) ?? .3;
      return { score: good * q + (1 - good) * s, m };
    }).sort((x, y) => y.score - x.score).slice(0, pay === 'free' ? 12 : 30).map(({ m }) => {
      const r = m.reasoning;
      return { id: m.id, name: m.name || m.id, sees: m.architecture?.input_modalities || ['text'], makes: m.architecture?.output_modalities || ['text'], tools: !draw && true, quick: !!r && r.default_enabled !== false && (r.supported_efforts === null || !!r.supported_efforts?.includes('low')) };
    });
  }
  return out;
}
// Keeps the answer for some hours. An old answer is better than none.
export async function picks(storage) {
  const had = await storage.get('picks');
  if (had && Date.now() - had.at < FRESH) return had.picks;
  try {
    const list = async q => { const r = await fetch(SERVICES.openrouter + '/models?limit=1000&' + q, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('models ' + r.status); return (await r.json()).data; };
    const [all, fast] = await Promise.all([list('output_modalities=all'), list('sort=latency-low-to-high').then(l => l.map(m => m.id), () => [])]);
    const now = { at: Date.now(), picks: rank(all, fast) }; await storage.put('picks', now); return now.picks;
  } catch (e) { console.error(e); return had?.picks || null; }
}
