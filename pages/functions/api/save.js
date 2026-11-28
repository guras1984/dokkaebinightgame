// cloud save for one game: GET → { data, summary, updated } | PUT { data, summary } → { updated }
import { json, whoIs } from '../../lib/auth.js';

const GAMES = /^[a-z]{2,20}$/;
const MAX = 900_000; // characters (a save is ~20–200 KB)

export async function onRequest({ request, env }) {
  const uid = await whoIs(request, env.DB);
  if (!uid) return json({ error: 'login' }, 401);
  const game = new URL(request.url).searchParams.get('game') || 'dokkaebi';
  if (!GAMES.test(game)) return json({ error: 'game' }, 400);
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT data, summary, updated FROM saves WHERE uid = ? AND game = ?').bind(uid, game).first();
    return json(row ? { data: row.data, summary: row.summary ? JSON.parse(row.summary) : null, updated: row.updated } : { data: null });
  }
  if (request.method === 'PUT') {
    const body = await request.json().catch(() => null);
    if (!body || typeof body.data !== 'string' || body.data.length > MAX) return json({ error: 'data' }, 400);
    const updated = Date.now();
    await env.DB.prepare('INSERT INTO saves (uid, game, data, summary, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT (uid, game) DO UPDATE SET data = excluded.data, summary = excluded.summary, updated = excluded.updated')
      .bind(uid, game, body.data, JSON.stringify(body.summary || null).slice(0, 2000), updated).run();
    return json({ updated });
  }
  return json({ error: 'method' }, 405);
}
