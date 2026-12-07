// Canlı fiyat grafiğinin veri katmanı: Binance verisi doğru okunur, yanlış veri grafiğe girmez.
import test from 'node:test'; import assert from 'node:assert';
import * as V from './grafik/src/veri.js';

const row = (t, o, h, l, c) => [t * 1000, String(o), String(h), String(l), String(c), '1', t * 1000 + 59999, '1', 1, '1', '1', '0'];
const msg = (t, c, extra = {}) => ({ e: 'kline', s: 'BTCUSDT', k: { t: t * 1000, i: '1m', o: '10', h: '12', l: '9', c: String(c), x: false, ...extra } });

test('coin adı Binance paritesine çevrilir', () => {
  assert.equal(V.symbolFor('BTC'), 'BTCUSDT');
  assert.equal(V.symbolFor('link'), 'LINKUSDT');
  assert.equal(V.symbolFor('BTC/../x'), null);
  assert.equal(V.symbolFor(''), null);
});
test('üç zaman aralığı vardır ve adları Türkçedir', () => {
  assert.deepEqual(Object.keys(V.INTERVALS), ['1m', '1h', '1d']);
  assert.equal(V.INTERVALS['1m'].sec, 60); assert.equal(V.INTERVALS['1h'].label, '1 saat');
});
test('geçmiş mum satırı okunur', () => {
  assert.deepEqual(V.barFromRest(row(600, 10, 12, 9, 11)), { time: 600, open: 10, high: 12, low: 9, close: 11 });
});
test('bozuk mum satırı reddedilir', () => {
  assert.equal(V.barFromRest(row(600, 10, 'x', 9, 11)), null);
  assert.equal(V.barFromRest(row(600, 10, 8, 9, 11)), null);      // en yüksek, kapanıştan düşük olamaz
  assert.equal(V.barFromRest(row(600, -1, 12, -2, 11)), null);     // fiyat sıfırdan büyük olmalı
  assert.equal(V.barFromRest(null), null); assert.equal(V.barFromRest([1, 2]), null);
});
test('canlı mesaj yalnız seçili parite ve aralık içinse okunur', () => {
  assert.deepEqual(V.barFromStream(msg(600, 11), 'BTCUSDT', '1m').bar, { time: 600, open: 10, high: 12, low: 9, close: 11 });
  assert.equal(V.barFromStream(msg(600, 11), 'ETHUSDT', '1m'), null);
  assert.equal(V.barFromStream(msg(600, 11), 'BTCUSDT', '1h'), null);
  assert.equal(V.barFromStream({ e: 'trade' }, 'BTCUSDT', '1m'), null);
  assert.equal(V.barFromStream(msg(600, 11, { x: true }), 'BTCUSDT', '1m').closed, true);
});
test('aynı mum güncellenir, yeni mum eklenir', () => {
  const a = [{ time: 600, open: 1, high: 2, low: 1, close: 2 }];
  const u = V.mergeBar(a, { time: 600, open: 1, high: 3, low: 1, close: 3 }, 60);
  assert.equal(u.op, 'update'); assert.equal(u.bars.length, 1); assert.equal(u.bars[0].close, 3);
  const n = V.mergeBar(u.bars, { time: 660, open: 3, high: 3, low: 3, close: 3 }, 60);
  assert.equal(n.op, 'append'); assert.equal(n.bars.length, 2);
});
test('eski tarihli mesaj grafiği bozmaz', () => {
  const a = [{ time: 600, open: 1, high: 2, low: 1, close: 2 }, { time: 660, open: 2, high: 2, low: 2, close: 2 }];
  const r = V.mergeBar(a, { time: 600, open: 9, high: 9, low: 9, close: 9 }, 60);
  assert.equal(r.op, 'ignore'); assert.equal(r.bars, a);
});
test('arada mum eksikse grafik yeniden yüklenmelidir', () => {
  const a = [{ time: 600, open: 1, high: 2, low: 1, close: 2 }];
  assert.equal(V.mergeBar(a, { time: 780, open: 1, high: 1, low: 1, close: 1 }, 60).op, 'gap');
});
test('mum sayısı sınırı aşmaz', () => {
  let bars = []; for (let i = 0; i < V.MAX_BARS + 5; i++) bars = V.mergeBar(bars, { time: 60 * (i + 1), open: 1, high: 1, low: 1, close: 1 }, 60).bars;
  assert.equal(bars.length, V.MAX_BARS); assert.equal(bars[bars.length - 1].time, 60 * (V.MAX_BARS + 5));
});
test('fiyat basamağı borsanın adımından gelir', () => {
  assert.deepEqual(V.priceStep('0.01000000'), { precision: 2, minMove: 0.01 });
  assert.deepEqual(V.priceStep('0.00100000'), { precision: 3, minMove: 0.001 });
  assert.deepEqual(V.priceStep('1.00000000'), { precision: 0, minMove: 1 });
  assert.equal(V.priceStep('x'), null); assert.equal(V.priceStep('0'), null);
});
test('parite bilgisi okunur', () => {
  const info = { symbols: [{ symbol: 'BTCUSDT', status: 'TRADING', filters: [{ filterType: 'PRICE_FILTER', tickSize: '0.01000000' }] }] };
  assert.deepEqual(V.pairInfo(info, 'BTCUSDT'), { trading: true, precision: 2, minMove: 0.01 });
  assert.equal(V.pairInfo({ symbols: [] }, 'BTCUSDT'), null);
  assert.equal(V.pairInfo({ symbols: [{ ...info.symbols[0], status: 'BREAK' }] }, 'BTCUSDT').trading, false);
});
test('15 saniye veri gelmezse veri eski sayılır', () => {
  assert.equal(V.isStale(1000, 1000 + 14999), false);
  assert.equal(V.isStale(1000, 1000 + 15001), true);
  assert.equal(V.isStale(0, 99999), true);
});
test('yeniden bağlanma beklemesi artar ama 30 saniyeyi geçmez', () => {
  assert.equal(V.backoff(0), 1000); assert.equal(V.backoff(1), 2000); assert.equal(V.backoff(10), 30000);
});
test('adresler yalnız Binance piyasa verisi adresleridir', () => {
  assert.match(V.klinesUrl('BTCUSDT', '1m'), /^https:\/\/data-api\.binance\.vision\/api\/v3\/klines\?symbol=BTCUSDT&interval=1m&limit=\d+$/);
  assert.match(V.streamUrl('BTCUSDT', '1h'), /^wss:\/\/data-stream\.binance\.vision\/ws\/btcusdt@kline_1h$/);
  assert.throws(() => V.klinesUrl('BTCUSDT', '5m'));
});
test('Binance\'e ulaşılıp ulaşılmadığı ayrı bir adresle denetlenir', () => {
  // Binance hata yanıtına tarayıcı izni koymaz. Bu yüzden "parite yok" yanıtı ağ hatası gibi görünür.
  assert.equal(V.pingUrl(), 'https://data-api.binance.vision/api/v3/ping');
});
