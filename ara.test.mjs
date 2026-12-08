/* Üst şeritteki arama: sayfa, coin ve kural bulur. Tarayıcısız denenir. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
import { araSonuc } from './uygulama/src/features/ara/index.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;
const m = new IkaModel({ engine: E, helpers: Y, storage: null });
const ara = q => araSonuc(m, q);

test('arama: boş yazı sonuç vermez', () => { assert.deepEqual(ara('  '), []); });
test('arama: sayfa adıyla sayfa bulunur', () => {
  const r = ara('ayar'); assert.equal(r[0].href, '#ayarlar'); assert.equal(r[0].kind, 'Sayfa');
});
test('arama: coin kısa adıyla ve tam adıyla bulunur', () => {
  assert.ok(ara('btc').some(x => x.href === '#coin/BTC' && x.kind === 'Coin'));
  assert.ok(ara('bitcoin').some(x => x.href === '#coin/BTC'));
});
test('arama: kural numarasıyla ve adıyla bulunur', () => {
  const r = E.allRules(m.s)[0];
  assert.ok(ara(r.id).some(x => x.href === '#kural/' + r.id && x.kind === 'Kural'));
  assert.ok(ara(r.name.slice(0, 6)).some(x => x.href === '#kural/' + r.id));
});
test('arama: Türkçe büyük ve küçük harf aynı sayılır', () => {
  assert.ok(ara('GEÇMİŞ').some(x => x.href === '#gecmis'));
  assert.ok(ara('ISTANBUL').length === 0);
});
test('arama: en çok sekiz sonuç döner', () => { assert.ok(ara('k').length <= 8); });
