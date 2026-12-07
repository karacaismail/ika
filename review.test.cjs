// İnceleme bulguları için regresyon testleri. Kullanım: ENGINE=engine.js node --test review.test.cjs
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine;
const sim = (s, k) => E.SIMS.find(x => x.key === k).run(s);

test('1. bekleyen satış varken sistem satışı parayı iki kez saymaz', () => {
  const s = E.initialState(); const eq0 = E.total(s);
  const r = E.userSell(s, 'BTC', 'full'); sim(s, 'drawdown');
  E.exchangeReply(s, r.order.id, 'fill');
  assert.ok(E.total(s) <= eq0 + 0.01, 'toplam ' + E.total(s) + ' > ' + eq0);
});
test('2. K23, cevaplanmamış K07 sorusu varken alımı açmaz', () => {
  const s = E.initialState(); sim(s, 'exch_down'); sim(s, 'external'); sim(s, 'recovered');
  assert.notStrictEqual(s.bot, 'running');
});
test('3. K07, çözülmemiş K06 farkını gizlemez', () => {
  const s = E.initialState(); sim(s, 'balance'); sim(s, 'external');
  assert.strictEqual(s.health.balance, 'bad');
});
test('4. yeni coin onayı sınır toplamını aşamaz', () => {
  const s = E.initialState(); E.findCoin(s, 'BTC').cap = 27; E.findCoin(s, 'ETH').cap = 22; // toplam 80
  sim(s, 'candidate');
  assert.ok(!s.queue.some(q => q.ruleId === 'K14'), 'K14 sınır dolu iken öneri yaptı');
});
test('4b. sınır aşılmışken riski azaltan ayar uygulanabilir', () => {
  const s = E.initialState(); E.findCoin(s, 'ETH').cap = 25; // toplam 81 > 80
  const r = E.submitDraft(s, { ...s.params, tradeRisk: 0.3 });
  assert.ok(r.ok, r.msg);
});
test('5. K12 kilidini açmak Freqtrade kilidini (K18) açmaz', () => {
  const s = E.initialState(); sim(s, 'bad_fill'); sim(s, 'protection');
  const q = s.queue.find(x => x.ruleId === 'K12'); E.resolve(s, q, q.options[0]);
  assert.ok(E.findCoin(s, 'SOL').lock, 'SOL kilidi açıldı');
});
test('6. açık işlemi olan coinde ikinci alım işlemi ezmez', () => {
  const s = E.initialState(); sim(s, 'entry_ok'); const id = E.findCoin(s, 'LTC').trade.id;
  sim(s, 'entry_ok');
  assert.strictEqual(E.findCoin(s, 'LTC').trade.id, id);
});
test('10. ondalık basamak sınırı', () => {
  const s = E.initialState();
  assert.ok(E.validateDraft(s, { ...s.params, tradeRisk: 0.123 }).errors.length > 0);
});

test('IKA durmuşken sorunu gideren kararlar çalışır, durma sürer', () => {
  const s = E.initialState();
  E.SIMS.find(x => x.key === 'drawdown').run(s);
  E.SIMS.find(x => x.key === 'ft_silent').run(s);
  assert.equal(s.halted, true);
  const it = s.queue.find(q => q.options.some(o => o.act === 'restart_ft'));
  assert.ok(it, 'Freqtrade kararı kuyrukta olmalı');
  const msg = E.resolve(s, it, it.options.find(o => o.act === 'restart_ft'), false);
  assert.ok(!msg, 'Freqtrade yeniden başlatılabilmeli: ' + msg);
  assert.equal(s.health.ft, 'ok');
  assert.equal(s.halted, true, 'IKA durmuş kalmalı');
});
