// Turns notifications on this device on and off. src/push.js sends them, and sw.js shows them.
const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pack = s => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; }, bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export function notify(x) {
  const { api, toast } = x; let on = false, busy = false, known = !able(); const NO = 'olad.bell', $ = id => document.getElementById(id);
  const said = v => { try { if (v === undefined) return localStorage.getItem(NO); v ? localStorage.setItem(NO, v) : localStorage.removeItem(NO); } catch {} }; const boxes = () => document.querySelectorAll('[data-notify]');
  const about = () => !able() ? /iPhone|iPad/.test(navigator.userAgent) ? 'On an iPhone, first add Olad to your Home Screen and open it from there.' : 'This browser cannot show notifications.' : Notification.permission === 'denied' ? 'Notifications are blocked. Allow them for Olad in your browser’s site settings.' : 'Tells you when an answer or a scheduled task is ready and Olad is not open.';
  const html = () => `<label class="switch" data-notify><input type="checkbox" role="switch" ${on ? 'checked' : ''} ${able() ? '' : 'disabled'}><span><b>Notifications on this device</b><small>${about()}</small></span></label>`;
  const draw = () => { for (const b of boxes()) b.outerHTML = html(); };
  const mine = async () => (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
  async function turn(want) {
    if (!want) { const s = await mine(); if (s) { await api('push/off', { device: pack(s) }).catch(() => {}); await s.unsubscribe(); } on = false; return; }
    if (await Notification.requestPermission() !== 'granted') return;
    const { key } = await api('push/state', {}); await navigator.serviceWorker.register('/sw.js'); const reg = await navigator.serviceWorker.ready, o = { userVisibleOnly: true, applicationServerKey: bytes(key) };
    let s; try { s = await reg.pushManager.subscribe(o); } catch (e) { const old = await reg.pushManager.getSubscription(); if (!old) throw e; await old.unsubscribe(); s = await reg.pushManager.subscribe(o); }
    on = (await api('push/on', { device: pack(s) })).on;
  }
  // While the first replies are written, Olad offers to tell the user when they are done. "No thanks" is remembered on this device.
  $('bellNo').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  $('bellNo').onclick = () => { said('no'); $('bellBar').hidden = true; };
  $('bellYes').onclick = async () => {
    $('bellYes').disabled = true;
    try { await turn(true); if (on) toast('Notifications are on.'); else if (Notification.permission === 'denied') toast('Notifications are blocked. Allow them for Olad in your browser’s site settings.'); }
    catch (e) { if (!e?.error) console.error(e); toast(e?.error || 'Notifications could not be turned on in this browser.'); } finally { $('bellYes').disabled = false; $('bellBar').hidden = true; draw(); }
  };
  document.addEventListener('change', async e => {
    const b = e.target.closest?.('[data-notify] input'); if (!b || busy) return; busy = true; b.disabled = true;
    try { await turn(b.checked); said(on ? '' : 'no'); $('bellBar').hidden = true; if (on) toast('Notifications are on.'); } catch (e) { if (!e?.error) console.error(e); toast(e?.error || 'Notifications could not be turned on in this browser.'); } finally { busy = false; draw(); }
  });
  return {
    html, get on() { return on; },
    // At the start: is this device on for this user? A browser can change its address, so it is told again.
    async check() { if (!able()) return; if (Notification.permission !== 'granted') { known = true; return; } try { const s = await mine(); if (s) { on = (await api('push/state', { device: pack(s) })).on; draw(); } known = true; } catch {} },
    offer() { if (known && able() && !on && Notification.permission !== 'denied' && !said()) $('bellBar').hidden = false; },
    // Before logging out, so that the next person on this device gets nothing.
    async leave() { if (able() && on) await turn(false).catch(() => {}); },
  };
}
