const test = require('node:test'); const assert = require('node:assert');
require('./engine.js'); const E = globalThis.IkaEngine; const { F, ALL, ANY, NOT, P } = E;
const sim = (s, k) => E.SIMS.find(x => x.key === k).run(s);
const newRule = (s, o) => ({ custom: true, isNew: true, id: 'K' + (s.ruleSeq + 1), name: 'Deneme', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', coin: null, enabled: true, ...o });

test('koruyan yeni kural onaysız uygulanır ve çalışır', () => {
  const s = E.initialState(); E.findCoin(s, 'BTC'); const d = newRule(s, { tree: ALL(F('dayLossPct', 'gte', 1), NOT(F('exchangeUp', 'eq', false))) });
  const r = E.submitRule(s, d); assert.ok(r.ok && !r.queued, r.msg);
  s.dayLossPct = 1.2; const ev = E.evaluate(s, 'DAY_LOSS');
  assert.strictEqual(ev.win, d.id); assert.strictEqual(s.bot, 'stopentry');
});
test('VEYA ve bilinmiyor üç değerli çalışır', () => {
  const s = E.initialState(); const facts = { a: null, b: true };
  E.FACTS = E.FACTS; // yok
  assert.strictEqual(E.cond(ANY(F('quoteAgeSec', 'gt', 5), F('botRunning', 'eq', true)), { quoteAgeSec: null, botRunning: true }), true);
  assert.strictEqual(E.cond(ALL(F('quoteAgeSec', 'gt', 5), F('botRunning', 'eq', true)), { quoteAgeSec: null, botRunning: true }), null);
  assert.strictEqual(E.cond(NOT(F('quoteAgeSec', 'gt', 5)), { quoteAgeSec: null }), null);
  assert.strictEqual(E.cond(F('dayLossPct', 'gte', P('dayLoss')), { dayLossPct: 2 }, s.params), true);
});
test('riski artıran kural K15 son onayına gider', () => {
  const s = E.initialState(); const d = newRule(s, { events: ['RECOVERED'], tree: F('exchangeUp', 'eq', true), act: 'resume_entry', level: 0 });
  const r = E.submitRule(s, d); assert.ok(r.queued, r.msg);
  assert.strictEqual(s.customRules.length, 0);
  const q = s.queue.find(x => x.ruleId === 'K15'); assert.ok(E.resolve(s, q, q.options[0]) === null);
  assert.strictEqual(s.customRules.length, 1); assert.strictEqual(s.rulesVersion, 2);
});
test('düzey 3 seçilen kural önce sorar, süre yok', () => {
  const s = E.initialState(); const d = newRule(s, { level: 3 }); E.submitRule(s, d);
  s.dayLossPct = 1.2; E.evaluate(s, 'DAY_LOSS');
  // K04 eşiği 2: yalnız bizim kural sağlandı
  const q = s.queue.find(x => x.ruleId === d.id); assert.ok(q); assert.strictEqual(q.timeout, null);
  assert.strictEqual(s.bot, 'running');
  E.resolve(s, q, q.options[0]); assert.strictEqual(s.bot, 'stopentry');
});
test('düzey 2: süre dolunca koruyan iş yapılır', () => {
  const s = E.initialState(); const d = newRule(s, { level: 2 }); E.submitRule(s, d);
  s.dayLossPct = 1.2; E.evaluate(s, 'DAY_LOSS'); const q = s.queue.find(x => x.ruleId === d.id);
  assert.strictEqual(q.timeout, s.params.tGeneric);
  E.resolve(s, q, E.safeOption(q), true); assert.strictEqual(s.bot, 'stopentry');
});
test('yerleşik kuralın düzeyi değişir: K04 düzey 3 iken önce sorar', () => {
  const s = E.initialState(); const b = E.ruleById('K04');
  const r = E.submitRule(s, { id: 'K04', tree: E.ruleTree(s, b, 'DAY_LOSS'), level: 3, enabled: true });
  assert.ok(r.queued, 'koruyan kuralı geciktirmek son onay ister');
  const q = s.queue.find(x => x.ruleId === 'K15'); E.resolve(s, q, q.options[0]);
  sim(s, 'day_loss'); assert.strictEqual(s.bot, 'running'); assert.ok(s.queue.some(x => x.ruleId === 'K04'));
});
test('yerleşik kuralı kapatmak son onay ister, açmak istemez', () => {
  const s = E.initialState(); const b = E.ruleById('K10'); const tree = E.ruleTree(s, b, 'ENTRY_CANCEL');
  assert.ok(E.submitRule(s, { id: 'K10', tree, level: 1, enabled: false }).queued);
  E.resolve(s, s.queue[0], s.queue[0].options[0]); assert.strictEqual(E.ruleEnabled(s, b), false);
  const r = E.submitRule(s, { id: 'K10', tree, level: 1, enabled: true }); assert.ok(r.ok && !r.queued, r.msg);
});
test('kilitli kural değiştirilemez', () => {
  const s = E.initialState(); const r = E.submitRule(s, { id: 'K19', tree: F('quoteAgeSec', 'gt', 99), level: 'E', enabled: false });
  assert.ok(!r.ok);
});
test('olayda gelmeyen bilgi ve boş grup reddedilir', () => {
  const s = E.initialState();
  assert.ok(!E.submitRule(s, newRule(s, { tree: F('stake', 'gt', 1) })).ok);
  assert.ok(!E.submitRule(s, newRule(s, { tree: ALL() })).ok);
  assert.ok(!E.submitRule(s, newRule(s, { act: 'block', level: 1 })).ok);
});
test('Engel düzeyli kural alımı engeller, onay anı olayı seçilemez', () => {
  const s = E.initialState();
  assert.equal(E.submitRule(s, newRule(s, { events: ['APPROVAL'], tree: F('dayLossPct', 'gte', 1), act: 'block', level: 'E' })).ok, false);
  const d = newRule(s, { events: ['ENTRY_SIGNAL'], tree: F('volRatio', 'gte', 0), act: 'block', level: 'E' });
  const r0 = E.submitRule(s, d); assert.ok(r0.ok && !r0.queued, r0.msg);
  const r = E.evaluate(s, 'ENTRY_SIGNAL', { coin: 'LTC', coinAllowed: true, stake: 10, volRatio: 2, stopDistPct: 3, capRoomPct: 5, cashAfterPct: 50, tradeRiskPct: 0.2 }, { dry: true });
  assert.equal(r.win, r0.id); assert.equal(r.outcome, 'block');
});
test('kural değişince bekleyen risk onayı eskir', () => {
  const s = E.initialState(); sim(s, 'candidate'); const q = s.queue[0];
  E.submitRule(s, newRule(s, {})); const m = E.resolve(s, q, q.options[0]); assert.ok(m && m.includes('eskidi'), m);
});

test('hazır kural düzenlenince kayıtta kuralın adı yazar', () => {
  const s = E.initialState(); const k = E.ruleById('K01', s);
  const r = E.submitRule(s, { id: 'K01', tree: E.ruleTree(s, k, k.events[0]), level: 3, enabled: true });
  assert.ok(r.ok);
  const text = s.events.map(e => e.text).join(' ') + ' ' + s.queue.map(q => q.body).join(' ');
  assert.ok(!/undefined/.test(text), text);
  assert.ok(text.includes(k.name));
});
