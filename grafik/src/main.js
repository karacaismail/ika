/* Canlı fiyat grafiği. Panel bu dosyayı yalnız "Fiyat" bölümü açılınca yükler.
   Çizim: TradingView Lightweight Charts™, Apache 2.0 lisansı.
   Veri: Binance'in herkese açık piyasa verisi. Bağlantı kuralları canli.js dosyasındadır.
   Renkler panelin tokenlarından okunur. Bu dosyada sabit renk yoktur. */
import { createChart, CandlestickSeries, ColorType } from 'lightweight-charts';
import * as V from './veri.js';
import { createLive, HttpError } from './canli.js';
import { cubuk } from './cubuk.js';

const TIMEOUT_MS = 10000;
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tok = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const nfCache = new Map();
function nf(p) { if (!nfCache.has(p)) nfCache.set(p, new Intl.NumberFormat('tr-TR', { minimumFractionDigits: p, maximumFractionDigits: p })); return nfCache.get(p); }
// Grafik zamanı UTC olarak yerleştirir. Bu yüzden dakika ve saat mumları yerel saate kaydırılır.
// Sonra bütün yazılar UTC biçimiyle okunur. Günlük mum kaydırılmaz. Binance günü UTC saatine göre başlatır.
const utc = o => new Intl.DateTimeFormat('tr-TR', { ...o, timeZone: 'UTC' });
const fClock = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fTime = utc({ hour: '2-digit', minute: '2-digit' });
const fDay = utc({ day: 'numeric', month: 'short' });
const fDayTime = utc({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fDate = utc({ day: 'numeric', month: 'long', year: 'numeric' });
const fMonth = utc({ month: 'short' });
const fYear = utc({ year: 'numeric' });
const SPAN = { '1m': '1 dakikalık', '1h': '1 saatlik', '1d': '1 günlük' };

const ui = { coins: [], coin: '', interval: '1m', status: '', fit: true, hover: false, last: null };
let root = null, chart = null, series = null, live = null;
const $ = q => root.querySelector(q);
const pairName = () => (ui.coin || '-') + '/USDT';
const prec = () => (live && live.state.pair ? live.state.pair.precision : 2);
const price = n => nf(prec()).format(n) + ' USDT';
const disp = b => {
  if (ui.interval === '1d') return b;
  const off = -new Date(b.time * 1000).getTimezoneOffset() * 60;
  return { ...b, time: b.time + off };
};

/* ---------- Durum yazısı ----------
   Yazı yalnız durum değişince değişir. Böylece ekran okuyucu her fiyatta konuşmaz. */
const STATUS = {
  loading: ['', () => 'Fiyat verisi yükleniyor.'],
  ready: ['', () => 'Geçmiş fiyatlar geldi. Canlı fiyat bekleniyor.'],
  live: ['is-live', () => "Canlı. Fiyat Binance'ten geliyor."],
  closed: ['is-warn', () => "Binance'te " + pairName() + ' şu an işleme kapalı. Grafik son fiyatları gösterir.'],
  stale: ['is-warn', s => 'Veri eski. Son 15 saniyede yeni fiyat gelmedi. ' + s + ' saniye sonra yeniden bağlanılacak.'],
  sync: ['is-warn', s => 'Bazı mumlar eksik geldi. ' + s + ' saniye sonra grafik yeniden yüklenecek.'],
  retry: ['is-warn', s => 'Bağlantı koptu. ' + s + ' saniye sonra yeniden bağlanılacak.'],
  offline: ['is-bad', () => 'İnternet bağlantısı yok. Bağlantı gelince grafik kendini günceller.'],
  nopair: ['is-bad', () => "Binance'te " + pairName() + ' paritesi bulunamadı.'],
  nocoin: ['is-bad', () => 'Panelde coin yok. Grafik için önce bir coin ekleyin.'],
  error: ['is-bad', () => 'Fiyat verisi alınamadı. İnternet bağlantınızı denetleyin. Sonra "Yeniden dene" düğmesine basın.'],
};
function setStatus(k, arg) {
  const [cls, text] = STATUS[k], t = text(arg);
  if (ui.status === k + t) return;
  ui.status = k + t;
  const el = $('[data-gr-status]'); el.className = 'gr-status ' + cls; el.textContent = t;
  $('[data-gr-retry]').hidden = !(k === 'error' || k === 'nopair');
  showLast();
}

/* ---------- Ekran ---------- */
function segButtons(attr, items, cur) {
  return items.map(([k, label]) => '<button type="button" ' + attr + '="' + esc(k) + '" aria-pressed="' + (k === cur) + '">' + esc(label) + '</button>').join('');
}
function shell() {
  root.innerHTML =
    '<div class="gr">' +
      '<div class="gr-controls">' +
        '<div class="gr-pick"><span class="gr-pick-label" id="gr-coin-l">Coin</span><div class="seg" role="group" aria-labelledby="gr-coin-l" data-gr-coins></div></div>' +
        '<div class="gr-pick"><span class="gr-pick-label" id="gr-int-l">Her mum</span><div class="seg" role="group" aria-labelledby="gr-int-l" data-gr-ints>' +
          segButtons('data-gr-int', Object.entries(V.INTERVALS).map(([k, v]) => [k, v.label]), ui.interval) + '</div></div>' +
      '</div>' +
      '<div class="gr-statusrow"><p class="gr-status" role="status" tabindex="-1" data-gr-status></p><button type="button" class="btn" data-gr-retry hidden>Yeniden dene</button></div>' +
      '<div class="gr-price"><span class="gr-pair" data-gr-pair></span><strong class="gr-last" data-gr-last>-</strong><span class="soft" data-gr-time></span></div>' +
      '<dl class="gr-ohlc" data-gr-ohlc></dl>' +
      // Grafiğin içinde TradingView bağlantısı vardır. Bu yüzden kap "img" değil "figure" olur.
      '<div class="gr-chart" data-gr-chart role="figure"></div>' +
    '</div>';
  renderCoins();
}
function renderCoins() {
  const box = $('[data-gr-coins]');
  const had = box.contains(document.activeElement) ? document.activeElement.dataset.grCoin : null;
  box.innerHTML = segButtons('data-gr-coin', ui.coins.map(c => [c, c]), ui.coin);
  // Tek coin varsa seçim gerekmez. Örneğin coinin kendi sayfasında seçim düğmesi gizlenir.
  box.closest('.gr-pick').hidden = ui.coins.length < 2;
  if (had) { const b = box.querySelector('[data-gr-coin="' + CSS.escape(had) + '"]'); if (b) b.focus({ preventScroll: true }); }
}
function press(attr, cur) { root.querySelectorAll('[' + attr + ']').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === cur))); }
function labels() {
  $('[data-gr-pair]').textContent = pairName() + ' son fiyat';
  $('[data-gr-chart]').setAttribute('aria-label', pairName() + ' mum grafiği. Her mum ' + SPAN[ui.interval] + ' fiyatı gösterir. Son fiyat grafiğin üstünde yazar.');
}
// Canlı bağlantı yoksa fiyatın saati "güncel olmayabilir" uyarısıyla yazılır.
function showLast() {
  const b = ui.last, s = live && live.state;
  const fresh = ui.status.startsWith('live') || ui.status.startsWith('closed');
  $('[data-gr-last]').textContent = b ? price(b.close) : '-';
  $('[data-gr-time]').textContent = b && s && s.priceAt ? 'Saat ' + fClock.format(s.priceAt) + ' fiyatı' + (fresh ? '' : '. Fiyat güncel olmayabilir.') : '';
}
function showOhlc(b) {
  const el = $('[data-gr-ohlc]');
  if (!b) { el.innerHTML = ''; return; }
  const when = (ui.interval === '1d' ? fDate : fDayTime).format(b.time * 1000);
  const row = (k, v) => '<div><dt>' + k + '</dt><dd>' + esc(nf(prec()).format(v)) + '</dd></div>';
  el.innerHTML = '<div class="gr-when"><dt>Mum</dt><dd>' + esc(when) + (ui.interval === '1d' ? ' (UTC günü)' : '') + '</dd></div>' +
    row('Açılış', b.open) + row('En yüksek', b.high) + row('En düşük', b.low) + row('Kapanış', b.close);
}

/* ---------- Grafik ---------- */
function tickMark(t, type) {
  const d = t * 1000;
  if (type === 0) return fYear.format(d);
  if (type === 1) return fMonth.format(d);
  if (type === 2) return fDay.format(d);
  return fTime.format(d);
}
// Lisans TradingView bağlantısını ister. Bağlantı panelin adresini TradingView'e göndermez.
function tidyLogo() {
  const a = root && root.querySelector('#tv-attr-logo');
  if (a) { a.href = 'https://www.tradingview.com/'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', 'TradingView sitesi. Grafik TradingView ile çizilir.'); }
}
function makeChart() {
  const line = tok('--color-line');
  chart = createChart($('[data-gr-chart]'), {
    autoSize: true,
    layout: { background: { type: ColorType.Solid, color: tok('--color-surface') }, textColor: tok('--color-ink-soft'), fontFamily: tok('--font-family'), fontSize: 14, attributionLogo: true },
    grid: { vertLines: { color: line }, horzLines: { color: line } },
    rightPriceScale: { borderColor: line },
    timeScale: { borderColor: line, timeVisible: true, secondsVisible: false, tickMarkFormatter: tickMark },
    crosshair: { vertLine: { color: tok('--color-ink-soft'), labelBackgroundColor: tok('--color-surface-raised') }, horzLine: { color: tok('--color-ink-soft'), labelBackgroundColor: tok('--color-surface-raised') } },
    // Telefonda grafiğin üstünde yukarı ve aşağı kaydırınca sayfa kayar.
    handleScroll: { vertTouchDrag: false },
    localization: { locale: 'tr-TR', priceFormatter: p => nf(prec()).format(p), timeFormatter: t => (ui.interval === '1d' ? fDate : fDayTime).format(t * 1000) },
  });
  // Yükselen mumun içi boştur. Düşen mumun içi doludur. Böylece renk görmeden de yön anlaşılır.
  const up = tok('--color-success'), down = tok('--color-danger');
  series = chart.addSeries(CandlestickSeries, { upColor: 'transparent', downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down });
  chart.subscribeCrosshairMove(p => {
    ui.hover = !!(p && p.time !== undefined);
    const b = ui.hover && series ? p.seriesData.get(series) : null;
    showOhlc(b && 'open' in b ? b : ui.last && disp(ui.last));
  });
  tidyLogo(); requestAnimationFrame(tidyLogo);
}

/* ---------- Veri ---------- */
async function getJson(url, signal) {
  const t = new AbortController(); const tm = setTimeout(() => t.abort(), TIMEOUT_MS);
  const onAbort = () => t.abort(); signal.addEventListener('abort', onAbort);
  try {
    const r = await fetch(url, { signal: t.signal, cache: 'no-store' });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new HttpError(r.status, body);
    return body;
  } finally { clearTimeout(tm); signal.removeEventListener('abort', onAbort); }
}
function makeLive() {
  return createLive({
    WebSocket: globalThis.WebSocket, fetchJson: getJson, now: () => Date.now(), isOnline: () => navigator.onLine,
    setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: t => clearTimeout(t),
    setInterval: (f, ms) => setInterval(f, ms), clearInterval: t => clearInterval(t),
    onReset() { ui.fit = true; ui.last = null; series.setData([]); labels(); showLast(); showOhlc(null); },
    onBars(bars, p) {
      series.applyOptions({ priceFormat: { type: 'price', precision: p.precision, minMove: p.minMove } });
      series.setData(bars.map(disp)); ui.last = bars[bars.length - 1];
      if (ui.fit) {
        ui.fit = false;
        const w = $('[data-gr-chart]').clientWidth || 320, n = Math.max(30, Math.floor(w / 9));
        chart.timeScale().setVisibleLogicalRange({ from: bars.length - n, to: bars.length + 2 });
      }
      showLast(); if (!ui.hover) showOhlc(disp(ui.last));
    },
    onBar(b, op, all) {
      // Mum sınırı dolunca grafik baştan çizilir. Böylece grafikteki mum sayısı da sınırı aşmaz.
      if (all) series.setData(all.map(disp)); else series.update(disp(b));
      ui.last = b; showLast(); if (!ui.hover) showOhlc(disp(b));
    },
    onStatus: setStatus,
  });
}

/* ---------- Olaylar ---------- */
function onClick(e) {
  const c = e.target.closest('[data-gr-coin]'), i = e.target.closest('[data-gr-int]'), r = e.target.closest('[data-gr-retry]');
  if (c && c.dataset.grCoin !== ui.coin) { ui.coin = c.dataset.grCoin; press('data-gr-coin', ui.coin); live.setTarget(ui.coin, ui.interval); }
  else if (i && i.dataset.grInt !== ui.interval) { ui.interval = i.dataset.grInt; press('data-gr-int', ui.interval); live.setTarget(ui.coin, ui.interval); }
  else if (r) { $('[data-gr-status]').focus({ preventScroll: true }); live.reload(); }
}
const onOnline = () => live && live.online();
const onOffline = () => live && live.offline();
const onVisible = () => { if (!document.hidden && live) live.visible(); };

function sameList(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }
function setCoins(coins) {
  const list = (coins || []).filter(c => V.symbolFor(c));
  if (sameList(list, ui.coins)) return false;
  ui.coins = list;
  const changed = !list.includes(ui.coin);
  if (changed) ui.coin = list[0] || '';
  renderCoins(); return changed;
}

globalThis.IkaGrafik = {
  // Günlük sonuç grafiği. Fiyat grafiğinden bağımsızdır.
  cubuk,
  mount(el, opts = {}) {
    if (root) this.destroy();
    root = el; ui.coins = []; ui.coin = ''; ui.status = ''; ui.last = null;
    shell(); setCoins(opts.coins);
    makeChart(); live = makeLive();
    root.addEventListener('click', onClick);
    addEventListener('online', onOnline); addEventListener('offline', onOffline); document.addEventListener('visibilitychange', onVisible);
    live.setTarget(ui.coin, ui.interval); live.resume();
  },
  // Panel her yenilemede çağırır. Coin listesi değişmediyse yalnız duraklamış bağlantıyı açar.
  refresh(opts = {}) {
    if (!root) return;
    const changed = setCoins(opts.coins);
    if (changed) live.setTarget(ui.coin, ui.interval);
    live.resume();
  },
  // Bölümden çıkınca bağlantı kapanır. Böylece arkada veri indirilmez.
  pause() { if (live) live.pause(); },
  destroy() {
    if (!root) return;
    live.pause(); live = null; root.removeEventListener('click', onClick);
    removeEventListener('online', onOnline); removeEventListener('offline', onOffline); document.removeEventListener('visibilitychange', onVisible);
    if (chart) chart.remove(); chart = series = null; root.innerHTML = ''; root = null;
  },
  get state() { const s = live ? live.state : {}; return { coin: ui.coin, interval: ui.interval, bars: s.bars, status: ui.status, paused: s.paused, ws: s.ws }; },
};
