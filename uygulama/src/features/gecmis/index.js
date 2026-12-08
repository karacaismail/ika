/* Geçmiş modülü: olay kaydı ve borsa emirleri.
   Geniş ekranda iki liste aynı sayfada tablodur. Emrin durumları emir listesinin altında yazar.
   Telefonda liste sekmeyle seçilir. Her kayıt ayrı bir karttır. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import { nf } from '../../core/format.js';
import * as ui from '../../ui/index.js';
import { SonucViewModel, closedBody } from './sonuc.js';

export class GecmisViewModel {
  constructor(model, tab, who) {
    const { E, Y, s } = model;
    this.tab = tab; this.who = who; this.whoList = Y.WHO; this.hasEvents = s.events.length > 0;
    this.events = Y.filterEvents(s.events, who).map((e, i) => ({ key: e.n != null ? 'e' + e.n : 'e' + i, n: e.n, time: e.time, by: e.who, who: Y.whoSentence(e.who), rule: Y.ruleSentence(e.ruleId) || '', text: e.text }));
    this.orders = s.orders.map(o => ({
      id: o.id, coin: o.coin, side: o.side === 'sell' ? 'satış' : 'alış', amount: o.amount, filled: o.filled,
      status: (E.ORDER_STATUS[o.status] || [o.status])[0], time: o.time, by: Y.whoSentence(o.by), replies: Y.orderReplies(o), waiting: o.status === 'open' || o.status === 'partial',
    }));
    this.states = model.orderStates();
  }
}

const replies = o => o.replies.length ? ui.ButtonRow({ label: o.id + ' için borsa yanıtı', items: o.replies.map(([k, t]) => ui.Button({ label: t, act: 'reply', arg: o.id + ':' + k })) }) : '';

function eventsBody(ctx, vm) {
  const table = ui.DataTable({
    caption: 'Olay kaydı', rows: vm.events, rowKey: e => e.key,
    empty: vm.hasEvents ? 'Bu süzgeçte kayıt yok.' : 'Henüz olay yok.',
    columns: [
      { label: 'Sıra', align: 'r', cell: e => e.n == null ? '' : String(e.n) },
      { label: 'Saat', cell: e => e.time },
      // Tabloda sütun başlığı soruyu sorar. Hücre tek sözle cevap verir.
      { label: 'Yapan', cell: e => e.by },
      { label: 'Kural', cell: e => e.rule },
      { label: 'Olay', cell: e => e.text },
    ],
    card: e => html`<span class="small soft">Saat ${e.time}. ${e.who}${e.rule ? ' ' + e.rule : ''}</span><span>${e.text}</span>`,
  });
  const tools = ui.Segmented({ act: 'filter', label: 'Kaydı yapana göre süz', current: vm.who, items: vm.whoList.map(w => [w, w]) });
  // İndirme düğmesi listenin altındadır. Okur önce kaydı görür, sonra dosyayı ister.
  const csv = html`<div class="u-table-tools">${ui.ButtonRow({ items: [ui.Button({ label: 'Kaydı tablo dosyası olarak indir', act: 'csv', variant: 'quiet', describedBy: 'csv-h', disabled: !vm.hasEvents })] })}
<p class="small soft" id="csv-h">Dosya CSV biçimindedir. Excel ve benzeri programlar bu dosyayı açar.</p></div>`;
  const empty = html`<p>${vm.hasEvents ? 'Bu süzgeçte kayıt yok.' : 'Henüz olay yok.'}</p>`;
  if (ctx.wide) return ui.Section({ id: 'gc1', title: 'Olay kaydı', cls: 'u-flush', body: html`<div class="u-table-tools">${tools}${vm.events.length ? '' : empty}</div>${vm.events.length ? table : ''}${csv}` });
  return html`${tools}${vm.events.length ? table : ui.Section({ body: empty })}${csv}`;
}

function ordersBody(ctx, vm) {
  const note = ctx.s.live ? html`<p class="small soft">Açık emirler işlem sunucusundan okunur.</p>` : html`<p class="small soft">Örnekte borsa yanıtını siz seçersiniz. Gerçek sistemde yanıt Binance'ten gelir.</p>`;
  const table = vm.orders.length ? ui.DataTable({
    caption: 'Emir listesi', rows: vm.orders, rowKey: o => o.id,
    columns: [
      { label: 'Emir', cell: o => o.id },
      { label: 'Coin', cell: o => ui.CoinName({ id: o.coin, text: o.coin + ' ' + o.side + ' emri' }) },
      { label: 'Tutar', align: 'r', cell: o => nf(o.amount) + ' USDT' },
      { label: 'Gerçekleşen', align: 'r', cell: o => nf(o.filled) + ' USDT' },
      { label: 'Durum', cell: o => o.status },
      { label: 'Saat', cell: o => o.time },
      { label: 'Veren', cell: o => o.by },
      { label: 'Borsa yanıtı', cell: o => o.replies.length ? replies(o) : html`<span class="soft">${o.waiting ? 'Emir borsada bekliyor.' : 'Yanıt geldi.'}</span>` },
    ],
    card: o => html`${ui.CoinName({ id: o.coin, text: html`<span class="t-row-title">${o.coin} ${o.side} emri</span>` })}<span class="small soft">Emir numarası ${o.id}. ${nf(o.amount)} USDT. Bunun ${nf(o.filled)} USDT kısmı gerçekleşti. Emrin durumu "${o.status}". Saat ${o.time}. ${o.by}</span>${replies(o)}`,
  }) : '';
  const states = html`<p>IKA borsaya emir gönderir. Emrin durumu şunlardan biridir:</p><ul class="u-terms">${vm.states.map(o => html`<li><span class="t-row-title">${o.name}</span><span>${o.text}</span></li>`)}</ul><p class="small soft">Bakiyeye yalnız gerçekleşen kısım işlenir.</p>`;
  if (ctx.wide) {
    return html`${ui.Section({ id: 'gc2', title: 'Emir listesi', cls: 'u-flush', body: html`<div class="u-table-tools">${note}${vm.orders.length ? '' : html`<p>Henüz emir yok.</p>`}</div>${table}` })}
${ui.Section({ id: 'gc3', title: 'Emrin beş durumu', group: 'emir-durum', body: states })}`;
  }
  return html`${vm.orders.length ? html`${note}${table}` : ui.Section({ body: html`<p>Henüz emir yok.</p>` })}${ui.Disclosure({ group: 'emir-durum', title: 'Emrin beş durumu', body: states })}`;
}

function view(ctx, f) {
  const vm = new GecmisViewModel(ctx.model, f.tab, f.who);
  const head = ui.PageHeader({ title: 'Geçmiş', back: ctx.wide ? null : ['diger', 'Diğer'], lead: ctx.s.live
    // Canlı bağlantıda olay listesi tarayıcıda durur. Kalıcı kayıt Freqtrade'dedir.
    ? html`<p class="soft">Bu liste panelin bu tarayıcıda sakladığı son 300 olayı gösterir.</p><p class="soft">Kalıcı kayıt Freqtrade'dedir.</p>`
    : html`<p class="soft">Her iş kaydedilir. Kayıt silinmez.</p>` });
  // Geniş ekranda iki liste aynı sayfadadır. Telefonda sekme ile seçilir.
  // Kapanan işlemler yalnız canlı bağlantıda vardır.
  const sv = new SonucViewModel(ctx.model), tab = !sv.live && vm.tab === 'islem' ? 'olay' : vm.tab;
  if (ctx.wide) return html`${head}${eventsBody(ctx, vm)}${sv.live ? closedBody(sv, true) : ''}${ordersBody(ctx, vm)}`;
  return html`${head}${ui.Segmented({ act: 'hist-tab', label: 'Geçmişi süz', current: tab, items: [['olay', 'Olaylar'], ...(sv.live ? [['islem', 'İşlemler']] : []), ['emir', 'Emirler']] })}${tab === 'olay' ? eventsBody(ctx, vm) : tab === 'islem' ? closedBody(sv, false) : ordersBody(ctx, vm)}`;
}

export class GecmisFeature extends Feature {
  constructor() { super(); this.reset(); }
  reset() { this.tab = 'olay'; this.who = 'Hepsi'; }
  views() { return { gecmis: ctx => view(ctx, this) }; }
  actions() {
    return {
      'hist-tab': (a, el, ctx) => { this.tab = a; ctx.render(true); },
      filter: (a, el, ctx) => { this.who = a; ctx.render(true); },
      reply: (a, el, ctx) => { const [id, rep] = a.split(':'); const m = ctx.E.exchangeReply(ctx.s, id, rep); ctx.render(true); ctx.toast(m); },
      csv: (a, el, ctx) => {
        const url = URL.createObjectURL(new Blob([ctx.Y.eventsCsv(ctx.s.events)], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a'); link.href = url; link.download = 'ika-olaylar.csv'; document.body.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000); ctx.toast('Kayıt dosyası hazırlandı. Dosyanın adı "ika-olaylar.csv".');
      },
    };
  }
}
