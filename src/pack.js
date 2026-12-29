// Packs files into one .zip or .tar while they are being sent, so the size of the folder does not matter for memory.
// A file: { path, size, t, crc, z (its size as stored), deflated }. read(file) gives its stored parts one by one.
import { inflateRawSync } from 'node:zlib';

const u16 = (b, at, ...v) => v.forEach((x, i) => b.writeUInt16LE(x, at + i * 2)), u32 = (b, at, ...v) => v.forEach((x, i) => b.writeUInt32LE(x >>> 0, at + i * 4));
function dos(t) { const d = new Date(t); return [d.getUTCHours() << 11 | d.getUTCMinutes() << 5 | d.getUTCSeconds() >> 1, (d.getUTCFullYear() - 1980) << 9 | (d.getUTCMonth() + 1) << 5 | d.getUTCDate()]; }

function zipHead(f, name) { const b = Buffer.alloc(30); u32(b, 0, 0x04034b50); u16(b, 4, 20, 0x800, f.deflated ? 8 : 0, ...dos(f.t)); u32(b, 14, f.crc, f.z, f.size); u16(b, 26, name.length, 0); return Buffer.concat([b, name]); }
function zipEntry(f, name, at) { const b = Buffer.alloc(46); u32(b, 0, 0x02014b50); u16(b, 4, 20, 20, 0x800, f.deflated ? 8 : 0, ...dos(f.t)); u32(b, 16, f.crc, f.z, f.size); u16(b, 28, name.length, 0, 0, 0, 0); u32(b, 38, 0, at); return Buffer.concat([b, name]); }
async function* zip(files, read) {
  const list = []; let at = 0;
  for (const f of files) { const name = Buffer.from(f.path), head = zipHead(f, name); list.push(zipEntry(f, name, at)); at += head.length + f.z; yield head; yield* read(f); }
  const all = Buffer.concat(list), end = Buffer.alloc(22); u32(end, 0, 0x06054b50); u16(end, 8, list.length, list.length); u32(end, 12, all.length, at);
  yield all; yield end;
}
const zipSize = files => files.reduce((n, f) => n + 76 + 2 * Buffer.byteLength(f.path) + f.z, 22);

const pad = n => (512 - n % 512) % 512;
function tarBlock(name, size, t, type) {
  const b = Buffer.alloc(512), oct = (v, at, n) => b.write(v.toString(8).padStart(n - 1, '0'), at, 'latin1');
  b.write(name, 0, 100, 'utf8'); oct(0o644, 100, 8); oct(0, 108, 8); oct(0, 116, 8); oct(size, 124, 12); oct(Math.floor(t / 1000), 136, 12); b.fill(32, 148, 156); b.write(type, 156); b.write('ustar\x0000', 257, 'latin1');
  b.write(b.reduce((a, x) => a + x, 0).toString(8).padStart(6, '0') + '\0 ', 148, 'latin1'); return b;
}
function tarHead(f) {
  const main = tarBlock(f.path, f.size, f.t, '0'); if (Buffer.byteLength(f.path) < 100 && /^[\x20-\x7e]+$/.test(f.path)) return main;
  // Long names, and names with other letters, go in a block of their own. It starts with its own length.
  const rest = ` path=${f.path}\n`, len = Buffer.byteLength(rest); let n = len + String(len).length; n = len + String(n).length;
  const body = Buffer.from(n + rest); return Buffer.concat([tarBlock('PaxHeader', body.length, f.t, 'x'), body, Buffer.alloc(pad(body.length)), main]);
}
async function* tar(files, read) {
  for (const f of files) { yield tarHead(f); yield await whole(f, read); if (pad(f.size)) yield Buffer.alloc(pad(f.size)); }
  yield Buffer.alloc(1024);
}
const tarSize = files => files.reduce((n, f) => n + tarHead(f).length + f.size + pad(f.size), 1024);

export async function whole(f, read) { const parts = []; for await (const p of read(f)) parts.push(p); const b = Buffer.concat(parts); return f.deflated ? inflateRawSync(b) : b; }
const stream = it => new ReadableStream({ async pull(c) { try { const { done, value } = await it.next(); if (done) c.close(); else if (value.length) c.enqueue(new Uint8Array(value)); else return this.pull(c); } catch (e) { c.error(e); } }, cancel() { it.return?.(); } });
export const TYPES = { zip: ['zip', 'application/zip'], tar: ['tar', 'application/x-tar'], 'tar.gz': ['tar.gz', 'application/gzip'] };
export function pack(fmt, files, read) {
  if (fmt === 'zip') return stream(zip(files, read)).pipeThrough(new FixedLengthStream(zipSize(files)));
  const t = stream(tar(files, read)); return fmt === 'tar' ? t.pipeThrough(new FixedLengthStream(tarSize(files))) : t.pipeThrough(new CompressionStream('gzip'));
}
