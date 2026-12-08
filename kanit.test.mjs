/* Alım kuralının geçmiş denemesi. Özet doğrulanır ve yalın cümleye çevrilir. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { kanitOku, kanitMetin } from './uygulama/src/domain/kanit.js';

const OZET = { v: 1, at: Date.UTC(2026, 11, 8, 9), from: Date.UTC(2023, 1, 1), to: Date.UTC(2026, 11, 1), pairs: ['BTC/USDT', 'ETH/USDT', 'BNB/USDT'], trades: 78, wins: 50, losses: 28,
  avgPct: -0.22, totalUsdt: -3.33, stakeUsdt: 20, startUsdt: 1000, marketPct: 79.92, ddPct: 1.54, stopN: 17, stopUsdt: -27.5 };

test('kanıt: geçerli özet okunur, bozuk özet boş döner', () => {
  assert.deepEqual(kanitOku(JSON.stringify(OZET)), OZET);
  assert.deepEqual(kanitOku(OZET), OZET);
  assert.equal(kanitOku(null), null);
  assert.equal(kanitOku('bozuk'), null);
  assert.equal(kanitOku({ ...OZET, v: 2 }), null);
  assert.equal(kanitOku({ ...OZET, trades: 'çok' }), null);
  assert.equal(kanitOku({ ...OZET, wins: 60, losses: 28 }), null, 'kazanan ve kaybeden toplamı alım sayısını aşamaz');
  assert.equal(kanitOku({ ...OZET, pairs: ['<b>'] }), null);
  assert.equal(kanitOku({ ...OZET, to: OZET.from }), null);
  // Tanınmayan alan panele geçmez.
  assert.equal('gizli' in kanitOku({ ...OZET, gizli: 1 }), false);
});

test('kanıt: zarar eden kural açıkça "kazandırmadı" diye yazılır', () => {
  const m = kanitMetin(OZET);
  assert.equal(m.sonuc, 'kotu');
  assert.match(m.baslik, /kazandırmadı/);
  const t = m.satirlar.join(' ');
  assert.match(t, /1 Şubat 2023 Çarşamba/); assert.match(t, /1 Aralık 2026 Salı/);
  assert.match(t, /78 alım/); assert.match(t, /50 alım kazandı/); assert.match(t, /28 alım kaybetti/);
  assert.match(t, /3,33 USDT zarar/); assert.match(t, /yüzde 0,22 zarar/); assert.match(t, /yüzde 79,92 kazanç/);
  assert.match(t, /17 alım koruyucu satışla kapandı/);
  assert.match(t, /Geçmiş sonuç geleceği göstermez/);
});

test('kanıt: kazanan kural söz vermeden yazılır, alımsız deneme sonuç sayılmaz', () => {
  const iyi = kanitMetin({ ...OZET, avgPct: 0.8, totalUsdt: 12.5, marketPct: -10 });
  assert.equal(iyi.sonuc, 'iyi'); assert.match(iyi.baslik, /kazandırdı/); assert.doesNotMatch(iyi.baslik, /kazandırmadı/);
  assert.match(iyi.satirlar.join(' '), /12,5 USDT kazanç/); assert.match(iyi.satirlar.join(' '), /yüzde 10 zarar/);
  // Kural kazandı ama bekleyen daha çok kazandı. Bu da açıkça yazılır.
  const geri = kanitMetin({ ...OZET, avgPct: 0.8, totalUsdt: 12.5, marketPct: 79.92 });
  assert.equal(geri.sonuc, 'geri'); assert.match(geri.baslik, /bekleyen/);
  const bos = kanitMetin({ ...OZET, trades: 0, wins: 0, losses: 0, avgPct: 0, totalUsdt: 0, stopN: 0, stopUsdt: 0 });
  assert.equal(bos.sonuc, 'yok'); assert.match(bos.baslik, /hiç alım yapmadı/);
  assert.equal(kanitMetin(null).sonuc, 'yok');
});
