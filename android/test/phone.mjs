// Tests the app on a real or simulated Android phone that adb can reach, with Olad's own bridge and tools on this computer.
//   node android/test/phone.mjs test.apk pictures-folder     (test.apk built with SITE=http://10.0.2.2:9000 TEST=1)
// Taps on the app's own cards come from adb, like a finger, because the app itself never taps them.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Bridge } from '../../src/bridge.js';
import { connect } from '../../src/connect.js';

const [apk, dir = 'pictures'] = process.argv.slice(2), PKG = 'ng.olad.phone', me = `${PKG}/${PKG}.Hands`; mkdirSync(dir, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1e8 }), sh = c => adb('shell', c).toString(), wait = ms => new Promise(ok => setTimeout(ok, ms));
const bridges = new Map, at = c => bridges.get(c) || bridges.set(c, new Bridge).get(c); let code = '';
const asked = [], told = [], pages = []; // pages: what the browser asked for
 let answer = {}; // told: what was said by voice
createServer(async (q, r) => {
  const what = q.url.match(/^\/api\/bridge\/(poll|done)$/)?.[1]; let b = ''; for await (const p of q) b += p; if (q.url === '/api/bridge/write') { asked.push(JSON.parse(b)); r.setHeader('Content-Type', 'application/json'); return r.end(JSON.stringify(answer)); } { const v = q.url.match(/^\/api\/bridge\/(say|hush|hear)$/)?.[1]; if (v) { const x = JSON.parse(b); if (v === 'say') { told.push(x); speak(x); } r.setHeader('Content-Type', 'application/json'); if (v === 'hear') sounds.push(x); return r.end(v === 'hear' ? JSON.stringify(ears) : '{"ok":true}'); } } if (!what) { pages.push(q.url); r.setHeader('Content-Type', 'text/html'); return r.end('<!doctype html><title>Olad</title><meta name=viewport content="width=device-width"><body style="font:28px sans-serif;padding:60px 24px">Your chats'); }
  code = q.headers['x-olad-code'] || ''; const x = JSON.parse(b), y = await at(code)[what](x); r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(y));
}).listen(9000);
let bad = 0; const lines = [], ok = (name, yes, more = '') => { if (!yes) bad++; const l = `${yes ? 'PASS' : 'FAIL'} ${name}${yes ? '' : ': ' + String(more).slice(0, 900)}`; lines.push(l); console.log(l); };
const pic = n => writeFileSync(`${dir}/${n}.png`, adb('exec-out', 'screencap', '-p'));
// The middle of everything on the screen that has one colour.
function find(hex, least = 1500, part = 1) { // part: how much of the screen counts, from the top
  const b = adb('exec-out', 'screencap'), w = b.readUInt32LE(0), h = b.readUInt32LE(4), from = b.length - w * h * 4, want = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)); let n = 0, x = 0, y = 0;
  for (let i = 0; i < w * Math.floor(h * part); i++) { const p = from + i * 4; if (want.every((v, k) => Math.abs(b[p + k] - v) < 2)) { n++; x += i % w; y += Math.floor(i / w); } } return n > least ? [Math.round(x / n), Math.round(y / n)] : null;
}
async function press(hex, ms = 15000) { for (const end = Date.now() + ms; Date.now() < end; await wait(400)) { const p = find(hex); if (p) { await wait(900); sh(`input tap ${p[0]} ${p[1]}`); return true; } } return false; }
// Each has a slight tint, so that plain grey words and lines on the screen do not count.
const ALLOW = 'ecedea', DENY = '2c2c2f', DOT = '8c8e90', LEAVE = '343437', CHIP = '232325';
// The eye blinks, so it is looked for a few times.
async function dot() { for (let i = 0; i < 12; i++) { const p = find(DOT, 250, .14); if (p) return p; await wait(150); } return null; }
const eye = async (hold = false) => { const [x, y] = await dot() || [0, 0]; sh(hold ? `input swipe ${x} ${y} ${x} ${y} 1100` : `input tap ${x} ${y}`); };
const wide = +sh('wm size').match(/(\d+)x\d+/)[1], halt = async () => { const [x, y] = await dot() || [0, 0]; sh(`input tap ${wide - x} ${y}`); }; // the stop button is as far from the right as the eye is from the left
let chat = 'one', words = 'Look at my phone'; const link = () => connect([{ k: 'phone', token: code, name: 'Android phone' }], { bridge: c => ({ tell: async j => at(c).ask(j), look: async () => at(c).state() }), chat, words, sees: true });
const run = async (name, x) => { const r = await link().run(name, { goal: 'Testing', ...x }); return typeof r === 'string' ? { text: r } : r; };
// Does a step, and answers the cards that come up on the phone.
async function step(name, x, cards = []) { const p = run(name, x); for (const c of cards) if (!await press(c)) ok(`card for ${JSON.stringify(x)}`, false, 'did not show'); return p; }
// A spoken task, as src/voice.js does it: the steps and the answer carry the name of the run.
async function speak(x) { const l = connect([{ k: 'phone', token: code, name: 'Android phone' }], { bridge: c => ({ tell: async j => at(c).ask(j), look: async () => at(c).state() }), chat: x.id, words: x.words, sees: true, voice: x.id }); await wait(300); const m = x.words.match(/^open (\w+)/i); if (m) await l.run('phone_do', { goal: 'Open it', steps: [{ action: 'open_app', app: m[1] }] }); await l.finish(m ? `${m[1]} is open.` : /that/.test(x.words) ? 'This is the settings page of your phone. From here you can change the network, the sound and the look of your screen.\n\nThe first entry adds an email account. You do not need it for Olad.' : 'Ada wrote: are you coming tonight?', true, x.id); }
const sounds = []; let ears = { text: '' };
const hear = t => sh(`am broadcast -a ng.olad.phone.HEARD -p ${PKG} --es words "${t}"`);
const item = (t, re) => +t.split('\n').find(l => /^\[\d+\]/.test(l) && re.test(l))?.match(/\d+/)[0] || 0;
async function own(label, tries = 8) { // a button of the app's own screen, found by its words
  for (let i = 0; i < tries; i++) { const m = sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml 2>/dev/null; true').match(new RegExp(`text="${label}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i')); if (m) { await wait(5000); /* uiautomator pauses the app's service for a moment */ sh(`input tap ${(+m[1] + +m[3]) >> 1} ${(+m[2] + +m[4]) >> 1}`); return true; } await wait(1500); } return false;
}
async function turnOn() { sh(`am start -W -n ${PKG}/.Main`); await wait(2500); const yes = code && at(code).state().on || await own('Turn on'); // it may be on already, from the tap before the phone was connected
  for (let i = 0; i < 20 && !(code && at(code).state().on); i++) await wait(500); const good = yes && !!code && at(code).state().on; if (!good) pic('0-not-on'); return good; }

try {
  adb('install', '-r', '-g', apk); await wait(4000);
  const give = () => { sh(`cmd appops set ${PKG} ACCESS_RESTRICTED_SETTINGS allow 2>/dev/null; settings put secure enabled_accessibility_services ${me}; settings put secure accessibility_enabled 1`); }, given = () => sh('dumpsys accessibility').split('\n').some(l => /Enabled services/.test(l) && l.includes(PKG));
  for (let i = 0; i < 5; i++) { give(); await wait(3000); if (given()) break; } ok('gets the right', given(), sh('settings get secure enabled_accessibility_services; dumpsys accessibility | grep -i services; logcat -d | grep -iE "olad|restricted" | tail -15')); sh('settings put system screen_off_timeout 1800000'); sh('input keyevent 82');
  // A browser that was never used first shows its own questions, and it cannot check the link between the app and a test address.
  sh('echo "_ --disable-fre --no-first-run --no-default-browser-check --disable-digital-asset-link-verification-for-url=http://10.0.2.2:9000" > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome 2>/dev/null; am force-stop com.android.chrome');
  sh(`am start -W -n ${PKG}/.Main`); await wait(3000); pic('1-app'); ok('the app opens', /ng\.olad\.phone/.test(sh('dumpsys activity activities | grep -i resumed')));
  { const n = pages.length; ok('Turn on first joins the phone to the account', await own('Turn on')); for (let i = 0; i < 60 && pages.length === n; i++) await wait(500); ok('the page opens for that', pages.length > n); await wait(3000); pic('1-join'); ok('nothing is on before that', !code); sh('am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "olad://phone?linked=1"'); await wait(3500); ok('comes on by itself after that', !!code && at(code).state().on); }
  ok('turns on', await turnOn(), sh('dumpsys accessibility | grep -iE "olad|bound|enabled|crash" | head -20; logcat -d -t 400 | grep -iE "olad|10.0.2.2" | tail -20')); await wait(800); pic('2-on'); ok('the eye shows', !!await dot());
  ok('says which phone', /Android/.test(at(code).state().about), at(code).state().about);

  let r = await step('phone_screen', {}, [DENY]); ok('“Don’t allow” stops the task', /did not allow/.test(r.text), r.text);
  let p = run('phone_screen', {}); await wait(2500); pic('3-task'); await press(ALLOW); r = await p; ok('does not look into its own app', /Olad does not look/.test(r.text), r.text);
  r = await step('phone_apps', {}); ok('lists the apps', /Settings/.test(r.text), r.text);
  r = await step('phone_do', { action: 'home' }); ok('goes home, without a new card', /App: /.test(r.text) && /Screen: \d+ by \d+/.test(r.text), r.text); r = await step('phone_screen', {}); ok('sends a picture', /^data:image\/jpeg;base64,/.test(r.shot || '')); if (r.shot) writeFileSync(`${dir}/4-what-olad-sees.jpg`, Buffer.from(r.shot.split(',')[1], 'base64'));
  r = await step('phone_do', { action: 'open_app', app: 'Settings' }); ok('opens an app', /App: Settings/.test(r.text) && item(r.text, /button/), r.text);
  const top = r.text; r = await step('phone_do', { action: 'swipe', direction: 'down' }); ok('scrolls', /Moved down/.test(r.text) && r.text.split('Screen:')[1] !== top.split('Screen:')[1], r.text);
  r = await step('phone_screen', {}); let n = item(r.text, /button “(Display|Battery|Storage|Sound|Notifications|Apps|System|Location)/i); p = run('phone_do', { action: 'tap', item: n, goal: 'Open this page' }); await wait(2500); pic('5-ask'); ok('asks before a tap in the settings', !!find(ALLOW)); await press(ALLOW); const next = await p; ok('taps', n > 0 && /Tapped/.test(next.text) && next.text.split('Screen:')[1] !== r.text.split('Screen:')[1], n + ' ' + next.text + r.text);
  r = await step('phone_do', { action: 'back' }); ok('goes back', /Went back/.test(r.text), r.text);
  r = await step('phone_do', { action: 'tap', item: 999 }); ok('refuses a number that is not there', /no item 999/.test(r.text), r.text);
  r = await step('phone_do', { action: 'open_app', app: 'Olad' }); ok('does not open itself', /no app called|does not open/.test(r.text), r.text);

  r = await step('phone_do', { action: 'open_app', app: 'Contacts' }); ok('opens Contacts', /Opened Contacts/.test(r.text), r.text); console.log(r.text);
  if ((n = item(r.text, /field “Search/))) { // newer phones have a search box on the first page
    r = await step('phone_do', { action: 'type', item: n, text: 'Ada' }); ok('types in a search box', /Typed/.test(r.text) && /: Ada/.test(r.text), r.text);
    sh('for p in $(pm list packages contacts | cut -d: -f2); do am force-stop $p; done'); await wait(1000); r = await step('phone_do', { action: 'open_app', app: 'Contacts' });
  }
  const form = /field “(?!Search)/; for (let i = 0; i < 4 && !item(r.text, form); i++) { // past the first questions of Contacts, to a new contact
    n = item(r.text, /device only|create|new contact|cancel|skip|don.t allow/i); if (!n) break; p = run('phone_do', { action: 'tap', item: n }); for (let k = 0; k < 6 && !find(ALLOW); k++) await wait(500); if (find(ALLOW)) await press(ALLOW); r = await p; console.log(r.text);
  }
  n = item(r.text, /field.*(first name|name)/i) || item(r.text, form); r = await step('phone_do', { action: 'type', item: n, text: 'Ada Test' }); ok('types', /Typed/.test(r.text) && /Ada Test/.test(r.text), n + ' ' + r.text); pic('6-typed');

  words = 'Something else'; r = await step('phone_screen', {}, [ALLOW]); ok('a new message is asked again', /App: /.test(r.text), r.text);
  { p = run('phone_do', { action: 'wait' }); await wait(300); pic('6-stop'); await halt(); } r = await p; ok('Stop ends the step', /stopped|not connected/.test(r.text), r.text); await wait(1500); ok('Stop turns it off', !at(code).state().on && !await dot()); r = await run('phone_screen', {}); ok('nothing works after Stop', /not connected/.test(r.text), r.text);
  ok('turns on again', await turnOn()); sh('input keyevent 223'); await wait(4000); ok('locking the screen turns it off', !at(code).state().on); sh('input keyevent 224'); sh('input keyevent 82');

  // "Only before paying, trading ...": a contact named Sell stands for the button of a trading app.
  sh('content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:'); const raw = [...sh('content query --uri content://com.android.contacts/raw_contacts --projection _id').matchAll(/_id=(\d+)/g)].at(-1)?.[1];
  sh(`content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:${raw} --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:Sell`); sh('for p in $(pm list packages contacts | cut -d: -f2); do am force-stop $p; done');
  sh(`am start -W -n ${PKG}/.Main`); await wait(2000); sh('input swipe 540 1500 540 1100 600'); await wait(1000); ok('chooses fewer questions', await own('Only before paying, trading, deleting or changing settings')); await wait(800); sh('input swipe 540 500 540 1900 300'); await wait(800); ok('turns on with fewer questions', await turnOn());
  words = 'Sell it'; r = await run('phone_do', { goal: 'Open', steps: [{ action: 'open_app', app: 'Contacts' }] }); // Contacts sometimes asks first where to save
  for (let i = 0; i < 3 && (n = item(r.text, /device only|skip|cancel|no thanks/i)); i++) r = await run('phone_do', { goal: 'Close the question', steps: [{ action: 'tap', item: n }] });
  p = run('phone_do', { goal: 'Sell', steps: [{ action: 'open_app', app: 'Contacts' }, { action: 'tap', find: 'Sell' }] }); for (let k = 0; k < 30 && !find(ALLOW); k++) await wait(500); pic('6-trade'); const askedTrade = !!find(ALLOW); if (askedTrade) await press(DENY); r = await p; ok('asks before Sell', askedTrade && /did not allow/.test(r.text), r.text);
  await link().finish('', true); await wait(3000); await eye(); await wait(1800); pic('6-off'); ok('the bar has a button that turns Olad off', !!find(LEAVE, 1500, .5) && await press(LEAVE)); await wait(1500); ok('off again', !at(code).state().on && !await dot());

  // Without questions: several steps in one go.
  sh(`am start -W -n ${PKG}/.Main`); await wait(2000); sh('input swipe 540 1500 540 1100 600'); await wait(1000); ok('chooses Never', await own('Never. Just do what I ask')); await wait(1200); pic('7-never'); ok('says what that means', await own('Work without asking')); await wait(1000); pic('8-chosen');
  sh('input swipe 540 500 540 1900 300'); await wait(800); ok('turns on without questions', await turnOn()); words = 'A task without questions'; let t = Date.now(), carded = false; const watch = setInterval(() => { carded ||= !!find(ALLOW); }, 1200);
  r = await run('phone_do', { goal: 'Look at the network settings', steps: [{ action: 'open_app', app: 'Settings' }, { action: 'tap', find: 'Network' }, { action: 'back' }, { action: 'swipe', direction: 'down' }] }); clearInterval(watch); t = Date.now() - t;
  ok('does four steps in one go', /Step 4: Moved down/.test(r.text), r.text); ok('asks nothing', !carded); ok('is quick', t < 25000, t + ' ms'); console.log(`four steps: ${t} ms`); pic('9-steps');
  { await run('phone_do', { goal: 'x', steps: [{ action: 'open_app', app: 'Settings' }] }); r = await run('phone_screen', {}); const [, w, h] = r.text.match(/Screen: (\d+) by (\d+)/) || [0, 1080, 2000], list = t => t.split('Screen:')[1]?.split('The picture is')[0]; ok('says how the picture and the screen compare', /The picture is \d+ by \d+\. A place in it, times [\d.]+/.test(r.text), r.text.slice(-300));
    const d = await run('phone_do', { goal: 'x', steps: [{ action: 'drag', x: w >> 1, y: Math.round(h * .75), x2: w >> 1, y2: Math.round(h * .3) }] }); ok('drags', /Moved it/.test(d.text) && list(d.text) !== list(r.text), d.text); const z = await run('phone_do', { goal: 'x', steps: [{ action: 'zoom', x: w >> 1, y: h >> 1 }, { action: 'zoom', x: w >> 1, y: h >> 1, out: true }] }); ok('zooms in and out', /Step 1: Zoomed[^]*Step 2: Zoomed/.test(z.text), z.text); }
  r = await run('phone_do', { goal: 'x', steps: [{ action: 'home' }, { action: 'tap', find: 'Zebra crossing' }, { action: 'back' }] }); ok('says which step did not work', /Step 2 was not done, and nor were/.test(r.text) && /App: /.test(r.text), r.text);
  t = Date.now(); r = await run('phone_do', { goal: 'x', steps: [{ action: 'open_link', url: 'https://www.youtube.com/results?search_query=cleaning+service' }] }); console.log(`link: ${Date.now() - t} ms\n${r.text.slice(0, 1500)}`); pic('10-link'); ok('opens an address', /Opened www.youtube.com|Olad does not/.test(r.text), r.text);

  p = run('phone_do', { goal: 'Sell', steps: [{ action: 'open_app', app: 'Contacts' }, { action: 'tap', find: 'Sell' }] }); let cardSell = false; const w2 = setInterval(() => { cardSell ||= !!find(ALLOW); }, 900); r = await p; clearInterval(w2); ok('Never does not ask before Sell', !cardSell && /Step 2: Tapped/.test(r.text), r.text);

  // In another app while the user stays where they are, and what the phone shows at the end.
  const front = () => (sh('dumpsys activity activities | grep -iE "topResumedActivity|ResumedActivity:" | head -1').match(/ ([\w.]+)\//) || [])[1] || '';
  sh('input keyevent 3'); await wait(1000); await step('phone_do', { action: 'open_app', app: 'Contacts' }); const was = front(); words = 'Is the phone on the internet?'; p = run('phone_do', { behind: true, goal: 'Look at the network settings', steps: [{ action: 'open_app', app: 'Settings' }, { action: 'swipe', direction: 'down' }, { action: 'swipe', direction: 'up' }, { action: 'swipe', direction: 'up' }, { action: 'swipe', direction: 'up' }, { action: 'tap', find: 'Network' }] });
  await wait(2500); pic('11-cover'); r = await p; ok('works under the cover', /Step 6: Tapped/.test(r.text) && /App: Settings/.test(r.text) && /internet|wi-?fi|sim/i.test(r.text), r.text); ok('the other app is open below', /settings/.test(front()), front()); ok('the eye shows on the cover', !!await dot());
  r = await run('phone_screen', {}); ok('a picture looks past the cover', !!r.shot); if (r.shot) writeFileSync(`${dir}/12-past.jpg`, Buffer.from(r.shot.split(',')[1], 'base64'));
  t = Date.now(); r = await run('phone_do', { goal: 'x', steps: [{ action: 'wait', seconds: 20 }] }); ok('waits until the screen stands still', /Waited/.test(r.text) && Date.now() - t < 12000, `${Date.now() - t} ms ${r.text}`);
  await link().finish('**Yes.** The phone is on the internet.', true); await wait(2500); pic('13-done'); ok('goes back to where the user was', front() === was, `${front()} not ${was}`); await wait(9000); pic('14-after');
  words = 'Open the settings'; r = await run('phone_do', { goal: 'x', steps: [{ action: 'open_app', app: 'Settings' }] }); await link().finish('The settings are open.', true); await wait(1500); pic('15-stays'); ok('stays in the app when the user wanted it', /settings/.test(front()), front());

  // The bar that opens from the eye, with voice still off.
  { const shot = (x, n) => x?.picture && writeFileSync(`${dir}/${n}.jpg`, Buffer.from(x.picture, 'base64')), until = async (f, s = 15) => { for (let i = 0; i < s * 4; i++) { if (await f()) return true; await wait(250); } return false; };
    await wait(12000); const n = told.length; await eye(); await wait(2500); pic('31-bar'); ok('the eye opens a bar with ready questions', !!find(CHIP, 1500, .5)); ok('the keyboard is there', /mInputShown=true/.test(sh('dumpsys input_method | grep mInputShown'))); ok('Olad stays on', at(code).state().on); ok('nothing is sent before a question', told.length === n);
    sh('input text "how%sdo%sI%schange%sthe%ssound"'); await wait(1200); pic('32-written'); t = Date.now(); sh('input keyevent 66'); await until(() => told.length > n); console.log(`typed question: ${Date.now() - t} ms`); let x = told[n]; shot(x?.screen, '33-seen');
    ok('sends the typed question with the screen below the bar', x?.words === 'how do I change the sound' && x.typed === true && !x.aloud && /^App: Settings/.test(x.screen?.text) && x.screen.picture?.length > 5000, JSON.stringify(x)?.slice(0, 600)); await wait(3500); pic('34-answer'); ok('the keyboard is gone', !/mInputShown=true/.test(sh('dumpsys input_method | grep mInputShown')));
const inBar = async () => (await dot())?.[0] < wide / 4, inPill = async () => (await dot())?.[0] > wide / 4;
    await wait(33000); pic('35-still'); ok('the answer stays until it is closed', await inBar()); await halt(); await wait(1200); ok('the bar closes', await inPill()); // its Close button is where the pill has Stop
    await eye(); await wait(2200); const c = find(CHIP, 1500, .5); if (c) sh(`input tap ${Math.round(wide * .2)} ${c[1]}`); await until(() => told.length > n + 1); x = told[n + 1]; shot(x?.screen, '36-seen'); ok('a ready question works', x?.words === 'What is this on my screen?' && /^App: Settings/.test(x.screen?.text), JSON.stringify(x)?.slice(0, 400)); ok('it knows what was asked before', x?.past?.at(-1)?.u === 'how do I change the sound', JSON.stringify(x?.past)); await wait(3000); await halt(); await wait(1200);
    await eye(); await wait(2200); sh('input keyevent 4'); await wait(1500); if (await inBar()) sh(`input tap ${wide >> 1} 1500`); await wait(1500); pic('37-outside'); ok('a tap beside the empty bar closes it', await inPill());
    await eye(true); await wait(2000); ok('holding the eye turns Olad off', !at(code).state().on && !await dot()); ok('turns on after that', await turnOn());
  }
  // The chat in the same app.
  { const n = pages.length, stack = () => sh('dumpsys activity activities | grep -E "Hist|ResumedActivity" | head -12'); sh(`am start -W -n ${PKG}/.Home`); for (let i = 0; i < 60 && pages.length === n; i++) await wait(500); await wait(5000); pic('38-chat'); console.log(stack()); const browser = front();
    ok('the chat opens from the icon', /^\/\?app=\d+$/.test(pages[n]) && browser !== PKG, `${pages.slice(n)} ${browser}`); ok('in the same app, not in a browser tab', /CustomTab|TrustedWeb|Webapp/i.test(stack().split('\n').find(l => /ResumedActivity/.test(l)) || '') || !/chrome/.test(browser), stack());
    chat = 'two'; words = 'Is the phone on the internet?'; r = await run('phone_do', { behind: true, goal: 'Look', steps: [{ action: 'open_app', app: 'Settings' }] }); await link().finish('Yes, it is.', true); await wait(3500); pic('39-back'); ok('a task from the chat goes back to the chat', front() === browser && /CustomTab|TrustedWeb|Webapp/i.test(stack()), stack()); await wait(9000);
    sh('am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d olad://phone'); await wait(1500); pic('40-controls'); ok('the page can open the phone’s own settings', front() === PKG); ok('still on after that', at(code).state().on); }

  // Help while the user writes: nothing leaves the phone before it is turned on, and never from the settings.
  const down = async () => { sh(`am start -W -n ${PKG}/.Main`); await wait(1500); for (let i = 0; i < 2; i++) { sh('input swipe 540 1700 540 500 300'); await wait(700); } }, fresh = () => sh('am force-stop com.google.android.contacts; am force-stop com.android.contacts; am start -W -a android.intent.action.INSERT -t vnd.android.cursor.dir/contact');
  const seek = async label => { for (let i = 0; i < 8; i++) { if (await own(label, 2)) return true; sh('input swipe 540 900 540 1400 400'); await wait(700); } return false; }; // from the bottom of the screen upwards
  // uiautomator (in own) turns Olad off, so the field is found by Olad itself.
  const write = async t => {
    fresh(); await wait(4000); for (let i = 0; i < 5; i++) { const q = (await run('phone_screen', {})).text, f = q.match(/^\[\d+\] field “.*” at (\d+),(\d+)/m), c = q.match(/^\[\d+\] \S+ “(?:Device|Cancel|Skip|No thanks|OK|Save to device|Don.t allow)[^”]*” at (\d+),(\d+)/im); if (c || f) { await wait(1000); sh(`input tap ${(f || c)[1]} ${(f || c)[2]}`); await wait(1500); if (f) { sh(`input text "${t}"`); return true; } } else await wait(1500); } return false;
  }, back = async () => { for (let i = 0; i < 3; i++) { sh('input swipe 540 500 540 1900 300'); await wait(500); } return turnOn(); };
  answer = { better: 'I will be there at five.', fact: 'Writes short sentences' }; ok('a field to write in', await write('i%sgo%sreach%sby%sfive')); await wait(4000); ok('sends nothing while the help is off', !asked.length, JSON.stringify(asked));
  await down(); ok('chooses the writing help', await seek('When I am writing')); await wait(1200); pic('16-help'); ok('says what is read', await own('Turn on')); await wait(1000); pic('17-chosen'); ok('turns on with the help', await back());
  await write('i%sgo%sreach%sby%sfive'); t = Date.now(); for (let k = 0; k < 20 && !find(ALLOW); k++) await wait(300); pic('18-better'); ok('suggests better words', /i go reach by five/i.test(asked.at(-1)?.draft) && !!find(ALLOW), JSON.stringify(asked.at(-1))); console.log(`suggestion after ${Date.now() - t} ms`); ok('Copy closes the card', await press(ALLOW) && (await wait(900), !find(ALLOW)));
  await down(); ok('observes everything', await seek('Observe everything')); await wait(1000); await own('Turn on'); await wait(1000); ok('turns on to observe', await back()); const n0 = asked.length; answer = { tip: 'You have one contact called Sell.' }; sh('am force-stop com.google.android.contacts; am force-stop com.android.contacts'); sh('monkey -p $(pm list packages contacts | grep -E "^package:com.(google.)?android.contacts$" | head -1 | cut -d: -f2) -c android.intent.category.LAUNCHER 1'); for (let k = 0; k < 40 && asked.length === n0; k++) await wait(700); await wait(1200); pic('19-observing'); ok('looks at a screen without writing', asked.at(-1)?.watch === 'screen' && asked.length > n0, JSON.stringify(asked.at(-1)));
  const n1 = asked.length; sh('am start -W -a android.settings.SETTINGS'); await wait(24000); ok('never reads the settings', asked.length === n1, JSON.stringify(asked.slice(n1))); ok('still on', at(code).state().on);
  await down(); ok('shows what it learned', await seek('What Olad learned \\(\\d+\\)')); await wait(1000); pic('20-learned'); ok('deletes it', await own('Delete all'));

  // Voice. The words come in as if someone had spoken them, because a simulated phone has nobody who talks.
  told.length = 0; await wait(800); await down(); ok('chooses that both talk', await seek('We both talk')); await wait(800); ok('asks before it listens for its name', await own('Listen for “Hey Olad”')); await wait(1200); pic('21-word'); ok('listens for its name', await own('Listen')); await wait(1200); pic('22-voice'); ok('turns on with voice', await back()); await wait(1500);
  ok('the microphone runs with its notification', /foregroundServiceType=0x0*80|types=0x0*80|isForeground=true/.test(sh(`dumpsys activity services ${PKG}/.Ear`)), sh(`dumpsys activity services ${PKG}/.Ear | head -40; logcat -d | grep -i olad | tail -10`));
  sh('input keyevent 3'); await wait(1200); pic('23-mic'); hear('We are only talking here'); await wait(1500); ok('other words stay on the phone', !told.length, JSON.stringify(told));
  const until = async (f, s = 15) => { for (let i = 0; i < s * 4; i++) { if (await f()) return true; await wait(250); } return false; }; t = Date.now(); hear('Hey Olad, open Settings'); await until(() => told.length); ok('hears its name', told[0]?.words === 'open Settings' && told[0].aloud === true && /^[a-z0-9]{24}$/.test(told[0].id), JSON.stringify(told)); ok('does what was said', await until(() => /settings/.test(front()))); console.log(`spoken task: ${Date.now() - t} ms`); await wait(1200); pic('24-answer'); await wait(6000);
  for (let i = 0; i < 6 && told.length < 2; i++) { hear('Hey Olad, what is the latest message'); await until(() => told.length > 1, 4); } /* it does not listen while it speaks, and the voice of a simulated phone starts slowly */ ok('remembers what was said before', told[1]?.past?.[0]?.u === 'open Settings' && /is open/.test(told[1].past[0].a), JSON.stringify({ ...told[1], screen: !!told[1]?.screen })); await wait(1500); pic('25-read'); await wait(7000);
  { const n = told.length; t = Date.now(); hear('Hey Olad, what is that'); await until(() => told.length > n); const x = told[n]?.screen; console.log(`screen with the question: ${Date.now() - t} ms`); ok('sends the screen along with a question about it', x?.text?.startsWith('App: ') && x.picture?.length > 5000, JSON.stringify(told[n])?.slice(0, 600)); if (x?.picture) writeFileSync(`${dir}/28-that.jpg`, Buffer.from(x.picture, 'base64')); await wait(2500); pic('29-answer'); ok('and not with other words', !told[0].screen); await wait(8000); }
  sh('input keyevent 26'); await wait(3000); ok('stays on in the dark', at(code).state().on && /Asleep|Dozing/.test(sh('dumpsys power | grep mWakefulness='))); hear('Hey Olad, switch on my phone'); ok('wakes the phone', await until(() => /mWakefulness=Awake/.test(sh('dumpsys power | grep mWakefulness='))), sh('dumpsys power | grep mWakefulness')); ok('an unlocked phone opens', await until(() => !/(mDreamingLockscreen|isKeyguardShowing|showing)=true/.test(sh('dumpsys window policy | grep -iE "isKeyguardShowing|showing=" ')), 8), sh('dumpsys window policy | grep -iE "keyguard|showing" | head')); await wait(4000);
  sh('locksettings set-pin 1234'); await wait(1000); sh('input keyevent 26'); await wait(3500); const n2 = told.length; hear('Hey Olad, open Contacts'); await wait(4000); pic('26-locked'); ok('a locked phone is only woken', told.length === n2 && /mWakefulness=Awake/.test(sh('dumpsys power | grep mWakefulness=')), JSON.stringify(told.slice(n2)).slice(0, 600)); sh('input text 1234'); await wait(400); sh('input keyevent 66'); ok('goes on after the user unlocked it', await until(() => told.length > n2) && told.at(-1).words === 'open Contacts', JSON.stringify(told.slice(n2)).slice(0, 600)); ok('opens the app then', await until(() => /contacts/.test(front())), front()); await wait(1500); pic('27-after-lock'); sh('locksettings clear --old 1234');
  // A real sentence, as sound: the phone tries by itself, then its speech service, then Olad's.
  await wait(6000); const n3 = told.length; ears = { code: 'spent', error: '“Hey Olad” can’t hear you now, because today’s free amount for speech is used up. Tap the microphone beside the eye instead.' };
  t = Date.now(); for (let i = 0; i < 3 && !sounds.length; i++) { hear('#sound'); await until(() => sounds.length, 24); } /* after an answer it first listens for the next words, and a simulated phone has nobody who talks */ ok('a sentence that the phone cannot read goes to Olad', sounds.length > 0 && sounds[0].wav.length > 80000, `${sounds.length}\n${sh('logcat -d | grep -iE "olad|Speech|Recogn" | tail -30')}`); console.log(`to Olad's speech service: ${Date.now() - t} ms`); await wait(1500); pic('30-spent');
  await wait(9000); ears = { text: 'Hey Olad, open Contacts' }; hear('#sound'); ok('and is done once it is understood', await until(() => told.length > n3, 40) && told.at(-1).words === 'open Contacts', JSON.stringify(told.slice(n3)).slice(0, 300)); await wait(8000);
  await wait(6000); hear('Hey Olad, go to sleep'); ok('turns off by voice', await until(() => !at(code).state().on)); await wait(800); ok('the microphone is off then', !/Ear/.test(sh(`dumpsys activity services ${PKG} | grep ServiceRecord; true`)), sh(`dumpsys activity services ${PKG} | grep ServiceRecord; true`));
} catch (e) { ok('the test ran to its end', false, e.stack); }
const crash = sh('logcat -d -b crash').split('\n').filter(l => /olad/.test(l)); ok('no crash', !crash.length, sh('logcat -d -b crash | tail -40'));
if (process.env.GITHUB_ACTIONS) for (const l of lines) console.log(`::${l.startsWith('PASS') ? 'notice' : 'error'} title=Phone test::${l.replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
console.log(bad ? `${bad} failed` : 'All passed'); process.exit(bad ? 1 : 0);
