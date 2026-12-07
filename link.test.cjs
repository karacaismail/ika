// Görsel editör için motor: kural bağlantısı ve yanıt gelmezse yapılacak iş.
const test = require('node:test'); const assert = require('node:assert');
require('./' + (process.env.ENGINE || 'engine.js')); const E = globalThis.IkaEngine; const { F, ALL, ANY, NOT, P } = E;
const S = () => E.initialState();
const add = (s, o) => E.submitRule(s, { custom: true, isNew: true, id: 'X', name: 'Kural', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 1), level: 1, act: 'stop_entry', coin: null, enabled: true, ...o });

/* Kural bağlantısı: bir kural başka bir kuralın koşulunu alt koşul olarak kullanır. */
test('bağlı kuralın koşulu alt koşul olarak değerlendirilir', () => {
  const s = S();
  const a = add(s, { name: 'Kayıp yüksek', tree: F('dayLossPct', 'gte', 1), act: 'notify', level: 0 });
  const b = add(s, { name: 'Kayıp ve düşüş', events: ['DRAWDOWN'], tree: ALL(E.REF(a.id), F('ddPct', 'gte', 1)), act: 'stop_entry', level: 1 });
  assert.ok(a.ok && b.ok, (a.msg || '') + (b.msg || ''));
  const full = E.ruleTree(s, E.ruleById(b.id, s), 'DRAWDOWN');
  s.dayLossPct = 0.2; assert.equal(E.cond(full, E.baseFacts(s), s.params), false);
  s.dayLossPct = 1.5; assert.equal(E.cond(full, E.baseFacts(s), s.params), true);
  assert.equal(JSON.stringify(E.ruleUserTree(s, E.ruleById(b.id, s), 'DRAWDOWN')).includes('"ref"'), true, 'düzenleyici bağlantıyı görür');
});
test('bağlantı metni kuralın adını söyler', () => {
  const s = S(); const a = add(s, { name: 'Kayıp yüksek' });
  assert.ok(E.leafText(E.REF(a.id), s.params, s).includes(a.id));
  assert.ok(E.leafText(E.REF(a.id), s.params, s).includes('Kayıp yüksek'));
});
test('hazır kurala bağlanılabilir', () => {
  const s = S();
  const r = add(s, { tree: E.REF('K04') });
  assert.equal(r.ok, true, r.msg);
});
test('kural kendine ya da döngüyle bağlanamaz', () => {
  const s = S();
  const a = add(s, { name: 'A' });
  const b = add(s, { name: 'B', tree: E.REF(a.id) });
  assert.ok(b.ok);
  const rule = s.customRules.find(r => r.id === a.id);
  const errs = E.validateRule(s, { ...rule, custom: true, isNew: false, tree: E.REF(b.id) });
  assert.ok(errs.some(e => /döngü/i.test(e)), errs.join());
  const self = E.validateRule(s, { ...rule, custom: true, isNew: false, tree: E.REF(a.id) });
  assert.ok(self.some(e => /kendine/i.test(e)), self.join());
});
test('olmayan kurala bağlanılamaz, bağlı kural silinemez', () => {
  const s = S();
  assert.ok(E.validateRule(s, { custom: true, isNew: true, id: 'K99', name: 'x', events: ['DAY_LOSS'], tree: E.REF('K77'), level: 1, act: 'stop_entry', enabled: true }).some(e => /bulunamadı/.test(e)));
  const a = add(s, { name: 'A' }); add(s, { name: 'B', tree: E.REF(a.id) });
  const del = E.submitRule(s, { custom: true, id: a.id, remove: true });
  assert.equal(del.ok, false); assert.ok(/bağlı/.test(del.msg), del.msg);
});
test('bağlı kuralın bilgisi bu olayda gelmiyorsa uyarı verilir', () => {
  const s = S();
  const errs = E.validateRule(s, { custom: true, isNew: true, id: 'K99', name: 'x', events: ['DAY_LOSS'], tree: E.REF('K17'), level: 1, act: 'stop_entry', enabled: true });
  assert.ok(errs.some(e => /bu olayda gelmez/.test(e)), errs.join());
});
test('kural bağlantıları listelenir', () => {
  const s = S(); const a = add(s, { name: 'A' }); const b = add(s, { name: 'B', tree: ANY(E.REF(a.id), E.REF('K04')) });
  assert.deepEqual(E.ruleLinks(s, b.id).uses.sort(), [a.id, 'K04'].sort());
  assert.deepEqual(E.ruleLinks(s, a.id).usedBy, [b.id]);
});
test('bağlantı bir parça sayılır ve kayıttan geri yüklenir', () => {
  const s = S(); const a = add(s, { name: 'A' }); add(s, { name: 'B', tree: NOT(E.REF(a.id)) });
  assert.equal(E.treeParts(NOT(E.REF(a.id))), 1);
  const t = S(); const r = E.importRules(t, JSON.parse(JSON.stringify(E.exportRules(s))));
  assert.equal(r.dropped, 0); assert.equal(t.customRules.length, 2);
});

/* Yanıt gelmezse yapılacak iş */
test('koruyan kuralda yanıt gelmezse varsayılan iş yapılır', () => {
  const s = S(); const a = add(s, { level: 2 });
  s.dayLossPct = 1.5; E.evaluate(s, 'DAY_LOSS');
  const q = s.queue.find(x => x.ruleId === a.id);
  assert.equal(E.safeOption(q).act, 'run_rule');
  assert.equal(q.timeout, s.params.tGeneric);
});
test('yanıt gelmezse "yapma" seçilebilir ve kendi süresi verilebilir', () => {
  const s = S(); const a = add(s, { level: 2, timeoutAct: 'skip', timeoutMin: 45 });
  assert.ok(a.ok, a.msg);
  s.dayLossPct = 1.5; E.evaluate(s, 'DAY_LOSS');
  const q = s.queue.find(x => x.ruleId === a.id);
  assert.equal(E.safeOption(q).act, 'noop'); assert.equal(q.timeout, 45);
});
test('riski artıran kuralda yanıt gelmezse iş yapılamaz', () => {
  const s = S();
  const errs = E.validateRule(s, { custom: true, isNew: true, id: 'K99', name: 'x', events: ['RECOVERED'], tree: F('dayLossPct', 'gte', 0), level: 2, act: 'resume_entry', enabled: true, timeoutAct: 'run' });
  assert.ok(errs.some(e => /yanıt gelmezse/i.test(e)), errs.join());
  assert.ok(E.validateRule(s, { custom: true, isNew: true, id: 'K99', name: 'x', events: ['DAY_LOSS'], tree: F('dayLossPct', 'gte', 0), level: 2, act: 'stop_entry', enabled: true, timeoutMin: 0 }).some(e => /dakika/.test(e)));
});
test('yanıt gelmezse işi yapmaktan vazgeçmek riski artırır', () => {
  const s = S(); const a = add(s, { level: 2 });
  const rule = s.customRules.find(r => r.id === a.id);
  assert.equal(E.ruleChangeRisk(s, { ...rule, custom: true, isNew: false, timeoutAct: 'skip' }), 'up');
  assert.equal(E.ruleChangeRisk(s, { ...rule, custom: true, isNew: false, timeoutMin: 90 }), 'up', 'koruma gecikir');
  assert.equal(E.ruleChangeRisk(s, { ...rule, custom: true, isNew: false, timeoutMin: 10 }), 'down');
});
