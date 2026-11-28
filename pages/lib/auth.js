// Login helpers for ttuk.pages.dev functions.
// A Google ID token (from "Sign in with Google") is checked here, then we hand out our own random session token.
// Stored per player: the Google account number (sub) only.

const enc = new TextEncoder();
const b64urlBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

let jwksCache = null, jwksAt = 0;
async function googleKeys() {
  if (jwksCache && Date.now() - jwksAt < 3600e3) return jwksCache;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  jwksCache = (await r.json()).keys; jwksAt = Date.now();
  return jwksCache;
}

/** returns the Google account number (sub) if the ID token is genuine and meant for us, else throws */
export async function verifyGoogleIdToken(idToken, clientId) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3 || !clientId) throw new Error('bad token');
  const [h, p, s] = parts;
  const header = b64urlJson(h), payload = b64urlJson(p);
  if (header.alg !== 'RS256') throw new Error('alg');
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(s), enc.encode(`${h}.${p}`));
  if (!ok) throw new Error('signature');
  if (payload.aud !== clientId) throw new Error('aud');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss)) throw new Error('iss');
  if (!payload.exp || payload.exp * 1000 < Date.now() - 60e3) throw new Error('expired');
  if (!payload.sub) throw new Error('sub');
  return String(payload.sub);
}

/** a new random session for this player */
export async function newSession(db, uid) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO users (uid, created) VALUES (?, ?)').bind(uid, now),
    db.prepare('INSERT INTO sessions (token, uid, created, last) VALUES (?, ?, ?, ?)').bind(await hashToken(token), uid, now, now),
  ]);
  return token;
}

// the database keeps only a hash of the session token
async function hashToken(t) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(t));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** uid for the "Authorization: Bearer <token>" header, or null */
export async function whoIs(request, db) {
  const m = (request.headers.get('Authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
  if (!m) return null;
  const h = await hashToken(m[1]);
  const row = await db.prepare('SELECT uid, last FROM sessions WHERE token = ?').bind(h).first();
  if (!row) return null;
  if (Date.now() - row.last > 6 * 3600e3) await db.prepare('UPDATE sessions SET last = ? WHERE token = ?').bind(Date.now(), h).run();
  return row.uid;
}

export async function endSession(request, db) {
  const m = (request.headers.get('Authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
  if (m) await db.prepare('DELETE FROM sessions WHERE token = ?').bind(await hashToken(m[1])).run();
}
