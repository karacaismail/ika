/* Dış göz. Nöbetçi Freqtrade'in bilmediği üç şeyi buradan okur.
   1. Binance yanıt veriyor mu? Kaynak Binance'in herkese açık "ping" adresidir.
   2. USDT kaç dolar? Kaynak Kraken borsasının herkese açık USDT ve dolar fiyatıdır.
   3. Binance hangi coini listeden çıkaracak? Kaynak Binance'in duyuru listesidir. Bu adres resmî bir API değildir.
   Göz borsa anahtarı kullanmaz ve hesabı okumaz. Okunamayan bilgi boş kalır. Boş bilgi kural çalıştırmaz. */
const ADRES = {
  ping: 'https://api.binance.com/api/v3/ping',
  usdt: 'https://api.kraken.com/0/public/Ticker?pair=USDTUSD',
  delist: 'https://www.binance.com/bapi/composite/v1/public/cms/article/list/query?type=1&catalogId=161&pageNo=1&pageSize=20',
};
// Her kaynağın okuma aralığı ve bilginin en uzun ömrü.
const ARALIK = { ping: 30000, usdt: 60000, delist: 900000 };
const OMUR = { usdt: 300000, delist: 6 * 3600000 };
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
  constructor({ fetchFn = globalThis.fetch, now = () => Date.now() } = {}) {
    this.fetchFn = fetchFn; this.now = now; this.son = { ping: 0, usdt: 0, delist: 0 };
    this.exchUp = null; this.downSince = null; this.usdt = null; this.usdtAt = 0; this.delist = null; this.delistAt = 0; this.surer = false;
  }
  async al(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), SURE);
    try { return await this.fetchFn(url, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; ika-nobetci)' } }); }
    finally { clearTimeout(t); }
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
      ]);
    } finally { this.surer = false; }
  }
  /* Nöbetçinin ve panelin kullandığı özet. Eskiyen bilgi boş döner. */
  dis(now = this.now()) {
    return { at: now, exchUp: this.exchUp, exchDownMin: this.exchUp === false && this.downSince ? Math.round((now - this.downSince) / 6000) / 10 : 0,
      usdt: this.usdt != null && now - this.usdtAt <= OMUR.usdt ? this.usdt : null, delist: this.delist && now - this.delistAt <= OMUR.delist ? this.delist : null };
  }
}
