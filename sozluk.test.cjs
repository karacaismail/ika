// Kural sözlüğü motorla aynıdır.
const test = require('node:test'); const assert = require('node:assert');
const { buildDictionary } = require('./sozluk.cjs'); const E = globalThis.IkaEngine;
const D = buildDictionary();
test('sözlükte motorun bütün olayları, değerleri, işleri ve düzeyleri var', () => {
  assert.deepEqual(D.olaylar.map(x => x.key).sort(), Object.keys(E.EVENTS).sort());
  assert.deepEqual(D.degerler.map(x => x.key).sort(), Object.keys(E.FACTS).sort());
  assert.deepEqual(D.isler.map(x => x.key).sort(), Object.keys(E.ACTION_CATALOG).sort());
  assert.equal(D.duzeyler.length, 5); assert.equal(D.ayarlar.length, E.PARAMS.length);
});
test('her değerin birimi ve geldiği yer bellidir', () => {
  D.degerler.forEach(v => { assert.ok(v.ad && v.birim, v.key); assert.ok(v.herOlayda || v.olaylar.length, v.key + ' hiçbir olayda gelmiyor'); });
});
test('olayın özel değerleri sözlükte tanımlıdır', () => {
  const keys = new Set(D.degerler.map(v => v.key));
  D.olaylar.forEach(o => o.ozelDegerler.forEach(k => assert.ok(keys.has(k), o.key + ': ' + k)));
});
test('sözlük JSON olarak yazılabilir ve değişmeden okunur', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(D)), D);
});
