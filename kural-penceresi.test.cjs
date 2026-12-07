// Pencereli kural düzenleyici: bugünkü panel ve yeni düzen taslağı aynı dosyayı kullanır.
const test = require('node:test'); const assert = require('node:assert');
require('./engine.js'); require('./kural-penceresi.js');
const E = globalThis.IkaEngine, K = globalThis.IkaKuralPenceresi;
// Node'da sayfa yoktur. Düzenleyici sayfada öğe arar ve bulamazsa bekler. Bu boş sayfa bunu sağlar.
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], activeElement: null };
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function make(over = {}) {
  const s = E.initialState(), log = [];
  const host = {
    state: () => s, esc, toast: m => log.push(['toast', m]),
    openDialog: html => log.push(['open', html]), closeDialog: () => log.push(['close']), render: () => log.push(['render']),
    afterQueued: () => log.push(['queued']), onLinkedRule: id => log.push(['linked', id]),
    head: (t, sub) => '<div class="dialog-head"><h2 id="dlg-title">' + esc(t) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>',
    timeText: m => m + ' dakika', treeText: () => 'koşul', resChip: v => String(v),
    parse: t => { const x = String(t).trim().replace(',', '.'); return /^-?\d*\.?\d+$/.test(x) ? Number(x) : NaN; },
    ...over,
  };
  return { s, log, host, K: K.create(host) };
}

test('koşul ağacı düzenleyiciye çevrilir ve geri çevrilir', () => {
  const { K: k } = make();
  const tree = E.ALL(E.F('dayLossPct', 'gte', E.P('dayLoss')), E.NOT(E.F('volRatio', 'lt', 1.5)));
  assert.deepEqual(k.toEngine(k.fromEngine(tree)), tree);
});
test('hazır kural düzenleyicide açılır ve sonra kaydedilir', () => {
  const { s, log, K: k } = make();
  k.openRuleEditor('K04');
  assert.equal(log[0][0], 'open');
  assert.match(log[0][1], /data-reditor/);
  assert.match(log[0][1], /Kuralı düzenle: K04/);
  assert.equal(k.rd.id, 'K04');
  // K04 koruyan bir kuraldır. Kapatmak riski artırır. Bu yüzden değişiklik son onaya gider.
  k.actions['r-enabled']();
  k.actions['r-save']();
  assert.ok(log.some(x => x[0] === 'close'), 'pencere kapanmadı');
  assert.ok(log.some(x => x[0] === 'queued'), 'son onaya gitmedi');
  assert.ok(s.queue.some(q => q.ruleId === 'K15'), 'K15 kararı oluşmadı');
});
test('yeni kural taslağı kullanıcı kuralıdır', () => {
  const { K: k } = make();
  k.openRuleEditor(null);
  assert.equal(k.rd.isNew, true); assert.equal(k.rd.custom, true);
  assert.equal(k.ruleDraft().custom, true);
});
test('kilitli ve olmayan kural açılmaz, kullanıcıya söylenir', () => {
  const { log, K: k } = make();
  const locked = E.RULES.find(r => r.locked);
  k.openRuleEditor(locked.id); k.openRuleEditor('K999');
  assert.deepEqual(log.map(x => x[0]), ['toast', 'toast']);
  assert.equal(k.rd, null);
});
test('başka kurala bağlı kural görsel editöre gönderilir', () => {
  const { s, log, K: k } = make();
  const linked = E.allRules(s).find(r => E.treeRefs(E.ruleUserTree(s, r, r.events[0]) || E.ALL()).length);
  if (!linked) return; // örnekte bağlı kural yoksa bu durum oluşmaz
  k.openRuleEditor(linked.id);
  assert.deepEqual(log[0], ['linked', linked.id]);
});
test('Akış içindeki düzenleme kendi kaydetme yolunu kullanır', () => {
  let saved = 0;
  const { K: k } = make({ flow: { editorHtml: () => '', fillPreview: () => {}, save: () => { saved++; } } });
  k.rd = { ...k.buildRd('K04'), inFlow: true };
  k.actions['r-save']();
  assert.equal(saved, 1);
});
test('düzenleyicinin eylemleri yalnız düzenleyiciye aittir', () => {
  const { K: k } = make();
  const keys = Object.keys(k.actions);
  assert.ok(keys.every(x => x.startsWith('r-') || x.startsWith('cs-')), keys.join());
});
