// Opens public websites for a logged-in user, so their AI can read them. Two ways:
// "get" passes on one page or style sheet, and "shot" takes a picture of the page in Cloudflare's own browser.
// The user's cookies and keys are never sent to the site, and private addresses are refused.
const MAX_GET = 3e6, MAX_PDF = 12e6, HOPS = 5;
const TYPES = /^(text\/|application\/(xhtml\+xml|xml|json|ld\+json|rss\+xml|atom\+xml|pdf)\b)/i;
export const AGENT = 'Mozilla/5.0 (compatible; Olad/1.0)';
const no = (error, status = 400) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

// Is this address on the open internet? Takes what DNS answers, as text.
export function isPublicIp(ip) {
  const v4 = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
  if (v4) {
    const [a, b, c] = v4;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32)
      || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
  }
  // Public IPv6 is 2000::/3. Teredo, documentation and 6to4 addresses in it can hide a private one.
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2001:0{0,4}:|2001:0?db8:|2002:)/i.test(ip);
}
// Checks the address as written. Returns a URL, or null.
export function publicUrl(text, self) {
  let u; try { u = new URL(text); } catch { return null; }
  const h = u.hostname.replace(/\.$/, '').toLowerCase();
  if (!/^https?:$/.test(u.protocol) || u.port || u.username || u.password || String(text).length > 2000) return null;
  // Numbers and [IPv6] are refused whole: real websites have names.
  if (!h.includes('.') || h.includes(':') || /^[\d.]+$/.test(h) || h === self) return null;
  if (/\.(local|localhost|internal|intranet|lan|home|corp|private|test|invalid|onion|arpa)$/.test(h)) return null;
  u.hash = '';
  return u;
}
export async function resolves(host, signal) {
  const ask = async type => {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { Accept: 'application/dns-json' }, signal });
    return ((await r.json()).Answer || []).filter(a => a.type === 1 || a.type === 28).map(a => a.data);
  };
  const all = (await Promise.all([ask('A'), ask('AAAA')])).flat();
  return all.length > 0 && all.every(isPublicIp);
}
// Follows redirects one at a time, so each new address is checked too.
async function open(text, self, signal) {
  let u = publicUrl(text, self);
  for (let i = 0; u && i <= HOPS; i++) {
    if (!await resolves(u.hostname, signal)) return null;
    const r = await fetch(u.href, { redirect: 'manual', signal, headers: { 'User-Agent': AGENT, Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8', 'Accept-Language': 'en;q=0.9,*;q=0.5' } });
    const to = r.status >= 300 && r.status < 400 && r.headers.get('Location');
    if (!to) return { r, u };
    await r.body?.cancel();
    try { u = publicUrl(new URL(to, u).href, self); } catch { return null; }
  }
  return null;
}
// Passes on at most "max" bytes, then ends.
const upTo = max => new TransformStream({ transform(chunk, c) { if (chunk.byteLength >= max) { c.enqueue(chunk.subarray(0, max)); c.terminate(); } else { max -= chunk.byteLength; c.enqueue(chunk); } } });
const REFUSED = 'This address cannot be opened. It may be wrong, private, or not on the public internet.';

export async function get(text, self) {
  try {
    const got = await open(text, self, AbortSignal.timeout(20000));
    if (!got) return no(REFUSED);
    const { r, u } = got, type = r.headers.get('Content-Type') || 'text/html';
    if (!r.ok) { await r.body?.cancel(); return no(`The website answered with error ${r.status}.`, 502); }
    if (!TYPES.test(type)) { await r.body?.cancel(); return no('This is not a page or a document that can be read.', 415); }
    // Always plain bytes, never a page: a browser must not run a stranger's page on Olad's address.
    return new Response(r.body?.pipeThrough(upTo(/pdf/i.test(type) ? MAX_PDF : MAX_GET)), { headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox', 'Cache-Control': 'no-store', 'X-Page-Type': type.replace(/[^\x20-\x7e]/g, ''), 'X-Page-Url': u.href } });
  } catch { return no('The website did not answer.', 504); }
}

// The browser also refuses, for everything a page loads, any address that is a number or a private name.
const PRIVATE = String.raw`^\w+://([^/@]*@)?([\d.]+|\[[^/]*|[^./:]+|[^/:]+\.(local|localhost|internal))(:\d+)?(/|$)`;
// Does the steps in the page: finds what is meant by its words, taps or types like a user, and notes what the page shows after it.
export const doing = steps => `(() => { const __name = f => f; (${async function (steps) {
  const root = document.documentElement, list = [], said = [], sleep = ms => new Promise(ok => setTimeout(ok, ms)), save = x => root.setAttribute('data-olad-did', JSON.stringify({ list, ...x }));
  window.alert = m => { said.push('a message: ' + m); }; window.confirm = m => { said.push('a question, answered with OK: ' + m); return true; }; window.prompt = m => { said.push('a question, left empty: ' + m); return ''; };
  const low = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase(), there = e => !e.checkVisibility || e.checkVisibility(), one = l => l.find(there) || l[0];
  const find = (on, field) => {
    const w = low(on), all = q => [...document.querySelectorAll(q)], names = e => [e.innerText, e.value && /^(button|submit)$/.test(e.type) ? e.value : '', e.getAttribute('aria-label'), e.title, e.placeholder, e.name, e.id, ...[...(e.labels || [])].map(l => l.innerText)].map(low).filter(Boolean);
    if (!w) return null; const l = all(field ? 'input,textarea,select,[contenteditable]' : 'button,a,summary,label,input,select,[role],[onclick],[tabindex]');
    let e = one(l.filter(e => names(e).includes(w))); if (e) return e; try { e = one(all(on)); if (e) return e; } catch {}
    return one(l.filter(e => names(e).some(n => n.includes(w)))) || (field ? null : one(all('body *').filter(e => low(e.innerText) === w).reverse()));
  };
  const lines = () => (document.body.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
  save({}); await sleep(300);
  for (const s of steps) {
    const was = lines(), kind = s.do, name = `${kind} ${s.on ? `"${String(s.on).slice(0, 60)}"` : ''}${s.text ? ` with "${String(s.text).slice(0, 60)}"` : ''}`; said.length = 0; let bad = '';
    try {
      const e = kind === 'wait' ? null : s.on ? find(s.on, kind === 'type' || kind === 'choose') : document.activeElement;
      if (kind === 'wait') await sleep(700);
      else if (!e) bad = 'nothing like this is on the page';
      else if (kind === 'tap') {
        if (e.disabled) bad = 'it is switched off (disabled)'; else {
          e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerId: 1, pointerType: 'touch', isPrimary: true }, over = document.elementFromPoint(at.clientX, at.clientY);
          if (over && !e.contains(over) && !over.contains(e)) bad = `something covers it: ${over.tagName.toLowerCase()}${over.className && typeof over.className === 'string' ? '.' + over.className.split(' ')[0] : ''}`;
          else { for (const [T, t] of [[PointerEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [PointerEvent, 'pointerup'], [MouseEvent, 'mouseup']]) e.dispatchEvent(new T(t, at)); e.focus?.(); e.click(); }
        }
      } else if (kind === 'key') { const k = { key: s.text || 'Enter', code: s.text || 'Enter', bubbles: true, cancelable: true }, go = e.dispatchEvent(new KeyboardEvent('keydown', k)); e.dispatchEvent(new KeyboardEvent('keyup', k)); if (go && k.key === 'Enter' && e.form) e.form.requestSubmit(); }
      else {
        e.focus?.(); let v = String(s.text ?? '');
        if (e.isContentEditable) e.textContent = v; else { if (e.tagName === 'SELECT') { const o = [...e.options].find(o => low(o.text) === low(v) || o.value === v); if (!o) bad = 'there is no such choice'; else v = o.value; } if (!bad) Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, v); }
        if (!bad) for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true }));
      }
    } catch (x) { bad = String(x?.message || x).slice(0, 150); }
    await sleep(450); const now = lines(), fresh = now.filter(t => !was.includes(t)), gone = was.filter(t => !now.includes(t)), cut = l => l.slice(0, 6).join(' | ').slice(0, 300);
    list.push(`${name}: ${bad ? 'did not work, ' + bad : [said.length ? 'the page showed ' + said.join(', ').slice(0, 300) : '', fresh.length ? 'new text: ' + cut(fresh) : '', gone.length ? 'gone: ' + cut(gone) : ''].filter(Boolean).join('. ') || (kind === 'tap' ? 'done, but no text on the page changed' : 'done')}`); save({});
  }
  save({ text: lines().join('\n').slice(0, 3000) });
}})(${JSON.stringify(steps).replace(/</g, '\\u003c')}); })()`; // __name: the tool that packs Olad for the server puts it into functions
// Takes a picture of a page that the AI made, on a computer or a phone, and gives the errors that the page itself wrote down (src/drive.js).
// steps: things to do on the page first, [{ do, on, text }]. They run as a script in the page, which writes down what happened.
export async function look(browser, url, phone, steps) {
  if (!browser) return { error: 'Pictures of websites are not set up.' };
  const ask = () => browser.quickAction('snapshot', {
    url, viewport: phone ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 800 }, screenshotOptions: { type: 'jpeg', quality: 60, fullPage: true },
    gotoOptions: { waitUntil: 'load', timeout: 25000 }, waitForTimeout: 3000 + (steps ? 1000 + steps.length * 900 : 0), ...(steps ? { addScriptTag: [{ content: doing(steps) }] } : {}), bestAttempt: true, rejectRequestPattern: [PRIVATE],
  });
  try {
    let r = await ask(); if (r.status === 429) { await r.body?.cancel(); await new Promise(ok => setTimeout(ok, 11e3)); r = await ask(); } // free accounts get one picture every 10 seconds
    if (!r.ok) { const t = await r.text().catch(() => ''); console.error('look', r.status, t.slice(0, 300)); return { error: r.status === 429 ? 'The free browser time of today is used up, so no picture could be taken.' : 'No picture could be taken right now.' }; }
    const { result } = await r.json(), top = (result?.content || '').slice(0, 60000), read = (k, or) => { const m = new RegExp(`data-olad-${k}="([^"]*)"`).exec(top); if (m) try { return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')); } catch {} return or; };
    const errors = read('errors', []), did = steps && read('did', null);
    return { shot: result?.screenshot ? 'data:image/jpeg;base64,' + result.screenshot.replace(/^data:[^,]*,/, '') : '', errors, ...(steps ? { did: did ? did.list.map((t, i) => `${i + 1}. ${t}`).join('\n') + (did.text !== undefined ? `\n\nThe text on the page afterwards:\n${did.text}` : '\nThe steps did not get to the end.') : 'A step opened another page, or the page did not let the steps run. Test one page at a time, and look at the other page by its name.' } : {}) };
  } catch (e) { console.error(e); return { error: 'No picture could be taken right now.' }; }
}
export async function shot(text, self, browser) {
  if (!browser) return no('Pictures of websites are not set up.', 501);
  try {
    const got = await open(text, self, AbortSignal.timeout(20000));
    if (!got) return no(REFUSED);
    await got.r.body?.cancel();
    const r = await browser.quickAction('snapshot', {
      url: got.u.href, viewport: { width: 1280, height: 1600 }, screenshotOptions: { type: 'jpeg', quality: 60 },
      gotoOptions: { waitUntil: 'load', timeout: 25000 }, waitForTimeout: 1500, bestAttempt: true, rejectRequestPattern: [PRIVATE],
    });
    if (!r.ok) { await r.body?.cancel(); return no('No picture could be taken right now.', r.status === 429 ? 429 : 502); }
    return new Response(r.body, { headers: { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
  } catch { return no('No picture could be taken right now.', 502); }
}
