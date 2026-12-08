/* Dönem özeti: bugün, hafta, 14 gün ve 28 gün.
   Günlük sonuç Freqtrade'in günlük özetinden gelir. Coin sonucu kapanan işlemlerden hesaplanır.
   Gün UTC saatiyle gece yarısında başlar, çünkü Freqtrade günü böyle sayar.
   Okunamayan veri null kalır. Bu dosya sıfır uydurmaz. */
export const PERIODS = [['1', 'Bugün'], ['7', 'Hafta'], ['14', '14 gün'], ['28', '28 gün']];
export const GUN_MS = 86400000;
export const gunBasi = now => Math.floor(now / GUN_MS) * GUN_MS;
const r2 = n => Math.round(n * 100) / 100;

/* days: en yeni gün başta, { abs, count }. closed: { coin, profit, at }. n: gün sayısı. */
export function donemOzet(days, closed, n, now) {
  const b0 = gunBasi(now), from = b0 - (n - 1) * GUN_MS;
  const list = Array.isArray(days) && days.length ? days.slice(0, n) : null;
  const daily = list ? list.map((d, i) => ({ time: new Date(b0 - i * GUN_MS).toISOString().slice(0, 10), abs: d.abs, count: d.count })).reverse() : null;
  let coins = null;
  if (Array.isArray(closed)) {
    const m = new Map();
    for (const t of closed) {
      if (!(t.at >= from)) continue;
      const x = m.get(t.coin) || { coin: t.coin, abs: 0, count: 0 };
      x.abs += t.profit; x.count++; m.set(t.coin, x);
    }
    coins = [...m.values()].map(x => ({ ...x, abs: r2(x.abs) })).sort((a, b) => b.abs - a.abs);
  }
  return {
    n, daily, coins,
    abs: list ? r2(list.reduce((a, d) => a + d.abs, 0)) : null,
    count: list && list.every(d => typeof d.count === 'number') ? list.reduce((a, d) => a + d.count, 0) : null,
  };
}

/* Örnek veri. Panel borsaya bağlı değilken dönem seçimi ve grafik bu veriyle çalışır.
   Her satır: kaç gün önce, coin, sonuç. Günlük toplamlar bu işlemlerden hesaplanır. */
const ORNEK = [[0, 'BTC', 3.2], [0, 'SOL', -1.4], [1, 'ETH', 2.1], [2, 'LINK', -2.6], [2, 'BTC', 1.1], [4, 'SOL', 4.8], [5, 'ETH', -3.3], [6, 'BTC', 2.4],
  [8, 'LINK', 1.9], [9, 'SOL', -4.1], [10, 'BTC', 5.6], [12, 'ETH', 1.2], [13, 'LINK', -1.8], [15, 'BTC', -2.2], [16, 'SOL', 3.7], [18, 'ETH', 2.9],
  [19, 'BTC', -5.4], [21, 'LINK', 2.2], [22, 'SOL', 1.6], [24, 'ETH', -1.1], [25, 'BTC', 4.3], [27, 'LINK', -0.9]];
export function ornekDonem(now) {
  const b0 = gunBasi(now);
  // İşlem günün ilk dakikasında kapanmış sayılır. Böylece bugünün işlemi hiçbir saatte gelecekte kalmaz.
  const closed = ORNEK.map(([g, coin, profit]) => ({ coin, profit, at: b0 - g * GUN_MS + 60000 }));
  const days = Array.from({ length: 28 }, (_, i) => { const l = ORNEK.filter(x => x[0] === i); return { abs: r2(l.reduce((a, x) => a + x[2], 0)), count: l.length }; });
  return { days, closed };
}
