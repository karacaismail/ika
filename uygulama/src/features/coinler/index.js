/* Coinler modülü: coin listesi, coin sayfası, coin işleri ve canlı fiyat grafiği.
   Geniş ekranda liste bir tablodur. Coinin işleri satırdadır. Telefonda işler "İşlemler" penceresindedir.
   Coin sayfası iki sütundur. Solda fiyat ve durum, sağda işler vardır. "Fiyat" sayfası büyük grafiği gösterir.
   Grafik ayrı bir pakettir (ika-grafik.js). Paket yalnız coin ya da fiyat sayfası açılınca yüklenir. */
import { Feature } from '../../core/registry.js';
import { html, esc } from '../../core/html.js';
import { nf, nf1, pct } from '../../core/format.js';
import { dialogHead } from '../../services/dialog.js';
import * as ui from '../../ui/index.js';
import { DurumViewModel } from '../durum/durum-viewmodel.js';
import { allocList } from '../durum/durum-view.js';

/* Açık işlemin sonucu ve koruyucu satış fiyatı. Renk yalnız yazıya eşlik eder. Anlamı "Kâr" ya da "Zarar" sözü taşır. */
export function tradeResult(c) {
  const t = c.trade;
  if (!t) return { result: 'Açık işlem yok.', gain: null, stop: 'Yok.' };
  // Önce yuvarlanır, sonra söz seçilir. Yuvarlanınca sıfır olan değişim kâr ya da zarar sayılmaz.
  const r = Math.round((t.now / t.entry - 1) * 10000) / 100;
  // Canlı bağlantıda koruyucu emir borsada olmayabilir. Yazı bunu söyler.
  const stop = t.stop == null ? 'Fiyatı bilinmiyor.' : nf1(t.stop) + ' USDT' + (t.onExch === false ? '. Emir borsada görünmüyor.' : '');
  if (t.stale) return { result: 'Güncel fiyat okunamadı.', gain: null, stop };
  // Koruyucu satış fiyatının şimdiki fiyata uzaklığı. Okur fiyatın ne kadar düşünce satış olacağını görür.
  const gap = t.stop == null || !t.now ? null : Math.round((1 - t.stop / t.now) * 1000) / 10;
  const stopGap = gap == null || gap <= 0 ? '' : 'Şimdiki fiyatın yüzde ' + nf1(gap) + ' altında.';
  if (r === 0) return { result: 'Değişim yok.', gain: null, stop, stopGap };
  // Açık işlemin sonucu para olarak da yazılır. Tutar coinin değerinden hesaplanır.
  const usdt = c.value > 0 ? Math.abs(c.value - c.value / (t.now / t.entry)) : null;
  const money = usdt == null ? '' : (r > 0 ? '+' : '−') + nf(usdt, 2) + ' USDT';
  return { result: (r > 0 ? 'Kâr' : 'Zarar') + ' yüzde ' + nf1(Math.abs(r)) + '.', gain: r > 0, stop, stopGap, money, chip: '%' + nf1(Math.abs(r)) };
}
// Sonuç ayrı yazıldığı için durum cümlesindeki yüzde tekrar edilmez.
const kisaDurum = r => (r.gain == null ? r.status : r.status.replace(/ Yüzde [\d.,]+ (kârda|zararda)\./, ''));
const resultCell = r => r.gain == null ? html`<span class="soft">${r.result}</span>` : html`<span class="${r.gain ? 'gain' : 'loss'}">${r.result}</span>`;

/* Coinin işleri için gereken durum. Liste satırı, coin sayfası ve "İşlemler" penceresi aynı veriyi kullanır. */
export function coinOps(model, c) {
  const p = model.s.params, Y = model.Y;
  return {
    id: c.id, busy: !!c.pending, empty: c.value <= 0, out: !!c.out,
    cap: c.cap, up: c.cap + p.raiseStep, down: Math.max(0, c.cap - p.raiseStep), maxCoin: p.maxCoin,
    locked: !!c.lock, userLock: !!(c.locks || {}).user,
    lockText: c.lock ? 'Bu coinde alım donduruldu. IKA bu coini almaz. ' + Y.lockReasons(c) : 'Alım izni açık. IKA uygun sinyali bekler.',
  };
}
/* Coinin iş düğmeleri. Kapalı düğmenin nedeni düğmelerin altında yazar. */
function coinButtons(o, pre = 'co-') {
  // Pencere ve satır aynı anda ekranda olabilir. Bu yüzden notun kimliği ayrıdır.
  const noSell = o.busy || o.empty, noUp = o.up > o.maxCoin, noDown = o.cap <= 0, why = pre + o.id;
  const reasons = [o.busy ? 'Bekleyen emir var. Emir bitmeden satış verilmez.' : o.empty ? 'Bu coinden elinizde yok. Satış yapılamaz.' : '', !o.out && noUp ? 'Sınır artırılamaz. Bir coinin sınırı en çok yüzde ' + nf(o.maxCoin) + ' olabilir.' : '', !o.out && noDown ? 'Sınır sıfırdır. Sınır daha azaltılamaz.' : ''].filter(Boolean);
  return html`<div class="u-row-acts" role="group" aria-label="${o.id} işleri">
${ui.Button({ label: 'Yarısını sat', act: 'sell', arg: o.id + ':half', variant: 'danger-soft', dialog: true, disabled: noSell, describedBy: noSell ? why : null })}
${ui.Button({ label: 'Tamamen sat', act: 'sell', arg: o.id + ':full', variant: 'danger-soft', dialog: true, disabled: noSell, describedBy: noSell ? why : null })}
${o.userLock ? '' : ui.Button({ label: 'Alımı dondur', act: 'lock', arg: o.id })}${o.locked ? ui.Button({ label: 'Alımı yeniden aç', act: 'unlock', arg: o.id }) : ''}
${o.out ? '' : html`${ui.Button({ label: 'Sınırı artır', act: 'raise', arg: o.id, dialog: true, disabled: noUp, describedBy: noUp ? why : null })}${ui.Button({ label: 'Sınırı azalt', act: 'lower', arg: o.id, disabled: noDown, describedBy: noDown ? why : null })}`}
</div>${reasons.length ? html`<p class="small soft" id="${why}">${reasons.join(' ')}</p>` : ''}`;
}

export class CoinlerViewModel {
  constructor(model) {
    const { E, Y, s } = model, eq = model.total();
    this.count = E.activeCoins(s).length; this.max = s.params.maxCoins;
    this.open = s.coins.filter(c => c.trade).length;
    this.unprotected = s.coins.filter(c => c.trade && c.trade.onExch === false).length;
    this.cash = { value: s.cash, share: pct(s.cash, eq), min: s.params.minCash };
    this.rows = s.coins.map(c => ({ id: c.id, name: c.name, value: c.value, share: pct(c.value, eq), cap: c.cap, status: Y.coinStatus(c), trade: !!c.trade, ...tradeResult(c), ops: coinOps(model, c) }));
  }
}

export class CoinViewModel {
  constructor(model, id) {
    const { Y } = model, c = model.coin(id);
    this.found = !!c; if (!c) return;
    const eq = model.total(), t = c.trade;
    this.id = c.id; this.name = c.name; this.status = Y.coinStatus(c);
    // Sayfanın başındaki büyük satır: coinin değeri ve açık işlemin sonucu.
    this.value = c.value; this.res = tradeResult(c);
    this.facts = [
      t ? [model.live ? (t.stale ? 'Giriş fiyatı' : 'Son okunan fiyat') : 'Örnek fiyat', nf1(t.now) + ' USDT'] : ['İşlem', 'Bu coinde açık işlem yok.'],
      ['Değer', nf(c.value) + ' USDT'],
      ['Pay', 'Yüzde ' + nf1(pct(c.value, eq)) + '. Üst sınır yüzde ' + nf(c.cap) + '.'],
      t && ['Sonuç', tradeResult(c).result + (tradeResult(c).money ? ' ' + tradeResult(c).money + '.' : '')],
      t && ['Alış fiyatı', nf1(t.entry) + ' USDT'],
      t && ['Koruyucu satış', t.stop == null || t.onExch === false ? tradeResult(c).stop : nf1(t.stop) + ' USDT. Fiyat buraya inerse IKA satar. ' + (tradeResult(c).stopGap || '')],
      ['IKA ne yapıyor', c.why],
    ];
    Object.assign(this, coinOps(model, c)); this.live = !!model.live;
    // Kara liste okunamadıysa düğme çizilmez. Coin listedeyse "çıkar" düğmesi çizilir.
    const pair = c.id + '/' + ((model.s.liveInfo || {}).stake || 'USDT'), bl = model.s.blacklist;
    this.black = !this.live || bl == null ? null : { pair, listed: bl.includes(pair) };
  }
}

const rowMenu = r => html`<div class="u-row-acts">${ui.Button({ label: 'İşlemler', ariaLabel: 'İşlemler: ' + r.name + ' (' + r.id + ')', act: 'coin-menu', arg: r.id, variant: 'quiet', dialog: true })}</div>`;

function listView(ctx) {
  const vm = new CoinlerViewModel(ctx.model);
  const cashName = ui.CoinName({ id: 'USDT', text: 'Nakit (USDT)' });
  const table = ui.DataTable({
    caption: 'Portföydeki coinler', rows: vm.rows, rowKey: r => r.id, href: r => '#coin/' + encodeURIComponent(r.id),
    columns: [
      { label: 'Coin', cell: r => ui.CoinName({ id: r.id, text: r.name + ' (' + r.id + ')' }) },
      // Her sayı kendi sütunundadır ve sağa yaslıdır. Böylece okur sayıları alt alta karşılaştırır.
      { label: 'Değer', align: 'r', cell: r => html`${nf(r.value)} <span class="unit">USDT</span>` },
      { label: 'Pay ve sınır', cell: r => html`<span class="u-cell-stack"><span>Yüzde ${nf1(r.share)}</span><span class="small soft">Üst sınır yüzde ${nf(r.cap)}</span>${r.cap > 0 ? ui.Meter({ value: r.share, limit: r.cap }) : ''}</span>` },
      { label: 'Açık işlemin sonucu', align: 'r', cell: r => html`<span class="u-cell-stack">${resultCell(r)}${r.money ? html`<span class="small ${r.gain ? 'gain' : 'loss'}">${r.money}</span>` : ''}</span>` },
      { label: 'Durum', size: 'name', cell: r => html`<span class="u-cell-stack"><span>${kisaDurum(r)}</span><span class="small soft">Koruyucu satış fiyatı: ${r.stop}</span>${r.stopGap ? html`<span class="small soft">${r.stopGap}</span>` : ''}</span>` },
      // Satırda tek düğme vardır. Beş düğme her satırda yinelenince tablo okunmuyordu. İşler "İşlemler" penceresindedir.
      { label: 'İşlem', cell: r => rowMenu(r) },
    ],
    actions: rowMenu,
    // Telefonda sağ sütun kısa kalır. Sonuç ve koruyucu satış soldaki yazıda ayrı satırlardır.
    // Kart üç şeyi öne çıkarır: coinin değeri, sonucu ve payın sınıra yakınlığı.
    card: r => ui.rowCard(ui.CoinName({ id: r.id, text: r.name + ' (' + r.id + ')' }),
      html`<span class="d-line">${r.gain == null ? '' : ui.Delta({ gain: r.gain, text: r.chip, full: r.result })}${r.money ? html`<span class="${r.gain ? 'gain' : 'loss'}">${r.money}</span>` : ''}<span>${kisaDurum(r)}</span></span><span class="d-pay"><span>Pay yüzde ${nf1(r.share)}. Üst sınır yüzde ${nf(r.cap)}.</span>${r.cap > 0 ? ui.Meter({ value: r.share, limit: r.cap }) : ''}</span><span>Koruyucu satış fiyatı: ${r.stopGap ? r.stop.replace(/\.$/, '') + '. ' + r.stopGap : r.stop}</span>`,
      html`<span class="d-deger">${nf(r.value)} <span class="unit">USDT</span></span>`),
  });
  const dv = new DurumViewModel(ctx.model);
  const dagilim = body => html`${ui.AllocationBar({ items: dv.allocation })}${body}`;
  const cashText = nf(vm.cash.value) + ' USDT. Pay yüzde ' + nf1(vm.cash.share) + '. Nakit en az yüzde ' + nf(vm.cash.min) + ' olmalı.';
  if (!ctx.wide) {
    return html`${ui.PageHeader({ title: 'Coinler', lead: html`<p class="soft">Portföyde ${vm.count} coin var. En çok ${nf(vm.max)} coin olabilir.</p><p class="small soft">Coine dokununca coinin sayfası açılır. Satış ve sınır işleri "İşlemler" düğmesindedir.</p>` })}
${table}${ui.Section({ body: html`${cashName}<span class="small soft">${cashText}</span>` })}${ui.Disclosure({ group: 'dagilim', title: 'Paranın dağılımı', body: dagilim(allocList(dv)) })}${blockSection(ctx.model)}`;
  }
  return html`${ui.PageHeader({ title: 'Coinler', lead: html`<p class="soft">Portföyde ${vm.count} coin var. En çok ${nf(vm.max)} coin olabilir.</p><p class="soft">Coinin işleri "İşlemler" düğmesindedir. Satış önce onayınızı ister.</p>` })}
${ui.KpiGrid({ label: 'Coinlerin özeti', items: [
    { id: 'sayi', label: 'Portföydeki coin', value: String(vm.count), unit: 'en çok ' + nf(vm.max) },
    { id: 'acik', label: 'Açık işlem', value: String(vm.open), note: vm.unprotected ? vm.unprotected + ' işlemin koruyucu satış emri borsada görünmüyor.' : 'Açık işlemin koruyucu satış emri borsadadır.' },
    { id: 'nakit', label: 'Nakit', value: nf(vm.cash.value), unit: 'USDT', note: 'Pay yüzde ' + nf1(vm.cash.share) + '. En az yüzde ' + nf(vm.cash.min) + ' olmalı.' },
  ] })}
${ui.Section({ id: 'cl1', title: 'Portföydeki coinler', cls: 'u-flush', body: table })}${ui.Section({ id: 'cl3', title: 'Paranın dağılımı', group: 'dagilim', body: dagilim(allocList(dv)) })}${blockSection(ctx.model)}`;
}

/* Freqtrade'in engelleri: kara liste ve Freqtrade'in kendi koyduğu kilitler. Yalnız canlı bağlantıda çizilir. */
export function blockSection(model) {
  const s = model.s; if (!s.live) return '';
  const bl = s.blacklist, locks = s.ftLocks || [];
  const black = bl == null ? html`<p>Kara liste okunamadı.</p>` : !bl.length ? html`<p>Kara listede coin yok.</p>`
    : html`<ul class="t-facts">${bl.map(p => html`<li><span class="k">${p}</span>${ui.Button({ label: 'Kara listeden çıkar', ariaLabel: p + ' çiftini kara listeden çıkar', act: 'kara-cikar', arg: p, dialog: true })}</li>`)}</ul>`;
  const lockList = !locks.length ? html`<p>Freqtrade'in koyduğu kilit yok.</p>`
    : html`<ul class="t-facts">${locks.map(l => html`<li><span class="k">${l.pair === '*' ? 'Bütün coinler' : l.pair}</span><span>${l.reason ? 'Neden: ' + l.reason + '.' : 'Neden yazılmamış.'}</span><span class="small soft">${l.until ? 'Kilit ' + l.until + ' saatinde biter.' : 'Kilidin bitişi okunamadı.'}</span></li>`)}</ul>`;
  return ui.Section({ id: 'cl2', title: "Freqtrade'in engelleri", body: html`
<div class="t-act"><h3>Kara liste</h3><p class="small soft">Freqtrade kara listedeki coini almaz. Coini kara listeye coin sayfasından alırsınız.</p>${black}</div>
<div class="t-act"><h3>Freqtrade'in kilitleri</h3><p class="small soft">Bu kilitleri Freqtrade'in kendi korumaları koyar. Panel bu kilitleri açamaz. Kilit süresi dolunca açılır.</p>${lockList}</div>` });
}

function coinActions(vm) {
  const part = (k, title, text, btns, extra) => html`<div class="t-act"><h3 id="ca-${k}">${title}</h3><p class="small soft">${text}</p>${ui.ButtonRow({ items: btns })}${extra || ''}</div>`;
  const noSell = vm.busy || vm.empty;
  return ui.Section({ id: 'c3', title: 'Ne yapabilirsiniz?', body: html`
${vm.busy ? ui.NoteBox({ body: html`<p>Bu coin için bekleyen emir var. Emir bitmeden yeni satış verilmez. Borsa yanıtını "Geçmiş" bölümünde seçin.</p>` }) : ''}
${part('sat', 'Satış', 'Satış emri borsaya gider. Bakiye borsa yanıt verince değişir.', [
    ui.Button({ label: 'Yarısını sat', act: 'sell', arg: vm.id + ':half', variant: 'danger-soft', dialog: true, disabled: noSell }),
    ui.Button({ label: 'Tamamen sat', act: 'sell', arg: vm.id + ':full', variant: 'danger-soft', dialog: true, disabled: noSell })])}
${vm.out ? '' : part('sinir', 'Üst sınır', 'Üst sınır, coinin portföydeki en büyük payıdır. Şimdi yüzde ' + nf(vm.cap) + '.', [
    ui.Button({ label: 'Sınırı artır', act: 'raise', arg: vm.id, dialog: true, describedBy: 'ca-up', disabled: vm.up > vm.maxCoin }),
    ui.Button({ label: 'Sınırı azalt', act: 'lower', arg: vm.id, describedBy: 'ca-down', disabled: vm.cap <= 0 })],
  html`<p class="small soft" id="ca-up">${vm.up > vm.maxCoin ? 'Sınır artırılamaz. Bir coinin sınırı en çok yüzde ' + nf(vm.maxCoin) + ' olabilir.' : 'Artırırsanız yeni sınır yüzde ' + nf(vm.up) + ' olur. Bu, riski artırır. Son onayı "Kararlar" bölümünde verirsiniz.'}</p><p class="small soft" id="ca-down">Azaltırsanız yeni sınır yüzde ${nf(vm.down)} olur. Bu hemen uygulanır.</p>`)}
${part('izin', 'Alım izni', vm.lockText, [
    vm.userLock ? null : ui.Button({ label: 'Alımı dondur', act: 'lock', arg: vm.id }),
    vm.locked ? ui.Button({ label: 'Alımı yeniden aç', act: 'unlock', arg: vm.id }) : null])}
${vm.black ? part('kara', 'Kara liste', vm.black.listed ? 'Bu coin kara listede. Freqtrade bu coini almaz.' : 'Freqtrade kara listedeki coini almaz. Açık işlem varsa işlem sürer. Kayıt Freqtrade yeniden başlayınca silinir.', [vm.black.listed ? ui.Button({ label: 'Kara listeden çıkar', act: 'kara-cikar', arg: vm.black.pair, dialog: true }) : ui.Button({ label: 'Kara listeye al', act: 'kara-al', arg: vm.id })]) : vm.live ? part('kara', 'Kara liste', 'Kara liste okunamadı.', []) : ''}` });
}

function coinView(ctx, id) {
  const vm = new CoinViewModel(ctx.model, id), back = ['coinler', 'Coinler'];
  if (!vm.found) return html`${ui.PageHeader({ title: 'Coin bulunamadı', back })}<p>Bu coin portföyde yok.</p>`;
  const price = ui.Section({ id: 'c1', title: 'Canlı fiyat', body: priceBody(ctx) });
  const state = ui.Section({ id: 'c2', title: "IKA'daki durum", body: html`<p class="small soft">${ctx.s.live ? "Bu bölümdeki sayılar işlem sunucusundan okunur." : "Bu bölümdeki sayılar örnek veridir."}</p>${ui.FactList({ items: vm.facts })}` });
  const head = html`${ui.PageHeader({ title: vm.name + ' (' + vm.id + ')', back })}<div class="t-coin-head">${ui.CoinSymbol({ id: vm.id })}<p>${vm.status}</p></div>
<p class="t-big" data-coin-deger>${nf(vm.value)} <span class="unit">USDT</span></p>${vm.res.gain == null ? '' : html`<p class="o-bugun" data-coin-sonuc><span class="o-bugun-sayi ${vm.res.gain ? 'gain' : 'loss'}">${vm.res.money || vm.res.chip}</span><span class="soft">Açık işlemin sonucu. ${vm.res.result}</span></p>`}`;
  return ctx.wide ? html`${head}${ui.Grid({ kind: 'main', items: [[state, price], [coinActions(vm)]] })}` : html`${head}${state}${price}${coinActions(vm)}`;
}

const priceBody = ctx => html`<p class="small soft">Bu fiyat Binance'in herkese açık fiyatıdır. ${ctx.s.live ? 'Coin değerleri işlem sunucusundan okunur.' : 'Panelin kuralları ve coin değerleri örnek veriyle çalışır.'}</p><div data-gr-slot></div>${ui.Disclosure({ group: 'mum', title: 'Mum nasıl okunur?', wideOpen: true, body: html`<p>Her mum bir zaman dilimini gösterir. İçi boş mum, fiyatın o dilimde yükseldiğini gösterir. İçi dolu mum, fiyatın düştüğünü gösterir.</p>` })}${ctx.packs.note('grafik')}<p class="small soft">Grafik <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a> ile çizilir. Copyright (c) 2025 TradingView, Inc. Apache 2.0 lisansı.</p>`;

/* Fiyat sayfası: büyük grafik ve coin düğmeleri. Düğme grafiği o coine çevirir. */
function priceView(ctx, f) {
  const coins = ctx.s.coins, id = f.priceCoin(ctx), c = ctx.model.coin(id);
  // Canlı bağlantıda coin listesi boş olabilir. O zaman sayfa bunu söyler.
  if (!c) return html`${ui.PageHeader({ title: 'Fiyat', back: ctx.wide ? null : ['diger', 'Diğer'] })}<p>Listede coin yok. İşlem sunucusunun coin listesini denetleyin.</p>`;
  const pick = ui.Segmented({ act: 'fiyat-coin', label: 'Grafikteki coini seç', current: id, items: coins.map(x => [x.id, x.id]) });
  return html`${ui.PageHeader({ title: 'Fiyat', back: ctx.wide ? null : ['diger', 'Diğer'], lead: html`<p class="soft">Bir coin seçin. Grafik o coinin canlı fiyatını gösterir.</p>` })}
<div class="u-seg-scroll">${pick}</div>
${ui.Section({ id: 'fy1', title: c.name + ' (' + c.id + ') canlı fiyatı', body: html`${priceBody(ctx)}${ui.ButtonRow({ items: [ui.LinkButton({ label: c.id + ' sayfasını aç', href: '#coin/' + encodeURIComponent(c.id), variant: 'quiet' })] })}` })}`;
}

/* Telefondaki "İşlemler" penceresi. */
function menuHtml(model, id) {
  const c = model.coin(id);
  return dialogHead(esc, c.name + ' (' + c.id + ')', 'Ne yapmak istiyorsunuz?') + coinButtons(coinOps(model, c), 'com-') +
    html`<div class="u-menu u-menu-son">${ui.Button({ label: 'Vazgeç', act: 'dlg-close', variant: 'quiet' })}</div>`;
}

function sellHtml(model, id, kind) {
  const c = model.coin(id), v = model.Y.sellPreview(c, kind), live = model.live, t = c.trade;
  return dialogHead(esc, c.name + (kind === 'half' ? ' yarısı satılsın mı?' : ' tamamen satılsın mı?'), model.live ? 'Emir borsaya gerçek parayla gider. Bu iş geri alınamaz.' : 'Emir borsaya gider. Bakiye borsa yanıt verince değişir.') +
    ui.FactList({ items: [['Satılacak tutar', nf1(v.amount) + ' USDT'], !live && ['Tahmini komisyon', nf1(v.fee) + ' USDT'], ['Satıştan sonra kalan', nf1(v.left) + ' USDT']].filter(Boolean) }) +
    (live && t && t.stale ? ui.NoteBox({ body: html`<p>Güncel fiyat okunamadı. Bu tutar giriş fiyatıyla hesaplandı.</p>` }) : '') +
    (kind === 'full' && !live ? ui.NoteBox({ body: html`<p>Tamamen satışta coinin üst sınırı sıfır olur. IKA bu coini yeniden almaz.</p>` }) : '') +
    // Canlı bağlantıda onay düğmesi işlemin kimliğini ve miktarını taşır. Odak "Vazgeç" düğmesinde başlar.
    ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close', autofocus: live }), ui.Button({ label: 'Satış emrini gönder', act: 'sell-go', arg: id + ':' + kind + (live && t ? ':' + t.id + ':' + t.qty : ''), variant: 'danger', autofocus: !live })] });
}
/* Sınırı azaltmanın sonucu. Pay yeni sınırı aşarsa IKA fazlasını satar. */
function lowerPlan(model, c) {
  const cap = Math.max(0, c.cap - model.s.params.raiseStep);
  const extra = Math.round((c.value - model.total() * cap / 100) * 100) / 100;
  // Nakit bilinmiyorsa pay hesaplanamaz. O zaman satış da hesaplanmaz.
  return { cap, extra, sells: extra > 0.01 && !c.pending && model.s.cashKnown !== false };
}
function lowerHtml(model, id) {
  const c = model.coin(id), v = lowerPlan(model, c), live = !!model.s.live;
  return dialogHead(esc, c.name + ' üst sınırı azaltılsın mı?', live ? 'Coinin payı yeni sınırı aşıyor. Onaylarsanız panel fazla kısım için gerçek satış emri gönderir.' : 'Coinin payı yeni sınırı aşıyor. IKA fazla kısım için satış emri gönderir.') +
    ui.FactList({ items: [['Şimdiki sınır', 'Yüzde ' + nf(c.cap)], ['Yeni sınır', 'Yüzde ' + nf(v.cap)], ['Satılacak tutar', nf1(Math.min(v.extra, c.value)) + ' USDT']] }) +
    // Canlı bağlantıda onay sınırı da taşır. Odak "Vazgeç" düğmesinde başlar.
    ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close', autofocus: live }), ui.Button({ label: 'Sınırı azalt ve fazlasını sat', act: 'lower-go', arg: live && c.trade ? [id, v.cap, c.trade.id, c.trade.qty, v.extra].join(':') : id, variant: 'danger', autofocus: !live })] });
}
function raiseHtml(model, id) {
  const { s, Y } = model, c = model.coin(id), v = Y.raiseCheck(s, id);
  return dialogHead(esc, c.name + ' üst sınırı artırılsın mı?', 'Bu birinci adımdır. İkinci adımda son onayı "Kararlar" bölümünde verirsiniz.') +
    ui.FactList({ items: [['Şimdiki sınır', 'Yüzde ' + nf(c.cap)], ['Yeni sınır', 'Yüzde ' + nf(v.newCap)], [s.live ? 'Sınırın izin verdiği ek pay' : 'IKA en çok bu kadar ek alım yapar', nf1(v.facts.extraBuy) + ' USDT'], ['Bütün sınırların toplamı', 'Yüzde ' + nf(v.facts.capSum) + '. En çok yüzde ' + nf(100 - s.params.minCash) + ' olabilir.']] }) +
    (s.live ? ui.NoteBox({ body: html`<p>Bu sınır panelin kendi kaydıdır. Freqtrade'in alım tutarını değiştirmez.</p>` }) : '') +
    ui.NoteBox({ body: html`<p><strong>${v.ok ? 'Kurallar izin veriyor.' : 'Kurallar izin vermiyor.'}</strong></p><p>${v.ok ? 'Onay hemen alım yapmaz. IKA uygun sinyali bekler.' : v.why}</p>` }) +
    ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close' }), v.ok ? ui.Button({ label: 'Son onaya gönder', act: 'raise-go', arg: id, variant: 'primary', autofocus: true }) : null] });
}

export class CoinlerFeature extends Feature {
  constructor() { super(); this.host = null; this.shown = ''; this.price = ''; }
  reset() { this.price = ''; }
  views() { return { coinler: listView, coin: coinView, fiyat: ctx => priceView(ctx, this) }; }
  // "Fiyat" sayfasındaki coin. Seçim yoksa ilk coin gösterilir.
  priceCoin(ctx) { const cs = ctx.s.coins, c = cs.find(x => x.id === this.price) || cs[0]; return c ? c.id : ''; }
  // Grafiğin göstereceği coin. Coin sayfasında o coindir. "Fiyat" sayfasında seçili coindir.
  chartCoin(ctx) { return ctx.route.view === 'coin' ? ctx.route.id : ctx.route.view === 'fiyat' ? this.priceCoin(ctx) : ''; }
  /* Grafiğin kabı sayfa yeniden çizilince kaybolmaz. Coin sayfasına taşınır. Sayfadan çıkınca canlı bağlantı durur. */
  install(app) {
    this.host = document.createElement('div'); this.host.className = 'gr-mount';
    app.hook('before', () => this.host.remove());
    app.hook('after', ctx => {
      const slot = document.querySelector('[data-gr-slot]');
      if (slot) { slot.appendChild(this.host); this.show(ctx, this.chartCoin(ctx)); }
      else if (this.shown && globalThis.IkaGrafik) globalThis.IkaGrafik.pause();
    });
  }
  show(ctx, id) {
    ctx.packs.load('grafik', () => {
      if (this.chartCoin(ctx) !== id) return;
      if (!this.shown) { try { globalThis.IkaGrafik.mount(this.host, { coins: [id] }); } catch (e) { ctx.packs.setState('grafik', 'broken'); queueMicrotask(() => ctx.render(true)); return; } }
      else globalThis.IkaGrafik.refresh({ coins: [id] });
      this.shown = id;
    }, 'göster');
  }
  retry() { this.shown = ''; if (globalThis.IkaGrafik && globalThis.IkaGrafik.destroy) try { globalThis.IkaGrafik.destroy(); } catch (e) { /* bozuk dosya */ } }
  actions() {
    const lowerNow = (ctx, a) => {
      const { s, E } = ctx, c = ctx.model.coin(a), v = lowerPlan(ctx.model, c);
      c.cap = v.cap; s.pv++;
      E.log(s, '-', c.id + ' üst sınırı yüzde ' + nf(c.cap) + ' oldu.', 'Siz');
      if (v.sells) E.systemSell(s, c, 'K11', v.extra >= c.value ? null : v.extra);
      ctx.dialog.close(); ctx.render(true); ctx.toast(c.id + ' üst sınırı yüzde ' + nf(c.cap) + ' oldu.' + (v.sells ? ' Fazla kısım için satış emri gitti.' : ''));
    };
    // Listede her coinin kendi düğmesi vardır. Odak aynı coinin düğmesine döner. Telefonda düğme yoksa "İşlemler" düğmesine döner.
    const at = (act, id) => 'main [data-act="' + act + '"][data-arg="' + CSS.escape(id) + '"], main [data-act="coin-menu"][data-arg="' + CSS.escape(id) + '"]';
    return {
      'fiyat-coin': (a, el, ctx) => { this.price = a; ctx.render(true); },
      'coin-menu': (a, el, ctx) => ctx.dialog.show(menuHtml(ctx.model, a), el),
      sell: (a, el, ctx) => { const [id, kind] = a.split(':'); ctx.dialog.show(sellHtml(ctx.model, id, kind), el); },
      'sell-go': (a, el, ctx) => {
        const [id, kind] = a.split(':'), res = ctx.E.userSell(ctx.s, id, kind); ctx.dialog.close(); ctx.render(false);
        ctx.toast(res.ok ? 'Satış emri ' + res.order.id + ' gönderildi. Durumu "Geçmiş" bölümündeki "Emirler" listesinde görün.' : res.msg);
      },
      raise: (a, el, ctx) => ctx.dialog.show(raiseHtml(ctx.model, a), el),
      'raise-go': (a, el, ctx) => {
        const { s, E } = ctx, c = ctx.model.coin(a), res = E.evaluate(s, 'CAP_RAISE', E.capFacts(s, a, c.cap + s.params.raiseStep));
        ctx.dialog.close(); ctx.render(false); ctx.toast(res.message); if (res.win === 'K16') ctx.navigate('#kararlar');
      },
      // Satış doğmayacaksa sınır hemen azalır. Satış doğacaksa önce onay penceresi açılır.
      lower: (a, el, ctx) => { if (lowerPlan(ctx.model, ctx.model.coin(a)).sells) ctx.dialog.show(lowerHtml(ctx.model, a), el); else lowerNow(ctx, a); },
      'lower-go': (a, el, ctx) => lowerNow(ctx, a),
      lock: (a, el, ctx) => {
        const { s, E } = ctx, c = ctx.model.coin(a); E.lockCoin(c, 'user'); c.why = 'Alımı siz dondurdunuz.'; E.log(s, '-', c.id + ' için alımı siz dondurdunuz.', 'Siz');
        ctx.dialog.close(); ctx.render(true); ctx.focusIn(at('unlock', a)); ctx.toast(c.id + ' için alım donduruldu.');
      },
      unlock: (a, el, ctx) => {
        const { s, E, Y } = ctx, why = Y.userRiskBlock(s); if (why) { ctx.toast(why); return; }
        const c = ctx.model.coin(a); E.unlockCoin(c, ['user', 'K12', 'rule']); ctx.dialog.close();
        if (c.lock) { ctx.render(true); ctx.focusIn(at('unlock', a)); ctx.toast('Bir kilit daha sürüyor. ' + Y.lockReasons(c) + ' Bu kilit kendi süresi dolunca açılır.'); return; }
        c.why = 'Alım izni açık. IKA uygun sinyali bekliyor.'; E.log(s, '-', c.id + ' için alım yeniden açıldı.', 'Siz');
        ctx.render(true); ctx.focusIn(at('lock', a)); ctx.toast(c.id + ' için alım yeniden açıldı.');
      },
    };
  }
}
