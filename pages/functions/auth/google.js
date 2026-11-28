// "Sign in with Google" (redirect mode) posts the ID token here. We check it, start a session,
// and send the player back to the game with the session in the URL fragment (never sent to servers).
import { verifyGoogleIdToken, newSession } from '../../lib/auth.js';

const cookie = (req, name) => ((req.headers.get('Cookie') || '').match(new RegExp(`(?:^|; )${name}=([^;]*)`)) || [])[1];

export async function onRequestPost({ request, env }) {
  const back = (frag) => Response.redirect(new URL(`/dokkaebi/#${frag}`, request.url).toString(), 303);
  try {
    const form = await request.formData();
    // Google's double-submit check: the same random value in the cookie and the form
    const csrf = form.get('g_csrf_token');
    if (!csrf || csrf !== cookie(request, 'g_csrf_token')) return back('login=fail');
    const uid = await verifyGoogleIdToken(form.get('credential'), env.GOOGLE_CLIENT_ID);
    const token = await newSession(env.DB, uid);
    return back(`login=${token}`);
  } catch {
    return back('login=fail');
  }
}
