// Light, dark or the device's own setting, and the accent colour. It is kept on this device. This runs in the head of every page,
// before anything is drawn, so that a dark page never starts white.
{
  const KEEP = 'olad.look', root = document.documentElement, night = matchMedia('(prefers-color-scheme:dark)');
  let v = {}, top = false; try { v = JSON.parse(localStorage.getItem(KEEP)) || {}; } catch {}
  // The colour of the phone's status bar. top: the pages for logging in are black there.
  const bar = () => { const dark = v.theme ? v.theme === 'dark' : night.matches; for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = top ? (dark ? '#171717' : '#0d0d0d') : dark ? '#0d0d0d' : '#fcfcfc'; };
  const put = () => { for (const k of ['theme', 'accent']) v[k] ? root.dataset[k] = v[k] : delete root.dataset[k]; bar(); };
  put(); night.addEventListener('change', bar);
  addEventListener('storage', e => { if (e.key === KEEP) { try { v = JSON.parse(e.newValue) || {}; } catch { v = {}; } put(); } });
  window.look = { get: k => v[k] || '', set(k, to) { v = { ...v, [k]: to }; try { localStorage.setItem(KEEP, JSON.stringify(v)); } catch {} put(); }, top(on) { top = on; bar(); } };
}
