// Codex panelinden alınan güvenlik parçaları: 10 yeni değer ve sıkı kayıt denetimi.
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine; const { F, P } = E;
const S = () => E.initialState();

/* 1. On yeni değer */
const NEW = ['accountAgeSec', 'reconciled', 'coinAfterPct', 'expectedSlipPct', 'minNotionalOk', 'marketActive', 'orderPending', 'entryFailStreak', 'realizedSlipPct', 'coinEligible'];
test('on yeni değerin adı ve birimi var', () => {
  NEW.forEach(k => { assert.ok(E.FACTS[k], k + ' yok'); assert.equal(typeof E.FACTS[k][0], 'string'); assert.ok(E.FACTS[k][1]); });
});
test('hesap verisinin yaşı ve eşleşme her olayda gelir', () => {
  const f = E.baseFacts(S());
  assert.equal(typeof f.accountAgeSec, 'number'); assert.equal(f.reconciled, true);
  assert.ok(E.factsForEvent('DAY_LOSS').includes('accountAgeSec') && E.factsForEvent('DAY_LOSS').includes('reconciled'));
});
test('bakiye uyuşmazsa hesap eşleşmiş sayılmaz', () => {
  const s = S(); s.health.balance = 'bad'; assert.equal(E.baseFacts(s).reconciled, false);
});
test('alım sinyalinde beş yeni değer gelir', () => {
  const f = E.entryFacts(S(), 'LTC', 98.4, 6, 1.6);
  ['coinAfterPct', 'expectedSlipPct', 'minNotionalOk', 'marketActive', 'orderPending'].forEach(k => assert.ok(k in f, k));
  assert.equal(f.minNotionalOk, true); assert.equal(f.marketActive, true); assert.equal(f.orderPending, false);
  ['coinAfterPct', 'expectedSlipPct', 'minNotionalOk', 'marketActive', 'orderPending'].forEach(k => assert.ok(E.factsForEvent('ENTRY_SIGNAL').includes(k), k));
});
test('alımdan sonraki coin payı alım tutarını içerir', () => {
  const s = S(), f = E.entryFacts(s, 'LTC', 98.4, 6, 1.6);
  assert.ok(f.coinAfterPct > 0 && f.coinAfterPct <= s.coins.find(c => c.id === 'LTC').cap + 0.01);
});
test('bekleyen emir varsa yeni alım yapılmaz', () => {
  const s = S(); s.orders.push({ id: 'X1', coin: 'LTC', side: 'buy', status: 'open', amount: 50, filled: 0 });
  const f = E.entryFacts(s, 'LTC', 98.4, 6, 1.6); assert.equal(f.orderPending, true);
  const r = E.evaluate(s, 'ENTRY_SIGNAL', f, { dry: true }); assert.notEqual(r.win, 'K17');
});
test('borsanın en küçük emir tutarı tutmazsa alım yapılmaz', () => {
  const s = S(); const f = { ...E.entryFacts(s, 'LTC', 98.4, 6, 1.6), minNotionalOk: false };
  assert.notEqual(E.evaluate(s, 'ENTRY_SIGNAL', f, { dry: true }).win, 'K17');
});
test('parite işleme kapalıysa alım yapılmaz', () => {
  const s = S(); const f = { ...E.entryFacts(s, 'LTC', 98.4, 6, 1.6), marketActive: false };
  assert.notEqual(E.evaluate(s, 'ENTRY_SIGNAL', f, { dry: true }).win, 'K17');
});
test('normal alım örneği yeni koşullarla da çalışır', () => {
  const s = S(); assert.equal(E.evaluate(s, 'ENTRY_SIGNAL', E.entryFacts(s, 'LTC', 98.4, 6, 1.6), { dry: true }).win, 'K17');
});
test('iptal, kötü satış ve yeni coin olaylarında yeni değerler gelir', () => {
  assert.ok(E.factsForEvent('ENTRY_CANCEL').includes('entryFailStreak'));
  assert.ok(E.factsForEvent('BAD_FILL').includes('realizedSlipPct'));
  assert.ok(E.factsForEvent('NEW_COIN').includes('coinEligible'));
  assert.ok(E.factsForEvent('CAP_RAISE').includes('coinEligible'));
});
test('kendi kuralınız yeni değerleri kullanabilir', () => {
  const s = S();
  const d = { custom: true, isNew: true, id: 'K90', name: 'Kayma büyük', events: ['BAD_FILL'], tree: F('realizedSlipPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true };
  assert.deepEqual(E.validateRule(s, d), []);
});

/* 2. Sıkı kayıt denetimi */
const custom = (tree, extra = {}) => ({ custom: true, isNew: true, id: 'K91', name: 'Deneme', events: ['DAY_LOSS'], tree, level: 1, act: 'stop_entry', enabled: true, ...extra });
test('ayarın birimi bilginin birimine uymalı', () => {
  const s = S();
  assert.ok(E.validateRule(s, custom(F('dayLossPct', 'gte', P('quoteMax')))).some(e => /birim/i.test(e)));
  assert.deepEqual(E.validateRule(s, custom(F('dayLossPct', 'gte', P('dayLoss')))), []);
});
test('koşul parçasında tanınmayan alan reddedilir', () => {
  const s = S();
  assert.ok(E.validateRule(s, custom({ field: 'dayLossPct', op: 'gte', value: 1, x: 1 })).length > 0);
  assert.ok(E.validateRule(s, custom({ all: [F('dayLossPct', 'gte', 1)], extra: true })).length > 0);
});
test('grupta hem VE hem VEYA olamaz', () => {
  const s = S();
  assert.ok(E.validateRule(s, custom({ all: [F('dayLossPct', 'gte', 1)], any: [F('ddPct', 'gte', 1)] })).length > 0);
});
test('kural adı en çok 80 karakter olabilir', () => {
  const s = S();
  assert.ok(E.validateRule(s, custom(F('dayLossPct', 'gte', 1), { name: 'a'.repeat(81) })).length > 0);
});
test('coin seçimi geçerli olmalı', () => {
  const s = S();
  const d = custom(F('dayLossPct', 'gte', 1), { act: 'lock_coin', coin: 'XYZ' });
  assert.ok(E.validateRule(s, d).some(e => /coin/i.test(e)));
  assert.deepEqual(E.validateRule(s, { ...d, coin: 'BTC' }), []);
  assert.deepEqual(E.validateRule(s, { ...d, coin: '*' }), []);
});
test('bozuk kayıtlı kural yüklenmez', () => {
  const s = S();
  const r = E.importRules(s, { v: 1, customRules: [{ ...custom(F('dayLossPct', 'gte', P('quoteMax'))), id: 'K30' }], ruleEdits: {} });
  assert.equal(r.ok, true); assert.equal(r.dropped, 1); assert.equal(s.customRules.length, 0);
});
test('hazır kuralların hepsi yeni denetimden geçer', () => {
  const s = S();
  E.RULES.filter(r => !r.locked && r.tree).forEach(r => {
    const errs = E.validateRule(s, { id: r.id, tree: E.ruleUserTree(s, r, r.events[0]) || E.ALL(), level: r.level, enabled: true });
    assert.deepEqual(errs, [], r.id);
  });
});

/* 3. Açık sorunlar */
test('sorun yoksa açık sorun listesi boştur', () => { assert.deepEqual(E.openProblems(S()), []); });
test('açık sorunlar adlarıyla listelenir', () => {
  const s = S(); s.health.exch = 'bad'; s.quoteAge = 99; s.usdtPrice = 0.9;
  const names = E.openProblems(s).map(p => p.name);
  assert.ok(names.includes('Binance bağlantısı')); assert.ok(names.includes('Fiyat verisi')); assert.ok(names.includes('USDT fiyatı'));
  assert.equal(new Set(names).size, names.length);
});
test('uyarı düzeyindeki sorun da listelenir', () => {
  const s = S(); s.health.ft = 'warn'; assert.deepEqual(E.openProblems(s).map(p => p.key), ['ft']);
});

/* 4. Yüklemede veri kaybı olmaz */
test('sonradan eklenen coinin kuralı yeniden yüklemede kaybolmaz', () => {
  const s = S();
  const rec = { id: 'K30', name: 'ADA dondur', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'lock_coin', coin: 'ADA', enabled: true };
  const r = E.importRules(s, { v: 1, customRules: [rec], ruleEdits: {} });
  assert.equal(r.dropped, 0); assert.equal(s.customRules.length, 1); assert.equal(s.customRules[0].coin, 'ADA');
});
test('kaydederken portföyde olmayan coin yine reddedilir', () => {
  const s = S();
  const r = E.submitRule(s, { custom: true, isNew: true, id: 'X', name: 'ADA dondur', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'lock_coin', coin: 'ADA', enabled: true });
  assert.equal(r.ok, false);
});
test('eski kayıttaki uzun ad kısaltılır, kural kaybolmaz', () => {
  const s = S();
  const rec = { id: 'K31', name: 'a'.repeat(120), events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true };
  const r = E.importRules(s, { v: 1, customRules: [rec], ruleEdits: {} });
  assert.equal(r.dropped, 0); assert.equal(s.customRules[0].name.length, E.NAME_MAX);
});
test('sözlükte yeni sınırlar yazar', () => {
  const { buildDictionary } = require('./sozluk.cjs'); const d = buildDictionary();
  assert.equal(d.sinirlar.kuralAdi, E.NAME_MAX); assert.ok(d.sinirlar.kurallar.length >= 3);
});
