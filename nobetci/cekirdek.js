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
import { kanitOku } from '../uygulama/src/domain/kanit.js';
import { yeniDb, olayAc, eylem, tik, kart, liste, kalp, yaklas, iyilesti } from '../uygulama/src/domain/vaka-motor.js';
import { TURLER, OLAY_TUR } from '../uygulama/src/domain/vaka-katalog.js';
export { imza };

const KAYIT_MAX = 200, OLAY_MAX = 20, PAKET_MAX = 500000;
// Onayla eklenen coin sayısının üst sınırı ve reddedilen adayın yeniden önerilmediği süre.
const ONAY_MAX = 10, ATLA_MS = 30 * 86400000;
const COIN = /^[A-Z0-9]{2,15}$/;
const BASE = 'nobetci';
// Panele giden vaka kartlarının üst sınırı ve panelden gelen işte okunan alanlar.
const KART_MAX = 50, VAKA_ALAN = ['secim', 'nasil', 'sonuc', 'ders', 'neden', 'neyi', 'dk', 'kime', 'deger', 'madde', 'metin', 'sureDk'];
const REPAUSE = { calls: [{ label: 'yeni alımı durdurma', method: 'POST', path: '/pause', alt: '/stopentry' }], who: 'IKA', mark: 'stop',
  done: '', log: 'Freqtrade yeniden başlamış. Sınır hâlâ aşılmış durumda. Nöbetçi yeni alımı yeniden durdurdu.' };
const spot = snap => { const m = snap && snap.config && snap.config.trading_mode; return !m || m === 'spot'; };

export class Nobetci {
  /* "client" Freqtrade istemcisidir. "oku" ve "yaz" kaydı diskten okur ve diske yazar. */
  constructor({ E, client, goz = null, oku = () => null, yaz = () => {}, yazOnay = () => {}, okuKanit = () => null, bildir = null, vaka = null, now = () => Date.now() }) {
    // Vaka kaydı. Kayıt okunamazsa nöbetçi boş kayıtla çalışır. Vaka kaydının hatası nöbeti durdurmaz.
    this.vakaDepo = vaka; this.vdb = yeniDb(); this.vakaHata = '';
    if (vaka) { try { this.vdb = vaka.yukle(); } catch (e) { this.vakaHata = 'Vaka kaydı okunamadı. Nöbetçi vakaları yalnız bellekte tutuyor.'; this.vakaDepo = null; } }
    // Freqtrade hiç okunamazsa da susma vakası açılabilsin diye ilk kalp atışı açılışta yazılır.
    // Eski sürüm karar bekleyen vakaya süre yazıyordu. Canlıda süre işlemez, bu yüzden süre açılışta kalkar.
    for (const v of this.vdb.vakalar) if (v.asama === 'karar' && v.son) { v.son = null; if (!this.vdb.kirli.includes(v.id)) this.vdb.kirli.push(v.id); }
    kalp(this.vdb, 'freqtrade', now());
    this.okuKanit = okuKanit; this.bildir = bildir;
    this.E = E; this.client = client; this.goz = goz; this.yaz = yaz; this.yazOnay = yazOnay; this.now = now;
    // "onayli" sizin onayınızla eklenen coinlerdir. "atlanan" reddedilen adaylardır. "para" alım parasıdır.
    this.onayli = []; this.atlanan = {}; this.para = 'USDT';
    this.paket = null; this.kayit = []; this.durduran = false; this.okuma = 'yok'; this.sonOkuma = 0; this.sira = []; this.surer = false;
    this.s = E.initialState();
    let d = null; try { d = JSON.parse(oku() || 'null'); } catch (e) { d = null; }
    if (d && typeof d === 'object') {
      if (d.paket && !this.kayitAl(d.paket, false).ok) this.not('Diskteki kural kaydı okunamadı. Nöbetçi hazır kurallarla çalışıyor.');
      if (Array.isArray(d.kayit)) this.kayit = d.kayit.filter(x => x && typeof x.text === 'string' && typeof x.at === 'number').slice(0, KAYIT_MAX).concat(this.kayit).slice(0, KAYIT_MAX);
      this.durduran = d.durduran === true;
      if (Array.isArray(d.onayli)) this.onayli = [...new Set(d.onayli.filter(x => typeof x === 'string' && COIN.test(x)))].slice(0, ONAY_MAX);
      if (typeof d.para === 'string' && /^[A-Z0-9]{2,10}$/.test(d.para)) this.para = d.para;
      for (const [k, v] of Object.entries(d.atlanan && typeof d.atlanan === 'object' ? d.atlanan : {})) if (COIN.test(k) && typeof v === 'number' && this.now() - v < ATLA_MS) this.atlanan[k] = v;
    }
    if (goz && goz.atla) [...this.onayli, ...Object.keys(this.atlanan)].forEach(c => goz.atla(c));
    // Freqtrade onaylı coinleri bir dosyadan okur. Dosya açılışta kayıtla eşitlenir.
    if (this.onayli.length) { try { this.yazOnay(this.onayli.map(c => c + '/' + this.para)); } catch (e) { this.not('Onaylı coin dosyası yazılamadı.'); } }
  }
  /* Kayıt yazar. Sizin yaptığınız iş dışındaki her kayıt telefonunuza da gider. */
  not(text, who = 'Nöbetçi') { this.kayit.unshift({ at: this.now(), who, text }); if (this.bildir && who !== 'Siz') this.bildir.ekle(text); this.kayit.length = Math.min(this.kayit.length, KAYIT_MAX); this.kirli = true; }
  sakla() { this.vakaSakla(); if (!this.kirli) return; this.kirli = false; try { this.yaz(JSON.stringify({ v: 1, paket: this.paket, kayit: this.kayit, durduran: this.durduran, onayli: this.onayli, atlanan: this.atlanan, para: this.para })); } catch (e) { /* disk yazılamadı, nöbet sürer */ } }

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
  /* Alım kuralının geçmiş denemesi. Özeti sunucudaki betik yazar. Bozuk özet panele gitmez. */
  kanit() { try { return kanitOku(this.okuKanit()); } catch (e) { return null; } }

  durum() {
    return { v: 1, okuma: this.okuma, sonOkuma: this.sonOkuma, imza: this.paket ? imza(this.paket) : '', kuralSurumu: this.s.rulesVersion, ayarSurumu: this.s.paramsVersion,
      sanal: this.s.liveInfo ? !!this.s.liveInfo.dryRun : null, bekleyen: this.s.queue.length, dis: this.goz ? this.disAl(this.now()) : null, onayli: [...this.onayli], vaka: this.vakaDurum(), kanit: this.kanit(), bildirim: this.bildir ? this.bildir.durum() : { acik: false, son: 0, hata: false }, kayit: this.kayit.slice(0, 30) };
  }

  /* Yeni coin için kararınız. Nöbetçi coini kendi başına eklemez. Bu iş yalnız panelden gelen kararla yapılır.
     "onayla" yalnız nöbetçinin o an önerdiği coini ekler. Böylece listeye rastgele bir coin giremez.
     "reddet" adayı atlar. "cikar" daha önce onaylanan coini listeden çıkarır. */
  coinKarar(coin, karar) {
    const bad = msg => ({ ok: false, msg });
    if (typeof coin !== 'string' || !COIN.test(coin)) return bad('Coin adı tanınmıyor.');
    const yaz = list => { try { this.yazOnay(list.map(c => c + '/' + this.para)); return true; } catch (e) { return false; } };
    if (karar === 'onayla') {
      const a = this.goz ? this.goz.dis(this.now()).aday : null;
      if (!a || a.coin !== coin) return bad('Bu coin şu an aday değil.');
      if (this.onayli.includes(coin) || (this.izlenen && this.izlenen.has(coin))) return bad('Bu coin zaten listede.');
      if (this.onayli.length >= ONAY_MAX) return bad('Onayla eklenen coin sayısı sınırda.');
      if (!yaz([...this.onayli, coin])) return bad('Coin dosyaya yazılamadı.');
      this.onayli.push(coin); if (this.goz.atla) this.goz.atla(coin);
      this.not(coin + ' coinini listeye eklediniz. Freqtrade coini bir dakika içinde okur. Alım hemen yapılmaz.', 'Siz');
    } else if (karar === 'reddet') {
      this.atlanan[coin] = this.now(); if (this.goz && this.goz.atla) this.goz.atla(coin);
      this.not(coin + ' adayını reddettiniz. Nöbetçi bu coini 30 gün önermez.', 'Siz');
    } else if (karar === 'cikar') {
      if (!this.onayli.includes(coin)) return bad('Bu coin onayla eklenen coinlerde yok.');
      const kalan = this.onayli.filter(c => c !== coin);
      if (!yaz(kalan)) return bad('Coin dosyadan silinemedi.');
      this.onayli = kalan;
      this.not(coin + ' coinini listeden çıkardınız. Açık işlem varsa Freqtrade o işlemi izlemeye devam eder.', 'Siz');
    } else return bad('Bu karar tanınmıyor.');
    if (karar !== 'cikar') this.vakaKarar('K14', coin, karar === 'onayla' ? 'Coin listeye eklendi.' : 'Coin reddedildi.');
    this.kirli = true; this.sakla();
    return { ok: true };
  }

  /* Vaka kaydında bir iş yapar. Hata nöbeti durdurmaz. */
  vakaIs(fn) { try { return fn(this.vdb); } catch (e) { this.vakaHata = 'Vaka kaydı işlenemedi.'; return null; } }
  vakaSakla() {
    if (!this.vakaDepo || !this.vdb.kirli.length) return;
    try { this.vakaDepo.kaydet(this.vdb); } catch (e) { this.vakaHata = 'Vaka kaydı yazılamadı.'; }
  }
  /* Olay vakaya çevrilir. Kural seçildiyse tür kuralın numarasıdır. Tanınmayan olay "X00" olur.
     Kural size soruyorsa vaka karar bekler. Canlıda karar süresi işlemez, bu yüzden vakada da süre yoktur. */
  vakaOlay(e, out) {
    this.vakaIs(db => {
      const now = this.now();
      // Bu olay yalnız Freqtrade dönünce çıkar. Öbür vakalar kendi ölçüsüyle düzelir.
      if (e.ev === 'RECOVERED') { iyilesti(db, TURLER.K23.iyilestirir, now); return; }
      if (out && out.gone) return;
      const id = (out && out.win) || OLAY_TUR[e.ev];
      if (id === null) return;
      const kural = out && out.win ? this.E.ruleById(out.win, this.s) : null;
      const karar = !!(out && out.asks && out.asks.length && kural && kural.tkey && this.s.params[kural.tkey]);
      olayAc(db, { tur: id || e.ev, coin: e.coin, metin: e.text, karar }, now);
    });
  }
  /* Kararınız panelden gelince karar bekleyen vaka ilerler. Kararı siz verirsiniz. İşi IKA bitirir.
     Bilgi vakası böylece kapanır. Öbür vaka "yapıldı" aşamasında kalır ve doğrulamanızı bekler. */
  vakaKarar(tur, coin, secim) {
    this.vakaIs(db => {
      const now = this.now(), v = db.vakalar.find(x => x.tur === tur && x.coin === coin && (x.asama === 'karar' || (x.asama === 'beklemede' && x.onceki === 'karar')));
      if (!v) return;
      // Bekletilen vaka önce beklemeden çıkar.
      if (v.asama === 'beklemede') eylem(db, v.id, 'surdur', { kim: 'siz' }, now);
      if (!eylem(db, v.id, 'kararVer', { kim: 'siz', secim }, now).ok) return;
      eylem(db, v.id, 'bitir', { kim: 'ika' }, now); eylem(db, v.id, 'kapat', { kim: 'ika', sonuc: 'basarili' }, now);
    });
  }
  /* Zamana bağlı işler: süre, susturma ve yükseltme. Motorun söylediği haber telefona gider. */
  vakaTik() {
    const etki = this.vakaIs(db => tik(db, this.now())) || [];
    for (const x of etki) {
      try {
        const v = this.vdb.vakalar.find(y => y.id === x.vaka);
        if (!v || !this.bildir) continue;
        const k = kart(v, this.now()), bas = x.tur === 'yukselt' ? 'Bu vakaya henüz bakılmadı. ' : x.tur === 'sure' ? 'Karar süresi doldu. ' : x.tur === 'sus-bitti' ? 'Susturma bitti. ' : '';
        this.bildir.ekle(bas + k.baslik + '. ' + k.satirlar.slice(0, 4).join(' '));
      } catch (e) { this.vakaHata = 'Vaka haberi hazırlanamadı.'; }
    }
  }
  /* Panelin okuduğu vaka özeti ve açık vakaların kartları. */
  vakaDurum() {
    return this.vakaIs(db => {
      const now = this.now();
      return { ...liste(db, now, KART_MAX), hata: this.vakaHata, kayit: this.vakaDepo ? this.vakaDepo.tur : 'bellek' };
    }) || { ozet: null, hata: this.vakaHata, kayit: 'yok', kartlar: [], kapananlar: [], kapaliEski: 0 };
  }
  /* Panelden gelen iş. İşi hesap sahibi yapmış sayılır. Motor izin vermediği işi reddeder. */
  vakaEylem(id, ad, veri) {
    const d = {}; for (const k of VAKA_ALAN) if (veri && (typeof veri[k] === 'string' || typeof veri[k] === 'number')) d[k] = veri[k];
    const r = this.vakaIs(db => eylem(db, String(id), String(ad), { ...d, kim: 'siz' }, this.now()));
    if (!r) return { ok: false, msg: 'Vaka kaydı işlenemedi.' };
    if (!r.ok) return { ok: false, msg: r.msg };
    this.vakaSakla();
    return { ok: true, kart: kart(r.vaka, this.now()) };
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
    this.vakaIs(db => kalp(db, 'freqtrade', this.now()));
    if (!spot(snap)) { if (this.okuma !== 'spot') this.not('Bu sunucu spot işlem yapmıyor. Nöbetçi yalnız spot işlemi anlar.'); this.okuma = 'spot'; return false; }
    if (this.okuma !== 'ok' && this.okuma !== 'yok') this.not('Freqtrade yeniden okunuyor.');
    // Dış göz Freqtrade'in bilmediği bilgiyi ekler: borsanın durumu, USDT fiyatı ve listeden çıkarılacak coinler.
    if (this.goz) {
      const stake = (snap.balance && snap.balance.stake) || (snap.config && snap.config.stake_currency) || 'USDT';
      const pairs = [...new Set([...((snap.whitelist && snap.whitelist.whitelist) || []), ...(Array.isArray(snap.status) ? snap.status.map(t => t && t.pair) : [])].filter(p => typeof p === 'string'))];
      this.izlenen = new Set([stake, ...pairs.map(p => p.split('/')[0])]);
      if (/^[A-Z0-9]{2,10}$/.test(stake) && stake !== this.para) { this.para = stake; this.kirli = true; }
      if (this.goz.izle) this.goz.izle(pairs);
      snap.dis = this.disAl(snap.at);
    }
    // Uzun aradan sonra eski özetle karşılaştırma yapılmaz. Okuma ilk okuma sayılır.
    const seen = s.live && !staleGap(s, snap.at) ? liveView(s) : null;
    applyLive(E, s, snap);
    this.okuma = 'ok'; this.sonOkuma = snap.at;
    // Ölçü sınıra yaklaşınca uyarı vakası açılır.
    this.vakaIs(db => {
      const t = this.now(), g = liveView(s);
      yaklas(db, 'Y01', s.dayLossPct, s.params.dayLoss, t); yaklas(db, 'Y02', s.ddPct, s.params.drawdown, t);
      // Ölçü düzelince vaka "yapıldı" olur. Her vaka yalnız kendi ölçüsüne bakar.
      if (s.dayLossPct < s.params.dayLoss) iyilesti(db, ['K04'], t);
      if (g.exchDown === 0) iyilesti(db, ['K03'], t);
      if (g.keyOk === true) iyilesti(db, ['K08'], t);
      if (typeof g.usdt === 'number' && g.usdt >= s.params.usdtFloor) iyilesti(db, ['K13'], t);
    });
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
    } finally { this.surer = false; this.vakaTik(); this.sakla(); }
  }

  /* Olay kurala verilir. Nöbetçi kuralın riski azaltan işini gönderir. Satış da bu işlerdendir. */
  async isle(e) {
    const out = liveReact(this.E, this.s, e, this.now(), { hold: false, selfSell: true });
    this.vakaOlay(e, out);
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
      if (c.path === '/start' || c.method === 'DELETE' || c.path === '/forceenter' || c.side) { results.push({ label: c.label, state: 'refused', detail: 'Nöbetçi bu işi yapmaz.' }); continue; }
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
