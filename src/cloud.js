// ☁️ 저장 지키기: optional Google login. The phone keeps playing from its own storage as before;
// when logged in, the same progress is copied to ttuk.pages.dev so another (or a wiped) phone can continue.
// The server keeps only the Google account number — no e-mail, no name.

// progress that should follow the player (device things like graphics/sound stay on each phone)
const KEYS = ['save', 'life', 'ups', 'ach', 'gift', 'outfit', 'best', 'dex', 'nick', 'mode', 'modeV2', 'prologue'].map((k) => 'dokkaebi.' + k);
const S = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const $ = (id) => document.getElementById(id);

function bundle() {
  const o = {};
  for (const k of KEYS) { const v = S.get(k); if (v != null) o[k] = v; }
  return JSON.stringify(o);
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function summaryOf(b) {
  const o = parse(b) || {};
  const sv = parse(o['dokkaebi.save'] || 'null'), life = parse(o['dokkaebi.life'] || 'null') || {};
  return { day: sv ? sv.day : 0, best: life.bestNight || 0, coins: life.coins || 0 };
}
const empty = (b) => { const s = summaryOf(b); return !s.day && !s.best && !s.coins; };
const describe = (s) => (s.day ? `${s.day}일째 진행 중` : '진행 중인 판 없음') + (s.best ? ` · 최고 ${s.best}일` : '') + (s.coins ? ` · 엽전 ${s.coins}` : '');

export class Cloud {
  constructor({ toast }) {
    this.toast = toast || (() => {});
    this.token = S.get('dokkaebi.session');
    this.clientId = '';
    this.dev = false;
    this.busy = false;
    this.upT = 0;
  }
  get loggedIn() { return !!this.token; }

  async api(path, opts = {}) {
    const r = await fetch('/api/' + path, { ...opts, headers: { ...(opts.headers || {}), ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (r.status === 401) { this.forget(); throw new Error('login'); }
    if (!r.ok) throw new Error('server');
    return r.json();
  }
  forget() { this.token = null; S.set('dokkaebi.session', null); S.set('dokkaebi.cloudAt', null); S.set('dokkaebi.cloudHash', null); this.paint(); }

  /** on page load (title screen): finish a login that just came back, then sync */
  async init() {
    const m = location.hash.match(/login=([0-9a-f]{64}|fail)/);
    if (m) {
      history.replaceState(null, '', location.pathname + location.search);
      if (m[1] === 'fail') this.toast('로그인하지 못했어요. 다시 해 주세요', 3);
      else { this.token = m[1]; S.set('dokkaebi.session', this.token); this.justIn = true; }
    }
    try { const c = await (await fetch('/api/config')).json(); this.clientId = c.clientId || ''; this.dev = !!c.dev; } catch { /* offline or no server (local dev) */ }
    this.paint();
    if (this.token) await this.sync();
  }

  /** compare this phone with the cloud copy; returns after any choice the player had to make */
  async sync() {
    if (this.busy || !this.token) return;
    this.busy = true;
    try {
      const cloud = await this.api('save?game=dokkaebi');
      const local = bundle(), localHash = hash(local);
      const lastAt = +S.get('dokkaebi.cloudAt') || 0, lastHash = S.get('dokkaebi.cloudHash');
      const changedHere = localHash !== lastHash;
      const changedThere = cloud.data && cloud.updated !== lastAt;
      if (!cloud.data) { if (!empty(local)) await this.upload(); else this.mark(local, 0); }
      else if (!changedThere) { if (changedHere) await this.upload(); }
      else if (!changedHere || empty(local)) this.apply(cloud);
      else {
        const pick = await this.ask(summaryOf(local), summaryOf(cloud.data));
        if (pick === 'cloud') this.apply(cloud); else await this.upload();
      }
      if (this.justIn) { this.justIn = false; this.toast('로그인했어요', 2); }
    } catch (e) {
      if (e.message !== 'login') this.toast('연결할 수 없어요', 1.8);
    } finally { this.busy = false; this.paint(); }
  }

  mark(b, at) { S.set('dokkaebi.cloudHash', hash(b)); S.set('dokkaebi.cloudAt', String(at)); }

  async upload() {
    const b = bundle();
    const r = await this.api('save?game=dokkaebi', { method: 'PUT', body: JSON.stringify({ data: b, summary: summaryOf(b) }) });
    this.mark(b, r.updated);
  }

  /** take the cloud copy and restart the page so every part of the game reads it */
  apply(cloud) {
    const o = parse(cloud.data) || {};
    for (const k of KEYS) S.set(k, o[k] ?? null);
    this.mark(bundle(), cloud.updated);
    this.toast('불러왔어요', 1.6);
    setTimeout(() => location.reload(), 600);
  }

  /** the game saved: send it up a little later (several saves in a row become one upload) */
  changed() {
    if (!this.token) return;
    clearTimeout(this.upT);
    this.upT = setTimeout(() => { if (!this.busy) this.upload().catch(() => {}); }, 4000);
  }
  /** leaving the app: last chance (small saves only — browsers cap these at 64 KB) */
  flush() {
    if (!this.token) return;
    const b = bundle();
    if (hash(b) === S.get('dokkaebi.cloudHash') || b.length > 60000) return;
    try { fetch('/api/save?game=dokkaebi', { method: 'PUT', keepalive: true, headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: b, summary: summaryOf(b) }) }); } catch { /* ignore */ }
  }

  // ---------- the panel ----------
  paint() {
    const chip = $('cloud-btn');
    if (chip) { chip.hidden = !this.clientId && !this.dev; chip.innerHTML = this.token ? '<span class="ic">✅</span>로그인됨' : '<span class="ic">🔑</span>로그인'; chip.classList.toggle('on', !!this.token); }
    const scr = $('cloud-screen');
    if (!scr || scr.hidden) return;
    $('cloud-out').hidden = !!this.token;
    $('cloud-in').hidden = !this.token;
  }
  open() {
    $('cloud-screen').hidden = false;
    $('cloud-ask').hidden = true;
    this.paint();
    if (!this.token) this.renderButton();
  }
  close() { $('cloud-screen').hidden = true; }

  renderButton() {
    const box = $('cloud-google');
    box.innerHTML = '';
    if (window.TtukNative) {
      // Google refuses sign-in inside an app's web view: do it in Chrome, the app gets the session back
      const b = document.createElement('button');
      b.className = 'primary';
      b.textContent = '구글로 로그인';
      b.onclick = () => window.TtukNative.openExternal('https://ttuk.pages.dev/login?app=1');
      box.appendChild(b);
      return;
    }
    if (this.dev) { const a = document.createElement('a'); a.href = '/auth/dev?who=a'; a.className = 'primary-link'; a.textContent = '개발용 로그인'; box.appendChild(a); }
    if (!this.clientId) return;
    const draw = () => {
      window.google.accounts.id.initialize({ client_id: this.clientId, ux_mode: 'redirect', login_uri: location.origin + '/auth/google', auto_select: false, itp_support: true });
      window.google.accounts.id.renderButton(box, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ko', width: 260 });
    };
    if (window.google && window.google.accounts) { draw(); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = draw;
    s.onerror = () => { box.textContent = '구글 로그인을 불러오지 못했어요. 인터넷을 확인해 주세요.'; };
    document.head.appendChild(s);
  }

  /** both this phone and the cloud changed: let the player choose */
  ask(here, there) {
    $('cloud-screen').hidden = false;
    $('cloud-out').hidden = true; $('cloud-in').hidden = true; $('cloud-ask').hidden = false;
    $('cloud-here').textContent = describe(here);
    $('cloud-there').textContent = describe(there);
    return new Promise((res) => {
      $('cloud-pick-here').onclick = () => { $('cloud-ask').hidden = true; this.close(); res('local'); };
      $('cloud-pick-there').onclick = () => { $('cloud-ask').hidden = true; this.close(); res('cloud'); };
    });
  }

  async logout() {
    try { await this.api('me', { method: 'DELETE' }); } catch { /* already gone */ }
    this.forget();
    this.toast('로그아웃했어요', 1.6);
    this.close();
  }
}
