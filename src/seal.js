// AES-256-GCM. "label" ties each sealed value to its place, so values cannot be swapped around.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function seal(key, label, data) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(label));
  const body = Buffer.concat([c.update(Buffer.from(data)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
export function unseal(key, label, sealed) {
  const b = Buffer.from(sealed), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)).setAAD(Buffer.from(label)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}
