/* Freqtrade istemcisi. Panel, işlem motoruyla yalnız bu sınıf üzerinden konuşur.
   Parola yalnız giriş isteğinde kullanılır ve hiçbir yere yazılmaz.
   Tarayıcıda yalnız sunucu adresi ve yenileme anahtarı saklanır. Erişim anahtarı bellekte durur.
   Adresler ve alan adları Freqtrade'in 2.51 sürümlü arayüzünden alındı. */
const KEY = 'ika-canli-baglanti-v1';

/* Adresi sadeleştirir. Geçersiz adres boş yazı olur. */
export function cleanBase(text) {
  const t = String(text || '').trim();
  if (!/^https?:\/\//i.test(t)) return '';
  try { const u = new URL(t); if (u.protocol === 'http:' && !privateHost(u.hostname)) return ''; return u.origin + u.pathname.replace(/\/+$/, '').replace(/\/api\/v1$/i, ''); } catch (e) { return ''; }
}
/* Şifresiz bağlantı yalnız yerel ağda ve Tailscale ağında kabul edilir. Böylece parola açık ağdan geçmez. */
export function privateHost(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '::1' || h.endsWith('.localhost') || h.endsWith('.ts.net')) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (m) { const a = +m[1], b = +m[2]; return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127); }
  // Noktasız ad yalnız yerel ağda ya da Tailscale ağında çözülür. Örneğin "sunucu".
  return /^[a-z0-9-]+$/.test(h);
}
const TIMEOUT_MS = 10000;
const fail = (kind, status = 0, detail = '') => Object.assign(new Error(kind), { kind, status, detail });
/* Sunucunun hata cümlesi. Cümle ekranda düz yazı olarak gösterilir. */
const detailOf = async r => { try { const j = await r.json(); const t = j && (j.error || j.detail || j.message); return typeof t === 'string' ? t.slice(0, 200) : ''; } catch (e) { return ''; } };
const basic = (u, p) => 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(u + ':' + p)));

export class FreqtradeClient {
  constructor({ fetch = (...a) => globalThis.fetch(...a), storage = null, timeout = TIMEOUT_MS } = {}) {
    // Her isteğin süresi sınırlıdır. Cevap vermeyen sunucu paneli bekletmez.
    this.fetch = (url, { wait, ...opt } = {}) => fetch(url, { ...opt, signal: AbortSignal.timeout(wait || timeout) }); this.renewing = null; this.storage = storage; this.base = ''; this.access = ''; this.refresh = '';
    try { const x = JSON.parse((storage && storage.getItem(KEY)) || 'null'); if (x && cleanBase(x.base) && typeof x.refresh === 'string') { this.base = cleanBase(x.base); this.refresh = x.refresh; } } catch (e) { /* bozuk kayıt yok sayılır */ }
  }
  get connected() { return !!(this.base && this.refresh); }
  persist() { try { if (!this.storage) return; if (this.connected) this.storage.setItem(KEY, JSON.stringify({ base: this.base, refresh: this.refresh })); else this.storage.removeItem(KEY); } catch (e) { /* tarayıcı kayda izin vermiyor */ } }
  logout() { this.access = ''; this.refresh = ''; this.persist(); }

  async login(address, user, pass) {
    const base = cleanBase(address);
    if (!base) {
      let open = false; try { const u = new URL(String(address || '').trim()); open = u.protocol === 'http:' && !privateHost(u.hostname); } catch (e) { /* adres okunamıyor */ }
      return { ok: false, msg: open ? 'Bu adres şifresiz ve açık ağda. Panel parolayı bu adrese göndermez. Tailscale adresini ya da "https://" adresini yazın.' : 'Adres "http://" ile başlamalı. Örneğin "http://sunucu:8080" yazın.' };
    }
    let r;
    try { r = await this.fetch(base + '/api/v1/token/login', { method: 'POST', headers: { Authorization: basic(user, pass) } }); }
    catch (e) { return { ok: false, msg: 'Sunucuya ulaşılamadı. Adresi ve Tailscale bağlantısını denetleyin.' }; }
    if (r.status === 401) return { ok: false, msg: 'Kullanıcı adı ya da parola yanlış.' };
    if (!r.ok) return { ok: false, msg: 'Sunucu girişi kabul etmedi. Hata kodu ' + r.status + '.' };
    const j = await r.json().catch(() => null);
    if (!j || !j.access_token || !j.refresh_token) return { ok: false, msg: 'Sunucunun cevabı beklenen biçimde değil. Bu adres Freqtrade olmayabilir.' };
    this.base = base; this.access = j.access_token; this.refresh = j.refresh_token; this.persist();
    return { ok: true };
  }
  /* Aynı andaki istekler anahtarı bir kez yeniler. */
  renew() { if (!this.renewing) this.renewing = this.renewOnce().finally(() => { this.renewing = null; }); return this.renewing; }
  async renewOnce() {
    let r;
    try { r = await this.fetch(this.base + '/api/v1/token/refresh', { method: 'POST', headers: { Authorization: 'Bearer ' + this.refresh } }); } catch (e) { throw fail('net'); }
    const j = r.ok ? await r.json().catch(() => null) : null;
    if (!j || !j.access_token) { if (r.status === 401 || r.status === 403 || r.ok) { this.logout(); throw fail('auth', r.status); } throw fail('http', r.status); }
    this.access = j.access_token;
  }
  async request(method, path, body, { timeout = 0 } = {}) {
    if (!this.connected) throw fail('auth');
    if (!this.access) await this.renew();
    const used = () => this.access, send = () => this.fetch(this.base + '/api/v1' + path, { method, wait: timeout, headers: { Authorization: 'Bearer ' + this.access, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    let r;
    try { const t = used(); r = await send(); if (r.status === 401) { if (t === this.access) await this.renew(); r = await send(); } }
    catch (e) { if (e.kind) throw e; throw fail('net'); }
    if (r.status === 401) { this.logout(); throw fail('auth', 401); }
    if (!r.ok) throw fail('http', r.status, await detailOf(r));
    // Okuma isteğinde bozuk cevap hatadır. Komutta iş yapılmıştır, cevap boş sayılır.
    return r.json().catch(() => { if (method === 'GET') throw fail('http', r.status); return null; });
  }
  /* Sunucudaki yan servise istek. Örneğin nöbetçi. Bu istek oturumu kapatmaz ve anahtarı yenilemez.
     Böylece yan servisin hatası Freqtrade bağlantısını bozmaz. */
  async side(method, path, body) {
    if (!this.connected || !this.access) throw fail('auth');
    let r;
    try { r = await this.fetch(this.base + path, { method, headers: { Authorization: 'Bearer ' + this.access, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
    catch (e) { throw fail('net'); }
    if (!r.ok) throw fail('http', r.status, await detailOf(r));
    return r.json().catch(() => { throw fail('http', r.status); });
  }
  get(path) { return this.request('GET', path); }
  post(path, body) { return this.request('POST', path, body); }
  del(path) { return this.request('DELETE', path); }

  /* Panelin bir çizim için gereken bütün verisi. İstekler aynı anda gider. */
  async snapshot(now = Date.now()) {
    const [config, health, balance, status, whitelist, locks, profit, daily] = await Promise.all(
      ['/show_config', '/health', '/balance', '/status', '/whitelist', '/locks', '/profit', '/daily?timescale=28'].map(p => this.get(p)));
    // Sonuç verisi ek bilgidir. Okunamazsa panel çalışmaya devam eder ve "okunamadı" der.
    const extra = p => this.get(p).catch(e => { if (e && e.kind === 'auth') throw e; return null; });
    const [trades, performance, blacklist] = await Promise.all([extra('/trades?limit=500&order_by_id=false'), extra('/performance'), extra('/blacklist')]);
    return { at: now, config, health, balance, status, whitelist, locks, profit, daily, trades, performance, blacklist };
  }
}
