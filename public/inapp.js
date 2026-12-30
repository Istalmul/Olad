// Olad's Android app (android/, Home.java) opens the page with ?app= and its version. The page then offers the phone's own settings
// in place of a download. The number leaves the address bar at once and counts for this tab only.
const NOW = 9; // versionCode of /olad.apk
const p = new URLSearchParams(location.search); let v = +p.get('app') || 0;
if (p.has('app')) { p.delete('app'); history.replaceState(history.state, '', location.pathname + (p.size ? '?' + p : '') + location.hash); try { sessionStorage.setItem('olad.app', v); } catch {} }
else try { v = +sessionStorage.getItem('olad.app') || 0; } catch {}
export const inApp = v > 0, oldApp = v > 0 && v < NOW, android = /Android/.test(navigator.userAgent);
export const CONTROLS = 'intent://phone#Intent;scheme=olad;package=ng.olad.phone;end'; // opens the phone's own settings
