// The workspace of the coding agent, seen from the page: starts the sandbox at /run, hands it the files and the
// languages, and gives back what a command printed and changed. The work itself happens in shell/worker.js.
import { file as pythonFile } from './draw.js';

const NPM = 'https://cdn.jsdelivr.net/npm/', CLANG = NPM + '@yowasp/clang@22.0.0-git20695-13/gen/', STORE = 'olad-shell-1';
// Big languages come from jsdelivr the first time they are used, and stay in this browser. Each is checked against its
// fingerprint. Another version means another address, other fingerprints and another STORE.
const FAR = {
  'php.wasm': ['PHP', 4, NPM + 'php-wasm@0.2.0/680a122bfdab5d7d3e949a54f8e97cc99bc7b305.wasm', '4aQW7yI5I/wLRy55Z63sAeY5zBvolA8P2nDCqP/AXrQ='],
  'ruby.wasm': ['Ruby', 9, NPM + '@ruby/3.4-wasm-wasi@2.11.1/dist/ruby+stdlib.wasm', 'rknfB/I0rRTf0NjNEcHu0UGIAer/gLNvyMGQl7rggf4='],
  'clang.js': ['C and C++', 27, CLANG + 'bundle.js', '0K9Fab/wxbUPpRkW6+w9jsH36HIa2tvLtDIHQ05DBes='],
  'llvm.core.wasm': ['C and C++', 27, CLANG + 'llvm.core.wasm', 'VDSTETOEFB7jpaAAftEGS5vOfi25Y20ChsYB19LGr2A='],
  'llvm.core2.wasm': ['C and C++', 27, CLANG + 'llvm.core2.wasm', 'lgwybrm123rtvBaVQEIVh6LT8/+YfpPWrVtNpDQw/9Q='],
  'llvm.core3.wasm': ['C and C++', 27, CLANG + 'llvm.core3.wasm', 'Y2gMBDGSq6xHALvaanjkwZsTn6CGsehy0caRXTekKKg='],
  'llvm.core4.wasm': ['C and C++', 27, CLANG + 'llvm.core4.wasm', '9UTcnMRviKDyLRuDmk+whT3OLW4jHYgL0ZdUxZpaI00='],
  'llvm-resources.tar': ['C and C++', 27, CLANG + 'llvm-resources.tar', 'NoeDawinQS2gWcjKBBYQpi/XTse34E94n5Wn96wqSRU='],
};
const NEAR = /^(bash|wasi|node|ruby|php|lua|sql)\.js$|^(lua|sql)\.wasm$|^go\.wasm\.gz$/, LIMIT = 60000;

async function kept(url, init) {
  const box = await caches.open(STORE).catch(() => null), had = await box?.match(url).catch(() => null); if (had) return had;
  const r = await fetch(url, init); if (!r.ok) throw new Error(url); await box?.put(url, r.clone()).catch(() => {}); return r;
}
async function get(name, signal, note) {
  if (Object.hasOwn(FAR, name)) {
    const [what, mb, url, sum] = FAR[name]; if (!await caches.match(url).catch(() => null)) note(`Getting ${what} ready. The first time downloads about ${mb} MB`);
    return (await kept(url, { signal, integrity: 'sha256-' + sum, credentials: 'omit' })).arrayBuffer();
  }
  if (NEAR.test(name)) {
    const r = await fetch('/vendor/shell/' + name, { signal }); if (!r.ok) throw new Error(name); if (!name.endsWith('.gz')) return r.arrayBuffer();
    note('Getting Go ready. The first time downloads about 9 MB'); const b = await r.arrayBuffer(); return new Uint8Array(b, 0, 2)[0] === 0x1f ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;
  }
  note('Getting Python ready. The first time takes a little longer'); return pythonFile(name, signal);
}

let box = null, rest;
export function close() { clearTimeout(rest); box?.frame.remove(); box?.port?.close(); box = null; }
function open(signal) {
  if (box) return box.ready;
  const frame = document.createElement('iframe'), me = box = { frame };
  frame.setAttribute('sandbox', 'allow-scripts'); frame.hidden = true; frame.title = 'Workspace'; frame.src = '/run';
  return me.ready = (async () => {
    const code = await (await fetch('/shell/worker.js', { signal })).text();
    return new Promise((ok, no) => {
      const t = setTimeout(() => done(no, 'The workspace did not start.'), 30000), stop = () => done(no, signal.reason);
      const done = (f, x) => { clearTimeout(t); removeEventListener('message', hear); signal.removeEventListener('abort', stop); f(x); };
      const hear = e => { if (e.source !== frame.contentWindow || !e.data?.runReady) return; const c = new MessageChannel; me.port = c.port1; frame.contentWindow.postMessage(code, '*', [c.port2]); done(ok, me); };
      addEventListener('message', hear); signal.addEventListener('abort', stop); document.body.append(frame);
    });
  })();
}
let turn = Promise.resolve();
// Runs one command at a time. files: [{ name, data }]. Gives { out, err, code, cwd, made: [{ name, data }], gone: [name] }.
export function run({ line, files, cwd = '', signal, note = () => {} }) {
  const job = async () => {
    signal.throwIfAborted(); clearTimeout(rest);
    try {
      const { port, frame } = await open(signal);
      const out = await new Promise((ok, no) => {
        let t, busy = 0; const stop = () => done(no, signal.reason), done = (f, x) => { clearTimeout(t); signal.removeEventListener('abort', stop); removeEventListener('message', broken); port.onmessage = null; f(x); };
        const broken = e => { if (e.source === frame.contentWindow && e.data?.runError) done(no, String(e.data.runError).slice(0, 300)); };
        // The clock stands still while something is downloaded.
        const clock = () => { clearTimeout(t); if (!busy) t = setTimeout(() => done(no, `The command was stopped because it ran for more than ${LIMIT / 1000} seconds. A program here has to end by itself: no servers, no endless loops, no waiting for a person to type.`), LIMIT); };
        signal.addEventListener('abort', stop); addEventListener('message', broken); clock();
        port.onmessage = async ({ data: m }) => {
          if (m.need) { busy++; clearTimeout(t); let b = null; try { b = await get(String(m.need), signal, note); } catch (e) { if (signal.aborted) return; console.error(e); } busy--; clock(); b ? port.postMessage({ need: m.need, data: b }, [b]) : port.postMessage({ need: m.need, why: 'A part of this language could not be downloaded. Check the internet connection and try again.' }); }
          else if (m.running) { note('Running ' + String(m.running).split('\n')[0].slice(0, 60)); clock(); }
          else if (m.error !== undefined) done(no, String(m.error).slice(0, 1500)); else if (m.done) done(ok, m.done);
        };
        port.postMessage({ line, files, cwd }, files.map(f => f.data));
      });
      rest = setTimeout(close, 5 * 60000); return out;
    } catch (e) { close(); throw e; }
  };
  const now = turn.then(job, job); turn = now.catch(() => {}); return now;
}
