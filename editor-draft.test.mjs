// Editör taslağı: kaydedilmemiş değişiklik kaybolmaz.
import test from 'node:test'; import assert from 'node:assert';
import * as D from './editor/src/draft.js';
import * as T from './editor/src/tree.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const draft = (id, isNew = false) => ({ id, isNew, event: 'DAY_LOSS', name: 'x', st: { big: true }, model: T.fromEngine({ field: 'dayLossPct', op: 'gte', value: 1 }) });

test('taslak yazılır ve geri okunur', () => {
  const s = mem(); const d = draft('K04');
  assert.equal(D.writeDraft(s, D.draftKey(d), D.pack(d, '{"a":1}')), true);
  const r = D.readDraft(s, 'K04'); assert.ok(r); assert.equal(r.base, '{"a":1}'); assert.equal(r.d.id, 'K04');
});
test('taslak panel durumunu taşımaz', () => {
  const r = D.pack(draft('K04'), '{}'); assert.equal('st' in r.d, false);
});
test('yeni kuralın taslağı "yeni" adıyla tutulur', () => {
  assert.equal(D.draftKey(draft('X', true)), 'yeni'); assert.equal(D.draftKey(draft('K04')), 'K04');
});
test('taslak silinir', () => {
  const s = mem(); D.writeDraft(s, 'K04', D.pack(draft('K04'), '{}')); D.dropDraft(s, 'K04');
  assert.equal(D.readDraft(s, 'K04'), null);
});
test('bozuk kayıt okunmaz', () => {
  const s = mem(); s.setItem(D.DRAFT_KEY, '{bozuk'); assert.equal(D.readDraft(s, 'K04'), null);
  s.setItem(D.DRAFT_KEY, JSON.stringify({ K04: { v: 1, base: '{}', d: { event: 'DAY_LOSS', model: { seq: 1, root: { k: 'group', op: 'xor', kids: [] } } } } }));
  assert.equal(D.readDraft(s, 'K04'), null);
});
test('en yeni 10 taslak saklanır', () => {
  const s = mem();
  for (let i = 0; i < 12; i++) { const r = D.pack(draft('K' + i), '{}'); r.at = i; D.writeDraft(s, 'K' + i, r); }
  const all = JSON.parse(s.getItem(D.DRAFT_KEY)); assert.equal(Object.keys(all).length, 10);
  assert.equal(D.readDraft(s, 'K0'), null); assert.ok(D.readDraft(s, 'K11'));
});
test('tarayıcı kaydı yoksa hata vermez', () => {
  const bad = { getItem: () => { throw new Error('yok'); }, setItem: () => { throw new Error('yok'); } };
  assert.equal(D.readDraft(bad, 'K04'), null); assert.equal(D.writeDraft(bad, 'K04', D.pack(draft('K04'), '{}')), false);
});
test('kimliği bozuk ya da iki kez geçen taslak okunmaz', () => {
  const s = mem(); const d = draft('K04'); const r = D.pack(d, '{}');
  r.d.model.root.id = 'a"b'; D.writeDraft(s, 'K04', r); assert.equal(D.readDraft(s, 'K04'), null);
  const r2 = D.pack(draft('K04'), '{}'); r2.d.model.root.kids[0].id = r2.d.model.root.id; D.writeDraft(s, 'K05', r2); assert.equal(D.readDraft(s, 'K05'), null);
});
