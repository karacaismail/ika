/* Görsel editörün koşul ağacı modeli. React'ten ve motordan bağımsızdır.
   Motor ağacı: { field, op, value } | { all: [] } | { any: [] } | { not: x } | { ref }
   Editör ağacı: her parçanın kalıcı bir kimliği vardır. DEĞİL parçanın üzerinde bir işarettir.
     grup:    { id, k: 'group', op: 'all' | 'any', not, kids: [] }
     koşul:   { id, k: 'leaf', not, field, cmp, value }
     bağlantı: { id, k: 'ref', not, ref }
   Her işlem yeni bir model döndürür. Eski model değişmez. */

export const MAX_DEPTH = 4, MAX_PARTS = 24;

const clone = m => structuredClone(m);
const nextId = m => 'n' + (++m.seq);

export function fromEngine(tree) {
  const m = { seq: 0, root: null };
  const conv = (n, not = false) => {
    if (n && n.not) return conv(n.not, !not);
    if (n && (n.all || n.any)) return { id: nextId(m), k: 'group', op: n.all ? 'all' : 'any', not, kids: (n.all || n.any).map(c => conv(c)) };
    if (n && n.ref) return { id: nextId(m), k: 'ref', not, ref: n.ref };
    return { id: nextId(m), k: 'leaf', not, field: n.field, cmp: n.op, value: n.value };
  };
  const r = conv(tree || { all: [] });
  m.root = r.k === 'group' ? r : { id: nextId(m), k: 'group', op: 'all', not: false, kids: [r] };
  return m;
}

export function toEngine(m) {
  const conv = n => {
    const x = n.k === 'group' ? { [n.op]: n.kids.map(conv) } : n.k === 'ref' ? { ref: n.ref } : { field: n.field, op: n.cmp, value: n.value };
    return n.not ? { not: x } : x;
  };
  const r = m.root;
  // Kökteki tek koşullu VE grubu açılır. Motor ağaçları aynı sayar.
  if (r.k === 'group' && r.op === 'all' && !r.not && r.kids.length === 1) return conv(r.kids[0]);
  return conv(r);
}

/* Yeni parçalar. Kimlik, ağaca eklenince verilir. */
export const newLeaf = t => ({ k: 'leaf', not: false, field: t.field, cmp: t.op, value: t.value });
export const newGroup = (op = 'all') => ({ k: 'group', op, not: false, kids: [] });
export const newRef = ref => ({ k: 'ref', not: false, ref });

export function walk(n, out = []) { out.push(n); if (n.k === 'group') n.kids.forEach(k => walk(k, out)); return out; }
export const findNode = (root, id) => walk(root).find(n => n.id === id) || null;
export function parentOf(root, id) {
  for (const n of walk(root)) if (n.k === 'group' && n.kids.some(k => k.id === id)) return n;
  return null;
}
const contains = (n, id) => walk(n).some(x => x.id === id);
// Grup katmanı sayısı. Koşulun kendisi katman sayılmaz. Motorla aynı sayım.
function groupDepth(n) { return n.k === 'group' ? 1 + Math.max(0, ...n.kids.map(groupDepth)) : 0; }
export function depthOf(root, id) {
  let d = 0, cur = id;
  for (let p = parentOf(root, cur); p; p = parentOf(root, p.id)) d++;
  return d;
}
// Sayım motorla aynıdır: motora gidecek ağaç sayılır. Kökteki tek çocuklu VE grubu motora gitmez.
function engDepth(n) { if (n.not) return engDepth(n.not); const k = n.all || n.any; return k ? 1 + Math.max(0, ...k.map(engDepth)) : 0; }
function engParts(n) { if (n.not) return engParts(n.not); const k = n.all || n.any; return k ? 1 + k.reduce((a, c) => a + engParts(c), 0) : 1; }
export const stats = m => { const e = toEngine(m); return { depth: engDepth(e), parts: engParts(e) }; };

function check(m, focus) {
  const st = stats(m);
  if (st.parts > MAX_PARTS) return { ok: false, error: 'Bir kuralda en çok ' + MAX_PARTS + ' koşul ve grup olabilir.' };
  if (st.depth > MAX_DEPTH) return { ok: false, error: 'Gruplar en çok ' + MAX_DEPTH + ' kat iç içe olabilir.' };
  return { ok: true, model: m, focus };
}
const fail = error => ({ ok: false, error });
function assignIds(m, n) { n.id = nextId(m); if (n.k === 'group') n.kids.forEach(k => assignIds(m, k)); return n; }

/* Alt koşul ekle. Grupta yeni çocuk olur. Koşulda, koşul ve yeni parça bir VE grubunda birleşir. */
export function addSub(model, id, part) {
  const m = clone(model), n = findNode(m.root, id);
  if (!n) return fail('Parça bulunamadı.');
  const add = assignIds(m, structuredClone(part));
  if (n.k === 'group') { n.kids.push(add); return check(m, add.id); }
  const p = parentOf(m.root, id);
  const g = { id: nextId(m), k: 'group', op: 'all', not: false, kids: [n, add] };
  p.kids[p.kids.indexOf(n)] = g;
  return check(m, add.id);
}

/* Üst koşul ekle. Parça yeni bir grubun içine girer. Kökte de çalışır. */
export function wrapParent(model, id, op = 'all') {
  const m = clone(model), n = findNode(m.root, id);
  if (!n) return fail('Parça bulunamadı.');
  const g = { id: nextId(m), k: 'group', op, not: false, kids: [n] };
  if (n === m.root) m.root = g;
  else { const p = parentOf(m.root, id); p.kids[p.kids.indexOf(n)] = g; }
  return check(m, g.id);
}

/* Taşınabilecek gruplar: parçanın kendisi, kendi alt grupları ve şu anki grubu hariç. */
export function validTargets(model, id) {
  const n = findNode(model.root, id), p = parentOf(model.root, id);
  if (!n || !p) return [];
  return walk(model.root).filter(x => x.k === 'group' && x.id !== p.id && !contains(n, x.id)).map(x => x.id);
}

/* Başka bir grubun altına taşı. index verilmezse sona eklenir. */
export function moveUnder(model, id, targetId, index) {
  const m = clone(model), n = findNode(m.root, id), t = findNode(m.root, targetId);
  if (!n || !t) return fail('Parça bulunamadı.');
  if (n === m.root) return fail('En üstteki grup taşınamaz.');
  if (t.k !== 'group') return fail('Parça yalnız bir grubun altına taşınır.');
  if (contains(n, targetId)) return fail('Parça kendi altına taşınamaz.');
  const p = parentOf(m.root, id);
  p.kids.splice(p.kids.indexOf(n), 1);
  const at = index === undefined ? t.kids.length : Math.max(0, Math.min(index, t.kids.length));
  t.kids.splice(at, 0, n);
  return check(m, id);
}

/* Grupta bir sıra yukarı (-1) ya da aşağı (+1) */
export function moveStep(model, id, dir) {
  const m = clone(model), p = parentOf(m.root, id);
  if (!p) return fail('En üstteki grubun sırası yoktur.');
  const i = p.kids.findIndex(k => k.id === id), j = i + dir;
  if (j < 0 || j >= p.kids.length) return fail(dir < 0 ? 'Parça zaten ilk sırada.' : 'Parça zaten son sırada.');
  [p.kids[i], p.kids[j]] = [p.kids[j], p.kids[i]];
  return check(m, id);
}

export function remove(model, id) {
  const m = clone(model), p = parentOf(m.root, id);
  if (!p) return fail('En üstteki grup silinemez.');
  const i = p.kids.findIndex(k => k.id === id);
  p.kids.splice(i, 1);
  return check(m, p.id);
}

/* Grubu çöz: grubun parçaları üstteki gruba geçer. */
export function ungroup(model, id) {
  const m = clone(model), n = findNode(m.root, id), p = parentOf(m.root, id);
  if (!n || n.k !== 'group') return fail('Yalnız grup çözülür.');
  if (!p) return fail('En üstteki grup çözülemez.');
  if (n.not) return fail('DEĞİL işaretli grup çözülemez. Önce DEĞİL işaretini kaldırın.');
  p.kids.splice(p.kids.indexOf(n), 1, ...n.kids);
  return check(m, p.id);
}

export function setOp(model, id, op) {
  const m = clone(model), n = findNode(m.root, id);
  if (!n || n.k !== 'group') return fail('VE ya da VEYA yalnız grupta seçilir.');
  if (!['all', 'any'].includes(op)) return fail('Geçersiz seçim.');
  n.op = op; return check(m, id);
}
export function toggleNot(model, id) {
  const m = clone(model), n = findNode(m.root, id);
  if (!n) return fail('Parça bulunamadı.');
  n.not = !n.not; return check(m, id);
}
export function updateLeaf(model, id, patch) {
  const m = clone(model), n = findNode(m.root, id);
  if (!n || n.k === 'group') return fail('Yalnız koşul ya da bağlantı güncellenir.');
  if (n.k === 'ref') { if (typeof patch.ref === 'string') n.ref = patch.ref; return check(m, id); }
  if ('field' in patch) n.field = patch.field;
  if ('op' in patch) n.cmp = patch.op;
  if ('value' in patch) n.value = patch.value;
  return check(m, id);
}

/* Akış çizimi. Yukarıdan aşağı akar:
   olay → temel koşullar → kök grup → alt gruplar dallanır → uçlar karar sahibinde birleşir → iş → yanıt gelmezse. */
export function buildGraph(m, info) {
  const nodes = [], edges = [];
  const edge = (source, target, kind) => edges.push({ id: kind + ':' + source + '>' + target, source, target, kind });
  nodes.push({ id: 'ev', type: 'event', data: { event: info.event } });
  let top = 'ev';
  if (info.core && info.core.length) { nodes.push({ id: 'core', type: 'core', data: { core: info.core } }); edge('ev', 'core', 'flow'); top = 'core'; }
  const ends = [];
  const visit = (n, parent, depth) => {
    const { kids, ...rest } = n;
    nodes.push({ id: n.id, type: n.k, data: { ...rest, depth, parent: parent ? parent.id : null, isRoot: !parent, count: kids ? kids.length : 0 } });
    if (parent) edge(parent.id, n.id, 'tree');
    if (n.k === 'group') { n.kids.forEach(k => visit(k, n, depth + 1)); if (!n.kids.length) ends.push(n.id); }
    else ends.push(n.id);
  };
  visit(m.root, null, 0);
  edge(top, m.root.id, 'flow');
  nodes.push({ id: 'owner', type: 'owner', data: { level: info.owner } });
  ends.forEach(id => edge(id, 'owner', 'merge'));
  nodes.push({ id: 'act', type: 'act', data: { label: info.act } });
  edge('owner', 'act', 'flow');
  if (info.timeout) { nodes.push({ id: 'timeout', type: 'timeout', data: info.timeout }); edge('act', 'timeout', 'flow'); }
  return { nodes, edges };
}
