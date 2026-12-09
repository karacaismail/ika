/* Özet modülü: panel açılınca gelen ilk sayfa.
   Sayfanın sırası sabittir: mod ve tazelik satırı, para ve bugünün sonucu, şimdi yapılacak iş, siz yokken olanlar, coinler ve dönem, sınırlar, kuralın sonucu.
   Sayfa önce "Param ne durumda?" sorusunu cevaplar. Hemen sonra "Bir şey yapmam gerekiyor mu?" sorusunu cevaplar.
   Sistem ayrıntıları ve acil düğmeler "Durum" sayfasındadır. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import { nf, nf1 } from '../../core/format.js';
import * as ui from '../../ui/index.js';
import { DurumViewModel } from '../durum/durum-viewmodel.js';
import { vakaCevap } from '../vakalar/index.js';
import { kanitOku, kanitMetin } from '../../domain/kanit.js';
import { PERIODS, donemOzet, ornekDonem } from '../../domain/donem.js';

const TAZE_MS = 60000, NOBET_MS = 180000;
const yon = n => (n < 0 ? 'zarar' : 'kazanç');
const saat = ms => new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
const TON = { ok: 0, na: 0, warn: 1, bad: 2 };
export const GORUNUMLER = [['liste', 'Liste'], ['kutu', 'Kutu'], ['grafik', 'Grafik']];
const DONEM_AD = { 1: 'Bugün', 7: 'Son 7 günde', 14: 'Son 14 günde', 28: 'Son 28 günde' };
const gunAd = t => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(t + 'T00:00:00Z'));
// Olay akışında kaydı yapan ayrı görünür. Renk yalnız süstür. Kaydı yapanın adı her zaman yazıyla da verilir.
const KIM = { IKA: 'ika', Siz: 'siz', 'Nöbetçi': 'nobetci' };

/* Görünüm modeli. HTML üretmez. Bu yüzden tarayıcısız testte çalışır. */
export class OzetViewModel {
  constructor(model, conn = {}, now = Date.now(), opt = {}) {
    const s = model.s, d = new DurumViewModel(model), nb = conn.nb && conn.nb.var === true ? conn.nb : null, nbYok = !!conn.nb && conn.nb.var === false;

    // 1. Mod ve tazelik. Eski veri "iyi" görünmez, çünkü öbür bütün bilgiler bu bilgiye bağlıdır.
    const rows = [];
    if (!s.live) rows.push({ state: 'na', word: 'Bilgi', text: conn.connecting ? 'Örnek veri. Panel sunucuya bağlanıyor.' : 'Örnek veri. Panel borsaya bağlı değil.' });
    else {
      rows.push(s.liveInfo.dryRun ? { state: 'ok', word: 'Sanal', text: 'Sanal para. Gerçek emir gitmiyor.' } : { state: 'warn', word: 'Gerçek', text: 'Gerçek para. Emirler gerçek parayla gider.' });
      const yas = now - (s.liveInfo.at || 0), eski = conn.down || s.health.ft === 'bad' || yas > TAZE_MS;
      rows.push(eski ? { state: 'bad', word: 'Sorun', text: conn.down ? 'Sunucuya ulaşılamıyor. Ekrandaki veri eski olabilir.' : Math.max(1, Math.round(yas / 60000)) + ' dakikadır yeni veri gelmiyor. Ekrandaki veri eski olabilir.' } : { state: 'ok', word: 'Tamam', text: 'Veri taze.' });
      if (nb) {
        const calisiyor = nb.okuma === 'ok' && now - (nb.sonOkuma || 0) <= NOBET_MS;
        rows.push(calisiyor ? { state: 'ok', word: 'Tamam', text: 'Nöbetçi çalışıyor.' } : { state: 'bad', word: 'Sorun', text: nb.okuma === 'ok' ? 'Nöbetçi bir süredir okuma yapmıyor.' : 'Nöbetçi Freqtrade\'i okuyamıyor.' });
      } else rows.push(nbYok ? { state: 'warn', word: 'Uyarı', text: 'Sunucuda nöbetçi yok. Kurallar yalnız bu panel açıkken çalışır.' } : { state: 'na', word: 'Bilgi', text: 'Panel nöbetçiyi arıyor.' });
    }
    const en = rows.reduce((a, r) => Math.max(a, TON[r.state]), 0);
    this.strip = { mode: !s.live ? 'ornek' : s.liveInfo.dryRun ? 'sanal' : 'gercek', tone: en === 2 ? 'bad' : en === 1 ? 'warn' : 'ok', rows, lines: rows.map(r => r.text) };

    // Uyarılar yalnız sorun varken görünür.
    this.warnings = [];
    if (nb) {
      const b = nb.bildirim;
      if (!b || b.acik !== true) this.warnings.push('Telefon bildirimi kapalı. Nöbetçinin yaptığı işten haber almazsınız.');
      else if (b.hata) this.warnings.push('Telefon bildirimi açık ama son mesaj gönderilemedi.');
      if (nb.ayni === false) this.warnings.push('Nöbetçideki kurallar bu tarayıcıdaki kurallardan farklı. "Bağlantı" sayfasına bakın.');
      const vc = vakaCevap(nb.vaka && nb.vaka.ozet);
      if (vc.bekleyen) this.warnings.push(vc.text + ' "Vakalar" sayfasına bakın.');
      if (nb.bekleyen > 0) this.warnings.push('Nöbetçide ' + nb.bekleyen + ' karar bekliyor.');
    }

    // 2. Şimdi yapılacak iş. Tek cevap ve en çok tek düğme. Sıra "Durum" sayfasındaki sırayla aynıdır.
    const n = { ...d.next };
    if (n.key === 'karar') { n.why = d.pending.count > 1 ? d.pending.count + ' karar sizi bekliyor.' : ''; n.button = { label: 'Kararı aç', href: '#kararlar' }; }
    if (n.key === 'sorun' || n.key === 'durmus') { n.why = 'Sorunun ayrıntısı "Durum" sayfasındadır.'; n.button = { label: 'Durum sayfasını aç', href: '#durum' }; }
    this.next = n;

    // 3. Para. Başlangıç parası okunamadıysa uydurulmaz.
    const total = model.total(), bas = s.startCapital;
    let startText = '';
    if (s.live) {
      if (typeof bas === 'number' && bas > 0) { const f = total - bas; startText = 'Başlangıç parası ' + nf1(bas) + ' USDT. Fark ' + nf1(Math.abs(f)) + ' USDT ' + yon(f) + '. Yüzde ' + nf1(Math.abs((f / bas) * 100)) + '.'; }
      else startText = 'Başlangıç parası okunamadı.';
    }
    // Dönem. Canlıda veri Freqtrade'den gelir. Örnek veride dönem örnek işlemlerle çalışır.
    const gunSayi = PERIODS.some(x => x[0] === String(opt.donem)) ? Number(opt.donem) : 1, gorunum = GORUNUMLER.some(x => x[0] === opt.gorunum) ? opt.gorunum : 'liste';
    const or = s.live ? null : ornekDonem(now), dn = donemOzet(s.live ? s.days || (s.dayGain ? [s.dayGain] : null) : or.days, s.live ? s.closedAll : or.closed, gunSayi, now);
    const gun = new Date(now), ad = DONEM_AD[gunSayi];
    // Bugünün sonucu seçili dönemden bağımsızdır. Toplam paranın hemen altında işaretli sayı olarak durur.
    const bg = gunSayi === 1 ? dn : donemOzet(s.live ? s.days || (s.dayGain ? [s.dayGain] : null) : or.days, s.live ? s.closedAll : or.closed, 1, now);
    const bos = bg.abs != null && (bg.count === 0 || (bg.count == null && bg.abs === 0));
    const today = bg.abs == null ? { gain: null, chip: '', text: 'Bugünkü kazanç okunamadı.' } : bos ? { gain: null, chip: '', text: 'Bugün kapanan işlem yok.' }
      : { gain: bg.abs > 0 ? true : bg.abs < 0 ? false : null, chip: (bg.abs > 0 ? '+' : bg.abs < 0 ? '−' : '') + nf1(Math.abs(bg.abs)) + ' USDT', text: 'Bugün kapanan ' + (bg.count ? bg.count + ' işlemin' : 'işlemlerin') + ' sonucu.' };
    const dayText = dn.abs == null ? (gunSayi === 1 ? 'Bugünkü kazanç okunamadı.' : 'Son ' + gunSayi + ' günün sonucu okunamadı.') : dn.count === 0 || (dn.count == null && dn.abs === 0) ? ad + ' kapanan işlem yok.'
      : ad + ' kapanan ' + (dn.count ? dn.count + ' işlemin' : 'işlemlerin') + ' sonucu ' + nf1(Math.abs(dn.abs)) + ' USDT ' + yon(dn.abs) + '.';
    const dayNote = 'Açık işlemler bu sayıya girmez. Gün saat ' + saat(Date.UTC(gun.getUTCFullYear(), gun.getUTCMonth(), gun.getUTCDate())) + ' olunca yeniden başlar.';
    // Coin satırları: açık işlemler ve dönemde işlemi kapanan coinler.
    const dc = new Map((dn.coins || []).map(x => [x.coin, x]));
    const donemSatir = id => { const x = dc.get(id); return x ? { gain: x.abs > 0 ? true : x.abs < 0 ? false : null, text: 'Bu dönemde kapanan ' + x.count + ' işlemin sonucu ' + nf1(Math.abs(x.abs)) + ' USDT ' + yon(x.abs) + '.' } : null; };
    const trades = s.coins.filter(c => c.trade).map(c => {
      const t = c.trade, pct = t.entry > 0 ? ((t.now - t.entry) / t.entry) * 100 : 0, abs = typeof t.qty === 'number' ? (t.now - t.entry) * t.qty : null;
      const r = Math.round(pct * 100) / 100;
      return { coin: c.id, open: true, pct: r, gain: r > 0 ? true : r < 0 ? false : null,
        text: r === 0 ? 'Kazanç ya da zarar yok.' : 'Yüzde ' + nf1(Math.abs(r)) + ' ' + yon(r) + '.' + (abs != null ? ' Yaklaşık ' + nf1(Math.abs(abs)) + ' USDT.' : ''),
        guard: t.onExch === true ? 'Koruyucu satış emri borsada.' : t.onExch === false ? 'Koruyucu satış emri borsada görünmüyor.' : 'Koruyucu satış emri ölçülemedi.', bare: t.onExch === false, period: donemSatir(c.id) };
    });
    const acik = new Set(trades.map(x => x.coin));
    const satirlar = [...trades, ...(dn.coins || []).filter(x => !acik.has(x.coin)).map(x => ({ coin: x.coin, open: false, pct: null, gain: null, text: 'Açık işlem yok.', guard: '', bare: false, period: donemSatir(x.coin) }))];
    // Grafik günlük sonucu gösterir. Tek günle grafik çizilmez.
    let chart = { points: null, text: '' };
    if (!dn.daily) chart.text = 'Günlük sonuçlar okunamadı. Grafik çizilemiyor.';
    else if (gunSayi === 1) chart.text = 'Bugün tek gündür. Grafik için "Hafta", "14 gün" ya da "28 gün" seçin.';
    else {
      const iyi = dn.daily.reduce((a, d) => (d.abs > a.abs ? d : a)), kotu = dn.daily.reduce((a, d) => (d.abs < a.abs ? d : a));
      chart = { points: dn.daily.map(d => ({ time: d.time, value: d.abs })),
        text: dn.daily.every(d => d.abs === 0) ? 'Bu dönemde kapanan işlem yok. Bütün günler sıfırdır.'
          : ((iyi.abs > 0 ? 'En iyi gün ' + gunAd(iyi.time) + '. Sonuç ' + nf1(iyi.abs) + ' USDT kazanç. ' : '') + (kotu.abs < 0 ? 'En kötü gün ' + gunAd(kotu.time) + '. Sonuç ' + nf1(-kotu.abs) + ' USDT zarar.' : '')).trim() };
    }
    this.money = { total, cash: s.cash, startText, today, period: String(gunSayi), gorunum, dayText, dayNote, dayGain: dn.abs != null && dn.abs !== 0 && dn.count !== 0 ? dn.abs > 0 : null,
      trades, rows: satirlar, chart, coinNote: dn.coins == null ? 'Coinlerin dönem sonucu okunamadı.' : s.live && s.closedFull === false ? 'Panel yalnız son 500 işlemi okur. Coinlerin dönem sonucu eksik olabilir.' : '',
      tradeText: trades.length ? trades.length + ' işlem açık.' : 'Açık işlem yok.' };

    // 4. Siz yokken olanlar. Nöbetçi varsa onun kaydı, yoksa panelin kaydı.
    const kayit = (time, who, text) => ({ time, who, kind: KIM[who] || 'olay', meta: 'Saat ' + time + '.' + (who ? ' ' + who + '.' : ''), text });
    if (nb) this.feed = { source: 'nobetci', empty: 'Nöbetçi henüz bir kayıt yazmadı.', items: (Array.isArray(nb.kayit) ? nb.kayit : []).slice(0, 3).map(x => kayit(saat(x.at), x.who, x.text)) };
    else this.feed = { source: 'panel', empty: 'Henüz olay yok.', items: s.events.slice(0, 3).map(e => kayit(e.time, e.who || '', e.text)) };

    // 5. Sınırlar.
    this.limits = d.money.measures;

    // 6. Kuralın sonucu: gerçek sonuç ve geçmiş deneme ayrı yazar.
    const ps = s.profitSum, k = nb ? kanitOku(nb.kanit) : null, m = kanitMetin(k);
    this.rule = {
      realGain: s.live && ps && ps.closed !== 0 ? ps.closed > 0 : null,
      realText: !s.live ? 'Örnek veride gerçek sonuç yoktur.' : !ps ? 'Kapanan işlemlerin sonucu okunamadı.' : !ps.count ? 'Henüz kapanan işlem yok.' : 'Kapanan ' + ps.count + ' işlemin toplamı ' + nf1(Math.abs(ps.closed)) + ' USDT ' + yon(ps.closed) + '.',
      // Deneme özetini nöbetçi verir. Örnek veride ve nöbetçi yokken özet okunamaz.
      testTone: nb ? m.sonuc : 'yok', testText: !s.live ? 'Örnek veride geçmiş deneme görünmez.' : nb ? m.baslik : 'Geçmiş deneme okunamadı. Özeti sunucudaki nöbetçi verir.', hasTest: !!k,
    };
    this.parts = ['o1', 'o3', 'o2', 'o4', 'o7', 'o5', 'o6'];
  }
}

const tone = (g, t) => (g == null ? html`<span>${t}</span>` : html`<span class="${g ? 'gain' : 'loss'}">${t}</span>`);
const nextBody = n => html`${ui.Answer({ tone: n.tone, text: n.text })}${n.why ? html`<p class="small soft">${n.why}</p>` : ''}${n.button ? ui.ButtonRow({ items: [n.button.href ? ui.LinkButton({ label: n.button.label, href: n.button.href, variant: 'primary' }) : ui.Button({ label: n.button.label, act: n.button.act, arg: n.button.arg, variant: 'primary' })] }) : ''}`;

/* Coin satırı. Ad solda, sonuç rozeti sağdadır. Rozet kısa sayıdır. Aynı bilgi ekran okuyucuya tam cümleyle okunur. */
const coinRow = t => html`<li><div class="d-row"><span class="d-row-ad">${ui.CoinName({ id: t.coin, text: t.coin })}</span>${t.open ? ui.Delta({ gain: t.gain, text: t.pct === 0 ? '%0' : '%' + nf1(Math.abs(t.pct)), full: t.text }) : html`<span class="small soft">${t.text}</span>`}</div>${t.open ? html`<span class="small d-alt">${t.text}</span>` : ''}${t.guard ? html`<span class="small ${t.bare ? 'loss' : 'soft'}">${t.guard}</span>` : ''}${t.period ? html`<span class="small">${tone(t.period.gain, t.period.text)}</span>` : ''}</li>`;
/* Olay akışı. Kart listesine benzemez: solda zaman çizgisi vardır ve en yeni kayıt en üstte, vurgulu durur. */
const akis = f => (f.items.length ? html`<ol class="o-akis" data-akis>${f.items.map((e, i) => html`<li data-kim="${e.kind}"><div class="o-akis-ust"><span class="o-akis-saat">Saat ${e.time}</span>${e.who ? html`<span class="o-akis-kim">${e.who}</span>` : ''}${i === 0 ? html`<span class="o-akis-yeni">En yeni kayıt</span>` : ''}</div><p>${e.text}</p></li>`)}</ol>` : html`<p>${f.empty}</p>`);

export function ozetView(ctx, f = {}) {
  const conn = ctx.conn ? ctx.conn() : {}, vm = new OzetViewModel(ctx.model, conn, ctx.now || Date.now(), f), p = vm.money, r = vm.rule;
  const govde = p.gorunum === 'grafik'
    ? html`${p.chart.points ? html`<p class="small soft">Her çubuk bir günün sonucudur. Birim USDT.</p><div class="o-grafik" data-ozet-grafik="${JSON.stringify(p.chart.points)}"></div>${ctx.packs ? ctx.packs.note('grafik') : ''}` : ''}<p data-grafik-yazi>${p.chart.text}</p>`
    : p.rows.length ? html`<ul class="${p.gorunum === 'kutu' ? 'o-kutular' : 'o-liste'}" data-islemler="${p.gorunum}">${p.rows.map(coinRow)}</ul>` : html`<p class="small soft">Bu dönemde gösterilecek coin yok.</p>`;
  // Örnek veride üst şerit aynı cümleyi zaten söyler. Satır o zaman yalnız ekran okuyucuda kalır.
  const strip = ui.Section({ id: 'o1', title: 'Veri ve mod', cls: 'u-ozet-strip' + (vm.strip.mode === 'ornek' && !vm.warnings.length ? ' sr-only' : ''), body: html`<ul class="t-facts t-health" data-mod="${vm.strip.mode}" data-ton="${vm.strip.tone}">${vm.strip.rows.map(x => html`<li>${ui.StateMark({ state: x.state, word: x.word })}<span>${x.text}</span></li>`)}</ul>
${vm.warnings.length ? html`<ul class="t-facts t-health" data-uyari>${vm.warnings.map(w => html`<li>${ui.StateMark({ state: 'warn', word: 'Uyarı' })}<span>${w}</span></li>`)}</ul>` : ''}` });
  const next = ui.Section({ id: 'o2', title: 'Şimdi yapılacak iş', cls: 'u-next', body: nextBody(vm.next) });
  const money = ui.Section({ id: 'o3', title: 'Paranız', body: html`<p class="t-big">${nf(p.total)} <span class="unit">USDT</span></p>
<p class="o-bugun" data-bugun-kisa>${p.today.chip ? html`<span class="o-bugun-sayi ${p.today.gain === true ? 'gain' : p.today.gain === false ? 'loss' : ''}">${p.today.chip}</span>` : ''}<span class="soft">${p.today.text}</span></p>
${p.startText ? html`<p class="small soft">${p.startText}</p>` : ''}<dl class="d-stats"><div><dt>Nakit</dt><dd>${nf(p.cash)} <span class="unit">USDT</span></dd></div><div><dt>Açık işlem</dt><dd>${p.trades.length}</dd></div></dl>` });
  const coins = ui.Section({ id: 'o7', title: 'Coinler ve dönem', aside: html`<div class="o-gorunum">${ui.Tabs({ act: 'ozet-gorunum', label: 'Görünümü seç', current: p.gorunum, items: GORUNUMLER.map(([k, t]) => [k, html`${ui.icon(k)}<span class="sr-only">${t}</span>`, t]) })}</div>`, body: html`<div class="o-araclar">${ui.Tabs({ act: 'ozet-donem', label: 'Dönemi seç', current: p.period, items: PERIODS })}</div>
<p data-bugun>${tone(p.dayGain, p.dayText)}</p><p class="small soft">${p.dayNote}</p>
${govde}${p.coinNote && p.gorunum !== 'grafik' ? html`<p class="small soft">${p.coinNote}</p>` : ''}
${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Coinleri aç', href: '#coinler', variant: 'quiet' })] })}` });
  const feed = ui.Section({ id: 'o4', title: 'Siz yokken olanlar', cls: 'u-akis', body: html`<p class="small soft">${vm.feed.source === 'nobetci' ? 'Bu kayıtları sunucudaki nöbetçi yazdı.' : 'Bu kayıtları bu tarayıcıdaki panel yazdı.'}</p>${akis(vm.feed)}${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Bütün kaydı gör', href: vm.feed.source === 'nobetci' ? '#baglanti' : '#gecmis', variant: 'quiet' })] })}` });
  const limits = ui.Section({ id: 'o5', title: 'Sınırlar', body: html`${vm.limits.map(m => ui.Measure(m))}` });
  const rule = ui.Section({ id: 'o6', title: 'Alım kuralının sonucu', body: html`<ul class="t-facts"><li><span class="k">Gerçekleşen sonuç</span>${tone(r.realGain, r.realText)}</li><li><span class="k">Geçmiş deneme</span><span data-kanit-ozet="${r.testTone}">${r.testText}</span></li></ul>
<p class="small soft">Geçmiş sonuç geleceği göstermez. Bu sayfa yatırım tavsiyesi değildir.</p>${r.hasTest ? ui.ButtonRow({ items: [ui.LinkButton({ label: 'Denemenin ayrıntısını aç', href: '#baglanti', variant: 'quiet' })] }) : ''}` });
  const foot = html`<p class="small soft">Sistem ayrıntıları ve acil işlemler "Durum" sayfasındadır.</p>${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Durum sayfasını aç', href: '#durum' })] })}`;
  if (!ctx.wide) return html`${ui.PageHeader({ title: 'Özet' })}${strip}${money}${next}${feed}${coins}${limits}${rule}${foot}`;
  return html`${ui.PageHeader({ title: 'Özet' })}${strip}${ui.Grid({ kind: 'main', items: [[money, coins, limits], [next, feed, rule]] })}${foot}`;
}

export class OzetFeature extends Feature {
  constructor() { super(); this.donem = '1'; this.gorunum = 'liste'; this.host = null; }
  reset() { this.donem = '1'; this.gorunum = 'liste'; }
  views() { return { ozet: ctx => ozetView(ctx, this) }; }
  actions() {
    return {
      'ozet-donem': (a, el, ctx) => { if (PERIODS.some(x => x[0] === a)) this.donem = a; ctx.render(true); },
      'ozet-gorunum': (a, el, ctx) => { if (GORUNUMLER.some(x => x[0] === a)) this.gorunum = a; ctx.render(true); },
    };
  }
  /* Grafiğin kabı sayfa yeniden çizilince kaybolmaz. Grafik paketi yalnız "Grafik" görünümü seçilince yüklenir. */
  install(app) {
    this.host = document.createElement('div'); this.host.className = 'o-grafik-kap';
    app.hook('before', () => this.host.remove());
    app.hook('after', ctx => {
      const slot = document.querySelector('[data-ozet-grafik]'); if (!slot) return;
      let points; try { points = JSON.parse(slot.dataset.ozetGrafik); } catch (e) { return; }
      slot.appendChild(this.host);
      ctx.packs.load('grafik', () => {
        if (!this.host.isConnected) return;
        try { globalThis.IkaGrafik.cubuk.show(this.host, { points }); } catch (e) { ctx.packs.setState('grafik', 'broken'); queueMicrotask(() => ctx.render(true)); }
      }, 'özet');
    });
  }
}
