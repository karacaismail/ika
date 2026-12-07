// İkinci bağımsız incelemenin bulguları için regresyon testleri.
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine; const { F, ALL, NOT } = E;
const S = () => E.initialState();

test('B1: kilitli kural remove bayrağıyla değişmez', () => {
  for (const id of ['K15', 'K16', 'K19', 'K20', 'K22']) {
    const s = S(); const k = E.ruleById(id, s);
    for (const d of [{ id, remove: true, tree: k.tree, level: -1 }, { id, remove: true, tree: k.tree, level: 'X' }, { id, remove: true, tree: k.tree, level: k.level, enabled: false }]) {
      const r = E.submitRule(s, d);
      assert.equal(r.ok, false, id + ' ' + JSON.stringify(d.level));
    }
    assert.equal(E.effLevel(s, k), k.level); assert.equal(E.ruleEnabled(s, k), true); assert.equal(s.queue.length, 0);
  }
});
test('B1: hazır kuralda izin verilmeyen düzey reddedilir', () => {
  const s = S(); const k = E.ruleById('K02', s);
  assert.equal(E.submitRule(s, { id: 'K02', tree: E.ruleTree(s, k, k.events[0]), level: -1 }).ok, false);
  assert.equal(E.submitRule(s, { id: 'K02', tree: E.ruleTree(s, k, k.events[0]), level: 'E' }).ok, false);
});
test('B1: onay anında kilitli kural taslağı yine reddedilir', () => {
  const s = S(); const k = E.ruleById('K02', s);
  const r = E.submitRule(s, { id: 'K02', tree: E.ruleTree(s, k, k.events[0]), level: 3, enabled: false });
  assert.ok(r.queued); const it = s.queue[0];
  it.ruleDraft = { id: 'K19', remove: true, tree: E.ruleById('K19', s).tree, level: 'E', enabled: false };
  const msg = E.resolve(s, it, it.options.find(o => o.act === 'apply_rule'), false);
  assert.ok(msg); assert.equal(E.ruleEnabled(s, E.ruleById('K19', s)), true);
});
test('B1/M6: olmayan özel kural silinemez ve motor çökmez', () => {
  const s = S(); const r = E.submitRule(s, { custom: true, id: 'K99', remove: true });
  assert.equal(r.ok, false);
});
test('B2: özel kural hazır kuralın kimliğini alamaz', () => {
  const s = S();
  const r = E.submitRule(s, { custom: true, id: 'K17', name: 'x', events: ['ENTRY_SIGNAL'], tree: ALL(F('botRunning', 'eq', true)), level: 0, act: 'notify', enabled: true });
  assert.ok(!r.ok || r.id !== 'K17');
  assert.ok(!s.customRules.some(c => c.id === 'K17'));
});
test('B2: yeni özel kuralın kimliğini motor verir, çakışma olmaz', () => {
  const s = S();
  const a = E.submitRule(s, { custom: true, id: 'K24', name: 'a', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true, isNew: true });
  const c = E.submitRule(s, { custom: true, id: 'K30', name: 'yok', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true });
  assert.equal(c.ok, false, 'olmayan kural düzenlenemez');
  const b = E.submitRule(s, { custom: true, id: 'K24', name: 'b', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true, isNew: true });
  assert.ok(a.ok && b.ok); assert.notEqual(a.id, b.id);
  assert.equal(new Set(s.customRules.map(c => c.id)).size, 2);
});
test('B3: özel Engel kuralı hazır koruma kuralını gölgelemez', () => {
  const s = S();
  E.submitRule(s, { custom: true, id: 'K24', name: 'engel', events: ['STOP_MISSING'], tree: F('botRunning', 'eq', true), level: 'E', act: 'block', enabled: true, isNew: true });
  const r = E.evaluate(s, 'STOP_MISSING', { coin: 'BTC', positionOpen: true, stopMissingSec: 75 }, { dry: true });
  assert.notEqual(r.win, s.customRules[0].id, 'K01 çalışmalı, kazanan: ' + r.win);
});
test('B3: özel kural K18 korumasını gölgelemez', () => {
  const s = S();
  E.submitRule(s, { custom: true, id: 'K24', name: 'haber', events: ['PROTECTION'], tree: F('botRunning', 'eq', true), level: 1, act: 'notify', enabled: true, isNew: true });
  const r = E.evaluate(s, 'PROTECTION', { coin: 'SOL' }, { dry: true });
  if (r.trace.find(t => t.id === 'K18').result === true) assert.equal(r.win, 'K18');
});
test('M4: onay anı olayı özel kurallara açık değildir', () => {
  assert.ok(!E.CUSTOM_EVENTS.includes('APPROVAL'));
});
test('M5: tek koşullu hazır kural gruba sarılınca değişmiş sayılmaz', () => {
  const s = S(); const k = E.ruleById('K02', s); const t = E.ruleTree(s, k, k.events[0]);
  assert.equal(E.ruleChangeRisk(s, { id: 'K02', tree: ALL(t), level: k.level, enabled: true }), 'none');
  assert.equal(E.ruleChangeRisk(s, { id: 'K02', tree: ALL(NOT(NOT(t))), level: 1, enabled: true }), 'down');
});
test('M7: yalnız ad değişikliği kaydedilebilir', () => {
  const s = S();
  const a = E.submitRule(s, { custom: true, id: 'K24', name: 'a', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true, isNew: true });
  const r = E.submitRule(s, { custom: true, id: a.id, name: 'yeni ad', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true });
  assert.ok(r.ok); assert.equal(s.customRules[0].name, 'yeni ad');
});
test('M8: K15 kuyruğa almazsa "kuyrukta" denmez', () => {
  const s = S(); const k = E.ruleById('K02', s);
  s.ruleEdits.K15 = { tree: k.tree, level: 3, enabled: false }; // yapay: K15 devre dışı
  const r = E.submitRule(s, { id: 'K02', tree: E.ruleTree(s, k, k.events[0]), level: 3, enabled: true });
  assert.ok(!r.queued || s.queue.length === 1);
});
