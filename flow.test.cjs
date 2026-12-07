// Karar akışı açıklaması için testler.
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine; const { F } = E;
const run = (s, k) => { const b = s.lastEval; E.SIMS.find(x => x.key === k).run(s); return s.lastEval !== b ? s.lastEval : null; };
const S = () => E.initialState();

test('tek kural: IKA karar verir ve nedeni yazılır', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'day_loss'));
  assert.equal(x.win, 'K04'); assert.equal(x.who, 'ika'); assert.equal(x.level, 1);
  assert.ok(x.selection.reason.includes('K04'));
  assert.ok(x.whyLevel.length >= 1);
  assert.equal(x.rules.find(r => r.id === 'K04').status, 'win');
});
test('iki kural sağlanınca öncelik açıklanır', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'entry_dayloss'));
  assert.equal(x.win, 'K04');
  const k17 = x.rules.find(r => r.id === 'K17');
  assert.equal(k17.status, 'met-lower');
  assert.ok(/önceli/i.test(x.selection.reason), x.selection.reason);
  assert.equal(x.rules[0].id, 'K04', 'seçilen kural listede ilk sırada');
});
test('hiçbir kural sağlanmazsa risk olayı engellenir, kimse karar vermez', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'entry_lowvol'));
  assert.equal(x.win, null); assert.equal(x.who, 'none'); assert.equal(x.outcome, 'block');
  const k17 = x.rules.find(r => r.id === 'K17');
  assert.equal(k17.status, 'unmet');
  assert.ok(k17.failing.length >= 1);
  for (const f of k17.failing) assert.notEqual(E.cond(f, x.facts, s.params), true);
  assert.ok(k17.failing.some(f => f.field === 'volRatio'));
});
test('bilinmeyen veri: engel kuralı seçilir', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'entry_nodata'));
  assert.equal(x.win, 'K19'); assert.equal(x.rules.find(r => r.id === 'K19').status, 'blocker');
  assert.equal(x.who, 'none'); assert.ok(/bilinm/i.test(x.selection.reason));
});
test('düzey 2: size sorulur, süre ve güvenli seçenek yazılır', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'ft_silent'));
  assert.equal(x.who, 'user'); assert.equal(x.level, 2);
  assert.ok(x.timeout > 0); assert.ok(x.safe && x.safe.length);
});
test('düzey 3 ama kural hemen çalışır (K05): IKA yapar, sonraki adım sizde', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'drawdown'));
  assert.equal(x.who, 'ika-then-user'); assert.equal(x.level, 3);
  assert.equal(x.timeout, null); assert.equal(x.asks.length, 0);
});
test('soru oluşunca kim: siz, süre ve güvenli seçenek sorudan gelir', () => {
  const s = S(); const r = run(s, 'candidate'); const x = E.explainDecision(s, r);
  assert.equal(x.who, 'user'); assert.equal(x.asks.length, 1);
  assert.equal(x.asks[0].id, s.queue[0].id); assert.equal(x.safe, E.safeOption(s.queue[0]).label);
});
test('K01 düzey 2 yapılınca güvenli seçenek sorudakiyle aynıdır', () => {
  const s = S(); const k = E.ruleById('K01', s); s.ruleEdits.K01 = { tree: k.tree, level: 2, enabled: true };
  const x = E.explainDecision(s, run(s, 'stop_missing'));
  assert.equal(x.who, 'user'); assert.equal(x.asks.length, 1);
  assert.equal(x.safe, E.safeOption(s.queue[0]).label);
});
test('geçmiş olay o anki ayar ve kural bilgisiyle açıklanır', () => {
  const s = S(); const r = run(s, 'day_loss');
  s.params.dayLoss = 4.5; s.params.t02 = 99;
  const x = E.explainDecision(s, r);
  assert.equal(x.params.dayLoss, 2); assert.equal(x.rules.find(q => q.id === 'K04').status, 'win');
  assert.equal(E.cond(x.rules.find(q => q.id === 'K04').tree, x.facts, x.params), true);
});
test('silinen özel kural geçmiş açıklamada adıyla kalır', () => {
  const s = S();
  const a = E.submitRule(s, { custom: true, isNew: true, id: 'x', name: 'Erken uyarı', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', enabled: true });
  s.dayLossPct = 1.2; const r = E.evaluate(s, 'DAY_LOSS');
  s.customRules = [];
  const x = E.explainDecision(s, r);
  assert.equal(x.win, a.id); assert.equal(x.winName, 'Erken uyarı'); assert.ok(x.selection.reason.includes(a.id));
});
test('bilinmeyen kuralda yalnız bilinmeyen koşullar listelenir', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'entry_nodata'));
  for (const r of x.rules.filter(q => q.status === 'unknown')) for (const f of r.failing) assert.equal(E.cond(f, x.facts, x.params), null);
});
test('engel seçilince sağlanan sayısı ve sıra engeli içerir', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'entry_nodata'));
  assert.ok(x.order.some(o => o.id === 'K19'));
});
test('siz düzeyi değiştirdiyseniz neden olarak yazılır', () => {
  const s = S(); const k = E.ruleById('K04', s);
  s.ruleEdits.K04 = { tree: k.tree, level: 3, enabled: true };
  const x = E.explainDecision(s, run(s, 'day_loss'));
  assert.equal(x.who, 'user'); assert.ok(x.whyLevel.some(w => /siz/i.test(w) && /1/.test(w)), x.whyLevel.join(' | '));
});
test('sizin kuralınız kazanırsa neden olarak yazılır', () => {
  const s = S();
  E.submitRule(s, { custom: true, isNew: true, id: 'x', name: 'Erken uyarı', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 3, act: 'stop_entry', enabled: true });
  s.dayLossPct = 1.2; const x = E.explainDecision(s, E.evaluate(s, 'DAY_LOSS', {}, { dry: true }));
  assert.equal(x.win, 'K24'); assert.equal(x.who, 'user');
  assert.ok(x.whyLevel.some(w => /siz yazdınız/i.test(w)));
  assert.equal(x.rules.find(r => r.id === 'K04').status, 'unmet');
});
test('kilitli engel kuralı: neden kilit olarak yazılır', () => {
  const s = S(); const x = E.explainDecision(s, run(s, 'delete_record'));
  assert.equal(x.level, 'E'); assert.ok(x.whyLevel.some(w => /kilitli/i.test(w)));
});
test('değerlendirme yoksa açıklama boş döner', () => {
  assert.equal(E.explainDecision(S(), null), null);
});
