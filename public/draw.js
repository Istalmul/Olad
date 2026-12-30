// Lets the AI make pictures by writing code. This page runs that code and gets the finished picture back.
// The code is not trusted. SVG is drawn as a plain image, where nothing in it can run. JavaScript and Python run in
// "/draw", a sandbox with no internet that cannot see the account, keys, chats or cookies. See public/_headers.
const VERSION = '314.0.8', FROM = `https://cdn.jsdelivr.net/pyodide/v${VERSION}/full/`;
// Python for the browser (Pyodide). Every file is checked against its fingerprint: these here, the libraries' in the lock file.
const CORE = {
  'pyodide.mjs': 'G7jMFPlAWqp81OAMEu3QqFOd6cwCZhjW7lqWY/Nn3HA=', 'pyodide.asm.mjs': 'IlFLi+aYDiigLIsdY4fOjf5mb8Tt+NVHz/Xc4p/02XI=',
  'pyodide.asm.wasm': '4U1JzsqbSg4nTqkY86iY3i04gLblVzps/hoiZ+zHAyk=', 'python_stdlib.zip': 'K9M5ShRb+75bvJ2darkTaru5hsb+9sFCs6KWIieqXCg=',
  'pyodide-lock.json': 'XcL8EZEIvBSMdFfchudnW1yH4cr9QgucNMHq73s2wBA=',
};
const FONTS = ['NotoSans_400Regular.ttf', 'NotoSans_700Bold.ttf'];
const OURS = ['openpyxl', 'et_xmlfile', 'pptx', 'docx', 'xlsxwriter', 'pypdf'].map(n => n + '.whl'); // public/vendor/py
const STORE = 'olad-python-', LIMIT = { python: 90000, javascript: 20000 };
export const LANGS = { svg: 'svg', python: 'python', py: 'python', python3: 'python', javascript: 'javascript', js: 'javascript', canvas: 'javascript' };

export const tool = pictures => ({ type: 'function', function: {
  name: 'draw_picture',
  description: 'Make a real picture for the user by writing code that draws it. The app runs the code and shows the finished picture in the chat, where the user can open and download it. Use this whenever the user wants a picture, drawing, logo, poster, chart or art, instead of giving them code to run. Do not repeat the code in the reply. It cannot make photos.'
    + (pictures.length ? ` Pictures from this chat that the code can use: ${pictures.map((f, i) => `picture${i + 1}.png is "${f.name}"`).join(', ')}.` : ''),
  parameters: { type: 'object', required: ['title', 'language', 'code'], properties: {
    title: { type: 'string', description: 'A short name for the picture' },
    language: { type: 'string', enum: ['svg', 'javascript', 'python'], description: 'svg: quick, good for logos, posters, icons, diagrams and scenes. javascript: quick, good for abstract and generated art; draw on the ready-made "canvas" and "ctx" (2D), with "width", "height" and "pictures" (images from this chat, in order). python: Pillow, NumPy, Matplotlib and other scientific libraries; good for charts and for editing pictures, but the first use downloads 9 to 20 MB, so choose it when it is needed or asked for.' },
    code: { type: 'string', description: 'The complete code. For svg, one <svg> with a viewBox and no outside files. In python, save the picture to a file such as picture.png. There is no internet.' },
    width: { type: 'integer', description: 'Width in pixels for svg and javascript, up to 2400. Default 1200.' }, height: { type: 'integer', description: 'Height in pixels for svg and javascript, up to 2400. Default 1200.' },
    replace: { type: 'boolean', description: 'true if this is a better version of the last picture in this same reply, which it then replaces.' },
  } } } });

// Runs code to work something out, to test code, or to make files such as Excel and PowerPoint.
export const codeTool = names => ({ type: 'function', function: {
  name: 'run_code',
  description: 'Run Python or JavaScript and get back what it prints. Use it for calculations, to test code, to work with data and files, and to make files such as .xlsx, .csv or .ics, or to change files the user has. For a new PDF, Word file or presentation use make_file, which designs it. Python has NumPy, pandas, Matplotlib, SciPy, openpyxl, python-pptx, python-docx, pypdf and more. There is no internet and no installing. Files that the code saves in the working folder are given to the user as a card. For a picture alone, use draw_picture.'
    + (names.length ? ` Files from this chat, in the working folder: ${names.join(', ')}.` : ''),
  parameters: { type: 'object', required: ['language', 'code'], properties: {
    language: { type: 'string', enum: ['python', 'javascript'], description: 'javascript: "files" holds the text of the files by name, and save(name, text) makes one.' }, code: { type: 'string', description: 'The complete code. Print what you need to know.' },
    files: { type: 'array', items: { type: 'string' }, description: 'Files from the user’s files that the code needs, such as shop/data.csv, or a folder. They are in the working folder under the same path.' },
    save_to: { type: 'string', description: 'Folder in the user’s files for what the code saves. Default results.' },
  } } } });

export async function file(name, signal) {
  if (OURS.includes(name)) { const r = await fetch('/vendor/py/' + name, { signal }); if (!r.ok) throw 0; return r.arrayBuffer(); }
  if (FONTS.includes(name)) return (await fetch('/fonts/' + name, { signal })).arrayBuffer();
  const sum = CORE[name] || (await lock(signal)).get(name);
  if (!sum) throw 0;
  const url = FROM + name, box = await caches.open(STORE + VERSION).catch(() => null), had = await box?.match(url).catch(() => null);
  if (had) return had.arrayBuffer();
  const r = await fetch(url, { signal, integrity: 'sha256-' + sum, credentials: 'omit' });
  if (!r.ok) throw 0;
  await box?.put(url, r.clone()).catch(() => {}); // kept, so that it is downloaded only once
  return r.arrayBuffer();
}
let locked;
const lock = signal => locked ??= (async () => {
  for (const k of await caches.keys().catch(() => [])) if (k.startsWith(STORE) && k !== STORE + VERSION) caches.delete(k);
  const b64 = hex => btoa(String.fromCharCode(...hex.match(/../g).map(x => parseInt(x, 16))));
  return new Map(Object.values(JSON.parse(new TextDecoder().decode(await file('pyodide-lock.json', signal))).packages).map(p => [p.file_name, b64(p.sha256)]));
})().catch(e => { locked = null; throw e; });

const side = (n, or) => Math.round(Math.min(2400, Math.max(64, +n || or)));
async function svg(code, w, h) {
  const at = code.search(/<svg\b/i), end = code.toLowerCase().lastIndexOf('</svg>');
  if (at < 0 || end < at) throw 'The code has no complete <svg>.';
  const doc = new DOMParser().parseFromString(code.slice(at, end + 6).replace(/^<svg\b(?![^>]*\sxmlns=)/i, '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml'), bad = doc.querySelector('parsererror');
  if (bad) throw 'The SVG is not valid: ' + bad.textContent.replace(/\s+/g, ' ').slice(0, 300);
  const root = doc.documentElement, num = a => { const v = root.getAttribute(a) || ''; return /^[\d.]+(px)?$/.test(v) ? parseFloat(v) : 0; };
  let box = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4 || !(box[2] > 0 && box[3] > 0)) { box = [0, 0, num('width') || side(w, 1200), num('height') || side(h, 1200)]; root.setAttribute('viewBox', box.join(' ')); }
  // Keeps the shape of the drawing: the longer side is what was asked for.
  const long = Math.max(side(w, 1200), side(h, w ? 64 : 1200)), k = long / Math.max(box[2], box[3]), W = Math.max(1, Math.round(box[2] * k)), H = Math.max(1, Math.round(box[3] * k));
  root.setAttribute('width', W); root.setAttribute('height', H);
  const img = new Image; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc));
  try { await img.decode(); } catch { throw 'The browser could not draw this SVG.'; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(img, 0, 0, W, H);
  return { pictures: [await new Promise(ok => c.toBlob(ok, 'image/png'))], text: '' };
}

/* ---- The sandbox ---- */
let box = null, rest;
function close() { clearTimeout(rest); box?.frame.remove(); box?.port?.close(); box = null; }
function open(signal) {
  if (box) return box.ready;
  const frame = document.createElement('iframe'), me = box = { frame };
  frame.setAttribute('sandbox', 'allow-scripts'); frame.hidden = true; frame.title = 'Drawing'; frame.src = '/draw';
  return me.ready = new Promise((ok, no) => {
    const t = setTimeout(() => done(no, 'The drawing tool did not start.'), 30000), stop = () => done(no, signal.reason);
    const done = (f, x) => { clearTimeout(t); removeEventListener('message', hear); signal.removeEventListener('abort', stop); f(x); };
    const hear = e => {
      if (e.source !== frame.contentWindow || !e.data?.drawReady) return;
      const c = new MessageChannel; me.port = c.port1; frame.contentWindow.postMessage('start', '*', [c.port2]); done(ok, me);
    };
    addEventListener('message', hear); signal.addEventListener('abort', stop); document.body.append(frame);
  });
}
async function sandbox(lang, code, w, h, pictures, signal, note, plain, files = [], kit = []) {
  clearTimeout(rest);
  const { port, frame } = await open(signal);
  return new Promise((ok, no) => {
    let t;
    const stop = () => done(no, signal.reason);
    const done = (f, x) => { clearTimeout(t); signal.removeEventListener('abort', stop); removeEventListener('message', broken); port.onmessage = null; f(x); };
    const broken = e => { if (e.source === frame.contentWindow && e.data?.drawError) done(no, String(e.data.drawError).slice(0, 300)); };
    signal.addEventListener('abort', stop); addEventListener('message', broken);
    port.onmessage = async ({ data: m }) => {
      if (m.need) {
        note('Getting Python ready. The first time takes a little longer');
        try { const b = await file(String(m.need), signal); port.postMessage({ need: m.need, data: b }, [b]); }
        catch (e) { if (CORE[m.need] && !signal.aborted) done(no, { shown: 'Python could not be downloaded. Check your internet connection and try again.' }); else port.postMessage({ need: m.need }); }
      } else if (m.running) {
        note(plain ? 'Running the code' : 'Drawing your picture');
        t = setTimeout(() => done(no, `The code was stopped because it ran for more than ${LIMIT[lang] / 1000} seconds. Make it simpler.`), LIMIT[lang]);
      } else if (m.error !== undefined) done(no, String(m.error).slice(-1500));
      else if (Array.isArray(m.pictures)) {
        const all = m.pictures.slice(0, 6).filter(p => p?.data instanceof ArrayBuffer && p.data.byteLength < 2e7 && /^image\/(png|jpeg|webp|gif)$/.test(p.type));
        done(ok, { pictures: all.map(p => new Blob([p.data], { type: p.type })), text: String(m.text || '').slice(0, plain ? 12000 : 4000), files: (m.files || []).filter(f => f?.data instanceof ArrayBuffer).slice(0, 20).map(f => ({ name: String(f.name), bytes: new Uint8Array(f.data) })) });
      }
    };
    port.postMessage({ lang, code, w: side(w, 1200), h: side(h, 1200), pictures, plain, files, kit }, files.map(f => f.data));
  });
}

// Runs one drawing at a time. Gives { pictures, text }. Throws a sentence for the AI, or { shown } for the user.
let line = Promise.resolve();
export function run({ lang, code, width, height, pictures = [], kit, signal, note = () => {} }) {
  const job = async () => {
    signal.throwIfAborted();
    lang = LANGS[String(lang).toLowerCase()];
    if (!lang || typeof code !== 'string' || !code.trim()) throw 'Give the language (svg, javascript or python) and the code.';
    if (code.length > 2e5) throw 'The code is too long.';
    note('Drawing your picture');
    let out;
    if (lang === 'svg') out = await svg(code, width, height);
    else try { out = await sandbox(lang, code, width, height, pictures, signal, note, false, [], kit); rest = setTimeout(close, 60000); }
    catch (e) { close(); throw e; }
    if (!out.pictures.length) throw 'The code ran but made no picture.' + (lang === 'python' ? ' Save it to a file such as picture.png.' : '') + (out.text ? ' It printed: ' + out.text : '');
    // The picture must really open, whatever the code called it.
    for (const b of out.pictures) try { (await createImageBitmap(b)).close(); } catch { throw 'The picture that the code made is damaged.'; }
    return out;
  };
  const now = line.then(job, job); line = now.catch(() => {});
  return now;
}

// The same without a picture. files: [{ name, data }]. kit: files of the skills in use, [{ name, text }], which Python can import. Gives { text, pictures, files }.
export function compute({ lang, code, files, kit, signal, note = () => {} }) {
  const job = async () => {
    signal.throwIfAborted(); lang = LANGS[String(lang).toLowerCase()]; if (!/^(python|javascript)$/.test(lang) || typeof code !== 'string' || !code.trim()) throw 'Give the language (python or javascript) and the code.'; if (code.length > 2e5) throw 'The code is too long.';
    note('Running the code'); try { const out = await sandbox(lang, code, 0, 0, [], signal, note, true, files, kit); rest = setTimeout(close, 60000); return out; } catch (e) { close(); throw e; }
  };
  const now = line.then(job, job); line = now.catch(() => {}); return now;
}

/* ---- Did the user ask for a picture? Is this code that draws one? ---- */
const NOUN = String.raw`(pictures?|images?|pics?|drawings?|paintings?|artworks?|art|sketch|logos?|posters?|flyers?|banners?|wallpapers?|illustrations?|charts?|graphs?|diagrams?|icons?|cartoons?|avatars?|portraits?|photos?(?! ?(?:galler|album|editor|booth))|photographs?)\b`;
const ASK = [new RegExp(String.raw`\b(make|create|generate|design|paint|sketch|produce|give|show|send|need|want|build|plot)\b[^.?!\n]{0,60}?\b` + NOUN, 'i'), /\b(draw|sketch|paint)\s+(me\s+)?(an?|the|my|some|two|three|\d+)\b/i];
export const wanted = t => t.length < 4000 && !/\b(web ?sites?|web ?pages?|landing page|html|app|react)\b/i.test(t) && ASK.some(r => r.test(t));
// Is the message only a request for a photo or art, clear enough for a picture model without a chat model in between?
//   'new': its words are enough. 'change': it changes the picture at hand. 'ask': a chat model should read the chat first. '': something else.
const HELLO = String.raw`^\s*(?:(?:hi|hello|hey|ok(?:ay)?|now|so|then|and|please|pls|olad|can you|could you|will you|would you|i want you to|i need you to|help me)\b[\s,.!]*)*`;
const OPENS = new RegExp(HELLO + String.raw`(?:(?:make|create|generate|design|paint|sketch|draw|produce|give|show|send)\b|i(?:'d| would)? (?:want|need|like)\b)(?<before>[^.?!\n]{0,60}?)\b` + NOUN, 'i');
const DRAWS = new RegExp(HELLO + String.raw`(?:draw|sketch|paint)\s+(?:me\s+)?(?:an?|the|my)\b`, 'i');
const EDITS = new RegExp(HELLO + String.raw`(?:(?:change|turn|make|edit|give)\s+(?:it|this|that|the|him|her|them|his|my|me)\b|(?:remove|replace|add|erase)\b)`, 'i');
const EXACT = /\b(charts?|graphs?|diagrams?|logos?|icons?|svg|python|code|text|flyers?|banners?|posters?|web ?sites?|web ?pages?|html|apps?|games?|pdf|word|docx?|excel|slides?|videos?|gif)\b/i;
const TALK = /\b(what|how|why|who|which|know|tell|explain|describe|description|captions?|prompts?|ideas?|list|write|story|poem|essay|email|letter|analy\w+|summar\w+|translate|longer|shorter|simpler|search|find)\b/i;
const EARLIER = /\b(it|this|that|these|those|him|his|her|them|their|he|she|they|same|again|another|previous|above|earlier|more)\b/i;
const MANY = /\b(two|three|four|five|six|some|several|few|different|many|more|\d+|(?:pictures|images|pics|photos|photographs|drawings|paintings|portraits|wallpapers|illustrations))\b/i;
const FRESH = new RegExp(NOUN + String.raw`\s+(?:of|with|showing)\s+(?:an?|some)\b`, 'i');
export function request(t, { first, picture } = {}) {
  if (t.length > 2000 || EXACT.test(t) || TALK.test(t)) return '';
  const m = t.match(OPENS);
  // Later in a chat, only something not named before ("a photo of a lion") is clear without what was said.
  if (m || DRAWS.test(t)) return MANY.test(m ? m[0] : '') || !first && (EARLIER.test(t) || !FRESH.test(t)) ? 'ask' : 'new';
  return picture && t.length < 400 && !t.includes('?') && EDITS.test(t) ? 'change' : '';
}
export const shapeOf = t => /\b(phone|tall|vertical|portrait mode|story size)\b/i.test(t) ? 'tall' : /\b(wallpapers?|wide|landscape|horizontal|cover|desktop)\b/i.test(t) ? 'wide' : 'square';
export const HINT = 'The app can turn code into a picture. To make the picture that the user asked for, reply with one code block: a complete <svg>, or Python that uses Pillow or Matplotlib and saves the picture to picture.png. The app runs it and shows the picture.';
export const drawsIn = b => b.t !== 'code' ? '' : /^(python3?|py)$/.test(b.lang) && /^\s*(from|import)\s+(PIL|matplotlib|pylab|seaborn)\b/m.test(b.text) ? 'python' : b.lang === 'svg' || /^\s*(<\?xml[^>]*>\s*)?<svg\b/i.test(b.text) ? 'svg' : '';
