// GET → { loggedIn } ; DELETE → log out (this phone only)
import { json, whoIs, endSession } from '../../lib/auth.js';
export async function onRequestGet({ request, env }) { return json({ loggedIn: !!(await whoIs(request, env.DB)) }); }
export async function onRequestDelete({ request, env }) { await endSession(request, env.DB); return json({ ok: true }); }
