/* Sonuç parçası: kapanan işlemler, toplam kâr ve zarar, coin başına sonuç.
   Veri yalnız canlı bağlantıda vardır ve işlem sunucusundan okunur. Panel bu sayıları hesaplamaz.
   "Durum" ve "Geçmiş" sayfaları aynı görünüm modelini kullanır. */
import { html } from '../../core/html.js';
import { nf1 } from '../../core/format.js';
import * as ui from '../../ui/index.js';

// Kâr ve zarar sözle yazılır. Artı ve eksi işareti kullanılmaz.
const money = v => (v === 0 ? 'Kâr ya da zarar yok' : nf1(Math.abs(v)) + ' USDT ' + (v > 0 ? 'kâr' : 'zarar'));
const REASON = {
  stop_loss: 'Koruyucu satış çalıştı.', stoploss_on_exchange: 'Koruyucu satış çalıştı.', trailing_stop_loss: 'İzleyen koruyucu satış çalıştı.',
  roi: 'Kâr hedefine ulaştı.', exit_signal: 'Strateji satış işareti verdi.', force_exit: 'Elle satıldı.', emergency_exit: 'Acil satış yapıldı.',
};

export class SonucViewModel {
  constructor(model) {
    const s = model.s;
    this.live = !!s.live; if (!this.live) return;
    const ps = s.profitSum;
    this.sum = ps ? ps.closed : null;
    this.gain = ps ? (ps.closed > 0 ? true : ps.closed < 0 ? false : null) : null;
    this.sumText = ps ? (ps.closed === 0 ? 'Kapanan işlemlerin toplamı sıfır.' : 'Kapanan işlemlerin toplamı ' + money(ps.closed) + '.') : 'Toplam kâr ve zarar okunamadı.';
    this.countText = ps && ps.count != null ? ps.count + ' işlem kapandı.' + (ps.win != null && ps.loss != null && ps.count > 0 ? ' ' + ps.win + ' işlem kârla, ' + ps.loss + ' işlem zararla kapandı.' : '') : '';
    this.closed = s.closed ? s.closed.map(t => ({
      key: 't' + t.id, coin: t.coin, when: t.when, gain: t.profit > 0 ? true : t.profit < 0 ? false : null,
      result: money(t.profit) + '.' + (t.pct != null && t.profit !== 0 ? ' Yüzde ' + nf1(Math.abs(t.pct)) + '.' : ''),
      reason: REASON[t.reason] || (t.reason ? 'Neden: ' + t.reason + '.' : 'Neden bilinmiyor.'),
    })) : null;
    this.perf = s.perf ? s.perf.map(p => ({ coin: p.coin, gain: p.profit > 0 ? true : p.profit < 0 ? false : null, text: (p.count != null ? p.count + ' işlem kapandı. ' : '') + 'Toplam ' + money(p.profit) + '.' })) : null;
  }
}

const tone = (g, t) => (g == null ? html`<span>${t}</span>` : html`<span class="${g ? 'gain' : 'loss'}">${t}</span>`);

// "Durum" sayfasındaki özet. Coin başına sonuç telefonda kapalı gruptur.
export function sonucSummary(vm, wide) {
  const perf = vm.perf == null ? html`<p class="small soft">Coin başına sonuç okunamadı.</p>`
    : vm.perf.length ? html`<ul class="t-facts">${vm.perf.map(p => html`<li><span class="k">${ui.CoinName({ id: p.coin, text: p.coin })}</span>${tone(p.gain, p.text)}</li>`)}</ul>` : html`<p class="small soft">Henüz kapanan işlem yok.</p>`;
  return html`<p class="t-answer">${tone(vm.gain, vm.sumText)}</p>${vm.countText ? html`<p class="small soft">${vm.countText}</p>` : ''}
<p class="small soft">Bu sayılar işlem sunucusundan okunur. Açık işlemler bu toplama girmez.</p>
${wide ? html`<div class="t-act" data-group="coin-sonuc"><h3>Coin başına sonuç</h3>${perf}</div>` : ui.Disclosure({ group: 'coin-sonuc', title: 'Coin başına sonuç', body: perf })}
${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Kapanan işlemleri gör', href: '#gecmis', act: 'hist-tab', arg: 'islem' })] })}`;
}

// "Geçmiş" sayfasındaki liste.
export function closedBody(vm, wide) {
  const note = html`<p class="small soft">Liste son 50 kapanan işlemi gösterir. Liste işlem sunucusundan okunur.</p>`;
  const empty = vm.closed == null ? 'Kapanan işlemler okunamadı.' : 'Henüz kapanan işlem yok.';
  const table = vm.closed && vm.closed.length ? ui.DataTable({
    caption: 'Kapanan işlemler', rows: vm.closed, rowKey: t => t.key,
    columns: [
      { label: 'Coin', cell: t => ui.CoinName({ id: t.coin, text: t.coin }) },
      { label: 'Kapanış', cell: t => t.when },
      { label: 'Sonuç', cell: t => tone(t.gain, t.result) },
      { label: 'Neden kapandı', cell: t => t.reason },
    ],
    card: t => html`${ui.CoinName({ id: t.coin, text: html`<span class="t-row-title">${t.coin}</span>` })}${tone(t.gain, t.result)}<span class="small soft">${t.when} günü kapandı. ${t.reason}</span>`,
  }) : '';
  if (wide) return ui.Section({ id: 'gc4', title: 'Kapanan işlemler', cls: 'u-flush', body: html`<div class="u-table-tools">${note}${table ? '' : html`<p>${empty}</p>`}</div>${table}` });
  return table ? html`${note}${table}` : ui.Section({ body: html`<p>${empty}</p>` });
}
