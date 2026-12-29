// Notifications on the user's phone or computer (Web Push). The text is locked for that one device (RFC 8291), so the
// push service of the browser cannot read it. The server proves who it is with a key of its own (VAPID, RFC 8292).
import { createECDH, createHmac, createCipheriv, randomBytes } from 'node:crypto';

const b64 = b => Buffer.from(b).toString('base64url'), raw = s => Buffer.from(String(s), 'base64url'), mac = (k, ...d) => { const h = createHmac('sha256', k); d.forEach(x => h.update(x)); return h.digest(); };
const HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;

// Only the push services of browsers are called, never another address that a page sends.
export function good(s) {
  let u; try { u = new URL(s?.endpoint); } catch { return false; }
  return u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname) && s.endpoint.length < 1000 && raw(s.p256dh).length === 65 && raw(s.auth).length === 16;
}
export async function newKeys() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
}
async function proof(keys, endpoint, site) {
  const body = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: `https://${site}` }].map(x => b64(JSON.stringify(x))).join('.');
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(body)))}, k=${keys.pub}`;
}
export function lock(s, text, mine = createECDH('prime256v1'), salt = randomBytes(16)) {
  let me; try { me = mine.getPublicKey(); } catch {} if (!me?.length) me = mine.generateKeys();
  const them = raw(s.p256dh), ikm = mac(mac(raw(s.auth), mine.computeSecret(them)), 'WebPush: info\0', them, me, Buffer.from([1])), prk = mac(salt, ikm);
  const c = createCipheriv('aes-128-gcm', mac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16), mac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12)), size = Buffer.alloc(4); size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([65]), me, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}
// Gives false when this device no longer takes notifications.
export async function push(keys, site, s, x) {
  const r = await fetch(s.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15e3), headers: { Authorization: await proof(keys, s.endpoint, site), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' }, body: lock(s, JSON.stringify(x)) });
  await r.body?.cancel(); if (!r.ok && ![404, 410].includes(r.status)) console.error('push', r.status); return ![404, 410].includes(r.status);
}
