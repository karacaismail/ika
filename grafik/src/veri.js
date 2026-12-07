/* Canlı fiyat grafiğinin veri katmanı. Bu dosya ekrana dokunmaz.
   Veri Binance'in herkese açık piyasa verisi adreslerinden gelir. Anahtar ve hesap bilgisi gerekmez.
   Yanlış ya da eski veri grafiğe girmez. Arada mum eksikse grafik yeniden yüklenir. */
export const REST = 'https://data-api.binance.vision/api/v3';
export const WS = 'wss://data-stream.binance.vision/ws';
export const HISTORY = 500, MAX_BARS = 1000, STALE_MS = 15000;

export const INTERVALS = {
  '1m': { label: '1 dakika', sec: 60 },
  '1h': { label: '1 saat', sec: 3600 },
  '1d': { label: '1 gün', sec: 86400 },
};

export function symbolFor(coin) {
  const c = String(coin || '').toUpperCase();
  return /^[A-Z0-9]{2,10}$/.test(c) ? c + 'USDT' : null;
}
function checkInterval(i) { if (!Object.hasOwn(INTERVALS, i)) throw new Error('Bilinmeyen aralık: ' + i); }
export function klinesUrl(symbol, interval) { checkInterval(interval); return REST + '/klines?symbol=' + symbol + '&interval=' + interval + '&limit=' + HISTORY; }
export const pingUrl = () => REST + '/ping';
export function infoUrl(symbol) { return REST + '/exchangeInfo?symbol=' + symbol; }
export function streamUrl(symbol, interval) { checkInterval(interval); return WS + '/' + symbol.toLowerCase() + '@kline_' + interval; }

// Mum yalnız tutarlıysa kabul edilir: fiyatlar sıfırdan büyük, en yüksek ve en düşük doğru yerde.
function bar(tMs, o, h, l, c) {
  const b = { time: Math.floor(Number(tMs) / 1000), open: Number(o), high: Number(h), low: Number(l), close: Number(c) };
  const nums = [b.open, b.high, b.low, b.close];
  if (!Number.isInteger(b.time) || b.time <= 0 || !nums.every(n => Number.isFinite(n) && n > 0)) return null;
  if (b.high < Math.max(b.open, b.close, b.low) || b.low > Math.min(b.open, b.close)) return null;
  return b;
}
export function barFromRest(r) {
  return Array.isArray(r) && r.length >= 5 ? bar(r[0], r[1], r[2], r[3], r[4]) : null;
}
export function barFromStream(m, symbol, interval) {
  if (!m || m.e !== 'kline' || m.s !== symbol || !m.k || m.k.i !== interval) return null;
  const b = bar(m.k.t, m.k.o, m.k.h, m.k.l, m.k.c);
  return b ? { bar: b, closed: m.k.x === true } : null;
}

/* Yeni mum dört sonuç verir:
   update: son mum güncellenir. append: yeni mum eklenir.
   ignore: eski tarihli mesaj atlanır. gap: arada mum eksik, grafik yeniden yüklenmeli. */
export function mergeBar(bars, b, stepSec) {
  const last = bars[bars.length - 1];
  if (!last) return { op: 'append', bars: [b] };
  if (b.time === last.time) return { op: 'update', bars: [...bars.slice(0, -1), b] };
  if (b.time < last.time) return { op: 'ignore', bars };
  if (b.time > last.time + stepSec) return { op: 'gap', bars };
  const next = [...bars, b];
  return { op: 'append', bars: next.length > MAX_BARS ? next.slice(next.length - MAX_BARS) : next };
}

// Fiyatın kaç basamak gösterileceğini borsanın fiyat adımı belirler. Örneğin "0.01" adımı 2 basamaktır.
export function priceStep(tick) {
  const n = Number(tick);
  if (!/^\d+(\.\d+)?$/.test(String(tick)) || !(n > 0)) return null;
  const dec = String(tick).includes('.') ? String(tick).split('.')[1].replace(/0+$/, '').length : 0;
  return { precision: dec, minMove: Number(n.toFixed(dec)) };
}
export function pairInfo(info, symbol) {
  const p = info && Array.isArray(info.symbols) && info.symbols.find(x => x.symbol === symbol);
  if (!p) return null;
  const f = (p.filters || []).find(x => x.filterType === 'PRICE_FILTER');
  const st = f && priceStep(f.tickSize);
  return { trading: p.status === 'TRADING', precision: st ? st.precision : 2, minMove: st ? st.minMove : 0.01 };
}

export const isStale = (lastAt, now, limit = STALE_MS) => !lastAt || now - lastAt > limit;
export const backoff = attempt => Math.min(30000, 1000 * 2 ** Math.max(0, attempt));
