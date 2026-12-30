// Finds the skills that fit a task. With hundreds of them the model cannot read the whole list with every message, so it
// sees the ones that fit best and can search the rest. Used by the page and by the server.
const words = s => new Set((String(s).toLowerCase().match(/[\p{L}\p{N}+#]{2,}/gu) || []).map(w => /^posters?$/.test(w) ? 'poster' : w.length > 4 ? w.replace(/(ings?|ers?|ed|es|s)$/, '').slice(0, 9) : w));
// Words that say nothing about the kind of task.
const STOP = new Set([...words('a an the my your our his her their its me you it i we he she they us them this that these those is are was were be been do does did done don can could would should will shall may might must have has had having of for from to in on at by with without about into over after before under than then so if or and but not no yes ok okay please pls hi hello hey thanks thank what which who whom whose where when why how make made making build create write use using want need like get give go going let know tell say said see look looking show help work good better best nice well really very more most much many some any all every each other another new old one two three thing something anything someone also just only still again now today here there up down out off im ive am as skill olad put take add way same own such them')]);
// The list with the best fit first. A word that few skills have counts more.
export function rank(skills, text) {
  const want = [...words(text)].filter(w => !STOP.has(w)), has = skills.map(s => [words(`${s.id} ${s.name}`), words(s.when)]), n = {};
  for (const w of want) n[w] = has.filter(([a, b]) => a.has(w) || b.has(w)).length;
  return skills.map((s, i) => ({ s, i, n: want.filter(w => has[i][0].has(w) || has[i][1].has(w)).length, own: want.some(w => has[i][0].has(w)), p: want.reduce((p, w) => p + (n[w] ? (has[i][0].has(w) ? 2.5 : has[i][1].has(w) ? 1 : 0) * Math.log(1 + skills.length / n[w]) : 0), 0) })).sort((a, b) => b.p - a.p || a.i - b.i);
}
const line = s => `- ${s.id}: ${s.when}`;
// What the model reads about the skills. "all" is false when it has to search for the others.
export function listing(skills, text) {
  const full = skills.map(line).join('\n'); if (full.length <= 9000) return { all: true, text: full };
  const r = rank(skills, text), best = r.slice(0, 14).map(x => x.s), rest = r.slice(14).map(x => x.s); let names = '', left = rest.length;
  for (const s of rest) { if (names.length + s.id.length > 1800) break; names += (names && ', ') + s.id; left--; }
  return { all: false, text: `${best.map(line).join('\n')}\nMore: ${names}${left ? `, and ${left} others` : ''}. If none of these fits a special task, look for one with "search".` };
}

/* ---- Using them ---- */
const flat = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim(), safe = s => s.replace(/[+*?.()[\]\\^$|{}]/g, '\\$&');
// The skill that a message asks for by its name: "use the gif maker skill", "/gif-maker", "the skill called invoices".
export function named(skills, text) {
  const t = ` ${flat(String(text).slice(0, 4000))} `, first = /^\s*\/([\p{L}\p{N}-]+)/u.exec(text)?.[1];
  return skills.filter(s => {
    const n = flat(s.name); if (!n) return false; if (first && flat(first) === n) return true; const x = safe(n).replace(/ /g, ' ?');
    return new RegExp(` (${x} skill|skill (called |named )?${x}${n.includes(' ') ? `|(use|using|with|open|try) (the |my |your )?${x}` : ''}) `, 'u').test(t);
  }).sort((a, b) => b.name.length - a.name.length)[0] || null;
}
// The skills that clearly fit a message, the best first. "sure" is true when one stands out.
export function fitting(skills, text) {
  const l = rank(skills, text).filter(x => x.p >= 4 && (x.own && x.p >= 4.5 || x.n > 1)).slice(0, 3);
  return { list: l.map(x => x.s), sure: !!l[0] && l[0].own && l[0].n > 1 && l[0].p >= 8 && !(l[1]?.p > l[0].p * .6) };
}
// What a Python file of a skill offers, so that the model can use it without reading it.
const offers = f => [...f.text.matchAll(/^(?:def|class) ([a-z]\w*)(\([^)]*\))?.*\n(?:\s+"""([^\n"]*))?/gmi)].slice(0, 20).map(([, n, a = '', d]) => `${n}${a.replace(/\s+/g, ' ')}${d ? ` (${d.trim()})` : ''}`).join(', ');
const CODE = /\.(py|js|mjs|json|csv|txt|xml|svg|html?|css|ttf|md)$/i;
// Opens skills for one reply and remembers which ones. Their files then go with the code that the model runs, so it never
// has to copy them. state goes from one part of a reply to the next one. save: writes a file for the user, or nothing.
export function shelf({ skills: all, openSkill, msg, state, change, note = () => {}, save, code }) {
  const mine = new Set(all.filter(s => s.f || s.id.startsWith('my-')).map(s => flat(s.name))), skills = all.filter(s => s.f || s.id.startsWith('my-') || !mine.has(flat(s.name))); // the user's own one counts
  const texts = new Map, get = async s => { if (!texts.has(s.id)) try { texts.set(s.id, s.text !== undefined ? s : await openSkill(s)); } catch (e) { console.error(e); } return texts.get(s.id); };
  const find = n => skills.find(s => s.id === n || s.name === n) || skills.find(s => flat(s.name) === flat(n || ''));
  async function open(n, tools = true) {
    const s = typeof n === 'string' ? find(n) : n; if (!s) return ''; note(`Using the skill ${s.name}`); const x = await get(s); if (!x?.text) return 'This skill could not be opened. Go on without it.';
    if (!(msg.used ||= []).includes(s.name)) msg.used.push(s.name); state.kit = [...new Set([...(state.kit || []), s.id])].slice(-4); change();
    const l = (x.files || []).filter(f => f.path), py = l.filter(f => /\.py$/.test(f.path)); if (!l.length || !tools) return x.text;
    if (code) return `${x.text}\n\n[Files of this skill: ${l.map(f => f.path).join(', ')}. use_skill opens one with "file", and puts it into the workspace with "save_as". Then import it or run it with run_command, and never copy a script by hand.]`;
    return `${x.text}\n\n[Files of this skill: ${l.map(f => f.path).join(', ')}. use_skill opens one with "file"${save ? ', and puts it into the user’s files with "save_as", so that you only change what is needed with edit_file' : ''}. In this reply they are also in the working folder when you run Python with run_code or draw_picture.${py.length ? ` So never copy a script into your code, but import it:\n${py.map(f => `from ${f.path.split('/').pop().slice(0, -3)} import *   # ${offers(f) || 'a script'}`).join('\n')}` : ''}]`;
  }
  return {
    skills, find, open,
    async file(s, path, to) {
      const x = await get(s), f = x?.files?.find(f => f.path === path) || x?.files?.find(f => f.path.split('/').pop() === path); if (!f) return `There is no such file in this skill.${x?.files?.length ? ` It has: ${x.files.map(f => f.path).join(', ')}.` : ''}`;
      if (!to || !save) return f.text; const said = await save(to, f.text); return `${said}\nChange it with edit_file. This is its text:\n\n${f.text.slice(0, 16000)}`;
    },
    // The files that go with code: [{ name, text }].
    async kit() {
      const out = []; let room = 2e5;
      for (const id of [...(state.kit || [])].reverse()) { const s = find(id), x = s && await get(s); for (const f of x?.files || []) if (CODE.test(f.path) && !out.some(o => o.name === f.path) && (room -= f.text.length) > 0) out.push({ name: f.path, text: f.text }); }
      return out;
    },
  };
}
