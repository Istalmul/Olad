// When a scheduled task runs. Used by the page and by the server (src/tasks.js).
// s: { every: 'once' | 'hour' | 'day' | 'work' | 'week' | 'month', at: '08:00', day: 0-6 (0 is Sunday) or 1-31, date: '2027-01-15', zone }
const DAY = 864e5, pad = n => String(n).padStart(2, '0');
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clocks = new Map;
// The clock on the wall in that time zone, written as if it were UTC.
function wall(t, zone) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const p = Object.fromEntries(clocks.get(zone).formatToParts(t).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
function real(w, zone) { let t = w; for (let i = 0; i < 3; i++) t += w - wall(t, zone); return t; }

export function good(s) {
  if (!s || !['once', 'hour', 'day', 'work', 'week', 'month'].includes(s.every) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.at || '')) return false;
  if (s.every === 'once' && !(/^\d{4}-\d\d-\d\d$/.test(s.date || '') && Date.parse(s.date))) return false;
  if (s.every === 'week' && !(Number.isInteger(s.day) && s.day >= 0 && s.day < 7) || s.every === 'month' && !(Number.isInteger(s.day) && s.day > 0 && s.day < 32)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: s.zone }); return !!s.zone; } catch { return false; }
}
// The first time after "from", or null when there is none.
export function next(s, from = Date.now()) {
  const [h, m] = s.at.split(':').map(Number), now = wall(from, s.zone), day0 = now - now % DAY, tod = (h * 60 + m) * 6e4;
  if (s.every === 'once') { const t = real(Date.parse(s.date) + tod, s.zone); return t > from ? t : null; }
  if (s.every === 'hour') { const t = from - from % 36e5 + m * 6e4; return t > from ? t : t + 36e5; }
  for (let i = 0; i < 40; i++) {
    const d = new Date(day0 + i * DAY), wd = d.getUTCDay(), size = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    if (s.every === 'work' && (wd === 0 || wd === 6) || s.every === 'week' && wd !== s.day || s.every === 'month' && d.getUTCDate() !== Math.min(s.day, size)) continue;
    const t = real(day0 + i * DAY + tod, s.zone); if (t > from) return t;
  }
  return null;
}
export function say(s) {
  if (s.every === 'once') return `Once, on ${new Date(s.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} at ${s.at}`;
  if (s.every === 'hour') return `Every hour, at :${s.at.slice(3)}`;
  return `${{ day: 'Every day', work: 'Every weekday', week: `Every ${DAYS[s.day]}`, month: `Every month, on day ${s.day}` }[s.every]} at ${s.at}`;
}
export const today = (zone, t = Date.now()) => { const d = new Date(wall(t, zone)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const clock = (zone, t = Date.now()) => { const d = new Date(wall(t, zone)); return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${d.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
