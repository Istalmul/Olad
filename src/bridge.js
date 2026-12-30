// Joins Olad to a program on one of the user's own devices: Blender (public/olad-blender.py) or the Olad Phone app
// (android/). The program asks whether there is work, so no port has to be opened. Blender asks every few seconds; the
// phone says "wait", and then its question stays open until there is work. Each connection has an object of its own,
// found only with its secret code. Nothing is stored: a job waits in memory until the program takes it.
const FRESH = 15e3, WAIT = 170e3, HOLD = 20e3;
export class Bridge {
  constructor() { this.seen = 0; this.about = ''; this.v = 1; this.jobs = []; this.open = new Map; this.held = null; }
  state() { return { on: !!this.held || Date.now() - this.seen < FRESH, about: this.about, v: this.v }; }
  poll({ about, wait, off, v }) {
    this.seen = Date.now(); this.about = String(about || '').slice(0, 80); this.held?.({}); this.v = Number.isInteger(v) ? v : 1;
    this.gone = off; if (off) { this.seen = 0; this.jobs = []; this.fail('off'); return {}; }
    // The phone does one job at a time and answers before it asks again, so a job that it still has was lost on the way.
    if (wait) this.fail('lost', id => !this.jobs.some(j => j.id === id));
    const job = this.jobs.shift(); if (job || !wait) return job || {};
    return new Promise(ok => { const go = this.held = x => { clearTimeout(t); if (this.held === go) this.held = null; this.seen = Date.now(); ok(x); }, t = setTimeout(() => go({}), HOLD); });
  }
  // What the user said for Olad's page, until that page asks for it.
  leave(id, x) { this.left = { id, x, t: Date.now() }; return {}; }
  take(id) { const l = this.left; if (!l || l.id !== id || Date.now() - l.t > 6e5) return null; this.left = null; return l.x; }
  fail(error, which = () => true) { for (const [id, go] of [...this.open]) if (which(id)) { this.open.delete(id); go({ error }); } }
  done({ id, text, error, picture }) {
    if (!this.gone) this.seen = Date.now(); const go = this.open.get(id); // the last answer can come after "off"
    if (!go) return {}; this.open.delete(id);
    const shot = typeof picture === 'string' && /^[\w+/=]{100,4000000}$/.test(picture) ? `data:image/${picture.startsWith('/9j/') ? 'jpeg' : 'png'};base64,${picture}` : '';
    go({ text: String(text || '').slice(0, 12000), error: String(error || '').slice(0, 4000), shot }); return {};
  }
  ask(code) {
    if (!this.state().on) return { error: 'off' };
    if (this.jobs.length > 5) return { error: 'busy' };
    const id = crypto.randomUUID(), job = { id, code };
    return new Promise(ok => {
      const t = setTimeout(() => { this.open.delete(id); this.jobs = this.jobs.filter(j => j.id !== id); ok({ error: 'slow' }); }, WAIT); this.open.set(id, x => { clearTimeout(t); ok(x); });
      if (this.held) this.held(job); else this.jobs.push(job);
    });
  }
}
