// Tools for bigger work: a list of steps the user can follow, a question with buttons, skills, and what belongs to projects.
// They only fill in the reply (msg), so they work on the server while the page is closed.
import { DAYS, good, next, clock } from './when.js';
import { choiceOf, join, parts } from './question.js';
import { listing, rank } from './know.js';
import { placeIn, question, signIn, wasSaid } from './places.js';
const text = d => ({ type: 'string', description: d }), tool = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
const STEPS = tool('show_steps', 'Show the user the steps of a bigger task, and how far you are. Call it at the start, and again with all steps when some are done. Not for simple questions.', { steps: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, state: { type: 'string', enum: ['done', 'now', 'next'] } }, required: ['text', 'state'] } } }, ['steps']);
const ASK = tool('ask_choice', 'Ask the user something before you go on. They see each question with answers to tap, and a field for their own words. Whenever you need to know something from the user, such as what they want, a style or which parts, ask with this tool and not in the text of your reply. Put everything you need to know in one call, then stop and wait.', { questions: { type: 'array', description: '1 to 4 questions, the most important first', items: { type: 'object', properties: { question: text('One short question about one thing'), options: { type: 'array', description: '2 to 6 answers, the best one first. Leave out "Other".', items: { type: 'object', properties: { label: text('A few words'), about: text('Only if needed: what it means, in one short sentence') }, required: ['label'] } }, many: { type: 'boolean', description: 'True when the user may choose several answers' } }, required: ['question', 'options'] } } }, ['questions']);
const NOTE = tool('save_note', 'Save something that later chats of this project need to know: a decision, a fact, how the user wants things. One or two sentences.', { note: text('The note') }, ['note']);
const CHAT = tool('start_chat', 'Start another chat in this project that works on its own on one part of the task, at the same time as this one. It knows the project but not this chat, so give it everything it needs. At most 3 for each message. Only for parts that do not depend on each other.', { title: text('A short name'), task: text('The complete task') }, ['title', 'task']);
const DATE = tool('add_to_calendar', 'Give the user a card that puts an event in their own calendar with one tap.', { title: text('Name of the event'), start: text('Local time, such as 2027-01-15T14:30, or only the day for the whole day'), end: text('Default one hour later'), place: text('Where'), notes: text('More about it') }, ['title', 'start']);
const TASK = now => tool('schedule_task', `Give the user a card that sets up a task you do by yourself later or again and again, while they are away. It is now ${now}.`, { name: text('A few words'), task: text('The complete task, as a message to you. You will not know this chat then.'), every: { type: 'string', enum: ['once', 'hour', 'day', 'work', 'week', 'month'], description: 'work: Monday to Friday' }, time: text('Local time, such as 08:00'), date: text('Only for once: the day, such as 2027-01-15'), day: text('For week: the name of the day. For month: 1 to 31') }, ['name', 'task', 'every', 'time']);
const LINK = names => tool('connect_app', `Connect one of the user's apps to you, or change which repository, project or page you use in it. Use it when a task needs an app that is not connected yet. You can connect: ${names.join(', ')}. The app asks the user what is missing and shows the button to sign in. Afterwards you get its tools.`, { app: { type: 'string', enum: names }, place: text('Only if the user named it: the repository on GitHub as owner/name, or the project, page or site in another app. Never guess it.'), new_place: { type: 'boolean', description: 'true when the user wants it to be made' } }, ['app']);
const ADD = tool('add_skill', 'Give the user a card to add skills to you: from GitHub, or a new one that you wrote for them. A skill is a folder with a SKILL.md. For a new one, first save it with write_file as my-skill/SKILL.md, which starts with ---, the lines name: and description: (when to use it), and ---.', { link: text('The GitHub link that the user gave: a repository or a folder'), folder: text('Instead of a link: the folder in the user’s files, such as my-skill') }, []);
const cut = (s, n) => String(s ?? '').trim().slice(0, n);

// kept: the skills and what was opened of them (shelf in know.js). words: what the user asks for, to find the skills that fit. work: this is a bigger task. ask: the user is there to answer questions. project: the chat is in a project. helper: it was started by another chat.
export function plan({ msg, kept, work, ask, project, helper, dates, plans, zone, offers = [], linked = {}, asked = [], how = '', texts = [], words = '', skill, change }) {
  const { skills } = kept;
  const know = listing(skills, words), extra = skills.some(s => s.files !== undefined || s.f);
  const SKILL = tool('use_skill', `Read know-how for a kind of task before you start on it. Whenever one of these fits, open the best one first, without being asked:\n${know.text}`, { skill: know.all ? { type: 'string', enum: skills.map(s => s.id) } : text('The name of the skill, as in the list'), ...(extra ? { file: text('Only to open one of the files that belong to the skill'), save_as: text('Only together with "file": copies that file into the user’s files under this path, such as my-app/index.html') } : {}), ...(know.all ? {} : { search: text('Instead of a name: a few English words about the task, to find other skills') }) }, know.all ? ['skill'] : []);
  const DO = {
    show_steps({ steps }) {
      const l = (Array.isArray(steps) ? steps : []).slice(0, 20).map(s => ({ t: cut(s?.text ?? s, 160), s: ['done', 'now'].includes(s?.state) ? s.state : 'next' })).filter(s => s.t); if (!l.length) return 'Give the list of steps.';
      msg.steps = l; change(); return 'The user sees the steps. Go on with the work.';
    },
    ask_choice(x) {
      const c = choiceOf(x); if (!c) return 'Give each question at least two options.';
      msg.choice = join([...(msg.choice ? parts(msg.choice) : []), ...parts(c)].slice(0, 4)); change(); return { stop: true, text: 'The user sees the questions with buttons. Stop here. Do not repeat the questions or the options.' };
    },
    add_to_calendar({ title, start, end, place, notes }) {
      const ok = s => /^\d{4}-\d\d-\d\d(T\d\d:\d\d)?/.exec(String(s || ''))?.[0]; if (!cut(title, 200) || !ok(start)) return 'Give a title, and the start as 2027-01-15T14:30.';
      if ((msg.dates ||= []).length > 9) return 'That is enough for one reply.'; msg.dates.push({ title: cut(title, 200), start: ok(start), end: ok(end) || '', place: cut(place, 300), notes: cut(notes, 1500) }); change(); return 'The user has a card for it. It is in the calendar only after they tap it.';
    },
    schedule_task({ name, task, every, time, date, day }) {
      const at = /^\d:/.test(time) ? '0' + time : String(time || ''), d = every === 'week' ? DAYS.findIndex(n => n.slice(0, 3).toLowerCase() === cut(day, 3).toLowerCase()) : parseInt(day), when = { every, at: at.slice(0, 5), zone, ...(every === 'week' || every === 'month' ? { day: d } : {}), ...(every === 'once' ? { date: cut(date, 10) } : {}) };
      if (!cut(name, 60) || !cut(task, 1)) return 'Give a name and the task.'; if (!good(when)) return 'Give the time as 08:00, with the date as 2027-01-15 for once, or the day for week and month.'; if (!next(when)) return 'That time has already passed.';
      if ((msg.tasks ||= []).length > 4) return 'That is enough for one reply.'; msg.tasks.push({ name: cut(name, 60), text: cut(task, 12000), when }); change(); return 'The user has a card for it. The task is on only after they tap it and save. Tell them so in a few words.';
    },
    save_note({ note }) { if (!cut(note, 500)) return 'Write the note.'; (msg.notes ||= []).push(cut(note, 500)); change(); return 'Saved for all chats of this project.'; },
    start_chat({ title, task }) {
      if (!cut(task, 1)) return 'Write the task.'; if ((msg.spawn ||= []).length > 2) return 'No more chats can be started for this message.';
      msg.spawn.push({ title: cut(title, 60) || 'Part of the work', task: cut(task, 12000) }); change(); return 'The chat starts when this reply is finished. The user sees it in the project. You will not get its result here.';
    },
    connect_app({ app, place, new_place }) {
      const n = offers.find(o => o.toLowerCase() === cut(app, 60).toLowerCase()); if (!n) return 'You can connect: ' + offers.join(', ');
      const on = Object.hasOwn(linked, n), use = placeIn(n) && cut(place, 120).replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/, ''), p = use && wasSaid(use, texts) ? { app: n, use, ...(new_place === true ? { fresh: true } : {}) } : null;
      if (on && p) { msg.place = p; change(); return `Saved: you use ${p.use} in ${n} now. Go on with the task.`; }
      if (on && (linked[n] || !placeIn(n) || asked.includes(n))) return `${n} is connected already${linked[n] ? `, and you use ${linked[n]} in it` : ''}. Go on with its tools.`;
      if (placeIn(n) && !p && !asked.includes(n)) { msg.place = { app: n, ask: true }; change(); return { stop: true, say: question(n), text: 'The user was asked for it. Stop here.' }; }
      if (p) msg.place = p; if (!(msg.connect ||= []).includes(n)) msg.connect.push(n); change(); return { stop: true, say: signIn(n, p || {}, how), text: 'The user sees the button. Stop here. You go on when it is connected.' };
    },
    async add_skill({ link, folder }) {
      if (typeof folder === 'string' && folder.trim() && !link) link = 'files:' + folder.trim().replace(/^\/+|\/+$|\/SKILL\.md$/gi, '').slice(0, 280);
      let l; try { l = await skill(link); } catch (e) { return typeof e === 'string' ? e : 'The skill could not be read. Try again.'; }
      (msg.found ||= []).push({ link: cut(link, 300), names: l.map(s => s.name).slice(0, 60) }); change(); return `Found ${l.length}: ${l.slice(0, 30).map(s => cut(s.name, 60)).join(', ')}. The user has a card to look at ${l.length > 1 ? 'them and pick' : 'it'}. You have a skill only after they add it, from their next message on.`;
    },
    async use_skill({ skill, file, save_as, search }) {
      const s = kept.find(skill);
      if (!s) { const l = rank(skills, search || skill || '').filter(x => x.p > 0).slice(0, 10).map(x => `- ${x.s.id}: ${x.s.when}`); return l.length ? `${search ? 'These may fit. Open one with "skill":' : 'There is no skill with this name. These are close:'}\n${l.join('\n')}` : 'There is no skill for this. Go on without one.'; }
      if (!file) return kept.open(s); await kept.open(s); return kept.file(s, String(file), typeof save_as === 'string' && save_as.trim());
    },
  };
  return { tools: [...(skills.length ? [SKILL] : []), ...(work ? [STEPS] : []), ...(work || ask ? [ASK] : []), ...(dates ? [DATE] : []), ...(plans ? [TASK(clock(zone))] : []), ...(offers.length ? [LINK(offers)] : []), ...(skill ? [ADD] : []), ...(project ? [NOTE, ...(helper ? [] : [CHAT])] : [])], run: (name, x) => Object.hasOwn(DO, name) ? DO[name](x || {}) : '' };
}
