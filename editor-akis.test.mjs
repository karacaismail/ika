// Editörün içindeki akış: kural bir örnek olayda denenir. Gerçek durum değişmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import * as A from './editor/src/akis.js';
const require = createRequire(import.meta.url);
require('./engine.js'); const E = globalThis.IkaEngine;

const withExample = s => E.RULES.filter(r => !r.locked).map(r => ({ r, ex: A.examplesFor(s, r.events) })).find(x => x.ex.length);

test('kuralın dinlediği olay için örnek bulunur ve gerçek durum değişmez', () => {
  const s = E.initialState(), snap = JSON.stringify(s);
  const hit = withExample(s);
  assert.ok(hit, 'hiçbir kural için örnek yok');
  assert.ok(hit.ex.every(x => hit.r.events.includes(x.res.ev)));
  assert.equal(JSON.stringify(s), snap, 'örnek gerçek durumu değiştirdi');
});
test('akış beş adımdır ve düzenlenen kural işaretlenir', () => {
  const s = E.initialState(), { r, ex } = withExample(s);
  const t = A.tryDraft(s, ex[0].res, E.ruleById(r.id, s));
  const st = A.steps(t.after, r.id);
  assert.deepEqual(st.map(x => x.title), ['Olay geldi', 'Koşullar denetlendi', 'Kural seçildi', 'Kararı kim verir', 'Sonuç']);
  assert.ok(st[1].rules.some(x => x.mine), 'düzenlenen kural listede yok');
});
test('kuralı kapatmak örnekte koşul sonucunu değiştirir', () => {
  const s = E.initialState(), { r, ex } = withExample(s), snap = JSON.stringify(s);
  const d = { ...E.ruleById(r.id, s), enabled: false };
  const t = A.tryDraft(s, ex[0].res, d);
  assert.deepEqual(t.errors, []);
  const c = A.compare(t.before, t.after, r.id);
  assert.equal(c.rows[0].after, 'Kural yok');
  assert.ok(c.rows[0].changed);
  assert.equal(JSON.stringify(s), snap, 'deneme gerçek durumu değiştirdi');
});
test('hatalı taslak denenmez, hata söylenir', () => {
  const s = E.initialState(), { r, ex } = withExample(s);
  const t = A.tryDraft(s, ex[0].res, { ...E.ruleById(r.id, s), level: 'X' });
  assert.equal(t.after, null);
  assert.ok(t.errors.length > 0);
});
test('kapalı kural akışta denetlenmez ve bu açıkça yazılır', () => {
  const s = E.initialState(), { r, ex } = withExample(s);
  const t = A.tryDraft(s, ex[0].res, { ...E.ruleById(r.id, s), enabled: false });
  const st = A.steps(t.after, r.id);
  assert.ok(!st[1].rules.some(x => x.mine));
  assert.ok(st[1].lines.some(l => l.includes(r.id) && l.includes('kapalı')), st[1].lines.join(' '));
});
// Örneği olan bir olay için geçerli bir yeni kullanıcı kuralı kurar.
function newRuleCase(s) {
  for (const ev of E.CUSTOM_EVENTS) {
    const ex = A.examplesFor(s, [ev]); if (!ex.length) continue;
    const f = E.factsForEvent(ev).find(k => E.FACTS[k] && E.FACTS[k][1] !== 'bool'); if (!f) continue;
    for (const act of Object.keys(E.ACTION_CATALOG)) {
      const d = { custom: true, isNew: true, id: 'X', name: 'Deneme kuralı', events: [ev], tree: E.ALL(E.F(f, 'gte', -1e9)), level: E.ACTION_CATALOG[act].levels[0], act, coin: null, enabled: true };
      if (!E.validateRule(s, d).length) return { d, ex };
    }
  }
  return null;
}
test('yeni kural karşılaştırmada ve adımlarda kendi kimliğiyle görünür', () => {
  const s = E.initialState(), c = newRuleCase(s);
  assert.ok(c, 'yeni kural için örnek bulunamadı');
  const id = A.draftId(s, c.d);
  assert.equal(id, 'K' + (s.ruleSeq + 1));
  const t = A.tryDraft(s, c.ex[0].res, c.d);
  assert.deepEqual(t.errors, []);
  const cmp = A.compare(t.before, t.after, id);
  assert.equal(cmp.rows[0].before, 'Kural yok');
  assert.equal(cmp.rows[0].after, 'Sağlandı');
  assert.ok(A.steps(t.after, id)[1].rules.some(x => x.mine), 'yeni kural adımlarda işaretlenmedi');
});
test('örneği olmayan olayda liste boştur', () => {
  assert.deepEqual(A.examplesFor(E.initialState(), ['YOK_BOYLE_OLAY']), []);
});
test('adımlar düz cümledir: kuralın adı öznedir', () => {
  const s = E.initialState(), { r, ex } = withExample(s);
  const t = A.tryDraft(s, ex[0].res, E.ruleById(r.id, s));
  const line = A.steps(t.after, r.id)[1].rules.find(x => x.mine).text;
  assert.ok(line.startsWith(E.ruleById(r.id, s).name + ' (' + r.id + ')'), line);
  assert.ok(!/, /.test(Object.values(A.STATUS).join(' ')), 'durum yazısında virgülle bağlanmış iki düşünce var');
});
