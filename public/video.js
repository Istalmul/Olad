// Lets models that see pictures, but not videos, watch a video: still frames are taken from it in this browser.
// Several frames go on one sheet, in order, each with its time in the corner.
const once = (el, ev, ms = 15000) => new Promise((ok, no) => {
  const t = setTimeout(() => end(no), ms), good = () => end(ok), bad = () => end(no);
  const end = f => { clearTimeout(t); el.removeEventListener(ev, good); el.removeEventListener('error', bad); f(); };
  el.addEventListener(ev, good); el.addEventListener('error', bad);
});
export const clock = s => { s = Math.floor(s); const m = Math.floor(s / 60) % 60, h = Math.floor(s / 3600); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const stamp = s => s < 60 ? s.toFixed(1) + 's' : clock(s);

export async function frames(blob) {
  const v = document.createElement('video'), u = URL.createObjectURL(blob);
  v.muted = v.playsInline = true; v.preload = 'auto';
  try {
    const ready = once(v, 'loadeddata', 30000); v.src = u; v.load(); await ready;
    // Videos recorded in a browser do not say how long they are until their end is reached.
    if (!isFinite(v.duration)) { const s = once(v, 'seeked'); v.currentTime = 1e7; await s; }
    const secs = isFinite(v.duration) ? v.duration : v.currentTime, W = v.videoWidth, H = v.videoHeight;
    if (!W || !H || !(secs > 0)) throw 0;
    const grid = secs > 60 ? 3 : 2, per = grid * grid, count = secs < 4 ? 4 : secs < 12 ? 8 : 4 * per;
    const k = Math.min(1, 1536 / grid / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), sheets = [];
    for (let i = 0, c, g; i < count; i++) {
      const n = i % per, t = (i + 0.5) / count * secs;
      if (!n) { c = document.createElement('canvas'); c.width = w * grid; c.height = h * Math.ceil(Math.min(per, count - i) / grid); g = c.getContext('2d'); }
      const s = once(v, 'seeked'); v.currentTime = t; await s;
      const x = n % grid * w, y = Math.floor(n / grid) * h, size = Math.max(11, Math.round(Math.min(w, h) / 16)), text = stamp(t);
      g.drawImage(v, x, y, w, h);
      g.font = `600 ${size}px sans-serif`; g.textBaseline = 'middle';
      g.fillStyle = '#000b'; g.fillRect(x, y, g.measureText(text).width + size, size * 1.6); g.fillStyle = '#fff'; g.fillText(text, x + size / 2, y + size * .85);
      if (n === per - 1 || i === count - 1) sheets.push(c.toDataURL('image/jpeg', .8));
    }
    return { secs, count, grid, sheets };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}
const seen = new Map;
export async function framesOf(f, blob) {
  if (f.kind === 'frames') return JSON.parse(await blob.text());
  if (!seen.has(f.id)) { if (seen.size > 5) seen.delete(seen.keys().next().value); seen.set(f.id, await frames(blob)); }
  return seen.get(f.id);
}
export const about = (f, x) => `Video "${f.name}", ${clock(x.secs)} long, shown as ${x.count} still frames in time order, ${x.grid} to a row, left to right and then down. Each frame has its time in its corner. The sound is not included:`;
