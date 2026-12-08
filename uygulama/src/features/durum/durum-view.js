/* Durum ekranının görünümü. Yalnız görünüm modelini okur.
   Telefonda bölümler alt alta durur. Geniş ekranda üstte dört gösterge, altında iki sütun vardır. */
import { html } from '../../core/html.js';
import { nf, nf1 } from '../../core/format.js';
import * as ui from '../../ui/index.js';
import { DurumViewModel } from './durum-viewmodel.js';
import { emergencyButtons } from '../acil/index.js';
import { SonucViewModel, sonucSummary } from '../gecmis/sonuc.js';

const healthList = vm => html`<ul class="t-facts t-health">${vm.health.map(h => html`<li>${ui.StateMark({ state: h.state, word: h.word })}<span class="k">${h.glyph ? ui.glyph(h.glyph, 't-glyph') : ''}${h.label}</span><span${h.label === 'Fiyat verisi' ? html` data-age` : ''}>${h.value}</span></li>`)}</ul><p class="small soft">${vm.versions}</p>`;

const sorunlar = vm => vm.health.filter(h => h.state === 'bad' || h.state === 'warn');
const statusBody = vm => html`${ui.Answer(vm.status)}${sorunlar(vm).length ? html`<ul class="t-facts t-health" data-sorun>${sorunlar(vm).map(h => html`<li>${ui.StateMark({ state: h.state, word: h.word })}<span class="k">${h.label}</span><span>${h.value}</span></li>`)}</ul>` : ''}
${vm.stopReasons.length ? html`<ul class="t-list">${vm.stopReasons.map(t => html`<li>${t}</li>`)}</ul>` : ''}
${vm.liveStop === 'reload' ? html`<p>Freqtrade ayarını yeniden okuyor. Birkaç saniye bekleyin.</p>` : vm.liveStop ? html`<p>${vm.liveStop === 'stopped' ? 'Freqtrade durmuş. Alım ve satım yapılmıyor.' : 'Freqtrade yeni alım yapmıyor. Açık işlemler sürüyor.'}</p><p class="small soft">Bu düğme yeni alımı gerçek parayla yeniden açar.</p>${ui.ButtonRow({ items: [ui.Button({ label: vm.liveStop === 'stopped' ? "Freqtrade'i başlat" : 'Yeni alımı aç', act: 'resume' })] })}` : ''}
${vm.userStop ? html`<p>Yeni alımı siz durdurdunuz. Açık işlemler sürüyor.</p>${ui.ButtonRow({ items: [ui.Button({ label: 'Yeni alımı aç', act: 'resume' })] })}` : ''}`;

// Kartta tek iş ve en çok tek düğme vardır.
const nextBody = n => html`${ui.Answer({ tone: n.tone, text: n.text })}${n.why ? html`<p class="small soft">${n.why}</p>` : ''}${n.button ? ui.ButtonRow({ items: [n.button.href ? ui.LinkButton({ label: n.button.label, href: n.button.href, variant: 'primary' }) : ui.Button({ label: n.button.label, act: n.button.act, arg: n.button.arg, variant: 'primary' })] }) : ''}`;
const nextSection = vm => ui.Section({ id: 'd0', title: 'Şimdi yapılacak iş', cls: 'u-next', body: nextBody(vm.next) });
// Sıradaki iş bir kararsa karar kartı sayfanın ilk bölümü olur. Aynı karar iki kartta gösterilmez.
const kararOnce = vm => vm.next.key === 'karar' && vm.pending.count > 0;
const ilk = vm => (kararOnce(vm) ? ui.Section({ id: 'd2', title: 'Sizden beklenen', cls: 'u-next', body: pendingBody(vm) }) : nextSection(vm));
const beklenen = vm => (kararOnce(vm) ? '' : ui.Section({ id: 'd2', title: 'Sizden beklenen', body: pendingBody(vm) }));

const VARIANT = { 'btn-primary': 'primary', 'btn-danger': 'danger', 'btn-danger-soft': 'danger-soft', 'btn-quiet': 'quiet' };
// Her kararın seçenekleri kartta durur. Seçeneğin etkisi düğmenin altında yazar.
const pendingItem = q => html`<li class="t-act"><h3>${q.title}</h3><p class="small soft">${q.body}</p><p class="small soft">${q.timeNote}</p>${q.recheck ? html`<p class="small soft">Onay verdiğiniz anda kurallar yeniden denetlenir.</p>` : ''}<ul class="t-opts">${q.options.map(o => html`<li>${ui.Button({ label: o.label, act: 'karar', arg: q.id + '|' + o.i, variant: VARIANT[o.cls] || '', describedBy: 'dn-' + q.id + '-' + o.i })}<span class="small opt-not ${o.risk ? 'is-risk' : 'is-safe'}" id="dn-${q.id}-${o.i}">${o.note}</span></li>`)}</ul></li>`;
const pendingBody = vm => vm.pending.count ? html`${ui.Answer({ tone: 'human', text: vm.pending.count + ' karar sizi bekliyor.' })}<ul class="u-pending">${vm.pending.items.map(pendingItem)}</ul>${vm.pending.more ? html`<p class="small soft">${vm.pending.more} karar daha var.</p>` : ''}${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Kararların ayrıntısını aç', href: '#kararlar', variant: 'quiet' })] })}`
  : html`<p>Şu an sizden beklenen karar yok.</p>`;

const allocTable = vm => ui.DataTable({
  caption: 'Paranın dağılımı', rows: vm.allocation, rowKey: a => a.id,
  columns: [
    { label: 'Varlık', cell: a => ui.CoinName({ id: a.id, text: a.name }) },
    { label: 'Değer', align: 'r', cell: a => nf(a.value) + ' USDT' },
    { label: 'Pay', align: 'r', cell: a => 'Yüzde ' + nf1(a.share) },
    { label: 'Sınır', cell: a => a.capText },
  ],
  card: a => html`<span class="k">${ui.CoinName({ id: a.id, text: a.name })}</span><span>${nf(a.value)} USDT. Pay yüzde ${nf1(a.share)}.</span><span class="small soft">${a.capText}</span>`,
});
// Telefonda dağılım kısa bir listedir. Kart görünümü bu listede gereksiz bir kutu daha açar.
const allocList = vm => html`<ul class="t-facts">${vm.allocation.map(a => html`<li><span class="k">${ui.CoinName({ id: a.id, text: a.name })}</span><span>${nf(a.value)} USDT. Pay yüzde ${nf1(a.share)}.</span><span class="small soft">${a.capText}</span></li>`)}</ul>`;

const feedBody = vm => html`${ui.Feed({ items: vm.feed })}${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Bütün kaydı gör', href: '#gecmis' })] })}`;

// IKA durduysa acil bölümü çizilmez. O zaman yeniden başlatma düğmesi yukarıdadır.
const acilSection = model => { const b = emergencyButtons(model); return b ? ui.Section({ id: 'd6', title: 'Acil işlemler', body: b }) : ''; };

// Kâr ve zarar bölümü yalnız canlı bağlantıda çizilir.
const sonucSection = (model, wide) => { const sv = new SonucViewModel(model); return sv.live ? ui.Section({ id: 'd7', title: 'Kâr ve zarar', body: sonucSummary(sv, wide) }) : ''; };

function narrow(vm, model) {
  return html`${ui.PageHeader({ title: 'Durum' })}
${ilk(vm)}
${ui.Section({ id: 'd1', title: 'Her şey yolunda mı?', body: html`${statusBody(vm)}${ui.Disclosure({ group: 'sistem', title: 'Sistemin ayrıntıları', body: healthList(vm) })}` })}
${beklenen(vm)}
${acilSection(model)}
${ui.Section({ id: 'd3', title: 'Para', body: html`<p class="t-big">${nf(vm.money.total)}<span class="unit">USDT</span></p><p class="small soft">Nakit ${nf(vm.money.cash)} USDT. Nakit en az yüzde ${nf(vm.money.minCash)} olmalı.</p>${vm.money.measures.map(m => ui.Measure(m))}${ui.Disclosure({ group: 'dagilim', title: 'Paranın dağılımı', body: html`${ui.AllocationBar({ items: vm.allocation })}${allocList(vm)}` })}` })}
${sonucSection(model, false)}
${ui.Section({ id: 'd4', title: 'Son olaylar', body: feedBody(vm) })}`;
}

function wide(vm, model) {
  const m = vm.money;
  const kpis = [
    { id: 'toplam', label: 'Toplam para', value: nf(m.total), unit: 'USDT', note: 'Nakit ' + nf(m.cash) + ' USDT. Nakit payı yüzde ' + nf1(m.cashShare) + '. En az yüzde ' + nf(m.minCash) + ' olmalı.' },
    ...m.measures.map(x => ({ id: x.key, label: x.label, value: '%' + nf1(x.value), unit: '/ %' + nf1(x.limit), measure: { value: x.value, limit: x.limit }, note: (x.money ? x.money + ' ' : '') + x.note })),
  ];
  return html`${ui.PageHeader({ title: 'Durum' })}
${ilk(vm)}
${ui.Section({ id: 'd1', title: 'Her şey yolunda mı?', cls: 'u-status', body: statusBody(vm) })}
<section class="u-band" aria-labelledby="d3"><h2 id="d3" class="sr-only">Para</h2>${ui.KpiGrid({ label: 'Paranın özeti', items: kpis })}</section>
${ui.Grid({ kind: 'main', items: [
    [ui.Section({ id: 'd5', title: 'Paranın dağılımı', group: 'dagilim', body: html`${ui.AllocationBar({ items: vm.allocation })}${allocTable(vm)}` }),
      sonucSection(model, true),
      ui.Section({ id: 'd4', title: 'Son olaylar', body: feedBody(vm) })],
    [beklenen(vm),
      acilSection(model),
      ui.Disclosure({ group: 'sistem', title: 'Sistemin ayrıntıları', wideOpen: true, body: healthList(vm) })],
  ] })}`;
}

export const durumView = ctx => { const vm = new DurumViewModel(ctx.model); return ctx.wide ? wide(vm, ctx.model) : narrow(vm, ctx.model); };
