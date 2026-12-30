// Olad's Android app (android/, Home.java) opens the page with ?app= and its version. The page then offers the phone's own settings
// in place of a download. The number leaves the address bar at once and counts for this tab only.
const NOW = 10; // versionCode of /olad.apk
const p = new URLSearchParams(location.search); let v = +p.get('app') || 0;
if (p.has('app')) { p.delete('app'); history.replaceState(history.state, '', location.pathname + (p.size ? '?' + p : '') + location.hash); try { sessionStorage.setItem('olad.app', v); } catch {} }
else try { v = +sessionStorage.getItem('olad.app') || 0; } catch {}
export const inApp = v > 0, oldApp = v > 0 && v < NOW, android = /Android/.test(navigator.userAgent);
const phone = q => `intent://phone${q}#Intent;scheme=olad;package=ng.olad.phone;end`;
export const CONTROLS = phone(''), JOINED = phone('?linked=1'), JOIN = phone('?link=1'); // the phone's own settings: opened, after it was connected, or to connect it
// The living eye, the same as on the phone's screen. style.css lets it look around and blink.
export const EYE = '<svg class="eye" viewBox="0 0 48 30" aria-hidden="true"><path class="lid" d="M3 15Q24-9 45 15Q24 39 3 15z"/><g class="iris"><circle cx="24" cy="15" r="9.4"/><circle class="pupil" cx="24" cy="15" r="4.4"/><circle class="glint" cx="21" cy="11.6" r="2"/></g></svg>';
