// Akış içinden kural düzenleme: önizleme ve yeniden oynatma testleri.
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine; const { F, ALL, ANY, NOT, P } = E;
const run = (s, k) => { const b = s.lastEval; E.SIMS.find(x => x.key === k).run(s); return s.lastEval !== b ? s.lastEval : null; };
const S = () => E.initialState();
const k17Tree = s => E.ruleTree(s, E.ruleById('K17', s), 'ENTRY_SIGNAL');
const drop = (t, field) => ({ all: t.all.filter(n => n.field !== field) });

test('koşul çıkarılınca önizleme yeni sonucu gösterir, gerçek durum değişmez', () => {
  const s = S(); const res = run(s, 'entry_lowvol');
  const before = JSON.stringify(s);
  const p = E.previewRuleChange(s, res, { id: 'K17', tree: drop(k17Tree(s), 'volRatio'), level: 0, enabled: true });
  assert.equal(p.ok, true, (p.errors || []).join());
  assert.equal(p.x.win, 'K17'); assert.equal(p.x.who, 'ika');
  assert.equal(JSON.stringify(s), before, 'önizleme gerçek durumu değiştirmemeli');
  assert.equal(p.risk, 'up');
});
test('karar sahibi değişince önizleme "Siz karar verirsiniz" der', () => {
  const s = S(); const res = run(s, 'day_loss');
  const tree = E.ruleTree(s, E.ruleById('K04', s), 'DAY_LOSS');
  const p = E.previewRuleChange(s, res, { id: 'K04', tree, level: 2, enabled: true });
  assert.equal(p.ok, true);
  assert.equal(p.x.win, 'K04'); assert.equal(p.x.who, 'user'); assert.equal(p.x.level, 2);
  assert.ok(p.x.asks.length >= 1, 'önizlemede soru oluşmalı');
});
test('DEĞİL eklenince sonuç tersine döner', () => {
  const s = S(); const res = run(s, 'day_loss');
  const tree = E.ruleTree(s, E.ruleById('K04', s), 'DAY_LOSS');
  const p = E.previewRuleChange(s, res, { id: 'K04', tree: NOT(tree), level: 1, enabled: true });
  assert.equal(p.ok, true);
  assert.notEqual(p.x.win, 'K04');
  assert.equal(p.x.rules.find(r => r.id === 'K04').result, false);
});
test('VE yerine VEYA seçilince bir koşul yeter', () => {
  const s = S(); const res = run(s, 'entry_lowvol');
  const p = E.previewRuleChange(s, res, { id: 'K17', tree: { any: k17Tree(s).all }, level: 0, enabled: true });
  assert.equal(p.ok, true); assert.equal(p.x.win, 'K17');
});
test('kilitli kural önizlenemez', () => {
  const s = S(); const res = run(s, 'entry_nodata');
  const p = E.previewRuleChange(s, res, { id: 'K19', tree: F('quoteAgeSec', 'gt', 9999), level: 'E', enabled: true });
  assert.equal(p.ok, false); assert.ok(p.errors[0].includes('kilitli'));
});
test('boş grup önizlenmez, hata yazılır', () => {
  const s = S(); const res = run(s, 'day_loss');
  const p = E.previewRuleChange(s, res, { id: 'K04', tree: ALL(F('dayLossPct', 'gte', P('dayLoss')), ANY()), level: 1, enabled: true });
  assert.equal(p.ok, false); assert.ok(p.errors.some(e => /Boş grup/.test(e)));
});
test('değişiklik yoksa önizleme ilk sonucu verir', () => {
  const s = S(); const res = run(s, 'entry_dayloss');
  const x0 = E.explainDecision(s, res);
  const p = E.previewRuleChange(s, res, { id: 'K17', tree: E.ruleUserTree(s, E.ruleById('K17', s), 'ENTRY_SIGNAL'), level: 0, enabled: true });
  assert.equal(p.ok, true); assert.equal(p.risk, 'none');
  assert.equal(p.x.win, x0.win); assert.equal(p.x.who, x0.who);
});
test('yeniden oynatma olayın o anki bilgilerini ve ayarlarını kullanır', () => {
  const s = S(); const res = run(s, 'day_loss');
  s.params.dayLoss = 50;               // ayar sonradan değişti
  const r = E.replayDecision(s, res);
  assert.equal(r.x.win, 'K04', 'o anki ayarla K04 yine seçilmeli');
  assert.equal(r.x.params.dayLoss, res.params.dayLoss);
  assert.equal(s.params.dayLoss, 50);
});
test('kendi kuralınız akıştan düzenlenebilir', () => {
  const s = S();
  const add = E.submitRule(s, { custom: true, isNew: true, id: 'X', name: 'Kayıpta durdur', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 99), level: 1, act: 'stop_entry', coin: null, enabled: true });
  assert.equal(add.ok, true);
  const res = run(s, 'day_loss');
  const p = E.previewRuleChange(s, res, { custom: true, isNew: false, id: add.id, name: 'Kayıpta durdur', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 0), level: 1, act: 'stop_entry', coin: null, enabled: true });
  assert.equal(p.ok, true);
  assert.equal(p.x.rules.find(r => r.id === add.id).result, true);
});
test('kural örnekten sonra değişirse karşılaştırmanın temeli bugünkü kuraldır', () => {
  const s = S(); const res = run(s, 'day_loss');
  const tree = E.ruleTree(s, E.ruleById('K04', s), 'DAY_LOSS');
  const r = E.submitRule(s, { id: 'K04', tree, level: 0, enabled: true });   // koruyan kural daha erken: risk azalır
  assert.equal(r.ok, true); assert.equal(r.queued, false);
  const base = E.replayDecision(s, res).x;
  assert.equal(base.level, 0, 'temel bugünkü düzeyi göstermeli');
  const p = E.previewRuleChange(s, res, { id: 'K04', tree, level: 0, enabled: true });
  assert.equal(p.risk, 'none');
  assert.equal(p.x.level, base.level); assert.equal(p.x.who, base.who); assert.equal(p.x.win, base.win);
});
