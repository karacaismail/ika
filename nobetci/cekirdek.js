/* Nöbetçi. Panelin kural motoru sunucuda, tarayıcı olmadan çalışır. Böylece kurallar panel kapalıyken de çalışır.
   Nöbetçi panelin kendi kodunu kullanır: olay bulma, kural seçme ve plan kurma.
   Nöbetçi yalnız riski azaltan işi gönderir: yeni alımı durdurur, coini dondurur, işlemi yeniden okutur ve kuralın satışını gönderir.
   Nöbetçi satışı hesap sahibine sormadan gönderir. Bu, hesap sahibinin 8 Aralık 2026 Salı günkü kararıdır.
   Nöbetçi "goz.js" ile borsayı da dinler. Böylece K03, K09 ve K13 kuralları da çalışır.
   Nöbetçi alım açmaz ve kilit açmaz. Kuralın hesap sahibine sorduğu karar panelde bekler. */
import { applyLive, commandReport, staleGap } from '../uygulama/src/domain/live.js';
import { liveView, detectEvents } from '../uygulama/src/domain/live-events.js';
import { liveReact } from '../uygulama/src/domain/live-rules.js';
import { importLive } from '../uygulama/src/domain/live-store.js';
import { imza } from '../uygulama/src/domain/nobet.js';
export { imza };

const KAYIT_MAX = 200, OLAY_MAX = 20, PAKET_MAX = 500000;
const BASE = 'nobetci';
const REPAUSE = { calls: [{ label: 'yeni alımı durdurma', method: 'POST', path: '/pause', alt: '/stopentry' }], who: 'IKA', mark: 'stop',
  done: '', log: 'Freqtrade yeniden başlamış. Sınır hâlâ aşılmış durumda. Nöbetçi yeni alımı yeniden durdurdu.' };
const spot = snap => { const m = snap && snap.config && snap.config.trading_mode; return !m || m === 'spot'; };

export class Nobetci {
  /* "client" Freqtrade istemcisidir. "oku" ve "yaz" kaydı diskten okur ve diske yazar. */
  constructor({ E, client, goz = null, oku = () => null, yaz = () => {}, now = () => Date.now() }) {
    this.E = E; this.client = client; this.goz = goz; this.yaz = yaz; this.now = now;
    this.paket = null; this.kayit = []; this.durduran = false; this.okuma = 'yok'; this.sonOkuma = 0; this.sira = []; this.surer = false;
    this.s = E.initialState();
    let d = null; try { d = JSON.parse(oku() || 'null'); } catch (e) { d = null; }
    if (d && typeof d === 'object') {
      if (d.paket && !this.kayitAl(d.paket, false).ok) this.not('Diskteki kural kaydı okunamadı. Nöbetçi hazır kurallarla çalışıyor.');
      if (Array.isArray(d.kayit)) this.kayit = d.kayit.filter(x => x && typeof x.text === 'string' && typeof x.at === 'number').slice(0, KAYIT_MAX).concat(this.kayit).slice(0, KAYIT_MAX);
      this.durduran = d.durduran === true;
    }
  }
  not(text, who = 'Nöbetçi') { this.kayit.unshift({ at: this.now(), who, text }); this.kayit.length = Math.min(this.kayit.length, KAYIT_MAX); this.kirli = true; }
  sakla() { if (!this.kirli) return; this.kirli = false; try { this.yaz(JSON.stringify({ v: 1, paket: this.paket, kayit: this.kayit, durduran: this.durduran })); } catch (e) { /* disk yazılamadı, nöbet sürer */ } }

  /* Panelden gelen kurallar, ayarlar ve coin sınırları. Kayıt panelin kendi denetiminden geçer.
     Denetimden geçmeyen kayıt alınmaz ve eski kayıt kalır. */
  kayitAl(paket, bildir = true) {
    const E = this.E, bad = msg => ({ ok: false, msg });
    let boy = 0; try { boy = JSON.stringify(paket).length; } catch (e) { return bad('Kayıt okunamadı.'); }
    if (!paket || typeof paket !== 'object' || boy > PAKET_MAX || !paket.live || typeof paket.live !== 'object') return bad('Kayıt beklenen biçimde değil.');
    const x = E.initialState();
    let r = null; try { r = E.importRules(x, paket.rules); } catch (e) { r = null; }
    if (!r || !r.ok || r.dropped) return bad('Kurallar denetimden geçmedi.');
    const live = { v: 1, base: BASE, params: paket.live.params, paramsVersion: paket.live.paramsVersion, caps: paket.live.caps, done: [], events: [] };
    const res = importLive(E, x, live, BASE);
    if (!res.ok || res.paramsDropped) return bad('Ayarlar denetimden geçmedi.');
    this.s = x; this.paket = { rules: paket.rules, live: { params: paket.live.params, paramsVersion: paket.live.paramsVersion, caps: paket.live.caps } };
    this.sira = [];
    if (bildir) this.not('Panelden yeni kural kaydı geldi. Kural sürümü ' + x.rulesVersion + ', ayar sürümü ' + x.paramsVersion + '.', 'Siz');
    this.kirli = true; this.sakla();
    return { ok: true, imza: imza(this.paket) };
  }

  /* Panelin gördüğü özet. */
  durum() {
    return { v: 1, okuma: this.okuma, sonOkuma: this.sonOkuma, imza: this.paket ? imza(this.paket) : '', kuralSurumu: this.s.rulesVersion, ayarSurumu: this.s.paramsVersion,
      sanal: this.s.liveInfo ? !!this.s.liveInfo.dryRun : null, bekleyen: this.s.queue.length, dis: this.goz ? this.disAl(this.now()) : null, kayit: this.kayit.slice(0, 30) };
  }

  /* Dış gözün özeti. Cüzdandan yalnız izlenen coinler geçer. Hesaptaki öbür varlıklar panele gitmez. */
  disAl(now) {
    const d = this.goz.dis(now);
    if (d && d.wallet) d.wallet = Object.fromEntries(Object.entries(d.wallet).filter(([k]) => this.izlenen && this.izlenen.has(k)));
    return d;
  }

  /* Freqtrade okunur. İki okuma arasındaki fark olay olur. Olaylar sıraya girer. */
  async oku() {
    const { E, s } = this;
    let snap;
    try { snap = await this.client.snapshot(this.now()); }
    catch (e) {
      const tur = (e && e.kind) || 'net';
      if (this.okuma !== tur) this.not(tur === 'auth' ? 'Freqtrade girişi kabul etmedi. Nöbetçi yeniden deneyecek.' : 'Freqtrade\'e ulaşılamıyor. Nöbetçi yeniden deneyecek.');
      this.okuma = tur; return false;
    }
    if (!spot(snap)) { if (this.okuma !== 'spot') this.not('Bu sunucu spot işlem yapmıyor. Nöbetçi yalnız spot işlemi anlar.'); this.okuma = 'spot'; return false; }
    if (this.okuma !== 'ok' && this.okuma !== 'yok') this.not('Freqtrade yeniden okunuyor.');
    // Dış göz Freqtrade'in bilmediği bilgiyi ekler: borsanın durumu, USDT fiyatı ve listeden çıkarılacak coinler.
    if (this.goz) {
      const stake = (snap.balance && snap.balance.stake) || (snap.config && snap.config.stake_currency) || 'USDT';
      const pairs = [...new Set([...((snap.whitelist && snap.whitelist.whitelist) || []), ...(Array.isArray(snap.status) ? snap.status.map(t => t && t.pair) : [])].filter(p => typeof p === 'string'))];
      this.izlenen = new Set([stake, ...pairs.map(p => p.split('/')[0])]);
      if (this.goz.izle) this.goz.izle(pairs);
      snap.dis = this.disAl(snap.at);
    }
    // Uzun aradan sonra eski özetle karşılaştırma yapılmaz. Okuma ilk okuma sayılır.
    const seen = s.live && !staleGap(s, snap.at) ? liveView(s) : null;
    applyLive(E, s, snap);
    this.okuma = 'ok'; this.sonOkuma = snap.at;
    for (const e of detectEvents(seen, liveView(s), s.params)) {
      if (!seen && !e.ev) continue;
      this.not(e.text, 'Olay');
      if (e.ev && !this.sira.some(x => x.ev === e.ev && x.coin === e.coin)) this.sira.push(e);
    }
    return true;
  }

  /* Bir tur: okuma, kurallar ve işler. Bir turdaki hata nöbeti durdurmaz. */
  async tur() {
    if (this.surer) return;
    this.surer = true;
    try {
      if (!await this.oku()) return;
      let n = 0;
      while (this.sira.length && n++ < OLAY_MAX) {
        const e = this.sira.shift();
        try { await this.isle(e); } catch (err) { this.not('Olay işlenemedi: ' + (e.text || e.ev) + ' Hiçbir iş gönderilmedi.'); }
      }
      const s = this.s, asti = s.ddPct >= s.params.drawdown || s.dayLossPct >= s.params.dayLoss;
      // Nöbetçinin durdurması Freqtrade yeniden başlayınca silinir. Sınır hâlâ aşılmışsa nöbetçi alımı yeniden durdurur.
      if (this.durduran && s.ftState === 'running' && asti) await this.gonder(REPAUSE);
      else if (this.durduran && s.ftState === 'running') { this.durduran = false; this.kirli = true; }
    } finally { this.surer = false; this.sakla(); }
  }

  /* Olay kurala verilir. Nöbetçi kuralın riski azaltan işini gönderir. Satış da bu işlerdendir. */
  async isle(e) {
    const out = liveReact(this.E, this.s, e, this.now(), { hold: false, selfSell: true });
    for (const l of out.lines) this.not(l, 'IKA');
    if (out.asks.length) this.not('Kararınız gerekiyor. Paneli açın ve "Kararlar" bölümüne bakın.', 'IKA');
    if (out.plan) await this.gonder(out.plan);
  }

  async gonder(plan) {
    const results = [], c1 = this.client;
    const send = async c => {
      try { return await c1.request(c.method, c.path, c.body, { timeout: c.timeout }); }
      catch (e) { if (c.alt && e.kind === 'http' && (e.status === 404 || e.status === 405)) return c1.request(c.method, c.alt, c.body, { timeout: c.timeout }); throw e; }
    };
    for (const c of plan.calls) {
      // Nöbetçi alım açma ve kilit açma isteği göndermez. Plan böyle bir iş taşırsa o iş atlanır.
      if (c.path === '/start' || c.method === 'DELETE' || c.path === '/forceenter') { results.push({ label: c.label, state: 'refused', detail: 'Nöbetçi bu işi yapmaz.' }); continue; }
      let err = null; try { await send(c); } catch (e) { err = e; }
      const refused = err && err.kind === 'http' && err.status >= 400 && err.status < 500;
      results.push({ label: c.label, state: !err ? 'ok' : refused ? 'refused' : 'unknown', detail: err ? err.detail || '' : '' });
      if (err && !c.soft) break;
    }
    const rep = commandReport(plan, results);
    this.not(rep.ok ? plan.log : 'İş tamamlanmadı. ' + rep.text, 'IKA');
    if (rep.ok && plan.mark === 'stop') { this.durduran = true; this.kirli = true; }
    await this.oku();
  }
}
