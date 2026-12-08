/* Dış göz. Nöbetçi Freqtrade'in bilmediği üç şeyi buradan okur.
   1. Binance yanıt veriyor mu? Kaynak Binance'in herkese açık "ping" adresidir.
   2. USDT kaç dolar? Kaynak Kraken borsasının herkese açık USDT ve dolar fiyatıdır.
   3. Binance hangi coini listeden çıkaracak? Kaynak Binance'in duyuru listesidir. Bu adres resmî bir API değildir.
   Bu üç bilgi için borsa anahtarı gerekmez.
   Borsa anahtarı verilmişse göz hesabı da okur. Bu, hesap sahibinin 8 Aralık 2026 Salı günkü kararıdır.
   4. Anahtar çalışıyor mu ve işlem yetkisi var mı?
   5. Borsa cüzdanında hangi coinden ne kadar var?
   6. Borsada son satışlar hangileri?
   Göz anahtarla yalnız okuma isteği gönderir. Göz emir vermez, emir silmez ve para çekmez.
   Göz anahtarı ve gizli değeri hiçbir yere yazmaz. Okunamayan bilgi boş kalır. Boş bilgi kural çalıştırmaz. */
import { createHmac } from 'node:crypto';
const ADRES = {
  ping: 'https://api.binance.com/api/v3/ping',
  usdt: 'https://api.kraken.com/0/public/Ticker?pair=USDTUSD',
  delist: 'https://www.binance.com/bapi/composite/v1/public/cms/article/list/query?type=1&catalogId=161&pageNo=1&pageSize=20',
};
// Her kaynağın okuma aralığı ve bilginin en uzun ömrü.
const ARALIK = { ping: 30000, usdt: 60000, delist: 900000, hesap: 60000, islem: 120000 };
const OMUR = { usdt: 300000, delist: 6 * 3600000, hesap: 300000, islem: 600000 };
// Gözün anahtarla okuyabildiği adresler. Bu listenin dışındaki adrese imzalı istek gitmez.
const HESAP_ADRES = 'https://api.binance.com', IMZALI = new Set(['/api/v3/account', '/api/v3/myTrades']);
// Binance bu kodlarla anahtarı reddeder: anahtar biçimi bozuk, anahtar ya da yetki geçersiz, anahtar kimliği geçersiz.
const ANAHTAR_HATASI = new Set([-2014, -2015, -2008]);
const GUN_MS = 86400000;
const SURE = 8000;
// Duyuru başlığı tam bu biçimde olmalıdır. Örnek: "Binance Will Delist GLMR, GNS on 2026-12-22".
// Marj, vadeli işlem ve işlem çifti duyuruları başka başlık taşır ve sayılmaz.
const BASLIK = /^Binance Will Delist ([A-Z0-9]{2,15}(?:, [A-Z0-9]{2,15})*) on (\d{4})-(\d{2})-(\d{2})$/;

/* Duyuru listesinden coin adlarını çıkarır. Tarihi geçmiş duyuru sayılmaz. Liste beklenen biçimde değilse sonuç boştur (null). */
export function delistOku(json, now) {
  const cats = json && json.data && Array.isArray(json.data.catalogs) ? json.data.catalogs : null;
  if (!cats) return null;
  const out = new Set();
  for (const c of cats) for (const a of Array.isArray(c.articles) ? c.articles : []) {
    const m = BASLIK.exec(typeof a.title === 'string' ? a.title.trim() : '');
    if (!m) continue;
    // Coin duyurudaki günün sonuna kadar satılabilir.
    if (Date.UTC(+m[2], +m[3] - 1, +m[4]) + 86400000 <= now) continue;
    m[1].split(', ').forEach(x => out.add(x));
  }
  return [...out].sort();
}
/* Kraken yanıtından USDT'nin dolar fiyatını çıkarır. Fiyat alış ile satışın ortasıdır. */
export function usdtOku(json) {
  const r = json && json.result && typeof json.result === 'object' ? Object.values(json.result)[0] : null;
  const a = r && Array.isArray(r.a) ? Number(r.a[0]) : NaN, b = r && Array.isArray(r.b) ? Number(r.b[0]) : NaN;
  const p = (a + b) / 2;
  return Number.isFinite(p) && p > 0.5 && p < 1.5 ? Math.round(p * 10000) / 10000 : null;
}

export class Goz {
  constructor({ fetchFn = globalThis.fetch, now = () => Date.now(), anahtar = '', gizli = '' } = {}) {
    this.fetchFn = fetchFn; this.now = now; this.son = { ping: 0, usdt: 0, delist: 0, hesap: 0, islem: 0 };
    // Anahtar yalnız bu nesnede durur. Özet bilgiye ve kayda girmez.
    this.anahtar = anahtar && gizli ? anahtar : ''; this.gizli = this.anahtar ? gizli : '';
    this.acilis = now(); this.ciftler = []; this.keyOk = null; this.wallet = null; this.walletAt = 0; this.fills = null; this.fillsAt = 0;
    this.exchUp = null; this.downSince = null; this.usdt = null; this.usdtAt = 0; this.delist = null; this.delistAt = 0; this.surer = false;
  }
  async al(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), SURE);
    try { return await this.fetchFn(url, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; ika-nobetci)' } }); }
    finally { clearTimeout(t); }
  }
  /* Nöbetçi izlenen işlem çiftlerini verir. Göz satışları yalnız bu çiftlerde arar. Örnek: "BTC/USDT". */
  izle(pairs) { this.ciftler = (Array.isArray(pairs) ? pairs : []).filter(p => typeof p === 'string' && /^[A-Z0-9]{2,15}\/[A-Z0-9]{2,10}$/.test(p)).slice(0, 30); }
  /* İmzalı okuma isteği. İstek hep "GET" isteğidir. */
  async imzali(yol, alanlar = {}) {
    if (!this.anahtar || !IMZALI.has(yol)) throw new Error('izin yok');
    const q = new URLSearchParams({ ...alanlar, recvWindow: '10000', timestamp: String(this.now()) }).toString();
    const imza = createHmac('sha256', this.gizli).update(q).digest('hex');
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), SURE);
    try {
      const r = await this.fetchFn(HESAP_ADRES + yol + '?' + q + '&signature=' + imza, { method: 'GET', signal: ctl.signal, headers: { accept: 'application/json', 'x-mbx-apikey': this.anahtar } });
      let j = null; try { j = await r.json(); } catch (e) { j = null; }
      return { status: r.status, ok: r.ok, j };
    } finally { clearTimeout(t); }
  }
  /* Hesap okunur. Yanıt anahtarın durumunu ve cüzdanı verir. */
  async hesapOku(now) {
    let r; try { r = await this.imzali('/api/v3/account', { omitZeroBalances: 'true' }); } catch (e) { this.keyOk = null; return; }
    if (r.ok && r.j && Array.isArray(r.j.balances)) {
      const w = {};
      for (const b of r.j.balances) { const n = Number(b.free) + Number(b.locked); if (typeof b.asset === 'string' && Number.isFinite(n) && n > 0) w[b.asset] = Math.round(n * 1e8) / 1e8; }
      this.wallet = w; this.walletAt = now;
      // İşlem yetkisi kapalı anahtar emir veremez. Bu da anahtar sorunudur.
      this.keyOk = r.j.canTrade !== false;
      return;
    }
    const kod = r.j && typeof r.j.code === 'number' ? r.j.code : 0;
    if (ANAHTAR_HATASI.has(kod) || (!kod && (r.status === 401 || r.status === 403))) { this.keyOk = false; this.wallet = null; }
    // Saat farkı, istek sınırı ve sunucu hatası anahtar hatası değildir. Durum bilinmiyor kalır.
    else this.keyOk = null;
  }
  /* İzlenen çiftlerin son satışları okunur. Gözün açılışından önceki satışlar sayılmaz. */
  async islemOku(now) {
    const out = [];
    for (const p of this.ciftler) {
      const [coin, para] = p.split('/');
      let r; try { r = await this.imzali('/api/v3/myTrades', { symbol: coin + para, limit: '50' }); } catch (e) { return; }
      if (!r.ok || !Array.isArray(r.j)) return;
      for (const t of r.j) {
        if (!t || t.isBuyer !== false || !(t.time > this.acilis) || !(t.time > now - GUN_MS)) continue;
        out.push({ id: coin + '-' + t.id, orderId: String(t.orderId), coin, time: t.time, usdt: Math.round(Number(t.quoteQty) * 100) / 100 || 0 });
      }
    }
    this.fills = out.sort((a, b) => a.time - b.time).slice(-100); this.fillsAt = now;
  }
  /* Süresi gelen kaynaklar okunur. Bir kaynağın hatası öbür kaynağı etkilemez. */
  async tazele() {
    if (this.surer) return;
    this.surer = true;
    const now = this.now(), is = k => now - this.son[k] >= ARALIK[k] && ((this.son[k] = now), true);
    try {
      await Promise.all([
        is('ping') && this.al(ADRES.ping).then(r => r.status < 500, () => false).then(up => {
          // Borsa yanıt verdiyse açıktır. Yanıt yoksa ya da sunucu hatası varsa kesinti başlar.
          this.exchUp = up; this.downSince = up ? null : this.downSince || now;
        }),
        is('usdt') && this.al(ADRES.usdt).then(r => (r.ok ? r.json() : null)).then(j => { const p = usdtOku(j); if (p != null) { this.usdt = p; this.usdtAt = now; } }, () => {}),
        is('delist') && this.al(ADRES.delist).then(r => (r.ok ? r.json() : null)).then(j => { const d = delistOku(j, now); if (d) { this.delist = d; this.delistAt = now; } }, () => {}),
        this.anahtar && is('hesap') && this.hesapOku(now).catch(() => { this.keyOk = null; }),
        this.anahtar && is('islem') && this.islemOku(now).catch(() => {}),
      ]);
    } finally { this.surer = false; }
  }
  /* Nöbetçinin ve panelin kullandığı özet. Eskiyen bilgi boş döner. */
  dis(now = this.now()) {
    return { at: now, exchUp: this.exchUp, exchDownMin: this.exchUp === false && this.downSince ? Math.round((now - this.downSince) / 6000) / 10 : 0,
      usdt: this.usdt != null && now - this.usdtAt <= OMUR.usdt ? this.usdt : null, delist: this.delist && now - this.delistAt <= OMUR.delist ? this.delist : null,
      // Anahtarlı bilgiler. Anahtar yoksa hepsi boştur.
      keyOk: this.anahtar ? this.keyOk : null, wallet: this.wallet && now - this.walletAt <= OMUR.hesap ? { ...this.wallet } : null, walletAt: this.wallet ? this.walletAt : 0,
      fills: this.fills && now - this.fillsAt <= OMUR.islem ? this.fills.filter(f => f.time > now - GUN_MS) : null };
  }
}
