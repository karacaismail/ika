// Codex panelinden alınan dört koruma: çelişen kural, kilitli temel koşul, ağaç sınırı, tarayıcıda saklama.
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine; const { F, ALL, ANY, NOT, P } = E;
const S = () => E.initialState();
// Çelişki yaratan kural son onaya gider. Yardımcı bu onayı verir.
const custom = (s, name, level, act = 'stop_entry', tree = F('dayLossPct', 'gte', 0)) => {
  const r = E.submitRule(s, { custom: true, isNew: true, id: 'X', name, events: ['DAY_LOSS'], tree, level, act, coin: null, enabled: true });
  if (r.ok && r.queued) {
    const q = s.queue.find(x => x.ruleId === 'K15'); const o = q.options.find(z => z.act === 'apply_rule');
    assert.equal(E.resolve(s, q, o), null);
    const made = s.customRules.find(z => z.name === name); return { ok: !!made, queued: true, id: made && made.id };
  }
  return r;
};

/* 1. Çelişen kurallar */
test('aynı öncelikte farklı karar sahibi: hiçbir kural çalışmaz, akış çelişkiyi yazar', () => {
  const s = S();
  const a = custom(s, 'IKA yapsın', 1), b = custom(s, 'Ben karar vereyim', 3);
  assert.ok(a.ok && b.ok);
  const before = s.bot;
  const r = E.evaluate(s, 'DAY_LOSS');
  assert.equal(r.win, null);
  assert.deepEqual([...r.conflict].sort(), [a.id, b.id].sort());
  assert.equal(s.bot, before, 'çelişkide iş yapılmamalı');
  const x = E.explainDecision(s, r);
  assert.equal(x.who, 'none');
  assert.ok(/çeliş/i.test(x.selection.reason), x.selection.reason);
  assert.equal(x.rules.filter(z => z.status === 'conflict').length, 2);
});
test('çelişki önceliği daha yüksek bir kural varsa önemsizdir', () => {
  const s = S(); s.dayLossPct = 5;          // K04 sağlanır, önceliği 3
  custom(s, 'IKA yapsın', 1); custom(s, 'Ben karar vereyim', 3);
  const r = E.evaluate(s, 'DAY_LOSS');
  assert.equal(r.win, 'K04'); assert.ok(!r.conflict || !r.conflict.length);
});
test('aynı öncelik ve aynı karar sahibi: kimlik sırası seçer ve açıklama bunu söyler', () => {
  const s = S();
  const a = custom(s, 'Birinci', 1), b = custom(s, 'İkinci', 1);
  const r = E.evaluate(s, 'DAY_LOSS'); const x = E.explainDecision(s, r);
  assert.equal(r.win, a.id);
  assert.ok(/aynı öncelik/i.test(x.selection.reason) && /kimlik/i.test(x.selection.reason), x.selection.reason);
  assert.ok(!/önceliği en yüksekti/.test(x.selection.reason));
});
test('kaydetmeden önce çelişki uyarısı verilir', () => {
  const s = S(); const a = custom(s, 'IKA yapsın', 1);
  const w = E.ruleConflicts(s, { custom: true, isNew: true, id: 'X', name: 'Ben', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 0), level: 3, act: 'stop_entry', coin: null, enabled: true });
  assert.deepEqual(w, [a.id]);
});

/* 2. Kilitli temel koşullar */
test('K17 risk sınırları kural düzenlenince de kalır', () => {
  const s = S();
  const r = E.submitRule(s, { id: 'K17', tree: F('volRatio', 'gte', 0), level: 0, enabled: true });
  assert.equal(r.ok, true);
  const full = JSON.stringify(E.ruleTree(s, E.ruleById('K17', s), 'ENTRY_SIGNAL'));
  for (const f of ['tradeRiskPct', 'openRiskPct', 'cashAfterPct', 'stopDistPct', 'capRoomPct', 'coinAllowed', 'botRunning']) assert.ok(full.includes(f), f + ' kalmalı');
});
test('düzenleyici yalnız düzenlenebilir kısmı görür, temel koşullar ayrı listelenir', () => {
  const s = S(), k17 = E.ruleById('K17', s);
  const user = JSON.stringify(E.ruleUserTree(s, k17, 'ENTRY_SIGNAL'));
  assert.ok(user.includes('volRatio') && !user.includes('tradeRiskPct'));
  assert.ok(E.ruleCore(k17).length >= 7);
  assert.ok(E.ruleCore(E.ruleById('K23', s)).length >= 4);
});
test('temel koşulu olan kuralda düzenlenebilir kısım boş kalabilir', () => {
  const s = S();
  const errs = E.validateRule(s, { id: 'K23', tree: ALL(), level: 1, enabled: true });
  assert.deepEqual(errs, []);
});
test('riski artıran kendi kuralınız da temel koşulları alır', () => {
  const s = S();
  const r = E.submitRule(s, { custom: true, isNew: true, id: 'X', name: 'Aç', events: ['RECOVERED'], tree: F('dayLossPct', 'gte', 0), level: 3, act: 'resume_entry', coin: null, enabled: true });
  assert.ok(r.ok && r.queued, 'riski artıran kural son onaya gider');
  const rule = E.materializeDraft({ custom: true, id: 'K99', name: 'Aç', events: ['RECOVERED'], tree: F('dayLossPct', 'gte', 0), level: 3, act: 'resume_entry', coin: null, enabled: true });
  const full = JSON.stringify(E.ruleTree(s, rule, 'RECOVERED'));
  for (const f of ['exchangeUp', 'quoteAgeSec', 'unknownOrders']) assert.ok(full.includes(f), f + ' kalmalı');
});

/* 3. Ağaç sınırı */
test('24 parçadan büyük ağaç reddedilir', () => {
  const s = S();
  const big = ALL(...Array.from({ length: 24 }, () => F('volRatio', 'gte', 1)));   // 24 koşul + 1 grup = 25
  assert.ok(E.validateRule(s, { id: 'K17', tree: big, level: 0, enabled: true }).some(e => /24/.test(e)));
  const ok = ALL(...Array.from({ length: 23 }, () => F('volRatio', 'gte', 1)));
  assert.deepEqual(E.validateRule(s, { id: 'K17', tree: ok, level: 0, enabled: true }), []);
});
test('4 katmandan derin ağaç reddedilir', () => {
  const s = S(), leaf = F('volRatio', 'gte', 1);
  const d5 = ALL(ANY(ALL(ANY(ALL(leaf, leaf), leaf), leaf), leaf), leaf);
  assert.ok(E.validateRule(s, { id: 'K17', tree: d5, level: 0, enabled: true }).some(e => /4 katman/.test(e)));
  const d4 = ALL(ANY(ALL(ANY(leaf, leaf), leaf), leaf), leaf);
  assert.deepEqual(E.validateRule(s, { id: 'K17', tree: d4, level: 0, enabled: true }), []);
});

/* 4. Tarayıcıda saklama */
test('kurallar dışa aktarılır ve yeni durumda geri yüklenir', () => {
  const s = S(); const a = custom(s, 'Kayıpta durdur', 1);
  E.submitRule(s, { id: 'K04', tree: E.ruleUserTree(s, E.ruleById('K04', s), 'DAY_LOSS'), level: 0, enabled: true });
  const data = JSON.parse(JSON.stringify(E.exportRules(s)));
  const t = S(); const r = E.importRules(t, data);
  assert.equal(r.dropped, 0);
  assert.ok(t.customRules.some(z => z.id === a.id && z.name === 'Kayıpta durdur'));
  assert.equal(E.effLevel(t, E.ruleById('K04', t)), 0);
  assert.ok(t.ruleSeq >= s.ruleSeq);
});
test('bozuk ya da kilitli kayıt yüklenmez', () => {
  const t = S();
  const r = E.importRules(t, { v: 1, ruleSeq: 30, rulesVersion: 2,
    customRules: [{ id: 'K04', name: 'Hazır kimlik', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 0), level: 1, act: 'stop_entry', coin: null, enabled: true },
      { id: 'K40', name: '', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 0), level: 1, act: 'stop_entry', coin: null, enabled: true },
      { id: 'K41', name: 'Geçerli', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 0), level: 1, act: 'stop_entry', coin: null, enabled: true }],
    ruleEdits: { K19: { tree: F('quoteAgeSec', 'gt', 9999), level: 'E', enabled: false }, K04: { tree: F('dayLossPct', 'gte', 'x'), level: 1, enabled: true } } });
  assert.equal(r.dropped, 4);
  assert.deepEqual(t.customRules.map(z => z.id), ['K41']);
  assert.equal(E.ruleEnabled(t, E.ruleById('K19', t)), true, 'kilitli kural kayıttan değişmemeli');
  assert.equal(E.importRules(S(), 'çöp').ok, false);
});

/* İnceleme bulguları */
test('yeni çelişki yaratan değişiklik "riski azaltır" sayılmaz, son onaya gider', () => {
  const s = S();
  const k = E.submitRule(s, { custom: true, isNew: true, id: 'X', name: 'Kayıpta sat', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1.5), level: 1, act: 'sell_all', coin: null, enabled: true });
  assert.ok(k.ok && !k.queued);
  const n = E.submitRule(s, { custom: true, isNew: true, id: 'X', name: 'Yalnız haber', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1.5), level: 0, act: 'notify', coin: null, enabled: true });
  assert.ok(n.ok && n.queued, 'koruyan kuralı susturan çelişki son onaya gitmeli');
  assert.ok(!s.customRules.some(r => r.name === 'Yalnız haber'));
});
test('düzey değişikliği yeni çelişki yaratıyorsa son onaya gider', () => {
  const s = S();
  const a = custom(s, 'Birinci', 1); const b = custom(s, 'İkinci', 1);
  const rule = s.customRules.find(r => r.id === b.id);
  const r = E.submitRule(s, { ...rule, custom: true, isNew: false, level: 0 });
  assert.ok(r.ok && r.queued, 'koruyan kuralın düzeyini düşürmek çelişki yaratıyor');
  assert.ok(a.ok);
});
test('zaten var olan çelişki yeni değişikliği son onaya göndermez', () => {
  const s = S(); custom(s, 'IKA', 1); const b = custom(s, 'Ben', 3);
  const rule = s.customRules.find(r => r.id === b.id);
  const r = E.submitRule(s, { ...rule, custom: true, isNew: false, name: 'Ben karar veririm' });
  assert.ok(r.ok && !r.queued);
});
test('biçimi bozuk kayıt hata fırlatmaz, atlanır', () => {
  const good = { id: 'K41', name: 'Geçerli', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 0), level: 1, act: 'stop_entry', coin: null, enabled: true };
  const bad = [{ ...good, id: 'K42', name: 123 }, { ...good, id: 'K43', events: null }, { ...good, id: 'K44', tree: { all: [null] } },
    { ...good, id: 'K45', tree: { all: 5 } }, { ...good, id: 'K46', act: 'constructor' }, { ...good, id: 'K47', act: 'toString' }, null, 7];
  const t = S(); let r;
  assert.doesNotThrow(() => { r = E.importRules(t, { v: 1, customRules: [...bad, good], ruleEdits: { K04: { tree: { any: 'x' }, level: 1 }, K17: { tree: { not: null }, level: 0 } } }); });
  assert.deepEqual(t.customRules.map(z => z.id), ['K41']);
  assert.equal(r.dropped, bad.length + 2);
  assert.doesNotThrow(() => E.validateRule(S(), { custom: true, ...good, events: 'DAY_LOSS' }));
});
