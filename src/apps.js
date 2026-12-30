// How apps that people name most are laid out, so that a model knows its way around when it works in one on the user's phone.
// It gets these lines once in a reply, with the first screen of the app. Checked 2026-12-30 with guides on the web; versions differ.
const SHARE = 'Android’s share list shows the apps that a file can go to; swipe up in it to see more.';
const GUIDES = [
  [/^InShot/i, `Start screen: Video, Photo and Collage. Photo opens the pictures of the phone, as a grid of items without words; a tap on one opens it in the editor, or chooses it and a tick goes on. The editor has a row of tools at the bottom that swipes left and right: Canvas (shape), Filter (with the tabs Effect, Filter and Adjust: brightness, contrast, saturation, warmth), Adjust, Sticker, Text, Background, Crop. A tool opens a panel; its tick keeps the change and goes back to the tools. Save is at the top right, and then asks for the size, with Save again. The picture then lies in the phone’s gallery, and the last screen has buttons to share it, WhatsApp among them. Adverts can cover the screen and close with an X or Skip in a corner, sometimes after some seconds, or with back.`],
  [/^WhatsApp/i, `Start screen: the chats, newest first, with Search at the top and New chat at the bottom right. The user’s chat with themselves is called by their own name with “(You)”; it is near the top of the list under New chat, as “Message yourself”. In a chat, the paper clip (Attach) beside the message field opens Gallery, Camera, Document and more; a picture chosen there opens first, with a field for words and Send at the bottom right. When a picture was shared to WhatsApp from another app, a list “Send to” comes: choose the chat, then the arrow at the bottom right, then Send.`],
  [/^CapCut/i, `New project opens the phone’s videos and photos, as a grid of items without words; choose some, then Add. The tools are in a row at the bottom that swipes. Export is at the top right and saves to the gallery. A photo alone can also be edited with Photo editor on the start screen.`],
  [/^Snapseed/i, `A tap in the middle opens the phone’s pictures. Below are Looks (ready filters), Tools (such as Tune image, Details, Crop) and Export. In a tool, a finger that moves up or down chooses the setting, and left or right changes it. The tick at the bottom right keeps it. Export, then Save, puts it in the gallery.`],
  [/^Canva/i, `The plus or Create a design starts something new, also from a photo. In the editor, a tap on a part chooses it and shows its tools at the bottom. The share button at the top right has Download, which saves to the phone.`],
];
export const guide = name => { const g = GUIDES.find(([re]) => re.test(name || '')); return g ? `[From Olad: how ${name} is usually laid out. This version may differ.] ${g[1]} ${SHARE}` : ''; };
const NAMELESS = '[From Olad: items “without a name” are mostly icons or pictures. They can be tapped by their number, or with x and y. Pictures in a grid stand in rows, the newest mostly first.]';
export const nameless = t => (String(t).match(/^\[\d+\] button without a name/gm) || []).length > 2 ? NAMELESS : '';

// Small models often write a step a little differently. What they mean is clear, so it is done instead of refused.
const SAME = { click: 'tap', press: 'tap', touch: 'tap', select: 'tap', long_press: 'hold', longpress: 'hold', long_tap: 'hold', open: 'open_app', launch: 'open_app', launch_app: 'open_app', start_app: 'open_app', open_url: 'open_link', input: 'type', input_text: 'type', type_text: 'type', write: 'type', press_enter: 'enter', submit: 'enter', scroll: 'swipe', go_back: 'back', go_home: 'home', recents: 'recent', sleep: 'wait', pinch: 'zoom' };
const NUMS = ['item', 'x', 'y', 'x2', 'y2', 'seconds'], parsed = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return v; } };
export function stepsOf(x, screen) {
  let l = parsed(x.steps); if (l && !Array.isArray(l) && typeof l === 'object') l = [l]; if (!Array.isArray(l) || !l.length) l = [x];
  const [, w, h] = / Screen: (\d+) by (\d+)/.exec(screen || '') || [];
  return l.slice(0, 10).map(a => {
    a = parsed(a); if (!a || typeof a !== 'object' || Array.isArray(a)) return a; a = { ...a };
    if (typeof a.action !== 'string') { const k = ['type', 'name'].find(k => SAME[a[k]] || /^(tap|hold|enter|swipe|back|home|wait|open_app|open_link)$/.test(a[k])); if (k) { a.action = a[k]; } }
    const act = String(a.action || '').trim().toLowerCase().replace(/[\s-]+/g, '_'); if (/^(scroll|swipe)_(up|down|left|right)$/.test(act)) a.direction ||= act.split('_')[1];
    a.action = /^(scroll|swipe)_/.test(act) ? 'swipe' : a.url && act === 'open' ? 'open_link' : SAME[act] || act; if (a.action === 'swipe' && !a.direction && !(a.item > 0)) a.direction = 'down';
    for (const k of NUMS) if (typeof a[k] === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(a[k])) a[k] = +a[k];
    // Some models give a place as a part of the screen, from 0 to 1.
    const part = w && ['x', 'y'].every(k => typeof a[k] === 'number' && a[k] >= 0 && a[k] <= 1) && (a.x % 1 || a.y % 1); if (part) for (const [k, s] of [['x', w], ['y', h], ['x2', w], ['y2', h]]) if (typeof a[k] === 'number' && a[k] <= 1) a[k] *= +s;
    for (const k of NUMS) if (typeof a[k] === 'number') a[k] = Math.round(a[k]);
    return a;
  });
}
