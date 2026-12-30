// Works out when the user wants text that already exists as a file, and which text. The app makes that file itself,
// so it is instant, nothing is written out again, and no model can say that it has no tools for it.
const TYPE = String.raw`(pdfs?|docx?|(?:ms |microsoft )?word(?:[- ](?:doc(?:ument)?|file|format|version))?|documents?)\b`;
const INTO = new RegExp(String.raw`\b(?:to|into|as|in|be)\s+(?:(?:an?|the|my)\s+)?` + TYPE, 'i'), ANY = new RegExp(String.raw`\b` + TYPE, 'gi');
export const fmtOf = s => /pdf/i.test(s) ? 'pdf' : 'word';
const QUESTION = /^\W*(how|why|what|whats|what's|which|who|when|explain|does|is)\b/i;
// "Answer in one word" is not about Word files, so a bare "word" counts only straight after "in", "to" or "as".
function typeIn(t) { const into = t.match(INTO), m = (into && !/\ba\s+word$/i.test(into[0]) && into) || [...t.matchAll(ANY)].sort((a, b) => /pdf/i.test(b[1]) - /pdf/i.test(a[1])).find(m => !/^word$/i.test(m[1])); return m ? fmtOf(m[1]) : ''; }

/* ---- "Write a story about a lion in PDF": the model writes, the app makes the file ---- */
const ASK = [new RegExp(String.raw`\b(?:as|into|to|in)\s+(?:an?\s+)?(?:(?!this|that|the|my|your|these|those|our|his|her)\w+\s+)?` + TYPE, 'i'),
  new RegExp(String.raw`\b(?:make|create|generate|write|give|want|need|send|prepare|produce|draft|export|build|design)\b[^.?!\n]{0,60}?\b(?:an?|me|in|as)\s+(?:(?!this|that|the|my|your)[\w-]+\s+){0,2}` + TYPE, 'i'),
  new RegExp(String.raw`\b(?:make|create|generate|write|prepare|draft|export|need|want)\s+` + TYPE, 'i')];
export function wantsDoc(t, before) {
  const deck = wantsDeck(t); if (deck) return deck;
  if (t.length < 4000 && !QUESTION.test(t)) for (const r of ASK) { const m = t.match(r); if (m && (!/^word$/i.test(m[1]) || /\b(as|into|to|in)\s+word$/i.test(m[0]))) return fmtOf(m[1]); }
  return redo(t, before);
}
export const mentions = t => /\b(pdfs?|docx|word (doc(ument)?s?|files?)|power ?points?|pptx?|slides|presentations?)\b/i.test(t);

/* ---- Presentations: "slides" is a PowerPoint file, "deck" the same slides as a PDF ---- */
export const isDeck = fmt => fmt === 'slides' || fmt === 'deck';
const DECK = String.raw`(?:power ?points?|pptx?|slide ?decks?|pitch ?decks?|slide ?shows?|slides|presentations?)\b`;
const MAKES = new RegExp(String.raw`\b(?:make|create|generate|design|build|prepare|produce|draft|write|give|need|want|turn|convert|change|transform|put|export)\b[^.?!\n]{0,90}?\b` + DECK, 'i');
// "Write a speech for my presentation" is not about making one, and a slider belongs to a website.
const ABOUT = new RegExp(String.raw`\b(?:for|about|during|at|before|after|of|from|on|in)\s+(?:my|our|the|his|her|their|this|that|(?:to)?morrow's)\s+(?:[\w-]+\s+){0,2}` + DECK, 'gi');
export function wantsDeck(t) {
  if (t.length >= 4000 || QUESTION.test(t) || /\b(sliders?|carousel|html|css|react|javascript)\b|\b(web ?site|web ?page|landing page)\b[^.?!\n]*\bslide/i.test(t)) return '';
  if (!MAKES.test(t.replace(ABOUT, ' ')) && !/^\W*(?:an?\s+)?(?:[\w-]+\s+){0,2}(?:presentation|slides|power ?point|pitch deck|slide deck)\s+(?:on|about|for)\b/i.test(t)) return '';
  const into = t.match(INTO); return !into ? 'slides' : fmtOf(into[1]) === 'pdf' ? 'deck' : /power|ppt/i.test(t) ? 'slides' : 'word';
}
// "Make it shorter" or "add a slide about prices", right after a file: the same file again, changed.
const REDO = /\b(add|remove|delete|longer|shorter|shorten|translate|rewrite|fix|correct|edit|expand|replace|improve|update|change|simpler|simplify|slide \d+)\b/i;
export const redo = (t, doc) => doc && t.length < 400 && !QUESTION.test(t) && REDO.test(t) && !/\b(web ?site|web ?page|app|code|picture|image|photo|logo|excel|spreadsheet)\b/i.test(t) ? doc.fmt : '';

/* ---- "Convert the story to PDF": the text is already there ---- */
const set = s => new Set(s.split(' '));
const PLAIN = set("please pls plz kindly abeg now ok okay yes yeah and then just also can could would will should you u i i'd id we want wants need wan to too the this that it its dis dat these those them my your our me us for of a an in into as on be is so ai thanks thank good nice great cool make made turn change convert export save download put give get send share generate create produce do done help let have where everything all whole full above previous last earlier same again next text texts reply response answer message messages chat conversation content contents file files format formart document documents doc docs docx pdf pdfs word ms microsoft version copy form which wrote written write gave said told directly straight instead one downloadable first");
const MOVE = /\b(convert|turn|change|export|save|download|put|transform)\b/i, OLD = /\b(this|that|it|dis|the|these|those|them|my|your|above|last|previous|everything|all)\b/i;
const EDIT = /\b(add|remove|delete|longer|shorter|short|long|translate|rewrite|re-write|fix|correct|edit|summari[sz]e|summary of|expand|include|replace|improve|better|with|without|but|continue|new|another|different|french|english|yoruba|igbo|hausa|pidgin|arabic|spanish|page numbers?)\b/i;
const FILES = /\b(pictures?|images?|photos?|pics?|files?|documents?|pdf|docx?|screenshots?)\b/i;
// Gives { fmt, about } when the message only asks for a file of what is there. about holds the words that say which text.
export function asksToConvert(t) {
  t = t.trim().replace(/’/g, "'");
  const fmt = t.length < 160 && typeIn(t); if (!fmt || QUESTION.test(t) || EDIT.test(t)) return null;
  const about = (t.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []).filter(w => !PLAIN.has(w));
  if (!about.length) return /\bwrite\b/i.test(t) && !OLD.test(t) ? null : { fmt, about };
  // Other words are fine when they name the thing: "convert the lion story to PDF". "Give me a lion story in PDF" is a new text.
  const named = OLD.test(t) && !/\b(an?|some|\d+)\s+(?!(?:pdf|word|docx?|document|file)\b)[\w-]+/i.test(t.replace(/\babout an?\b/i, 'about'));
  if (/\b(pdf|document|docx?)\s+(?:file\s+|version\s+)?of\s+(?:this|that|the|my|your|dis)\b/i.test(t) && about.length < 8 && !/\b(and\b|for (?!me\b|us\b))/i.test(t)) return { fmt, about };
  return about.length < 8 && !/\b(write|and|then)\b(?!\s+(?:convert|turn|send|give|save|download|export|make it|you|u)\b)/i.test(t.replace(/you (just )?wr\w+/i, '')) && INTO.test(t) && ((MOVE.test(t) && !/\b(an?|some)\s+(?!(?:pdf|word|docx?|document|file)\b)[\w-]+.*\b(?:to|into|as|in)\b/i.test(t.replace(/\babout an?\b/i, 'about'))) || named) ? { fmt, about } : null;
}
// "Convert this to PDF:" with the text in the same message, before or after it.
function inline(t) {
  const lines = t.trim().split('\n'), at = lines[0].match(/^([^:]{4,80}):\s+(.{40,})$/);
  const tries = [[lines[0], lines.slice(1)], [lines.at(-1), lines.slice(0, -1)], ...(at ? [[at[1], [at[2], ...lines.slice(1)]]] : [])];
  for (const [ask, rest] of tries) { const text = rest.join('\n').trim(), x = text.length >= 40 && asksToConvert(ask); if (x) return { fmt: x.fmt, md: text }; }
  return null;
}

/* ---- What the model wrote around the text ---- */
const REFUSE = /\b(i|i'm|im|as an ai|as a (?:large |text)[\w -]*)\b[^\n]{0,80}\b(can't|cannot|can not|unable|not able|don't (?:currently )?have|do not (?:currently )?have|lack|not possible|couldn't)\b[^\n]{0,140}\b(pdfs?|files?|documents?|word|docx|power ?points?|pptx?|slides|presentations?|attachments?|convert\w*|tools?)\b/i;
const OPENING = /^(sure|certainly|of course|absolutely|okay|ok|great|alright|no problem|here(?:'s| is| are| you go))\b[^\n]{0,220}[:!.]$/i;
const CLOSING = /^(would you like|do you want|want me to|shall i|should i|let me know if you(?:'d| would)? (?:like|want|need) (?:me|any (?:changes|edits|adjustments))|if you(?:'d| would)? (?:like|want),? i can|i can also|feel free to (?:copy|ask)|you can (?:now )?(?:copy|save|paste))\b/i;
const HOW = /\b(copy|paste|google docs|microsoft word|save as|print to|online converter|smallpdf|libreoffice)\b/i;
const flat = s => s.replace(/’/g, "'").replace(/[*_#>]/g, '').trim();
export const refuses = md => REFUSE.test(flat(md.slice(0, 700)));
// The text itself, without "Sure! Here is your story:" before it and "Would you like me to change it?" after it.
export function clean(md) {
  const parts = md.trim().split(/\n{2,}/), chat = s => REFUSE.test(flat(s)) || CLOSING.test(flat(s)), rule = s => /^\s*([-*_]\s*){3,}$/.test(s);
  let lead = false;
  while (parts.length > 1 && (chat(parts[0]) || OPENING.test(flat(parts[0])) || (lead && rule(parts[0])))) { parts.shift(); lead = true; }
  let tail = false;
  while (parts.length > 1 && (chat(parts.at(-1)) || (tail && rule(parts.at(-1))))) { parts.pop(); tail = true; }
  return parts.join('\n\n').trim();
}
// True when the model only said that it can't make files, or how to make one by hand.
export const onlyRefuses = md => { if (!refuses(md)) return false; const c = clean(md); return refuses(c) || c.length < 200 || (HOW.test(c) && c.length < 1500); };
export const asksBack = md => md.length < 400 && /\?\s*$/.test(md.trim());

/* ---- Which text ---- */
const textOf = m => m.doc ? m.doc.md ?? m.content : m.content;
export function source(msgs, about = []) {
  const list = [];
  msgs.forEach((m, i) => {
    const t = textOf(m) || ''; if (!t || m.err) return;
    if (m.role === 'user') { if (t.length >= 400) list.push({ m, i, text: t, big: true }); return; }
    if (!onlyRefuses(t)) list.push({ m, i, text: m.doc ? t : clean(t), big: !!m.doc || t.length >= 200 });
  });
  const pool = list.some(x => x.big) ? list.filter(x => x.big) : list;
  // The text that the user names wins. Otherwise it is the newest one.
  const score = x => { const near = ((msgs[x.i - 1]?.role === 'user' && x.m.role !== 'user' ? msgs[x.i - 1].content : '') + ' ' + (x.m.doc?.title || '') + (isDeck(x.m.doc?.fmt) ? ' presentation slides powerpoint deck' : '') + ' ' + x.text.slice(0, 400)).toLowerCase(); return about.filter(w => near.includes(w.replace(/s$/, ''))).length; };
  return pool.reduce((best, x) => { const n = score(x); return !best || n >= best.n ? { ...x, n } : best; }, null);
}
// Decides what a message converts: { fmt, md, from } for text, { fmt, files } for files, { fmt } when there is nothing yet, or null when it is one for the model.
export function plan(t, files, msgs) {
  // Slides that are there already become a PowerPoint file at once. Other text needs the model, which turns it into slides.
  if (!files?.length && /^\W*(?:(?:can|could|please|pls|now|you|ok)\W+)*(?:convert|turn|change|export|save|download|give|send|put)\b/i.test(t) && t.length < 120 && new RegExp(String.raw`\b(?:to|into|as|in)\s+(?:an?\s+|the\s+)?(?:power ?points?|pptx?)\b`, 'i').test(t) && !EDIT.test(t)) { const from = source(msgs); if (isDeck(from?.m.doc?.fmt)) return { fmt: 'slides', md: from.text, from: from.m }; }
  const x = asksToConvert(t), fits = l => l?.length && l.every(f => !/^(video|frames)$/.test(f.kind) && f.kind !== x.fmt);
  if (!x) return files?.length ? null : inline(t);
  if (files?.length) return fits(files) ? { fmt: x.fmt, files } : null;
  const from = source(msgs, x.about), sent = msgs.findLastIndex(m => m.role === 'user' && fits(m.files));
  // "to PDF" itself names no file, so the type is taken out before looking for words such as "picture".
  if (sent >= 0 && (!from || FILES.test(t.replace(INTO, '').replace(/\b(pdf|word|docx?)\b/gi, '').replace(/\b(file|document) (format|version)\b/gi, '')) && from.i <= sent + 1)) return { fmt: x.fmt, files: msgs[sent].files };
  return from ? { fmt: x.fmt, md: from.text, from: from.m } : { fmt: x.fmt };
}

/* ---- For the model ---- */
// The AI designs a file by itself in HTML (free.js reads it), or writes Markdown, and then it is asked for a design (dress.js).
const FREE = deck => `Design it yourself in HTML with your own CSS in one <style>. ${deck ? 'Each slide is a <section> of exactly 960 by 540 px. Text for reading is 16 px or more, titles 32 to 72.' : 'The paper is A4, 794 px wide. Each <section> starts a new page of 1123 px, and goes on to the next page by itself when it is longer. So a <section> is a cover or a whole chapter, not one heading: fill the pages, and never leave half of one empty. Write no page numbers, the app adds them. Text for reading is 13 to 16 px.'} Make a new design for this subject and no other: first think of one real thing that belongs to it (a place, a material, a tool, a time of day), and take the colours, fonts, shapes and cover from it. Let the ${deck ? 'slides' : 'pages'} differ from each other while they belong together. What people take for a template: a dark blue or purple cover with a gradient, dots, rings or lines; rows of white rounded cards with a coloured edge; small spaced capitals above every title; every ${deck ? 'slide' : 'page'} built the same way. Do without all of these. Flex, grid, absolute places, gradients, shadows, round corners, turned elements, tables and your own inline <svg> drawings all work. Scripts and files from the internet do not. Fonts: Inter, Plus Jakarta Sans, Space Grotesk, Montserrat, Nunito, Josefin Sans, Oswald, Anton, Playfair Display, Noto Serif Display, Cormorant Garamond, Lora, Noto Serif, Dancing Script, monospace. A chart: <chart type="bar" colors="…" style="height:260px">, with one or more colours of your design in "colors", and a line for each value, "January: 12", and maybe "title:" and "unit:"; type is bar, line or donut, and for several series "labels: Jan, Feb" and then "Sales: 12, 15".${deck ? ' What the speaker says: <aside class="notes"> in the section.' : ''} Only use numbers that you were given or know.`;
const FREEPIC = n => n ? ` Pictures from this chat: <img src="picture1">${n === 1 ? '' : ` to <img src="picture${n}">`}, also as url(picture1) in CSS.` : '';
// What the app draws in Markdown.
const BLOCKS = 'Settings may stand first, between two lines of ---, one on each line: accent (a colour such as #0f766e), subtitle, author, date. Besides normal Markdown there are these code blocks. ```stats has a line for each big number: value | label | note. ```chart bar, ```chart line and ```chart donut have "title:", "unit:" and a line for each value, "January: 12". ```timeline has lines: date | title | text. ```steps has lines: title | text. "> [!TIP]" and "> [!WARNING]" make a coloured box. Only use numbers that you were given or know.';
const PAPER = 'Start with the title as a # heading, and use ## for the parts. "cover: yes" in the settings gives a cover page, "cover: no" none.';
const PICS = n => n ? ` To place a picture from this chat, write ![what it shows](picture1) on a line of its own; there ${n === 1 ? 'is picture1' : `are picture1 to picture${n}`}.` : '';
export const tool = pics => ({ type: 'function', function: {
  name: 'make_file',
  description: 'Give the user a designed PDF, Word file or presentation (PowerPoint). The app makes it from your design and shows it in the chat, where the user can open and download it. Use this whenever the user wants a PDF, Word file, document, slides or presentation. For text that is already in the chat and only has to become a file, leave "content" out, and do not write it again. To change a file, call this again with the complete new content. Do not repeat the content in the reply.',
  parameters: { type: 'object', required: ['format', 'title'], properties: {
    format: { type: 'string', enum: ['pdf', 'word', 'presentation', 'presentation_pdf'] }, title: { type: 'string', description: 'A short name for the file' },
    content: { type: 'string', description: `The complete file. Leave it out to use the last long text in this chat as it is. For a presentation: ${FREE(true)}${FREEPIC(pics)} For a pdf that should look designed, such as a report, brochure, flyer, menu, certificate, invoice or CV, the same with pages: a <section> is an A4 page of 794 by 1123 px, and goes on to the next page by itself when it is longer. For a plain letter, story or contract, and for word: Markdown. ${PAPER} ${BLOCKS}${PICS(pics)}` },
  } } } });
// "before" names colours and fonts of the last files, so that a new one does not look like them.
export const WRITE = (fmt, name, pics, before = '') => `[The app turns your reply into a ${name} by itself. Reply with only the content of the file, and nothing before or after it. ${fmt === 'word' ? `Write it in Markdown. ${PAPER} ${BLOCKS}${PICS(pics)}` : `${FREE(isDeck(fmt))}${before ? ` The last files used ${before}. Use clearly different colours and other fonts this time, unless the user asks for these.` : ''}${FREEPIC(pics)}${isDeck(fmt) ? '' : ` Only a long plain text, such as a story, an essay, a letter or a contract, is better in Markdown. ${PAPER}`}`}]`;
export const KNOW = '[The app makes PDF files, Word files and presentations itself. The user gets one by writing, for example, "convert it to PDF" or "make a presentation about it".]';
// The same request without the file type, for a model that refused because of it.
export const without = t => t.replace(new RegExp(String.raw`\s*\b(?:and\s+)?(?:(?:convert|turn|save|export|put|make|send|give)\s+(?:it|this|that|me)?\s*)?(?:to|into|as|in)\s+(?:an?\s+)?` + TYPE + String.raw`(?:\s+(?:file|format|document))?`, 'gi'), '').replace(new RegExp(String.raw`\s*\b(?:as|in|into|to)\s+(?:an?\s+)?(?:power ?points?|pptx?)\b(?:\s+(?:file|format|presentation))?`, 'gi'), '').replace(/\b(pdf|docx|pptx?|power ?point)( (file|document|presentation))?\b/gi, 'text').trim();
