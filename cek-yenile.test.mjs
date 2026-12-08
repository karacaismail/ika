/* Aşağı çekince yenileme: hareketin hesabı tarayıcısız denenir. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { PULL_MIN, PULL_MAX, pullStep } from './uygulama/src/services/cek-yenile.js';

test('çek yenile: sayfa en üstteyken aşağı çekiş başlar, eşik geçilince bırakmak yeniler', () => {
  assert.deepEqual(pullStep({ startY: 100, y: 100, x0: 50, x: 50 }), { shift: 0, ready: false, on: false });
  const az = pullStep({ startY: 100, y: 160, x0: 50, x: 52 });
  assert.equal(az.on, true); assert.equal(az.ready, false); assert.ok(az.shift > 0 && az.shift < 60, 'gösterge parmaktan yavaş iner');
  const cok = pullStep({ startY: 100, y: 100 + PULL_MIN * 2 + 10, x0: 50, x: 50 });
  assert.equal(cok.ready, true);
  // Gösterge sınırdan öteye inmez.
  assert.equal(pullStep({ startY: 0, y: 5000, x0: 0, x: 0 }).shift, PULL_MAX);
});

test('çek yenile: yukarı kaydırma ve yana kaydırma yenileme saymaz', () => {
  assert.equal(pullStep({ startY: 300, y: 100, x0: 50, x: 50 }).on, false);
  // Yana hareket dikey hareketten büyükse bu bir yana kaydırmadır.
  const yan = pullStep({ startY: 100, y: 400, x0: 50, x: 500 });
  assert.equal(yan.on, false); assert.equal(yan.ready, false);
});
