// Joins Olad to a program on the user's own computer, such as Blender. The add-on there (public/olad-blender.py) asks
// every few seconds whether there is a script to run, so no port has to be opened. Each connection has an object of its
// own, found only with its secret code. Nothing is stored: a script waits in memory until the add-on takes it.
const FRESH = 15e3, WAIT = 170e3;
export class Bridge {
  constructor() { this.seen = 0; this.about = ''; this.jobs = []; this.open = new Map; }
  state() { return { on: Date.now() - this.seen < FRESH, about: this.about }; }
  poll(about) { this.seen = Date.now(); this.about = String(about || '').slice(0, 80); const job = this.jobs.shift(); return job || {}; }
  done({ id, text, error, picture }) {
    this.seen = Date.now(); const go = this.open.get(id); if (!go) return {}; this.open.delete(id);
    go({ text: String(text || '').slice(0, 12000), error: String(error || '').slice(0, 4000), shot: /^[\w+/=]{100,4000000}$/.test(picture || '') ? 'data:image/png;base64,' + picture : '' }); return {};
  }
  ask(code) {
    if (!this.state().on) return { error: 'off' };
    if (this.jobs.length > 5) return { error: 'busy' };
    const id = crypto.randomUUID(); this.jobs.push({ id, code });
    return new Promise(ok => { const t = setTimeout(() => { this.open.delete(id); this.jobs = this.jobs.filter(j => j.id !== id); ok({ error: 'slow' }); }, WAIT); this.open.set(id, x => { clearTimeout(t); ok(x); }); });
  }
}
