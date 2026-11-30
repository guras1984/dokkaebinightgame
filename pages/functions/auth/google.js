// "Sign in with Google" (redirect mode) posts the ID token here. We check it, start a session,
// and send the player back to the game with the session in the URL fragment (never sent to servers).
import { verifyGoogleIdToken, newSession } from '../../lib/auth.js';

const cookie = (req, name) => ((req.headers.get('Cookie') || '').match(new RegExp(`(?:^|; )${name}=([^;]*)`)) || [])[1];

function toApp(token) {
  const link = `ttuk://login#login=${token}`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>뚝</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;text-align:center;background:#f4f6fb;color:#1d2330;font-family:-apple-system,sans-serif}a{padding:14px 26px;border-radius:8px;background:#ff8a1f;color:#fff;font-weight:900;font-size:18px;text-decoration:none}</style></head>
<body><b style="font-size:20px">로그인했어요</b><a href="${link}">앱으로 돌아가기</a>
<script>location.href=${JSON.stringify(link)};</script></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': 'ttuk_app=; Path=/; Max-Age=0; Secure; SameSite=Lax' } });
}

export async function onRequestPost({ request, env }) {
  const back = (frag) => Response.redirect(new URL(`/dokkaebi/#${frag}`, request.url).toString(), 303);
  try {
    const form = await request.formData();
    // Google's double-submit check: the same random value in the cookie and the form
    const csrf = form.get('g_csrf_token');
    if (!csrf || csrf !== cookie(request, 'g_csrf_token')) return back('login=fail');
    const uid = await verifyGoogleIdToken(form.get('credential'), env.GOOGLE_CLIENT_ID);
    const token = await newSession(env.DB, uid);
    // started from the 뚝 app (Google won't sign in inside an app's web view, so it came out to Chrome):
    // hand the session back to the app through its ttuk:// link
    if (cookie(request, 'ttuk_app') === '1') return toApp(token);
    return back(`login=${token}`);
  } catch {
    return back('login=fail');
  }
}
