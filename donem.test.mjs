/* Dönem özeti: bugün, hafta, 14 gün ve 28 gün için sonuç. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { PERIODS, donemOzet, ornekDonem } from './uygulama/src/domain/donem.js';

const GUN = 86400000, NOW = Date.UTC(2026, 11, 8, 14, 0);
const days = [{ abs: 2, count: 1 }, { abs: -1.5, count: 2 }, { abs: 0, count: 0 }, { abs: 4.25, count: 3 }, ...Array.from({ length: 24 }, () => ({ abs: 1, count: 1 }))];
const closed = [{ coin: 'BTC', profit: 2, at: NOW - 3600000 }, { coin: 'ETH', profit: -1, at: NOW - GUN }, { coin: 'BTC', profit: -0.5, at: NOW - GUN }, { coin: 'SOL', profit: 4.25, at: NOW - 3 * GUN }, { coin: 'SOL', profit: 9, at: NOW - 40 * GUN }];

test('dönem: dört dönem vardır ve ilk dönem bugündür', () => {
  assert.deepEqual(PERIODS, [['1', 'Bugün'], ['7', 'Hafta'], ['14', '14 gün'], ['28', '28 gün']]);
});

test('dönem: toplam, işlem sayısı ve günlük sonuçlar seçilen gün sayısına göre hesaplanır', () => {
  const b = donemOzet(days, closed, 1, NOW);
  assert.equal(b.abs, 2); assert.equal(b.count, 1);
  assert.deepEqual(b.daily, [{ time: '2026-12-08', abs: 2, count: 1 }]);
  const h = donemOzet(days, closed, 7, NOW);
  assert.equal(h.abs, 7.75); assert.equal(h.count, 9);
  assert.equal(h.daily.length, 7);
  // Günler eskiden yeniye sıralanır. Grafik bu sırayı ister.
  assert.equal(h.daily[0].time, '2026-12-02'); assert.equal(h.daily[6].time, '2026-12-08');
  assert.equal(donemOzet(days, closed, 28, NOW).daily.length, 28);
});

test('dönem: coin sonuçları yalnız dönemin içinde kapanan işlemleri sayar', () => {
  assert.deepEqual(donemOzet(days, closed, 1, NOW).coins, [{ coin: 'BTC', abs: 2, count: 1 }]);
  assert.deepEqual(donemOzet(days, closed, 7, NOW).coins, [{ coin: 'SOL', abs: 4.25, count: 1 }, { coin: 'BTC', abs: 1.5, count: 2 }, { coin: 'ETH', abs: -1, count: 1 }]);
  // 40 gün önce kapanan işlem hiçbir döneme girmez.
  assert.equal(donemOzet(days, closed, 28, NOW).coins.find(c => c.coin === 'SOL').abs, 4.25);
});

test('dönem: okunamayan veri sıfır sayılmaz', () => {
  const y = donemOzet(null, null, 7, NOW);
  assert.equal(y.abs, null); assert.equal(y.count, null); assert.equal(y.daily, null); assert.equal(y.coins, null);
  assert.equal(donemOzet([], closed, 7, NOW).abs, null);
  // Sunucu işlem sayısını vermediyse sayı boş kalır.
  assert.equal(donemOzet([{ abs: 2, count: null }], [], 1, NOW).count, null);
});

test('dönem: örnek veri 28 gün verir ve günlük toplamlar işlemlerle tutarlıdır', () => {
  const o = ornekDonem(NOW);
  assert.equal(o.days.length, 28);
  const d = donemOzet(o.days, o.closed, 28, NOW);
  assert.equal(d.count, o.closed.length);
  assert.equal(d.abs, Math.round(o.closed.reduce((a, t) => a + t.profit, 0) * 100) / 100);
  assert.equal(Math.round(d.coins.reduce((a, c) => a + c.abs, 0) * 100) / 100, d.abs);
});
