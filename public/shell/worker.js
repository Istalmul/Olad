// The coding agent's workspace: a small Unix shell with the user's files in /work, and programs in many languages.
// It runs inside /run, a sandbox of its own without internet (public/_headers). Programs are not real Linux programs:
// each language is a WebAssembly build that works in the browser. shell.js sends this code, the files, and every
// language when it is first needed, after checking its fingerprint.
const need = name => new Promise((ok, no) => { waiting.set(name, [...(waiting.get(name) || []), [ok, no]]); port.postMessage({ need: name }); });
const waiting = new Map, enc = new TextEncoder, dec = new TextDecoder, HOME = '/work', BIN = '/usr/lib/olad/';
const bytes = x => typeof x === 'string' ? enc.encode(x) : x, text = b => dec.decode(b);
const latin = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }; // what the shell calls a "byte string"
const kept = {}, once = (k, f) => kept[k] ??= f().catch(e => { delete kept[k]; throw e; });
const js = name => once(name, async () => import(URL.createObjectURL(new Blob([await need(name)], { type: 'text/javascript' }))));
const wasm = name => once(name, async () => WebAssembly.compile(await need(name)));
let port;
crypto.randomUUID ??= () => { const h = [...crypto.getRandomValues(new Uint8Array(16))].map((b, i) => (i === 6 ? b & 15 | 64 : i === 8 ? b & 63 | 128 : b).toString(16).padStart(2, '0')).join(''); return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); };

/* ---- Files: the shell's disk as a Map, and back ---- */
const real = p => p.startsWith(HOME + '/') || p.startsWith('/tmp/');
async function snap(fs) {
  const files = new Map, dirs = new Set([HOME, '/tmp']);
  for (const p of fs.getAllPaths()) if (real(p)) { const s = await fs.stat(p).catch(() => null); if (s?.isDirectory) dirs.add(p); else if (s) files.set(p, await fs.readFileBuffer(p)); }
  return { files, dirs };
}
const same = (a, b) => a === b || !!a && a.length === b.length && a.every((x, i) => x === b[i]);
async function settle(fs, was, now, dirs = []) {
  for (const d of dirs) if (!was.dirs.has(d)) await fs.mkdir(d, { recursive: true }).catch(() => {});
  for (const [p, b] of now) if (!same(was.files.get(p), b)) { await fs.mkdir(p.slice(0, p.lastIndexOf('/')), { recursive: true }); await fs.writeFile(p, b); }
  for (const p of was.files.keys()) if (!now.has(p)) await fs.rm(p, { force: true });
}
const full = (cwd, p) => { const out = []; for (const x of (p.startsWith('/') ? p : cwd + '/' + p).split('/')) if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); return '/' + out.join('/'); };
class Out { constructor() { this.l = []; this.n = 0; } add(b) { b = typeof b === 'string' ? enc.encode(b) : b.slice(); this.n += b.length; if (this.n > 4e6) throw new Error('The program printed more than 4 MB, so it was stopped.'); this.l.push(b); } get all() { const b = new Uint8Array(this.n); let i = 0; for (const x of this.l) { b.set(x, i); i += x.length; } return b; } }
const wide = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const done = (out, err, code) => ({ stdout: wide(out.all), stdoutKind: 'bytes', stderr: typeof err === 'string' ? err : text(err.all), exitCode: code });

/* ---- WASI: how Ruby, Go and compiled C reach files, the keyboard and the screen ---- */
// root: which folder the program sees as "/". C programs have no idea of a current folder, so they get theirs as the root.
async function wasi(mod, args, ctx, { env = {}, root = '', make, more = new Map } = {}) {
  const W = await js('wasi.js'), was = await snap(ctx.fs), out = new Out, err = new Out, top = new Map;
  const at = p => { let m = top; for (const d of p.split('/').filter(Boolean)) { if (!m.has(d)) m.set(d, new W.Directory(new Map)); m = m.get(d).contents; } return m; };
  const cut = p => !root ? p : p === root ? '/' : p.startsWith(root + '/') ? p.slice(root.length) : null;
  for (const d of was.dirs) if (cut(d) !== null) at(cut(d));
  for (const [p, b] of [...was.files, ...more]) { const q = cut(p); if (q !== null) { const i = q.lastIndexOf('/'); at(q.slice(0, i)).set(q.slice(i + 1), new W.File(b.slice())); } }
  const sink = o => { const f = new W.ConsoleStdout(b => o.add(b)); return f; };
  const w = new W.WASI(args, Object.entries({ HOME, PWD: ctx.cwd, LANG: 'C.UTF-8', ...Object.fromEntries(ctx.env), ...env }).map(([k, v]) => `${k}=${v}`), [new W.OpenFile(new W.File(latin(ctx.stdin || ''))), sink(out), sink(err), new W.PreopenDirectory('/', top)], { debug: false });
  let code = 0, note = ''; const start = make ? await make(w) : await WebAssembly.instantiate(mod, { wasi_snapshot_preview1: w.wasiImport }).then(i => () => w.start(i));
  try { code = start(); } catch (e) { if (e instanceof W.WASIProcExit || e?.code !== undefined && /exit/i.test(e.constructor?.name + e.message)) code = e.code; else { code = 134; note = crash(e); } }
  const now = new Map, dirs = [];
  const walk = (m, p) => { for (const [n, x] of m) { const q = p + '/' + n; if (x.contents) { dirs.push(root + q); walk(x.contents, q); } else if (!more.has(root + q)) now.set(root + q, x.data); } };
  walk(top, ''); if (root) for (const [p, b] of was.files) if (cut(p) === null) now.set(p, b);
  await settle(ctx.fs, was, new Map([...now].filter(([p]) => real(p))), dirs.filter(real));
  if (note) err.add(note + '\n'); return done(out, err, code || 0);
}
const crash = e => /unreachable/.test(e?.message) ? 'The program crashed (abort, or a failed check).' : /stack|recursion/i.test(e?.message) ? 'Stack overflow: the program called itself too often.' : /out of bounds/.test(e?.message) ? 'Segmentation fault: the program used memory that is not its own.' : /divide by zero/.test(e?.message) ? 'Floating point exception: divided by zero.' : String(e?.message || e);

/* ---- JavaScript and TypeScript, with the parts of Node that need no server ---- */
class Quit { constructor(code) { this.code = code; } }
async function node(args, ctx) {
  const N = await js('node.js'), lib = { ...N.default }, { util, path, events } = lib, B = lib.buffer.Buffer, was = await snap(ctx.fs), files = new Map(was.files), dirs = new Set(was.dirs), out = new Out, err = new Out;
  let i = 0, code = '', main = '', print = false, testing = false, coded = false;
  for (; i < args.length && args[i].startsWith('-') && args[i] !== '-'; i++) {
    const a = args[i]; if (/^(-v|--version)$/.test(a)) return { stdout: 'v22.0.0 (Olad)\n', stderr: '', exitCode: 0 };
    if (/^(-e|--eval|-p|--print|-pe)$/.test(a)) { print = /p/.test(a.replace('--eval', '')); code = args[++i] ?? ''; coded = true; i++; break; } if (a === '--test') testing = true; if (/^(--check|-c)$/.test(a)) { const f = full(ctx.cwd, args[i + 1] || ''); try { N.transform(text(files.get(f)), { transforms: ['typescript', 'imports'] }); return { stdout: '', stderr: '', exitCode: 0 }; } catch (e) { return { stdout: '', stderr: `${f}: ${e.message}\n`, exitCode: 1 }; } }
  }
  if (!coded && !testing) { if (i < args.length && args[i] !== '-') main = full(ctx.cwd, args[i++]); else { code = text(latin(ctx.stdin || '')); coded = true; if (args[i] === '-') i++; } }
  const fail = (c, m, p) => Object.assign(new Error(`${c}: ${m}${p ? `, '${p}'` : ''}`), { code: c, path: p }), gone = p => fail('ENOENT', 'no such file or directory', p);
  let cwd = ctx.cwd; const abs = p => full(cwd, p instanceof URL || String(p).startsWith('file:') ? decodeURIComponent(new URL(p).pathname) : String(p)), has = p => files.has(p) || dirs.has(p);
  const stat = p => { p = abs(p); if (!has(p)) throw gone(p); const d = dirs.has(p), t = new Date; return { isFile: () => !d, isDirectory: () => d, isSymbolicLink: () => false, size: d ? 0 : files.get(p).length, mtime: t, mtimeMs: +t, ctime: t, birthtime: t, mode: d ? 0o755 : 0o644 }; };
  const F = {
    readFileSync(p, o) { const e = typeof o === 'string' ? o : o?.encoding; if (p === 0 || p === '/dev/stdin') { const b = B.from(latin(ctx.stdin || '')); return e ? b.toString(e) : b; } p = abs(p); if (dirs.has(p)) throw fail('EISDIR', 'illegal operation on a directory, read'); if (!files.has(p)) throw gone(p); const b = B.from(files.get(p)); return e ? b.toString(e) : b; },
    writeFileSync(p, d, o) { p = abs(p); const up = path.dirname(p); if (!dirs.has(up) && !real(up + '/x')) throw fail('EACCES', 'permission denied', p); if (!dirs.has(up)) throw gone(p); if (dirs.has(p)) throw fail('EISDIR', 'illegal operation on a directory', p); files.set(p, new Uint8Array(typeof d === 'string' ? B.from(d, typeof o === 'string' ? o : o?.encoding) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice() : B.from(String(d)))); },
    appendFileSync(p, d) { const a = files.get(abs(p)) || new Uint8Array, b = B.from(d), c = new Uint8Array(a.length + b.length); c.set(a); c.set(b, a.length); F.writeFileSync(p, c); },
    existsSync: p => has(abs(p)), statSync: (p, o) => o?.throwIfNoEntry === false && !has(abs(p)) ? undefined : stat(p), lstatSync: stat, accessSync(p) { stat(p); }, realpathSync: p => { stat(p); return abs(p); },
    mkdirSync(p, o) { p = abs(p); if (has(p)) { if (o?.recursive) return; throw fail('EEXIST', 'file already exists', p); } const up = path.dirname(p); if (!dirs.has(up)) { if (!o?.recursive || !real(p)) throw gone(p); F.mkdirSync(up, o); } dirs.add(p); },
    readdirSync(p, o) { p = abs(p); if (!dirs.has(p)) throw gone(p); const l = [...files.keys(), ...dirs].filter(x => x !== p && x.startsWith(p + '/') && (o?.recursive || !x.slice(p.length + 1).includes('/'))).map(x => x.slice(p.length + 1)).sort(); return o?.withFileTypes ? l.map(n => ({ name: n.split('/').pop(), parentPath: path.dirname(p + '/' + n), isFile: () => files.has(p + '/' + n), isDirectory: () => dirs.has(p + '/' + n), isSymbolicLink: () => false })) : l; },
    rmSync(p, o) { p = abs(p); if (!has(p)) { if (o?.force) return; throw gone(p); } if (dirs.has(p) && !o?.recursive) throw fail('EISDIR', 'is a directory', p); for (const s of [files, dirs]) for (const k of [...s.keys()]) if (k === p || k.startsWith(p + '/')) s.delete(k); },
    unlinkSync(p) { p = abs(p); if (!files.delete(p)) throw gone(p); }, rmdirSync(p) { p = abs(p); if (F.readdirSync(p).length) throw fail('ENOTEMPTY', 'directory not empty', p); dirs.delete(p); },
    renameSync(a, b) { a = abs(a); b = abs(b); if (!has(a)) throw gone(a); for (const k of [...files.keys()]) if (k === a || k.startsWith(a + '/')) { files.set(b + k.slice(a.length), files.get(k)); files.delete(k); } for (const k of [...dirs]) if (k === a || k.startsWith(a + '/')) { dirs.delete(k); dirs.add(b + k.slice(a.length)); } },
    copyFileSync(a, b) { F.writeFileSync(b, F.readFileSync(a)); }, mkdtempSync(p) { const d = p + Math.random().toString(36).slice(2, 8); F.mkdirSync(d); return d; }, chmodSync() {}, utimesSync() {},
    createWriteStream(p, o) { if (o?.flags !== 'a') F.writeFileSync(p, ''); const w = new lib.stream.Writable({ write(d, e, cb) { F.appendFileSync(p, d); cb(); } }); return w; },
    createReadStream(p, o) { const r = new lib.stream.Readable({ read() {} }); try { r.push(F.readFileSync(p, o)); r.push(null); } catch (e) { queueMicrotask(() => r.emit('error', e)); } return r; }, constants: { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1 },
  };
  const fs = { ...F, promises: {} };
  for (const k in F) if (k.endsWith('Sync')) { const n = k.slice(0, -4); fs.promises[n] = async (...a) => F[k](...a); fs[n] = (...a) => { const cb = a.pop(); let e = null, v; try { v = F[k](...a); } catch (x) { e = x; } timers.setTimeout(() => n === 'exists' ? cb(v) : cb(e, v), 0); }; }
  // The program is over when nothing is left to wait for, as in Node.
  const live = new Map; let n = 0, exit = null, fault = null; const guard = f => (...a) => { if (exit) return; try { f(...a); } catch (e) { stop(e); } }, stop = e => { if (e instanceof Quit) exit ??= e; else if (!exit) { if (proc.listenerCount('uncaughtException')) return proc.emit('uncaughtException', e); fault = e; exit = new Quit(1); } };
  const timer = (set, clear, again) => (f, ms, ...a) => { const id = ++n, t = { id, ref() { return t; }, unref() { live.get(id) && (live.get(id).weak = true); return t; }, hasRef: () => !live.get(id)?.weak, refresh: () => t, [Symbol.toPrimitive]: () => id }; const h = set(guard(() => { if (!again) live.delete(id); f(...a); }), ms); live.set(id, { stop: () => clear(h) }); return t; };
  const drop = t => { const id = typeof t === 'object' ? t?.id : t; live.get(id)?.stop(); live.delete(id); };
  const timers = { setTimeout: timer(self.setTimeout.bind(self), self.clearTimeout.bind(self)), setInterval: timer(self.setInterval.bind(self), self.clearInterval.bind(self), true), setImmediate: (f, ...a) => timers.setTimeout(f, 0, ...a), clearTimeout: drop, clearInterval: drop, clearImmediate: drop };
  const rejected = e => { e.preventDefault(); stop(e.reason); }; self.addEventListener('unhandledrejection', rejected);
  const proc = new events.EventEmitter, wr = o => { const s = new lib.stream.Writable({ write(d, e, cb) { o.add(d); cb(); } }); s.write = (d, e, cb) => { o.add(typeof d === 'string' ? d : new Uint8Array(d)); (typeof e === 'function' ? e : cb)?.(); return true; }; s.isTTY = false; s.columns = 80; return s; };
  const stdin = new lib.stream.Readable({ read() {} }); stdin.isTTY = false; stdin.fd = 0; stdin.push(B.from(latin(ctx.stdin || ''))); stdin.push(null); const t0 = performance.now();
  Object.assign(proc, { argv: ['/usr/bin/node', ...(main ? [main] : []), ...args.slice(i)], execArgv: [], env: Object.fromEntries(ctx.env), cwd: () => cwd, chdir: p => { p = abs(p); if (!dirs.has(p)) throw gone(p); cwd = p; }, exit: c => { throw new Quit(c ?? proc.exitCode ?? 0); }, exitCode: undefined, platform: 'linux', arch: 'wasm32', pid: 1, ppid: 0, version: 'v22.0.0', versions: { node: '22.0.0' }, title: 'node', uptime: () => (performance.now() - t0) / 1e3, umask: () => 18, emitWarning: w => err.add(`Warning: ${w?.message || w}\n`), memoryUsage: () => ({ rss: 5e7, heapTotal: 3e7, heapUsed: 2e7, external: 0 }), nextTick: (f, ...a) => queueMicrotask(guard(() => f(...a))), hrtime: Object.assign(p => { const t = performance.now(), s = Math.floor(t / 1e3), r = Math.floor(t % 1e3 * 1e6); return p ? [s - p[0] - (r < p[1] ? 1 : 0), (r - p[1] + 1e9) % 1e9] : [s, r]; }, { bigint: () => BigInt(Math.floor(performance.now() * 1e6)) }), stdout: wr(out), stderr: wr(err), stdin });
  const show = x => typeof x === 'string' ? x : util.inspect(x, { depth: 4 }), fmt = a => typeof a[0] === 'string' && a[0].includes('%') ? util.format(...a) : a.map(show).join(' ');
  let pad = ''; const say = o => (...a) => o.add(pad + fmt(a).replaceAll('\n', '\n' + pad) + '\n'), counts = {}, clocks = {};
  const con = { log: say(out), info: say(out), debug: say(out), error: say(err), warn: say(err), dir: x => con.log(x), trace: (...a) => con.error('Trace:', ...a), assert: (v, ...a) => { if (!v) con.error('Assertion failed' + (a.length ? ':' : ''), ...a); }, group: (...a) => { if (a.length) con.log(...a); pad += '  '; }, groupEnd: () => { pad = pad.slice(2); }, count: (k = 'default') => con.log(`${k}: ${counts[k] = (counts[k] || 0) + 1}`), time: (k = 'default') => { clocks[k] = performance.now(); }, timeEnd: (k = 'default') => con.log(`${k}: ${(performance.now() - clocks[k]).toFixed(3)}ms`), timeLog: (k = 'default') => con.log(`${k}: ${(performance.now() - clocks[k]).toFixed(3)}ms`), table: d => con.log(table(d)) };
  const lines = () => { const l = text(latin(ctx.stdin || '')).split(/\r?\n/); if (l.at(-1) === '') l.pop(); return l; };
  const readline = later => ({ createInterface(o) {
    const e = new events.EventEmitter, l = o?.input && o.input !== stdin && o.input.read ? text(o.input.read() || new Uint8Array).split(/\r?\n/).filter((x, i, a) => x || i < a.length - 1) : lines(); let shut = false, asked = false;
    e.close = () => { if (!shut) { shut = true; e.emit('close'); } }; e.setPrompt = p => { e.p = p; }; e.prompt = () => out.add(e.p ?? '> '); e.write = () => {}; e.pause = e.resume = () => e;
    const q = (t, cb) => { asked = true; out.add(t); if (l.length) { const a = l.shift(); timers.setTimeout(() => cb(a), 0); } else if (later) cb(null); }; e.question = later ? t => new Promise(ok => q(t, ok)) : (t, o, cb) => q(t, cb || o);
    e[Symbol.asyncIterator] = async function* () { asked = true; while (l.length && !shut) yield l.shift(); e.close(); }; const pump = () => { if (asked || shut || !e.listenerCount('line') && !e.listenerCount('close')) return; if (l.length) { e.emit('line', l.shift()); timers.setTimeout(pump, 0); } else e.close(); }; timers.setTimeout(pump, 0); return e;
  }, clearLine() {}, cursorTo() {}, moveCursor() {} });
  // node:test
  const suite = { list: [], pass: 0, bad: 0, skip: 0 }; let group = null;
  const T = (name, o, f) => { if (typeof name === 'function') { f = name; name = f.name || 'test'; o = {}; } else if (typeof o === 'function') { f = o; o = {}; } const item = { name, f, skip: o?.skip || !f, up: group }; suite.list.push(item); return Promise.resolve(); };
  T.skip = (n) => T(n, { skip: true }); T.todo = T.skip; T.only = T; const hooks = k => f => { const h = group ? group[k] ??= [] : suite[k] ??= []; h.push(f); };
  const testing2 = Object.assign(T, { test: T, it: T, describe(name, o, f) { const was = group; group = { name, up: was }; try { (f || o)(); } finally { group = was; } }, before: hooks('before'), after: hooks('after'), beforeEach: hooks('beforeEach'), afterEach: hooks('afterEach'), mock: { fn: f => { const m = (...a) => { m.mock.calls.push({ arguments: a }); return f?.(...a); }; m.mock = { calls: [], callCount: () => m.mock.calls.length }; return m; } } }); testing2.suite = testing2.describe; testing2.default = T;
  const chain = (g, k) => g ? [...chain(g.up, k), ...(g[k] || [])] : suite[k] || [];
  async function tests() {
    const begun = new Set; let last = null; const names = g => g ? [...names(g.up), g.name] : [];
    for (const t of suite.list) {
      const head = names(t.up).join(' > '); if (head !== last) { if (head) out.add(`▶ ${head}\n`); last = head; } const tab = head ? '  ' : ''; if (t.skip) { suite.skip++; out.add(`${tab}﹣ ${t.name} # SKIP\n`); continue; }
      const t1 = performance.now(); try { for (let g = t.up, l = []; ; g = g.up) { l.unshift(g); if (!g) { for (const x of l) if (!begun.has(x)) { begun.add(x); for (const f of (x || suite).before || []) await f(); } break; } } for (const f of chain(t.up, 'beforeEach')) await f(); const sub = []; await t.f({ name: t.name, test: async (n, f) => { sub.push(n); await f({}); }, diagnostic: m => out.add(`ℹ ${m}\n`), skip() {}, mock: testing2.mock, after() {} }); for (const f of chain(t.up, 'afterEach')) await f(); suite.pass++; out.add(`${tab}✔ ${t.name} (${(performance.now() - t1).toFixed(1)}ms)\n`); }
      catch (e) { if (e instanceof Quit) throw e; suite.bad++; out.add(`${tab}✖ ${t.name}\n${String(e?.stack || e).split('\n').filter(l => !/blob:/.test(l)).slice(0, 14).map(l => tab + '    ' + l).join('\n')}\n`); }
    }
    for (const f of suite.after || []) await f(); out.add(`ℹ tests ${suite.list.length}\nℹ pass ${suite.pass}\nℹ fail ${suite.bad}\nℹ skipped ${suite.skip}\n`); if (suite.bad) proc.exitCode = 1;
  }
  const no = what => new Proxy({}, { get: (t, k) => k === '__esModule' ? undefined : k === 'default' ? no(what) : k === 'STATUS_CODES' || k === 'METHODS' ? {} : (...a) => { throw new Error(`${what} does not work in this workspace: there is no network and no other processes here.`); } });
  lib.crypto = Object.assign(Object.create(lib.crypto), { ...lib.crypto, randomUUID: () => crypto.randomUUID(), webcrypto: crypto, timingSafeEqual: (a, b) => same(new Uint8Array(a), new Uint8Array(b)) });
  Object.assign(lib, { fs, 'fs/promises': { ...fs.promises, constants: F.constants }, process: proc, timers, 'timers/promises': { setTimeout: (ms, v) => new Promise(ok => timers.setTimeout(ok, ms, v)), setImmediate: v => new Promise(ok => timers.setTimeout(ok, 0, v)) }, readline: readline(false), 'readline/promises': readline(true), test: testing2, 'assert/strict': lib.assert.strict || lib.assert, console: con, perf_hooks: { performance }, 'path/posix': path, 'util/types': util.types || {}, 'stream/promises': { pipeline: util.promisify(lib.stream.pipeline), finished: util.promisify(lib.stream.finished) }, async_hooks: { AsyncLocalStorage: class { run(s, f, ...a) { const w = this.s; this.s = s; try { return f(...a); } finally { this.s = w; } } getStore() { return this.s; } } }, module: { createRequire: u => load(abs(u)) } });
  for (const k of ['http', 'https', 'net', 'tls', 'dns', 'child_process', 'cluster', 'worker_threads', 'dgram', 'http2', 'zlib', 'v8', 'vm', 'inspector']) lib[k] = no(k); lib.readline.promises = lib['readline/promises'];
  lib.url = { ...lib.url, URL, URLSearchParams, fileURLToPath: u => decodeURIComponent(new URL(u).pathname), pathToFileURL: p => new URL('file://' + abs(p).split('/').map(encodeURIComponent).join('/')) };
  lib.util = Object.assign(util, { TextEncoder, TextDecoder, parseArgs: parse(proc), styleText: (f, t) => t, isDeepStrictEqual: (a, b) => { try { lib.assert.deepStrictEqual(a, b); return true; } catch { return false; } } });
  const mods = new Map, tryFile = p => [p, p + '.js', p + '.ts', p + '.tsx', p + '.jsx', p + '.mjs', p + '.cjs', p + '.json', p.replace(/\.js$/, '.ts'), p.replace(/\.js$/, '.tsx'), p.replace(/\.mjs$/, '.mts')].find(x => files.has(x));
  const find = (name, from) => {
    if (/^(\.|\/|file:)/.test(name)) { const p = abs(name.startsWith('.') ? full(path.dirname(from), name) : name), hit = tryFile(p); if (hit) return hit; if (dirs.has(p)) { let m = 'index'; try { m = JSON.parse(text(files.get(p + '/package.json'))).main || m; } catch {} const h = tryFile(full(p, m)); if (h) return h; } throw Object.assign(new Error(`Cannot find module '${name}' from '${from}'`), { code: 'MODULE_NOT_FOUND' }); }
    for (let d = path.dirname(from); ; d = path.dirname(d)) { const p = d + '/node_modules/' + name; try { return find(p, from); } catch {} if (d === '/') break; }
    throw Object.assign(new Error(`Cannot find module '${name}'. Packages cannot be installed in this workspace. Write it without a package, or use what Node has built in.`), { code: 'MODULE_NOT_FOUND' });
  };
  const compile = (src, file) => {
    src = src.replace(/^#!.*/, ''); const esm = /^\s*(import[\s{*"']|export[\s{*])/m.test(src) || /\.(ts|tsx|mts|jsx)$/.test(file) || /\bimport\s*(\(|\.meta)/.test(src);
    if (!esm) return src;
    const jsx = /\.[jt]sx$/.test(file); try { return N.transform(src, { transforms: [...(/\.(ts|tsx|mts)$/.test(file) || coded ? ['typescript'] : []), 'imports', ...(jsx ? ['jsx'] : [])], filePath: file, production: true, preserveDynamicImport: false }).code.replaceAll('import.meta', '__meta'); }
    catch (e) { const s = new SyntaxError(e.message.replace(/^Error transforming [^:]*: /, '')); s.stack = `${file}\nSyntaxError: ${s.message}`; throw s; }
  };
  const AF = (async () => {}).constructor, NAMES = ['require', 'module', 'exports', '__filename', '__dirname', '__meta', 'process', 'console', 'Buffer', 'global', 'setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate', 'fetch', 'self', 'postMessage', 'close', 'port', 'window', 'document'];
  const glob = globalThis, meta = file => ({ url: 'file://' + file, filename: file, dirname: path.dirname(file), main: file === main, resolve: n => 'file://' + find(n, file) });
  const load = from => { const r = name => { const b = name.replace(/^node:/, ''); if (Object.hasOwn(lib, b)) return lib[b]; const f = find(name, from); return run(f, false).exports; }; r.resolve = n => find(n, from); r.cache = {}; r.main = mods.get(main); return r; };
  const values = (file, m) => { const r = load(file); return [r, m, m.exports, file, path.dirname(file), meta(file), proc, con, B, glob, timers.setTimeout, timers.setInterval, timers.setImmediate, drop, drop, drop, () => Promise.reject(new TypeError('fetch failed: there is no internet in this workspace')), undefined, undefined, undefined, undefined, undefined, undefined]; };
  function run(file, first, src) {
    if (mods.has(file)) return mods.get(file); const m = { exports: {}, id: first ? '.' : file, filename: file, loaded: false, children: [], paths: [] }; mods.set(file, m); m.require = load(file);
    if (file.endsWith('.json')) { m.exports = JSON.parse(text(files.get(file))); return m; }
    const body = compile(src ?? text(files.get(file)), file) + `\n//# sourceURL=${file}`; let f;
    try { f = new (first ? AF : Function)(...NAMES, body); } catch (e) { if (first || !/await/.test(e.message)) { e.stack = `${file}\n${e.name}: ${e.message}`; throw e; } throw new Error(`${file} uses "await" outside a function. Only the file that is started can do that here.`); }
    const v = values(file, m); m.done = f.apply(m.exports, v); m.loaded = true; return m;
  }
  const wasBuffer = glob.Buffer, wasProcess = glob.process, wasRandom = Math.random; glob.Buffer = B; glob.process = proc;
  try {
    const list = testing ? (args.slice(i).length ? args.slice(i).map(p => full(ctx.cwd, p)).flatMap(p => dirs.has(p) ? [...files.keys()].filter(f => f.startsWith(p + '/')) : [p]) : [...files.keys()].filter(f => f.startsWith(ctx.cwd + '/') && !/node_modules/.test(f) && /(\.test|\.spec|-test|_test)\.[cm]?[jt]s$|\/test\/.*\.[cm]?[jt]s$|\/test\.[cm]?[jt]s$/.test(f))) : [main || full(ctx.cwd, '[eval].' + (coded ? 'ts' : 'js'))];
    if (testing && !list.length) { err.add('No test files were found.\n'); proc.exitCode = 1; }
    for (const f of list) {
      if (!coded && !files.has(f)) { const t = main && tryFile(f); if (!t) throw Object.assign(new Error(`Cannot find module '${f}'`), { short: true }); }
      const file = coded ? f : files.has(f) ? f : tryFile(f); if (print) code = `console.log(${code.replace(/;\s*$/, '')})`; const m = run(file, true, coded ? code : undefined); Promise.resolve(m.done).catch(stop); m.done?.then?.(() => { m.over = true; }, () => { m.over = true; }); if (!m.done) m.over = true;
    }
    // Waits for timers and promises. A program that awaits something that never comes ends too, as in Node.
    let idle = 0; for (;;) { await new Promise(ok => { const c = new MessageChannel; c.port1.onmessage = () => ok(); c.port2.postMessage(0); }); if (exit) break; if ([...live.values()].some(t => !t.weak)) { idle = 0; await new Promise(ok => self.setTimeout(ok, 1)); continue; } if (++idle > 12) { if (suite.list.length) { await Promise.race([tests(), new Promise((ok, no) => { const t = self.setInterval(() => { if (exit) { clearInterval(t); no(exit); } }, 20); suite.t = t; })]); clearInterval(suite.t); } proc.emit('beforeExit', proc.exitCode || 0); break; } }
  } catch (e) { stop(e); }
  finally { for (const t of live.values()) t.stop(); self.setTimeout(() => self.removeEventListener('unhandledrejection', rejected), 50); }
  try { proc.emit('exit', exit?.code ?? proc.exitCode ?? 0); } catch (e) { if (e instanceof Quit) exit = e; }
  glob.Buffer = wasBuffer; glob.process = wasProcess; Math.random = wasRandom;
  if (fault) err.add((fault?.short ? 'Error: ' + fault.message : tidyStack(fault, util)) + '\n');
  await settle(ctx.fs, was, files, [...dirs]); return done(out, err, +(exit?.code ?? proc.exitCode ?? 0) || 0);
}
const tidyStack = (e, util) => e instanceof Error ? String(e.stack || e).split('\n').filter(l => !/blob:|<anonymous>:\d+:\d+\)?$/.test(l) || !/^\s+at/.test(l)).slice(0, 12).join('\n') || String(e) : 'Uncaught ' + util.inspect(e);
const parse = proc => ({ args = proc.argv.slice(2), options = {}, allowPositionals = false, strict = true } = {}) => { const values = {}, positionals = []; for (const k in options) if (options[k].default !== undefined) values[k] = options[k].default; for (let i = 0; i < args.length; i++) { const m = /^--?([^=]+)(?:=(.*))?$/s.exec(args[i]); if (!m) { if (!allowPositionals && strict) throw new TypeError(`Unexpected argument '${args[i]}'`); positionals.push(args[i]); continue; } const k = options[m[1]] ? m[1] : Object.keys(options).find(o => options[o].short === m[1]); if (!k && strict) throw new TypeError(`Unknown option '${args[i]}'`); const v = options[k]?.type === 'string' ? m[2] ?? args[++i] : true; if (options[k]?.multiple) (values[k] ??= []).push(v); else values[k || m[1]] = v; } return { values, positionals }; };
function table(d) {
  if (!d || typeof d !== 'object') return String(d); const rows = Object.entries(d), cols = [...new Set(rows.flatMap(([, r]) => r && typeof r === 'object' ? Object.keys(r) : []))], flat = rows.some(([, r]) => !r || typeof r !== 'object');
  const head = ['(index)', ...cols, ...(flat ? ['Values'] : [])], body = rows.map(([k, r]) => [k, ...cols.map(c => r && typeof r === 'object' && c in r ? JSON.stringify(r[c]) ?? '' : ''), ...(flat ? [r && typeof r === 'object' ? '' : JSON.stringify(r)] : [])]), w = head.map((h, i) => Math.max(h.length, ...body.map(r => String(r[i]).length)) + 2), line = (a, b, c) => a + w.map(n => '─'.repeat(n)).join(b) + c, row = r => '│' + r.map((x, i) => ' ' + String(x).padEnd(w[i] - 1)).join('│') + '│';
  return [line('┌', '┬', '┐'), row(head), line('├', '┼', '┤'), ...body.map(row), line('└', '┴', '┘')].join('\n');
}
// Removes the types, so that browsers can run the file. It does not check them.
async function tsc(args, ctx) {
  const N = await js('node.js'), was = await snap(ctx.fs); let outDir = '', no = false; const list = [];
  for (let i = 0; i < args.length; i++) if (/^--?outDir$/i.test(args[i])) outDir = full(ctx.cwd, args[++i]); else if (/^--?noEmit$/i.test(args[i])) no = true; else if (args[i].startsWith('-')) { if (/^--?(target|module|lib|jsx|moduleResolution|rootDir|project|p)$/i.test(args[i])) i++; } else list.push(full(ctx.cwd, args[i]));
  if (!list.length) { try { const c = JSON.parse(text(was.files.get(ctx.cwd + '/tsconfig.json')).replace(/^\s*\/\/.*$/gm, '')).compilerOptions; if (c?.outDir) outDir ||= full(ctx.cwd, c.outDir); } catch {} list.push(...[...was.files.keys()].filter(f => f.startsWith(ctx.cwd + '/') && /\.tsx?$/.test(f) && !/\.d\.ts$|node_modules/.test(f))); }
  if (!list.length) return { stdout: '', stderr: 'There are no .ts files here.\n', exitCode: 1 }; let bad = ''; const root = list.map(f => f.slice(0, f.lastIndexOf('/'))).reduce((a, b) => { while (b !== a && !b.startsWith(a + '/')) a = a.slice(0, a.lastIndexOf('/')); return a; });
  for (const f of list) { if (!was.files.has(f)) { bad += `${f}: there is no such file\n`; continue; } try { const c = N.transform(text(was.files.get(f)), { transforms: ['typescript', ...(f.endsWith('x') ? ['jsx'] : [])], production: true, disableESTransforms: true }).code, to = (outDir ? outDir + f.slice(root.length) : f).replace(/\.tsx?$/, '.js'); if (!no) { await ctx.fs.mkdir(to.slice(0, to.lastIndexOf('/')), { recursive: true }); await ctx.fs.writeFile(to, c); } } catch (e) { bad += `${f.slice(ctx.cwd.length + 1)}: ${e.message.replace(/^Error transforming [^:]*: /, '')}\n`; } }
  return { stdout: bad ? '' : `${list.length} ${list.length === 1 ? 'file' : 'files'}: the types are removed, but this workspace does not check them.\n`, stderr: bad, exitCode: bad ? 2 : 0 };
}

/* ---- Python ---- */
const START = `
import os, sys, io, runpy, traceback
os.environ['MPLBACKEND'] = 'Agg'
BASE = set(sys.modules)
def _olad(args, cwd, stdin, env):
    out, err = io.BytesIO(), io.BytesIO()
    old = sys.stdin, sys.stdout, sys.stderr, sys.argv, list(sys.path), dict(os.environ)
    for m, x in list(sys.modules.items()):
        if (getattr(x, '__file__', None) or '').startswith(('/work', '/tmp')): del sys.modules[m]
    sys.stdin = io.TextIOWrapper(io.BytesIO(bytes(stdin)), 'utf-8', errors='replace')
    sys.stdout = io.TextIOWrapper(out, 'utf-8', errors='replace', write_through=True); sys.stderr = io.TextIOWrapper(err, 'utf-8', errors='replace', write_through=True); mine = sys.stdout, sys.stderr
    sys.dont_write_bytecode = True
    os.chdir(cwd); os.environ.update(env); code = 0
    if 'matplotlib.pyplot' in sys.modules: sys.modules['matplotlib.pyplot'].close('all')
    try:
        if args[0] == '-c':
            sys.argv = ['-c'] + args[2:]; sys.path.insert(0, cwd); exec(compile(args[1], '<string>', 'exec'), {'__name__': '__main__'})
        elif args[0] == '-m':
            sys.argv = args[1:]; sys.path.insert(0, cwd); runpy.run_module(args[1], run_name='__main__', alter_sys=True)
        else:
            sys.argv = args; sys.path.insert(0, os.path.dirname(os.path.join(cwd, args[0]))); runpy.run_path(os.path.join(cwd, args[0]), run_name='__main__')
    except SystemExit as e:
        code = e.code if isinstance(e.code, int) else 0 if e.code is None else 1
        if e.code is not None and not isinstance(e.code, int): print(e.code, file=sys.stderr)
    except BaseException as e:
        t = e.__traceback__
        while t and ('_olad' in t.tb_frame.f_code.co_name or 'runpy' in t.tb_frame.f_code.co_filename): t = t.tb_next
        traceback.print_exception(type(e), e, t); code = 1
    finally:
        for s in (sys.stdout, sys.stderr, *mine):
            try: s.flush()
            except Exception: pass
        sys.stdin, sys.stdout, sys.stderr, sys.argv = old[:4]; sys.path[:] = old[4]; os.environ.clear(); os.environ.update(old[5]); os.chdir('/')
    return out.getvalue(), err.getvalue(), code
`;
const MORE = [[/openpyxl|_excel\(|ExcelWriter/, ['et_xmlfile', 'openpyxl'], []], [/xlsxwriter/, ['xlsxwriter'], []], [/\bpptx\b/, ['xlsxwriter', 'pptx'], ['pillow', 'lxml', 'typing-extensions']], [/\bdocx\b/, ['docx'], ['lxml', 'typing-extensions']]], wheels = new Set;
const pyodide = () => once('python', async () => {
  const [main, core, lock] = await Promise.all(['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide-lock.json'].map(need)), at = b => URL.createObjectURL(new Blob([b], { type: 'text/javascript' }));
  const { loadPyodide } = await import(at(main)), createPyodideModule = (await import(at(core))).default;
  const py = await loadPyodide({ indexURL: 'https://files.invalid/', packageBaseUrl: 'https://files.invalid/', createPyodideModule, lockFileContents: JSON.parse(text(lock)), stdLibURL: 'https://files.invalid/python_stdlib.zip', checkIntegrity: false }); py.runPython(START); return py;
});
async function python(args, ctx) {
  if (/^(-V|--version)$/.test(args[0])) return { stdout: 'Python 3.14 (Pyodide, in the browser)\n', stderr: '', exitCode: 0 };
  while (/^-[uBOIsES]+$/.test(args[0])) args = args.slice(1);
  if (args[0] === '-m' && args[1] === 'pip') return pip(args.slice(2), ctx); if (args[0] === '-m' && /^(http\.server|venv|flask|uvicorn|streamlit)$/.test(args[1])) return { stdout: '', stderr: `python -m ${args[1]} does not work here: this workspace has no network and cannot run servers.${args[1] === 'http.server' ? ' The user can already see websites in the Preview tab.' : ''}\n`, exitCode: 1 };
  const was = await snap(ctx.fs); if (!args.length || args[0] === '-') { const c = text(latin(ctx.stdin || '')); if (!c.trim()) return { stdout: '', stderr: 'Give a file to run, or -c with code. There is no interactive Python here.\n', exitCode: 2 }; args = ['-c', c, ...args.slice(1)]; ctx = { ...ctx, stdin: '' }; }
  const file = full(ctx.cwd, args[0]); if (!args[0].startsWith('-') && !was.files.has(file)) return { stdout: '', stderr: `python3: can't open file '${file}': No such file or directory\n`, exitCode: 2 };
  const py = await pyodide(), F = py.FS, own = [...was.files].filter(([p]) => p.endsWith('.py')).map(([, b]) => text(b)), all = own.join('\n') + (args[0] === '-c' ? '\n' + args[1] : '');
  if (args[0] === '-m' && args[1] === 'pytest') await py.loadPackage('pytest'); for (const c of args[0] === '-c' ? [args[1], ...own] : own) await py.loadPackagesFromImports(c).catch(() => {});
  for (const [r, l, needs] of MORE) if (r.test(all)) { await py.loadPackage(needs); for (const w of l) if (!wheels.has(w)) { py.unpackArchive(await need(w + '.whl'), 'wheel', { extractDir: py.runPython('import site; site.getsitepackages()[0]') }); wheels.add(w); } }
  py.runPython('import importlib, shutil; importlib.invalidate_caches(); shutil.rmtree("/work", ignore_errors=True)'); for (const d of [...was.dirs].sort()) F.mkdirTree(d); for (const [p, b] of was.files) F.writeFile(p, b);
  const f = py.globals.get('_olad'), a = py.toPy(args), e = py.toPy(Object.fromEntries(ctx.env)), r = f(a, ctx.cwd, latin(ctx.stdin || ''), e), [out, err, code] = r.toJs(); r.destroy(); a.destroy(); e.destroy(); f.destroy();
  const now = new Map, dirs = [], walk = d => { for (const n of F.readdir(d)) if (n !== '.' && n !== '..' && !/^(__pycache__|\.pytest_cache)$/.test(n)) { const p = d + '/' + n; if (F.isDir(F.stat(p).mode)) { dirs.push(p); walk(p); } else now.set(p, F.readFile(p)); } }; walk('/work'); walk('/tmp');
  await settle(ctx.fs, was, now, dirs); return { stdout: wide(out), stdoutKind: 'bytes', stderr: text(err), exitCode: code };
}
async function pip(args, ctx) {
  if (args[0] !== 'install') return { stdout: '', stderr: 'Only "pip install" is known here.\n', exitCode: 1 }; const py = await pyodide(), want = []; let bad = '';
  for (let i = 1; i < args.length; i++) if (args[i] === '-r') { const t = await ctx.fs.readFile(full(ctx.cwd, args[++i])).catch(() => ''); want.push(...t.split('\n').map(l => l.replace(/#.*/, '').trim()).filter(Boolean)); } else if (!args[i].startsWith('-')) want.push(args[i]);
  const have = py.lockfile?.packages || {}; for (const w of want) { const n = w.toLowerCase().split(/[=<>~!\[; ]/)[0].replace(/[_.]+/g, '-'); if (/^(openpyxl|python-pptx|python-docx|xlsxwriter)$/.test(n)) continue; if (have[n]) await py.loadPackage(n); else bad += `${n} is not in this workspace and cannot be installed: there is no internet here. Use the standard library, or one of the packages that are here (NumPy, pandas, SciPy, Matplotlib, scikit-learn, SymPy, Pillow, requests-free tools and about 200 more).\n`; }
  return { stdout: bad ? '' : 'Ready to import.\n', stderr: bad, exitCode: bad ? 1 : 0 };
}

/* ---- PHP, Ruby, Go, Lua, SQL, C and C++ ---- */
async function php(args, ctx) {
  if (/^(-v|--version)$/.test(args[0])) return { stdout: 'PHP 8.5 (cli, in the browser)\n', stderr: '', exitCode: 0 };
  if (args[0] === '-S') return { stdout: '', stderr: 'php -S does not work here: this workspace has no network and cannot run servers. Run a page with: php page.php. $_GET and $_POST can be filled with: php -r \'$_GET=["id"=>1]; require "page.php";\'\n', exitCode: 1 };
  const P = await js('php.js'), bin = await wasm('php.wasm'), was = await snap(ctx.fs), out = new Out, err = new Out; let lint = false; if (args[0] === '-l') { lint = true; args = args.slice(1); }
  const code = args[0] === '-r' ? '<?php ' + args[1] : '', main = code ? '' : args[0] && args[0] !== '-' ? full(ctx.cwd, args[0]) : ''; if (main && !was.files.has(main)) return { stdout: '', stderr: `Could not open input file: ${args[0]}\n`, exitCode: 1 };
  const inp = latin(ctx.stdin || ''); let at = 0, status = 0, M; // each run gets a fresh PHP, so that nothing is left over from the one before
  const php = new P.PhpBase(Promise.resolve(P.bin), { version: '8.5', stdin: () => at < inp.length ? inp[at++] : null, stdout: b => { if (b !== null) line.push(b); if (line.length > 8192) out.add(new Uint8Array(line.splice(0))); }, stderr: b => { if (b !== null) bad.push(b); }, instantiateWasm: (imp, ok) => { WebAssembly.instantiate(bin, imp).then(i => ok(i, bin)); return {}; }, locateFile: () => 'https://files.invalid/php.wasm' }), line = [], bad = [];
  M = await php.binary; const F = M.FS; for (const d of [...was.dirs].sort()) try { F.mkdirTree(d); } catch {} for (const [p, b] of was.files) F.writeFile(p, b); F.chdir(ctx.cwd);
  const argv = JSON.stringify([main ? args[0] : '-', ...args.slice(code ? 2 : 1)]), q = s => "'" + s.replace(/[\\']/g, '\\$&') + "'", body = main || code ? code : text(inp); if (body) F.writeFile('/tmp/.olad.php', body.startsWith('<?') ? body : '<?php ' + body);
  const go = main || '/tmp/.olad.php', sdef = ['STDIN|r|php://stdin', 'STDOUT|w|php://stdout', 'STDERR|w|php://stderr'].map(s => s.split('|')).map(([n, m, u]) => `defined('${n}') || define('${n}', fopen('${u}', '${m}'));`).join('');
  try { status = await php.run(lint ? `<?php try { token_get_all(file_get_contents(${q(go)}), TOKEN_PARSE); echo "No syntax errors detected in ", ${q(args[0])}, "\\n"; } catch (ParseError $e) { echo "Parse error: ", $e->getMessage(), " on line ", $e->getLine(), "\\n"; exit(255); }` : `<?php ini_set('display_errors','stderr'); ini_set('html_errors','0'); error_reporting(E_ALL); ${sdef} $argv = $_SERVER['argv'] = json_decode(${q(argv)}, true); $argc = $_SERVER['argc'] = count($argv); chdir(${q(ctx.cwd)}); require ${q(go)};`); } catch (e) { status = 255; bad.push(...enc.encode(String(e?.message || e) + '\n')); }
  if (line.length) out.add(new Uint8Array(line)); err.add(new Uint8Array(bad));
  const now = new Map, dirs = [], walk = d => { for (const n of F.readdir(d)) if (n !== '.' && n !== '..' && n !== '.olad.php') { const p = d + '/' + n; if (F.isDir(F.stat(p).mode)) { dirs.push(p); walk(p); } else now.set(p, F.readFile(p)); } }; walk('/work'); walk('/tmp');
  await settle(ctx.fs, was, now, dirs); return done(out, err, status === 2 ? 255 : status || 0);
}
async function ruby(args, ctx) {
  if (/^(-v|--version)$/.test(args[0])) return { stdout: 'ruby 3.4 (in the browser)\n', stderr: '', exitCode: 0 };
  while (/^-(w|W\d?)$/.test(args[0])) args = args.slice(1);
  const { RubyVM } = await js('ruby.js'), mod = await wasm('ruby.wasm'), e = args[0] === '-e', check = args[0] === '-c', file = check ? full(ctx.cwd, args[1] || '') : args.length && !e && args[0] !== '-' ? full(ctx.cwd, args[0]) : '';
  if (file && !await ctx.fs.exists(file)) return { stdout: '', stderr: `ruby: No such file or directory -- ${args[check ? 1 : 0]} (LoadError)\n`, exitCode: 1 };
  const code = `Dir.chdir(${rb(ctx.cwd)}); $0 = ${rb(file || '-e')}; $PROGRAM_NAME = $0; ARGV.replace([${args.slice(e ? 2 : 1).map(rb).join(', ')}]); $stdout.sync = $stderr.sync = true; __olad = 0
begin
  ${check ? `RubyVM::InstructionSequence.compile_file(${rb(file)}); puts "Syntax OK"` : file ? `load ${rb(file)}` : `eval(${rb(e ? args[1] || '' : text(latin(ctx.stdin || '')))}, TOPLEVEL_BINDING, "-e")`}
  Minitest.respond_to?(:autorun) && (Minitest::Parallel::Executor.class_eval { def start; end; def shutdown; end; def <<((k, m, r)); r.synchronize { r.prerecord k, m }; r.synchronize { r.record Minitest.run_one_method(k, m) }; end }; __olad = Minitest.run(ARGV) ? 0 : 1) if defined?(Minitest) && Minitest.class_variable_defined?(:@@installed_at_exit)
  __olad = Test::Unit::AutoRunner.run ? 0 : 1 if defined?(Test::Unit::AutoRunner) && Test::Unit::AutoRunner.need_auto_run?
rescue SystemExit => x
  __olad = x.status
rescue Exception => x
  $stderr.puts x.full_message(highlight: false, order: :top).lines.reject { |l| l =~ /from (eval|-e|<internal)|Kernel#(load|eval)/ }.join; __olad = 1
end
__olad`;
  return wasi(mod, ['ruby.wasm'], ctx, { make: async w => { const { vm } = await RubyVM.instantiateModule({ module: mod, wasip1: w, args: ['ruby.wasm', '-EUTF-8', '-W0', '-e_=0'] }); return () => +vm.eval(code).toString() || 0; } });
}
const rb = s => '"' + s.replace(/[\\"#]/g, '\\$&').replace(/\n/g, '\\n').replace(/\r/g, '\\r') + '"';

async function go(args, ctx) {
  const [cmd, ...rest] = args; if (cmd === 'version') return { stdout: 'go version go1.22 (Yaegi interpreter, in the browser)\n', stderr: '', exitCode: 0 };
  if (cmd === 'mod') { if (rest[0] === 'init') { await ctx.fs.writeFile(ctx.cwd + '/go.mod', `module ${rest[1] || 'app'}\n\ngo 1.22\n`); return { stdout: '', stderr: `go: creating new go.mod: module ${rest[1] || 'app'}\n`, exitCode: 0 }; } return { stdout: '', stderr: rest[0] === 'tidy' ? '' : 'Only "go mod init" is known here. Packages cannot be downloaded.\n', exitCode: rest[0] === 'tidy' ? 0 : 1 }; }
  if (cmd === 'fmt' || cmd === 'get' || cmd === 'install') return { stdout: '', stderr: `go ${cmd} is not here: ${cmd === 'fmt' ? 'format the code yourself' : 'there is no internet, so only the standard library can be used'}.\n`, exitCode: 1 };
  if (!/^(run|test|build|vet)$/.test(cmd)) return { stdout: '', stderr: 'Use: go run FILE or go run ., go test, go vet, go mod init NAME\n', exitCode: 2 };
  const was = await snap(ctx.fs), flags = [], list = []; let i = 0; for (; i < rest.length; i++) if (rest[i].startsWith('-')) { flags.push(rest[i]); if (rest[i] === '-o') i++; } else break;
  for (; i < rest.length && (cmd !== 'run' || rest[i].endsWith('.go') || !list.length); i++) list.push(rest[i]);
  // The interpreter finds the packages of a module in GOPATH, so the module is shown there too.
  let base = ctx.cwd; while (!was.files.has(base + '/go.mod') && base.includes('/', 1)) base = base.slice(0, base.lastIndexOf('/')); const mod = text(was.files.get(base + '/go.mod') || new Uint8Array).match(/^module\s+(\S+)/m)?.[1], more = new Map;
  if (mod) for (const [p, b] of was.files) if (p.startsWith(base + '/') && p.endsWith('.go')) more.set(`/go/src/${mod}${p.slice(base.length)}`, b);
  const env = { GOPATH: '/go', GO111MODULE: 'off' }, bin = await wasm('go.wasm.gz'), dir = p => { const f = full(ctx.cwd, p); return f.endsWith('.go') ? f.slice(0, f.lastIndexOf('/')) : f; };
  // Several files of one package are joined, because the interpreter starts either one file or a folder.
  if (/^(\.\/)?\.\.\.$/.test(list[0])) list[0] = '.'; const target = list[0] ? full(ctx.cwd, list[0]) : ctx.cwd, folder = dir(list[0] || '.'), files = target.endsWith('.go') ? list.map(l => full(ctx.cwd, l)) : [...was.files.keys()].filter(f => f.startsWith(folder + '/') && !f.slice(folder.length + 1).includes('/') && f.endsWith('.go') && (cmd === 'test') >= f.endsWith('_test.go'));
  if (!(cmd === 'test' && rest.includes('./...')) && (!files.length || !was.files.has(files[0]))) return { stdout: '', stderr: `There are no Go files in ${folder}\n`, exitCode: 1 };
  if (cmd === 'test') { const dirs = rest.includes('./...') ? [...new Set([...was.files.keys()].filter(f => f.startsWith(ctx.cwd + '/') && f.endsWith('_test.go')).map(f => f.slice(0, f.lastIndexOf('/'))))] : [folder]; let o = '', e = '', c = 0; for (const d of dirs) { const p = mod ? mod + d.slice(base.length) : 'olad/test'; if (!mod) for (const [f, b] of was.files) if (f.startsWith(d + '/') && f.endsWith('.go')) more.set('/go/src/olad/test' + f.slice(d.length), b); const r = await wasi(bin, ['yaegi', 'test', '-unrestricted', ...flags.filter(f => f === '-v' || f.startsWith('-run')), p], ctx, { env, more }); o += text(latin(r.stdout)) + (r.exitCode ? `FAIL\t${p}\n` : `ok  \t${p}\n`); e += r.stderr; c ||= r.exitCode; } return { stdout: o, stderr: e, exitCode: c }; }
  let main = files[0]; if (files.length > 1) { main = '/work/.olad-main.go'; more.set(main, enc.encode(joinGo(files.map(f => text(was.files.get(f)))))); }
  if (cmd !== 'run') { const src = text(more.get(main) || was.files.get(main)).replace(/\bfunc\s+main\s*\(\s*\)\s*\{/, 'func main() {\n\tif len(os_olad.Args) >= 0 { return }\n'); more.set('/work/.olad-main.go', enc.encode(src.replace(/^(package\s+\w+.*)$/m, '$1\nimport os_olad "os"'))); main = '/work/.olad-main.go'; }
  const r = await wasi(bin, ['yaegi', 'run', '-unrestricted', main, ...rest.slice(i)], ctx, { env, more }); r.stderr = r.stderr.replaceAll('/work/.olad-main.go:', files.length > 1 ? 'the package (its files joined together):' : list[0] + ':');
  if (cmd === 'build' && !r.exitCode) r.stdout = 'The code has no errors. This workspace cannot make a Go program file. Use "go run" here, and "go build" on a computer.\n'; return r;
}
const joinGo = l => { const heads = new Set; const rest = l.map(s => s.replace(/^\s*package\s+\w+.*$/m, '').replace(/^import\s*\(([^]*?)^\)/gm, (m, b) => { for (const x of b.split('\n')) { const t = x.replace(/\/\/.*/, '').trim(); if (t) heads.add(t); } return ''; }).replace(/^import\s+((?:[\w.]+\s+)?"[^"]+")\s*$/gm, (m, x) => { heads.add(x); return ''; })); return `package main\n\nimport (\n${[...heads].join('\n')}\n)\n${rest.join('\n')}`; };

async function lua(args, ctx) {
  const L = await js('lua.js'), was = await snap(ctx.fs), out = new Out, err = new Out, url = kept.luaUrl ??= URL.createObjectURL(new Blob([await need('lua.wasm')], { type: 'application/wasm' })), fac = new L.LuaFactory(url), mod = await fac.getLuaModule(), F = mod.module.FS;
  if (/^-v$/.test(args[0])) return { stdout: 'Lua 5.4\n', stderr: '', exitCode: 0 };
  for (const d of [...was.dirs].sort()) try { F.mkdir(d); } catch {} for (const [p, b] of was.files) F.writeFile(p, b); F.chdir(ctx.cwd);
  const e = args[0] === '-e', file = e ? '' : args[0], src = e ? args[1] : file ? null : text(latin(ctx.stdin || '')); if (file && !was.files.has(full(ctx.cwd, file))) return { stdout: '', stderr: `lua: cannot open ${file}\n`, exitCode: 1 };
  const eng = await fac.createEngine({ injectObjects: false }), input = text(latin(ctx.stdin || '')); let code = 0, i = 0;
  eng.global.set('__out', s => out.add(String(s))); eng.global.set('__err', s => err.add(String(s))); eng.global.set('__line', () => { if (i >= input.length) return undefined; let j = input.indexOf('\n', i); if (j < 0) j = input.length; const l = input.slice(i, j); i = j + 1; return l; }); eng.global.set('__all', () => { const l = input.slice(i); i = input.length; return l; }); eng.global.set('__args', args.slice(e ? 2 : 1));
  try {
    await eng.doString(`local o, er, li, al, aa = __out, __err, __line, __all, __args; __out, __err, __line, __all, __args = nil
arg = { [0] = ${JSON.stringify(file || '-')} }; for i = 1, #aa do arg[i] = aa[i] end
print = function(...) local t = table.pack(...); for i = 1, t.n do t[i] = tostring(t[i]) end; o(table.concat(t, "\\t") .. "\\n") end
local rd = function(f) if type(f) == "string" then f = f:gsub("^%*", "") end; if f == "a" then return al() end; local l = li(); if l == nil then return nil end; if f == "n" then return tonumber(l) elseif f == "L" then return l .. "\\n" end; return l end
io.write = function(...) for _, v in ipairs({...}) do o(tostring(v)) end; return io.stdout end; io.read = function(...) local a = {...}; if #a < 2 then return rd(a[1] or "l") end; for i = 1, #a do a[i] = rd(a[i]) end; return table.unpack(a) end
local il = io.lines; io.lines = function(f, ...) if f then return il(f, ...) end; return function() return rd("l") end end
io.stdout = { write = function(s, ...) io.write(...); return s end, flush = function() end, setvbuf = function() end, close = function() end }; io.stderr = { write = function(s, ...) for _, v in ipairs({...}) do er(tostring(v)) end; return s end, flush = function() end }; io.stdin = { read = function(s, ...) return io.read(...) end, lines = function() return io.lines() end }
os.exit = function(c) error("__exit" .. ((c == nil or c == true) and 0 or c == false and 1 or c), 0) end; package.path = "./?.lua;./?/init.lua"`);
    if (file) await eng.doFile(full(ctx.cwd, file)); else await eng.doString(src);
  } catch (x) { const m = String(x?.message || x), q = m.match(/__exit(\d+)/); if (q) code = +q[1]; else { err.add('lua: ' + m + '\n'); code = 1; } }
  try { eng.global.close(); } catch {}
  const now = new Map, dirs = [], walk = d => { for (const n of F.readdir(d)) if (n !== '.' && n !== '..') { const p = d + '/' + n; if ((F.stat(p).mode & 0o170000) === 0o040000) { dirs.push(p); walk(p); } else now.set(p, F.readFile(p)); } }; walk('/work'); walk('/tmp');
  await settle(ctx.fs, was, now, dirs); return done(out, err, code);
}

async function sqlite(args, ctx) {
  const init = (await js('sql.js')).default, bin = await wasm('sql.wasm'), S = await once('sqlite', () => init({ instantiateWasm: (imp, ok) => { WebAssembly.instantiate(bin, imp).then(i => ok(i, bin)); return {}; } }));
  let mode = 'list', head = false, sep = '|', nul = ''; const plain = []; for (let i = 0; i < args.length; i++) { const a = args[i].replace(/^--/, '-'); if (a === '-version') return { stdout: S.exec ? '3\n' : '3\n', stderr: '', exitCode: 0 }; if (a === '-header') head = true; else if (a === '-separator') sep = args[++i]; else if (a === '-cmd') plain.push(args[++i]); else if (/^-(csv|json|box|table|column|markdown|line|list)$/.test(a)) { mode = a.slice(1); if (/box|table|column|markdown/.test(mode)) head = true; } else if (!a.startsWith('-')) plain.push(args[i]); }
  const name = plain.shift() || ':memory:', path = name === ':memory:' ? '' : full(ctx.cwd, name), db = new S.Database(path && await ctx.fs.exists(path) ? await ctx.fs.readFileBuffer(path) : undefined); let out = '', err = '', code = 0, was = db.export().length;
  const show = v => v === null ? nul : v instanceof Uint8Array ? text(v) : String(v), print = ({ columns: c, values: v }) => {
    if (mode === 'json') { out += JSON.stringify(v.map(r => Object.fromEntries(r.map((x, i) => [c[i], x])))) + '\n'; return; } if (mode === 'line') { out += v.map(r => r.map((x, i) => `${c[i].padStart(Math.max(...c.map(k => k.length)))} = ${show(x)}`).join('\n')).join('\n\n') + '\n'; return; }
    const rows = v.map(r => r.map(show)), all = head ? [c, ...rows] : rows; if (mode === 'csv') { out += all.map(r => r.map(x => /[",\n]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x).join(',')).join('\n') + '\n'; return; } if (mode === 'list') { out += all.map(r => r.join(sep)).join('\n') + '\n'; return; }
    const w = c.map((k, i) => Math.max(k.length, ...rows.map(r => r[i].length))), l = (r, s = ' ') => '| ' + r.map((x, i) => x.padEnd(w[i])).join(' | ') + ' |'; out += mode === 'column' ? all.toSpliced(1, 0, w.map(n => '-'.repeat(n))).map(r => r.map((x, i) => x.padEnd(w[i])).join('  ').trimEnd()).join('\n') + '\n' : [l(c), '|' + w.map(n => '-'.repeat(n + 2)).join('|') + '|', ...rows.map(r => l(r))].join('\n') + '\n';
  };
  const sql = q => { if (!q.trim()) return; try { for (const s of db.iterateStatements(q)) { const c = s.getColumnNames(), v = []; while (s.step()) v.push(s.get()); if (v.length) print({ columns: c, values: v }); else if (c.length && head && mode === 'csv') print({ columns: c, values: [] }); } } catch (e) { err += `Error: ${e.message}\n`; code = 1; } };
  const schema = t => db.exec(`SELECT sql FROM sqlite_master WHERE sql IS NOT NULL ${t ? `AND tbl_name='${t.replaceAll("'", "''")}'` : ''} ORDER BY rowid`)[0]?.values.map(r => r[0] + ';').join('\n');
  const dot = async l => { const [k, ...a] = l.trim().match(/"[^"]*"|'[^']*'|\S+/g).map(x => x.replace(/^(["'])(.*)\1$/, '$2')); if (k === '.tables') out += (db.exec("SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY 1")[0]?.values.map(r => r[0]).join('  ') || '') + '\n'; else if (k === '.schema') out += (schema(a[0]) || '') + '\n'; else if (/^\.headers?$/.test(k)) head = /on|1|yes/i.test(a[0]); else if (k === '.mode') { mode = a[0]; if (/box|table|column|markdown/.test(mode)) head = true; } else if (k === '.separator') sep = a[0]; else if (k === '.nullvalue') nul = a[0]; else if (k === '.print') out += a.join(' ') + '\n'; else if (k === '.read') await run(await ctx.fs.readFile(full(ctx.cwd, a[0]))); else if (k === '.quit' || k === '.exit') return true; else if (k === '.import') { const rows = csv(await ctx.fs.readFile(full(ctx.cwd, a.at(-2))), a.includes('--csv') || mode === 'csv' ? ',' : sep), t = `"${a.at(-1)}"`, has = db.exec(`SELECT 1 FROM sqlite_master WHERE name='${a.at(-1)}'`).length, cols = has ? null : rows.shift(); if (cols) db.run(`CREATE TABLE ${t}(${cols.map(c => `"${c}" TEXT`)})`); if (has && a.includes('--skip')) rows.splice(0, +a[a.indexOf('--skip') + 1]); for (const r of rows) db.run(`INSERT INTO ${t} VALUES(${r.map(() => '?')})`, r); } else if (!/^\.(timer|echo|bail|changes|width)$/.test(k)) { err += `Error: ${k} is not known here\n`; code = 1; } };
  const run = async t => { let buf = ''; for (const l of t.split('\n')) if (!buf.trim() && l.startsWith('.')) { if (await dot(l)) return; } else { buf += l + '\n'; if (/;\s*(--.*)?$/.test(l) && whole(buf)) { sql(buf); buf = ''; if (code) return; } } sql(buf); };
  const whole = q => { const s = q.replace(/--.*$/gm, '').replace(/'(?:[^']|'')*'|"[^"]*"/g, ''); return !/['"]/.test(s) && (s.match(/\bBEGIN\b(?!\s*(TRANSACTION|IMMEDIATE|EXCLUSIVE|DEFERRED)?\s*;)|\bCASE\b/gi) || []).length <= (s.match(/\bEND\b(?!\s+TRANSACTION)/gi) || []).length; };
  try { db.run('PRAGMA foreign_keys=OFF'); for (const p of plain.length ? plain : [text(latin(ctx.stdin || ''))]) { await run(p); if (code) break; } if (path) await ctx.fs.writeFile(path, db.export()); } catch (e) { err += `Error: ${e?.message || e}\n`; code = 1; } finally { db.close(); }
  return { stdout: out, stderr: err, exitCode: code };
}
function csv(t, sep) { const rows = []; let r = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === sep) { r.push(c); c = ''; } else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = ''; } else c += x; } if (c || r.length) { r.push(c); rows.push(r); } return rows; }

const cc = plus => async (args, ctx) => {
  const C = await once('clang.js', async () => { const t = text(await need('clang.js')).replaceAll('import.meta.url', '"https://files.invalid/x.js"'); return import(URL.createObjectURL(new Blob([t], { type: 'text/javascript' }))); });
  const was = await snap(ctx.fs), root = {}, rel = p => p.startsWith(HOME + '/') ? p.slice(HOME.length + 1) : null, into = (t, p, v) => { const l = p.split('/'), n = l.pop(); for (const d of l) t = t[d] ??= {}; t[n] = v; };
  for (const d of was.dirs) if (rel(d)) into(root, rel(d) + '/.k', ''); for (const [p, b] of was.files) if (rel(p) && !(b[0] === 35 && b.length < 200 && text(b).includes('wasmrun '))) into(root, rel(p), b);
  // The compiler always starts in /work, so the names of files are given from there.
  const here = ctx.cwd.slice(HOME.length + 1), move = a => here && !a.startsWith('/') ? here + '/' + a : a.startsWith(HOME + '/') ? a.slice(HOME.length + 1) : a, list = []; let out = '', only = false; if (args.some(a => /^--?(version|v)$/.test(a)) && args.length === 1) return { stdout: 'clang version 22 (in the browser, for WebAssembly)\n', stderr: '', exitCode: 0 };
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-o') { out = args[++i]; list.push('-o', move(out)); } else if (/^-[IL]$/.test(a)) list.push(a, move(args[++i])); else if (/^-[IL]./.test(a)) list.push(a.slice(0, 2) + move(a.slice(2))); else if (/^-(pthread|lpthread|lm|ldl|rdynamic|fsanitize=.*|march=.*|mtune=.*|static|s|flto.*)$/.test(a)) continue; else { if (/^-(c|S|E|fsyntax-only)$/.test(a)) only = true; list.push(a.startsWith('-') ? a : move(a)); } }
  if (!out && !only) list.push('-o', move('a.out')); const log = new Out, std = plus && !args.some(a => a.startsWith('-std')) ? ['-std=c++20'] : [];
  const extra = only ? [] : ['-Wl,-z,stack-size=8388608']; let tree, code = 0;
  try { tree = await C.commands[plus ? 'clang++' : 'clang']([...std, ...(plus ? ['-fno-exceptions'] : []), '-D_WASI_EMULATED_PROCESS_CLOCKS', '-D_WASI_EMULATED_SIGNAL', ...list, ...(only ? [] : ['-lwasi-emulated-process-clocks', '-lwasi-emulated-signal']), ...extra], root, { stdout: b => b && log.add(b), stderr: b => b && log.add(b), decodeASCII: false }); }
  catch (e) { if (!('files' in Object(e))) throw e; code = e.code || 1; tree = e.files || {}; }
  const walk = async (t, p) => { for (const n in t) { const v = t[n], q = `${p}/${n}`; if (n === '.k') continue; if (typeof v !== 'string' && !(v instanceof Uint8Array)) { await walk(v, q); continue; } const b = bytes(v), old = was.files.get(q); if (same(old, b)) continue; if (!code && b[0] === 0 && b[1] === 0x61 && b[2] === 0x73 && b[3] === 0x6d && !only) { const id = crypto.randomUUID().slice(0, 13); await ctx.fs.mkdir(BIN, { recursive: true }); await ctx.fs.writeFile(BIN + id, b); await ctx.fs.writeFile(q, `#!/bin/bash\n# A program for this workspace. Compile it again on a computer.\nwasmrun ${id} "$0" "$@"\n`); await ctx.fs.chmod(q, 0o755); } else if (!old || !same(old, b)) await ctx.fs.writeFile(q, b); } }; if (!code) await walk(tree, HOME);
  let said = text(log.all); if (/exception|cannot use '(try|throw)'/.test(said) && code) said += 'In this workspace C++ has no exceptions (try, throw). Return an error value, std::optional or std::expected instead.\n'; return { stdout: '', stderr: said, exitCode: code };
};
const wasmrun = async ([id, name, ...args], ctx) => { const b = await ctx.fs.readFileBuffer(BIN + id).catch(() => null); if (!b) return { stdout: '', stderr: 'This program was compiled earlier. Compile it again first.\n', exitCode: 126 }; return wasi(await WebAssembly.compile(b), [name || 'a.out', ...args], ctx, { root: ctx.cwd }); };

/* ---- npm scripts, and what is not here ---- */
async function npm(args, ctx) {
  const [a, b, ...rest] = args, run = a === 'run' || a === 'run-script' ? b : /^(test|t|start)$/.test(a) ? a.replace(/^t$/, 'test') : '', p = JSON.parse(await ctx.fs.readFile(ctx.cwd + '/package.json').catch(() => 'null'));
  if (a === 'init') { await ctx.fs.writeFile(ctx.cwd + '/package.json', JSON.stringify({ name: ctx.cwd.split('/').pop(), version: '1.0.0', type: 'module', scripts: { test: 'node --test' } }, null, 2) + '\n'); return { stdout: 'Wrote package.json\n', stderr: '', exitCode: 0 }; }
  if (!run) return MISSING('npm ' + (a || '')); const s = p?.scripts?.[run]; if (!s) return { stdout: '', stderr: `There is no script "${run}" in package.json.\n`, exitCode: 1 };
  const r = await ctx.exec(s + rest.filter(x => x !== '--').map(x => ` '${x}'`).join(''), { cwd: ctx.cwd }); return { stdout: `> ${s}\n${r.stdout}`, stderr: r.stderr, exitCode: r.exitCode };
}
const WHY = 'This workspace runs in the browser, without internet and without a Linux system, so nothing can be installed and no server can run.', HAVE = 'Here are: node (JavaScript and TypeScript), python3, php, ruby, go, gcc, g++, lua, sqlite3, bash and the usual Unix tools.';
const MISSING = n => ({ stdout: '', stderr: `${n} is not available. ${WHY} ${HAVE}\n`, exitCode: 127 });
const COMMANDS = { node, nodejs: node, tsx: node, 'ts-node': node, bun: node, deno: (a, c) => node(a.filter(x => x !== 'run' && !x.startsWith('--allow')).map((x, i) => i === 0 && x === 'test' ? '--test' : x), c), tsc, python3: python, python, pip, pip3: pip, pytest: (a, c) => python(['-m', 'pytest', ...a], c), php, ruby, go, lua, luajit: lua, sqlite3: sqlite, gcc: cc(false), cc: cc(false), clang: cc(false), 'g++': cc(true), 'c++': cc(true), 'clang++': cc(true), wasmrun, npm, npx: async ([a, ...r], c) => a === 'tsc' ? tsc(r, c) : /^(tsx|ts-node)$/.test(a) ? node(r, c) : MISSING('npx ' + (a || '')) };
for (const n of ['docker', 'git', 'cargo', 'rustc', 'java', 'javac', 'kotlinc', 'swift', 'dotnet', 'apt', 'apt-get', 'brew', 'yarn', 'pnpm', 'composer', 'gem', 'make', 'cmake', 'psql', 'mysql', 'redis-server', 'perl', 'R', 'Rscript', 'ssh', 'wget']) COMMANDS[n] = async () => MISSING(n);

/* ---- One command after the other, on the same disk ---- */
const LOST = /\/(node_modules|__pycache__|\.pytest_cache)\/|\.pyc$|\.olad-main\.go$/, stub = b => b.length < 200 && b[0] === 35 && text(b).includes('\nwasmrun ');
let bash, disk = new Map;
async function command({ line, files, cwd }) {
  const B = await js('bash.js');
  if (!bash) { bash = new B.Bash({ cwd: HOME, env: { HOME, USER: 'olad', PATH: '/usr/bin:/bin' }, defenseInDepth: false, executionLimits: { maxCommandCount: 1e6, maxLoopIterations: 1e6, maxCallDepth: 500 }, customCommands: Object.entries(COMMANDS).map(([n, f]) => B.defineCommand(n, async (a, c) => { port.postMessage({ running: n }); return f(a, c); })) }); await bash.fs.mkdir('/tmp', { recursive: true }); await bash.fs.mkdir(HOME, { recursive: true }); }
  // The user's files as they are now. What this workspace keeps for itself, such as compiled programs, stays.
  const fresh = new Map(files.map(f => [`${HOME}/${f.name}`, new Uint8Array(f.data)])); for (const p of disk.keys()) if (!fresh.has(p)) await bash.fs.rm(p, { force: true });
  for (const [p, b] of fresh) if (!same(disk.get(p), b)) { await bash.fs.mkdir(p.slice(0, p.lastIndexOf('/')), { recursive: true }); await bash.fs.writeFile(p, b); }
  disk = fresh; port.postMessage({ running: line }); const dir = cwd && await bash.fs.exists(full(HOME, cwd)) ? full(HOME, cwd) : HOME;
  const r = await bash.exec(`${line}\n__c=$?; pwd > /tmp/.olad-cwd; (exit $__c)`, { cwd: dir }), at = (await bash.fs.readFile('/tmp/.olad-cwd').catch(() => HOME)).trim(), now = (await snap(bash.fs)).files, made = [], gone = [];
  await bash.fs.rm('/tmp/.olad-cwd', { force: true }); for (const [p, b] of now) if (p.startsWith(HOME + '/') && !LOST.test(p) && !stub(b) && !same(disk.get(p), b)) made.push({ name: p.slice(HOME.length + 1), data: b.slice().buffer }); for (const p of disk.keys()) if (!now.has(p)) gone.push(p.slice(HOME.length + 1));
  disk = new Map([...now].filter(([p, b]) => p.startsWith(HOME + '/') && !LOST.test(p) && !stub(b)));
  return { out: r.stdout, err: r.stderr, code: r.exitCode, cwd: at.startsWith(HOME) ? at.slice(HOME.length + 1) : '', made, gone };
}
// Libraries that ask for their files with fetch get them through the port too.
const TYPES = { wasm: 'application/wasm', json: 'application/json' }; self.fetch = async u => { const n = String(u.url || u).split('/').pop().split('?')[0]; if (!String(u.url || u).startsWith('https://files.invalid/')) { if (/^blob:/.test(u.url || u)) return new Promise((ok, no) => { const x = new XMLHttpRequest; x.open('GET', u.url || u); x.responseType = 'arraybuffer'; x.onload = () => ok(new Response(x.response, { headers: { 'Content-Type': 'application/wasm' } })); x.onerror = no; x.send(); }); throw new TypeError('There is no internet in this workspace.'); } return new Response(await need(n), { headers: { 'Content-Type': TYPES[n.split('.').pop()] || 'application/octet-stream' } }); };
self.onmessage = ({ ports }) => {
  port = ports[0];
  port.onmessage = async ({ data: m }) => {
    if (m.need) { const l = waiting.get(m.need) || []; waiting.delete(m.need); return l.forEach(([ok, no]) => m.data ? ok(m.data) : no(new Error(m.why || m.need + ' could not be downloaded'))); }
    try { const r = await command(m); port.postMessage({ done: r }, r.made.map(f => f.data)); } catch (e) { port.postMessage({ error: String(e?.message || e) }); }
  };
};
