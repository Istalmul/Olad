// "Continue with Google": sends the visitor to Google, and learns from Google who came back.
// It uses the client that the owner adds on the admin page. Only the name of the account and its email are asked for.
import { createHash, randomBytes } from 'node:crypto';
import { seal, unseal } from './seal.js';

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = 'https://oauth2.googleapis.com/token';
const url64 = b => Buffer.from(b).toString('base64url');
export const ID = /^[\w-]{5,200}\.apps\.googleusercontent\.com$/;

// The state and the verifier stay in a cookie, so only the browser that began can finish.
export function begin(id, back, hint) {
  const state = 'in-' + url64(randomBytes(24)), verifier = url64(randomBytes(40)), u = new URL(AUTH);
  const x = { response_type: 'code', client_id: id, redirect_uri: back, scope: 'openid email', state, prompt: 'select_account', code_challenge: url64(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', ...(hint ? { login_hint: hint } : {}) };
  for (const k in x) u.searchParams.set(k, x[k]);
  return { go: u.href, keep: `${state}.${verifier}` };
}
const trade = async x => {
  const r = await fetch(TOKEN, { method: 'POST', signal: AbortSignal.timeout(20e3), headers: { Accept: 'application/json' }, body: new URLSearchParams(x) });
  return { ok: r.ok, j: await r.json().catch(() => null) };
};
const refused = j => /^(invalid_client|unauthorized_client|deleted_client)$/.test(j?.error);
// Returns { sub, email }: Google's own number for the account, which never changes, and its email.
export async function finish({ id, secret }, code, verifier, back) {
  let r; try { r = await trade({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: back, client_id: id, client_secret: secret }); } catch { return { error: 'google' }; }
  if (!r.ok) { console.error('Google login:', r.j?.error); return { error: refused(r.j) ? 'gkey' : 'google' }; }
  // The token comes straight from Google over HTTPS, so its signature needs no check. What it says does.
  let t; try { t = JSON.parse(Buffer.from(r.j.id_token.split('.')[1], 'base64url')); } catch { return { error: 'google' }; }
  if (t.aud !== id || !/^(https:\/\/)?accounts\.google\.com$/.test(t.iss) || !(t.exp * 1000 > Date.now()) || typeof t.sub !== 'string' || !t.sub) return { error: 'google' };
  if (typeof t.email !== 'string' || t.email.length > 254 || t.email_verified !== true) return { error: 'gmail' };
  return { sub: t.sub, email: t.email.trim().toLowerCase() };
}
// Asks Google to renew a login that does not exist: the answer tells whether the client ID and the secret are right.
export async function works(id, secret) {
  try { const { j } = await trade({ grant_type: 'refresh_token', refresh_token: 'test', client_id: id, client_secret: secret }); return refused(j) ? 'gkey' : j?.error ? '' : 'google'; } catch { return 'google'; }
}

// Who Google says this is, for the few minutes in which the visitor types the password of an account that is there already.
export const ticket = (key, who) => url64(seal(key, 'google ticket', JSON.stringify({ ...who, until: Date.now() + 15 * 60e3 })));
export function opened(key, t) { try { const w = JSON.parse(unseal(key, 'google ticket', Buffer.from(t, 'base64url'))); return w.until > Date.now() ? w : null; } catch { return null; } }
