// Local testing only (wrangler pages dev with DEV_LOGIN=1): a fake login, no Google.
import { newSession } from '../../lib/auth.js';

export async function onRequestGet({ request, env }) {
  if (env.DEV_LOGIN !== '1') return new Response('not found', { status: 404 });
  const uid = 'dev-' + (new URL(request.url).searchParams.get('who') || 'a');
  const token = await newSession(env.DB, uid);
  return Response.redirect(new URL(`/dokkaebi/#login=${token}`, request.url).toString(), 303);
}
