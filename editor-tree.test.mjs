// Görsel editörün ağaç işlemleri: alt koşul, üst koşul, taşıma, silme, sınırlar ve akış çizimi.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import * as T from './editor/src/tree.js';
const require = createRequire(import.meta.url);
require('./engine.js'); const E = globalThis.IkaEngine; const { F, ALL, ANY, NOT, REF } = E;
const leaf = () => F('dayLossPct', 'gte', 1);
const m0 = () => T.fromEngine(ALL(F('dayLossPct', 'gte', 2), ANY(F('ddPct', 'gte', 5), NOT(F('exchangeUp', 'eq', true))), REF('K04')));
const ids = m => T.walk(m.root).map(n => n.id);
const find = (m, pred) => T.walk(m.root).find(pred);

test('motor ağacı editöre gelir ve aynı biçimde geri döner', () => {
  const src = ALL(F('dayLossPct', 'gte', 2), ANY(F('ddPct', 'gte', 5), NOT(F('exchangeUp', 'eq', true))), REF('K04'));
  const m = T.fromEngine(src);
  assert.deepEqual(T.toEngine(m), src);
  assert.equal(new Set(ids(m)).size, ids(m).length, 'kimlikler tekil olmalı');
  const neg = find(m, n => n.field === 'exchangeUp'); assert.equal(neg.not, true);
  assert.equal(find(m, n => n.k === 'ref').ref, 'K04');
});
test('tek koşul ve boş ağaç bir grup içine alınır, geri dönüşte açılır', () => {
  const one = T.fromEngine(F('ddPct', 'gte', 5));
  assert.equal(one.root.k, 'group'); assert.deepEqual(T.toEngine(one), F('ddPct', 'gte', 5));
  const empty = T.fromEngine(ALL());
  assert.equal(empty.root.kids.length, 0); assert.deepEqual(T.toEngine(empty), ALL());
  assert.deepEqual(T.toEngine(T.fromEngine(NOT(ALL(leaf(), leaf())))), NOT(ALL(leaf(), leaf())));
});
test('alt koşul ekle: grupta yeni çocuk, tek koşulda yeni VE grubu', () => {
  const m = m0(), g = find(m, n => n.k === 'group' && n.op === 'any');
  const a = T.addSub(m, g.id, T.newLeaf(leaf()));
  assert.equal(a.ok, true); assert.equal(find(a.model, n => n.id === g.id).kids.length, 3);
  assert.equal(a.focus, find(a.model, n => n.id === g.id).kids[2].id);
  const l = find(m, n => n.field === 'dayLossPct');
  const b = T.addSub(m, l.id, T.newLeaf(F('ddPct', 'gte', 1)));
  const wrap = T.parentOf(b.model.root, l.id);
  assert.equal(wrap.op, 'all'); assert.equal(wrap.kids.length, 2); assert.notEqual(wrap.id, b.model.root.id);
  assert.equal(T.walk(m.root).length, 6, 'eski model değişmemeli');
});
test('üst koşul ekle: koşul yeni bir grubun içine girer, kökte de çalışır', () => {
  const m = m0(), l = find(m, n => n.field === 'dayLossPct');
  const a = T.wrapParent(m, l.id, 'any');
  const p = T.parentOf(a.model.root, l.id);
  assert.equal(p.op, 'any'); assert.equal(T.parentOf(a.model.root, p.id).id, m.root.id);
  const r = T.wrapParent(m, m.root.id, 'any');
  assert.equal(r.model.root.op, 'any'); assert.equal(r.model.root.kids[0].id, m.root.id);
});
test('başka grubun altına taşı: yeni yere gider, kendi altına ve köke gitmez', () => {
  const m = m0(), l = find(m, n => n.field === 'dayLossPct'), g = find(m, n => n.op === 'any');
  const a = T.moveUnder(m, l.id, g.id);
  assert.equal(a.ok, true); assert.equal(T.parentOf(a.model.root, l.id).id, g.id);
  assert.equal(a.model.root.kids.length, 2);
  assert.equal(T.moveUnder(m, g.id, g.id).ok, false);
  const inner = T.addSub(m, g.id, T.newGroup('all')).model; const ig = T.walk(inner.root).find(n => n.k === 'group' && n.op === 'all' && n.id !== inner.root.id);
  const bad = T.moveUnder(inner, g.id, ig.id);
  assert.equal(bad.ok, false); assert.match(bad.error, /kendi altına/);
  assert.equal(T.moveUnder(m, m.root.id, g.id).ok, false);
  assert.equal(T.moveUnder(m, l.id, l.id).ok, false, 'koşulun altına taşınmaz');
  assert.deepEqual(T.validTargets(m, g.id).includes(g.id), false);
  assert.ok(T.validTargets(m, l.id).includes(g.id));
  assert.ok(!T.validTargets(m, l.id).includes(m.root.id), 'zaten olduğu grup hedef değildir');
});
test('sıra değiştir: koşul grupta yukarı ve aşağı gider', () => {
  const m = m0(), l = find(m, n => n.field === 'dayLossPct');
  const a = T.moveStep(m, l.id, 1); assert.equal(a.model.root.kids[1].id, l.id);
  assert.equal(T.moveStep(m, l.id, -1).ok, false);
});
test('sil ve grubu çöz', () => {
  const m = m0(), g = find(m, n => n.op === 'any');
  const a = T.remove(m, g.id); assert.equal(a.model.root.kids.length, 2);
  assert.equal(T.remove(m, m.root.id).ok, false);
  const u = T.ungroup(m, g.id); assert.equal(u.model.root.kids.length, 4);
  assert.ok(u.model.root.kids.some(n => n.field === 'ddPct'));
  assert.equal(T.ungroup(m, m.root.id).ok, false);
});
test('VE, VEYA ve DEĞİL değiştirilir, koşul güncellenir', () => {
  const m = m0(), g = find(m, n => n.op === 'any'), l = find(m, n => n.field === 'dayLossPct');
  assert.equal(find(T.setOp(m, g.id, 'all').model, n => n.id === g.id).op, 'all');
  assert.equal(find(T.toggleNot(m, l.id).model, n => n.id === l.id).not, true);
  const u = T.updateLeaf(m, l.id, { op: 'lt', value: 3 }).model;
  assert.deepEqual(T.toEngine(u).all[0], F('dayLossPct', 'lt', 3));
  assert.equal(T.setOp(m, l.id, 'all').ok, false);
});
test('4 katman ve 24 parça sınırı aşılmaz', () => {
  let m = T.fromEngine(ALL(...Array.from({ length: 23 }, leaf)));
  assert.equal(T.stats(m).parts, 24);
  const r = T.addSub(m, m.root.id, T.newLeaf(leaf()));
  assert.equal(r.ok, false); assert.match(r.error, /24/);
  const leafN = leaf();
  m = T.fromEngine(ALL(ANY(ALL(ANY(leafN, leafN), leafN), leafN), leafN));
  assert.equal(T.stats(m).depth, 4);
  const deep = find(m, n => n.k === 'leaf');
  const w = T.wrapParent(m, T.walk(m.root).filter(n => n.k === 'leaf').sort((a, b) => T.depthOf(m.root, b.id) - T.depthOf(m.root, a.id))[0].id, 'all');
  assert.equal(w.ok, false); assert.match(w.error, /4 kat iç içe/);
  assert.ok(deep);
});
test('akış çizimi: olay, temel koşul, ağaç, karar sahibi, iş ve bekleme', () => {
  const m = m0();
  const g = T.buildGraph(m, { event: 'DAY_LOSS', core: [F('exchangeUp', 'eq', true)], owner: 2, act: 'Yeni alımları durdur', timeout: { act: 'run', min: 30 } });
  const types = g.nodes.map(n => n.type);
  for (const t of ['event', 'core', 'group', 'leaf', 'ref', 'owner', 'act', 'timeout']) assert.ok(types.includes(t), t + ' düğümü yok');
  const ids2 = new Set(g.nodes.map(n => n.id));
  for (const e of g.edges) { assert.ok(ids2.has(e.source) && ids2.has(e.target), e.id); }
  assert.ok(g.edges.some(e => e.source === 'ev' && e.target === 'core'));
  assert.ok(g.edges.some(e => e.source === 'core' && e.target === m.root.id));
  // dallanma: grup çocuklarına iner
  const any = find(m, n => n.op === 'any');
  assert.equal(g.edges.filter(e => e.source === any.id && e.kind === 'tree').length, 2);
  // birleşme: karar zinciri ağacın en altından başlar
  assert.ok(g.edges.some(e => e.target === 'owner' && e.kind === 'merge'));
  assert.ok(g.edges.some(e => e.source === 'owner' && e.target === 'act'));
  assert.ok(g.edges.some(e => e.source === 'act' && e.target === 'timeout'));
  const noTo = T.buildGraph(m, { event: 'DAY_LOSS', core: [], owner: 1, act: 'x', timeout: null });
  assert.ok(!noTo.nodes.some(n => n.type === 'timeout')); assert.ok(!noTo.nodes.some(n => n.type === 'core'));
  assert.ok(noTo.edges.some(e => e.source === 'ev' && e.target === m.root.id));
});
test('editörde yapılan ağaç motorda geçerli kural olur', () => {
  const s = E.initialState();
  let m = T.fromEngine(F('dayLossPct', 'gte', 1));
  m = T.wrapParent(m, m.root.kids[0].id, 'any').model;
  const g = T.walk(m.root).find(n => n.op === 'any');
  m = T.addSub(m, g.id, T.newLeaf(F('ddPct', 'gte', 3))).model;
  const tree = T.toEngine(m);
  assert.deepEqual(E.validateRule(s, { custom: true, isNew: true, id: 'X', name: 'A', events: ['DAY_LOSS'], tree, level: 1, act: 'stop_entry', coin: null, enabled: true }), []);
});
test('sınır motorla aynı sayılır: kökteki tek çocuklu VE grubu sayılmaz', () => {
  const l = leaf();
  const m = T.fromEngine(ANY(ALL(ANY(ALL(l, l), l), l), l));   // motor: 4 katman
  assert.equal(E.treeDepth(T.toEngine(m)), 4);
  const w = T.wrapParent(m, m.root.id, 'all');
  assert.equal(w.ok, true, w.error);
  assert.equal(E.treeDepth(T.toEngine(w.model)), 4);
  const big = T.fromEngine(ANY(...Array.from({ length: 23 }, leaf)));   // 24 parça
  assert.equal(T.wrapParent(big, big.root.id, 'all').ok, true);
  assert.equal(T.stats(T.wrapParent(big, big.root.id, 'all').model).parts, 24);
});
