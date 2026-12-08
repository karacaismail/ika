/* Günlük sonuç grafiği. "Özet" sayfasındaki "Grafik" görünümü bu dosyayı kullanır.
   Çizim: TradingView Lightweight Charts™, Apache 2.0 lisansı.
   Her çubuk bir günün sonucudur. Kazanç ve zarar ayrı renktedir. Renkler panelin tokenlarından okunur.
   Grafik kaydırılmaz ve yakınlaştırılmaz. Böylece telefonda sayfa kaydırması bozulmaz. */
import { createChart, HistogramSeries, ColorType } from 'lightweight-charts';

const tok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const fDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const ms = t => (typeof t === 'string' ? Date.parse(t + 'T00:00:00Z') : typeof t === 'number' ? t * 1000 : Date.UTC(t.year, t.month - 1, t.day));
let host = null, chart = null, series = null;

export const cubuk = {
  show(el, { points }) {
    if (host !== el || !chart) {
      this.destroy(); host = el; el.innerHTML = '';
      const line = tok('--color-line');
      chart = createChart(el, {
        autoSize: true,
        layout: { background: { type: ColorType.Solid, color: tok('--color-surface') }, textColor: tok('--color-ink-soft'), fontFamily: tok('--font-family'), fontSize: 14, attributionLogo: true },
        grid: { vertLines: { visible: false }, horzLines: { color: line } },
        rightPriceScale: { borderColor: line },
        timeScale: { borderColor: line, fixLeftEdge: true, fixRightEdge: true, rightOffset: 0, tickMarkFormatter: t => fDay.format(ms(t)) },
        handleScroll: false, handleScale: false,
        localization: { locale: 'tr-TR', priceFormatter: p => nf.format(p), timeFormatter: t => fDate.format(ms(t)) },
      });
      series = chart.addSeries(HistogramSeries, { priceFormat: { type: 'price', precision: 2, minMove: 0.01 }, priceLineVisible: false, lastValueVisible: false });
    }
    const up = tok('--color-success'), down = tok('--color-danger');
    series.setData(points.map(p => ({ time: p.time, value: p.value, color: p.value < 0 ? down : up })));
    chart.timeScale().fitContent();
    // Kutu ölçüsü ilk çizimde bilinmeyebilir. Ölçü gelince çubuklar yeniden bütün genişliğe yayılır.
    requestAnimationFrame(() => { if (chart) chart.timeScale().fitContent(); });
  },
  destroy() { if (chart) chart.remove(); chart = series = null; if (host) host.innerHTML = ''; host = null; },
  get state() { return { on: !!chart, bars: series ? series.data().length : 0 }; },
};
