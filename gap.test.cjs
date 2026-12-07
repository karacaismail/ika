// Codex panelindeki eksikler: aynı olay iki kez, dürüst geçiş kapıları, motoru durdurma, kural kopyalama.
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine; const { F } = E;
const S = () => E.initialState();

/* 1. Aynı olay iki kez gelirse */
test('her olay bir kimlik alır', () => {
  const s = S(); const a = E.evaluate(s, 'DAY_LOSS'), b = E.evaluate(s, 'DAY_LOSS');
  assert.ok(a.eventId && b.eventId && a.eventId !== b.eventId);
});
test('aynı olay yeniden gelirse yeni karar oluşmaz, iş tekrar yapılmaz', () => {
  const s = S(); s.dayLossPct = 5;
  const a = E.evaluate(s, 'DAY_LOSS'); assert.equal(a.win, 'K04');
  const stops = s.stops.length, queue = s.queue.length, orders = s.orders.length;
  const b = E.redeliver(s, a.eventId);
  assert.equal(b.duplicate, true);
  assert.equal(b.ran, false);
  assert.equal(s.stops.length, stops); assert.equal(s.queue.length, queue); assert.equal(s.orders.length, orders);
  assert.ok(/Aynı olay tekrar geldi/.test(b.message), b.message);
  assert.ok(b.message.includes(a.eventId));
});
test('aynı satış olayı ikinci kez satış emri göndermez', () => {
  const s = S(); s.ddPct = 20;
  const a = E.evaluate(s, 'DRAWDOWN'); const n = s.orders.length;
  E.redeliver(s, a.eventId);
  assert.equal(s.orders.length, n);
});
test('bilinmeyen olay kimliği yeniden iletilemez', () => {
  const r = E.redeliver(S(), 'O-999');
  assert.equal(r.ok, false);
});
test('deneme ve önizleme olay kaydını kirletmez', () => {
  const s = S(); const r = E.evaluate(s, 'DAY_LOSS', {}, { dry: true });
  assert.ok(!r.eventId || !s.seenEvents[r.eventId]);
});

/* 2. Dürüst geçiş kapıları */
test('çalıştırılmamış test geçti görünmez', () => {
  assert.ok(E.GATES.every(g => g[0] !== 'ok'), 'örnek panelde hiçbir kapı geçmiş sayılmaz');
  assert.equal(E.STRATEGY_TESTED, false);
  const s = S(); assert.equal(E.evaluate(s, 'LIVE_REQUEST').outcome, 'block');
});

/* 3. Motoru durdurma */
test('açık işlem varken motor durdurulamaz', () => {
  const s = S(); const r = E.stopEngine(s);
  assert.equal(r.ok, false); assert.equal(s.halted, false);
  assert.ok(/açık işlem/i.test(r.msg), r.msg);
});
test('bekleyen emir varken motor durdurulamaz', () => {
  const s = S(); s.coins.forEach(c => { c.value = 0; c.trade = null; });
  s.orders.push({ id: 'E1', coin: 'BTC', status: 'partial', amount: 10, filled: 5 });
  assert.equal(E.stopEngine(s).ok, false);
});
test('açık işlem ve emir yoksa motor durur ve kayda girer', () => {
  const s = S(); s.coins.forEach(c => { c.value = 0; c.trade = null; });
  const r = E.stopEngine(s);
  assert.equal(r.ok, true); assert.equal(s.halted, true); assert.equal(s.bot, 'stopped');
  assert.ok(s.events[0].text.includes('Motor'));
  assert.equal(E.stopEngine(s).ok, false, 'iki kez durdurulamaz');
});

/* 4. Kural kopyalama */
test('kendi kuralınız kopyalanır, yeni kimlik alır', () => {
  const s = S();
  const a = E.submitRule(s, { custom: true, isNew: true, id: 'X', name: 'Kayıpta durdur', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', coin: null, enabled: true });
  const c = E.copyRuleDraft(s, a.id);
  assert.equal(c.custom, true); assert.equal(c.isNew, true);
  assert.notEqual(c.id, a.id); assert.equal(c.name, 'Kayıpta durdur (kopya)');
  assert.deepEqual(c.tree, F('dayLossPct', 'gte', 1)); assert.equal(c.act, 'stop_entry');
  assert.deepEqual(E.validateRule(s, c), []);
});
test('hazır kural kopyalanınca temel koşullar da gelir, iş seçilmez', () => {
  const s = S(); const c = E.copyRuleDraft(s, 'K04');
  assert.equal(c.custom, true); assert.equal(c.act, null);
  assert.equal(JSON.stringify(c.tree), JSON.stringify(E.ruleTree(s, E.ruleById('K04', s), 'DAY_LOSS')));
});
test('kilitli kural ve kendi kurallarınızın dinleyemediği olay kopyalanamaz', () => {
  const s = S();
  assert.equal(E.copyRuleDraft(s, 'K19'), null);
  assert.equal(E.copyRuleDraft(s, 'K08'), null, 'K08 borsa anahtarı olayını dinler');
});

/* İnceleme bulguları */
test('kopyalanan K17 kaydedilebilir: temel koşullar düz listeye açılır', () => {
  const s = S(); const c = E.copyRuleDraft(s, 'K17');
  assert.ok(c.tree.all && c.tree.all.every(n => !n.all), 'iç içe grup olmamalı');
  assert.deepEqual(E.validateRule(s, { ...c, act: 'stop_entry' }), []);
});
test('kullanıcının durdurduğu motor yeniden açılınca tepe değeri korunur', () => {
  const s = S(); s.coins.forEach(c => { c.value = 0; c.trade = null; }); s.ddPct = 4; const peak = s.peak;
  assert.equal(E.stopEngine(s).ok, true);
  const q = E.ask(s, 'K05', 'IKA yeniden başlatılsın mı?', 'x', [{ label: 'Yeniden başlat', act: 'resume_halt', risk: true }, { label: 'Durmuş kalsın', act: 'noop' }]) || s.queue[0];
  const item = s.queue.find(x => x.options.some(o => o.act === 'resume_halt'));
  E.resolve(s, item, item.options[0]);
  assert.equal(s.halted, false); assert.equal(s.ddPct, 4); assert.equal(s.peak, peak);
});
test('dışarıdan gelen kimlik üretilen kimlikle çakışmaz, en eski kayıt önce silinir', () => {
  const s = S();
  E.evaluate(s, 'DAY_LOSS', {}, { eventId: 'O-2' });
  const a = E.evaluate(s, 'DAY_LOSS'); const b = E.evaluate(s, 'DAY_LOSS');
  assert.notEqual(a.eventId, 'O-2'); assert.notEqual(b.eventId, 'O-2');
  E.evaluate(s, 'DAY_LOSS', {}, { eventId: '12345' });
  for (let i = 0; i < 205; i++) E.evaluate(s, 'DAY_LOSS');
  assert.ok(!s.seenEvents['O-2'], 'en eski kayıt silinmeli');
});
test('tekrar gelen olayın sonucunda seçilen kural yazmaz', () => {
  const s = S(); s.dayLossPct = 5; const a = E.evaluate(s, 'DAY_LOSS');
  const r = E.redeliver(s, a.eventId);
  assert.equal(r.win, null); assert.equal(r.firstWin, 'K04');
});
