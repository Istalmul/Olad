// Reads a calendar in iCalendar form (.ics) and lists what happens between two moments, repeating events included.
const DAY = 864e5, DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const plain = s => (s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

// How far a time zone is from UTC at that moment, in milliseconds.
const zones = new Map;
function offset(t, zone) {
  let f = zones.get(zone);
  if (f === undefined) { try { f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { f = null; } zones.set(zone, f); }
  if (!f) return 0;
  const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
}
// "wall" is the time on the clock there, written as if it were UTC.
export const real = (wall, zone) => { if (!zone) return wall; const t = wall - offset(wall, zone); return wall - offset(t, zone); };
function when(value, zone, home) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(value || ''); if (!m) return null;
  return { wall: Date.UTC(m[1], m[2] - 1, m[3], m[4] || 0, m[5] || 0, m[6] || 0), zone: m[7] ? '' : zone || home, day: m[4] === undefined };
}
function parse(text) {
  const events = []; let e = null, deep = 0, home = '';
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^;:]*))*):(.*)$/.exec(line); if (!m) continue;
    const [, k, params, v] = m, name = k.toUpperCase();
    if (name === 'BEGIN') { if (v === 'VEVENT') e = { skip: [] }; else if (e) deep++; continue; }
    if (name === 'END') { if (v === 'VEVENT') { if (e?.start) events.push(e); e = null; deep = 0; } else if (e) deep--; continue; }
    if (name === 'X-WR-TIMEZONE') home = v;
    if (!e || deep) continue;
    const zone = /TZID="?([^";:]+)/i.exec(params)?.[1];
    if (name === 'DTSTART') e.start = when(v, zone, home); else if (name === 'DTEND') e.end = when(v, zone, home); else if (name === 'RRULE') e.rule = Object.fromEntries(v.split(';').map(x => x.split('=')));
    else if (name === 'EXDATE') e.skip.push(...v.split(',').map(x => when(x, zone, home)?.wall)); else if (name === 'RECURRENCE-ID') e.instead = when(v, zone, home)?.wall;
    else if (name === 'SUMMARY') e.title = plain(v); else if (name === 'LOCATION') e.place = plain(v); else if (name === 'DESCRIPTION') e.notes = plain(v); else if (name === 'UID') e.uid = v; else if (name === 'STATUS') e.off = v === 'CANCELLED';
  }
  return { events, home };
}
// Every start of a repeating event up to "until", as clock times.
function* repeats(e, until) {
  const { FREQ, INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY } = e.rule, s = e.start.wall, step = Math.max(1, +INTERVAL || 1), last = UNTIL ? when(UNTIL).wall + (UNTIL.includes('T') ? 0 : DAY - 1) : Infinity, d0 = new Date(s), tod = s - Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate());
  let n = 0; const max = +COUNT || Infinity, by = (BYDAY || '').split(',').filter(Boolean).map(x => /^([+-]?\d+)?(\w\w)$/.exec(x)).filter(Boolean).map(m => [+m[1] || 0, DAYS.indexOf(m[2])]);
  for (let i = 0; i < 5000; i++) {
    let l = [];
    if (FREQ === 'DAILY') { const t = s + i * step * DAY; if (!by.length || by.some(b => b[1] === new Date(t).getUTCDay())) l = [t]; else if (t > until) return; }
    else if (FREQ === 'WEEKLY') { const monday = s - tod - (d0.getUTCDay() + 6) % 7 * DAY + i * step * 7 * DAY; l = (by.length ? by.map(b => b[1]) : [d0.getUTCDay()]).map(d => monday + (d + 6) % 7 * DAY + tod).sort((a, b) => a - b); }
    else if (FREQ === 'MONTHLY' || FREQ === 'YEARLY') {
      const y = d0.getUTCFullYear() + (FREQ === 'YEARLY' ? i * step : 0), mo = d0.getUTCMonth() + (FREQ === 'MONTHLY' ? i * step : 0), first = Date.UTC(y, mo, 1), size = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), wd = new Date(first).getUTCDay();
      if (by.length) for (const [k, d] of by) { const all = []; for (let x = 1 + (d - wd + 7) % 7; x <= size; x += 7) all.push(x); l.push(...(k ? [all.at(k > 0 ? k - 1 : k)] : all).filter(Boolean)); }
      else l = (BYMONTHDAY ? BYMONTHDAY.split(',').map(x => +x < 0 ? size + 1 + +x : +x) : [d0.getUTCDate()]).filter(x => x > 0 && x <= size);
      l = l.sort((a, b) => a - b).map(x => first + (x - 1) * DAY + tod); if (!l.length && first > until) return;
    } else l = i ? [] : [s];
    if (!l.length && FREQ !== 'DAILY' && FREQ !== 'MONTHLY' && FREQ !== 'YEARLY') return;
    for (const t of l) { if (t < s) continue; if (t > last || t > until || n >= max) return; n++; yield t; }
  }
}
// from, to: milliseconds. Gives { title, start, end, day, place, notes }, sorted.
export function between(text, from, to) {
  const { events, home } = parse(text), moved = new Map, out = [];
  for (const e of events) if (e.instead !== undefined) moved.set(e.uid, (moved.get(e.uid) || new Set).add(e.instead));
  for (const e of events) {
    if (e.off) continue; const long = Math.max(0, (e.end?.wall ?? e.start.wall + (e.start.day ? DAY : 0)) - e.start.wall), skip = new Set([...e.skip, ...(e.instead === undefined && moved.get(e.uid) || [])]);
    for (const w of e.rule && e.instead === undefined ? repeats(e, to + DAY) : [e.start.wall]) {
      if (skip.has(w)) continue; const start = real(w, e.start.zone), end = start + long; if (end < from || start > to || (end === from && long)) continue;
      out.push({ title: e.title || 'Busy', start, end, day: e.start.day, place: e.place || '', notes: (e.notes || '').slice(0, 300) }); if (out.length > 500) break;
    }
  }
  return { home, events: out.sort((a, b) => a.start - b.start) };
}
