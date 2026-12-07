/* ---------- Karar akışı ----------
   Bir örnek çalışır. Akış beş adımı gösterir: olay, koşullar, seçilen kural, kararı kim verir, sonuç.
   Deneme modunda örnek durumun bir kopyasında çalışır. Gerçek durum değişmez. */
let flow = null, flowDry = true;
const STATUS_TAG = {
  win: ['tag-ok', 'Seçildi'], blocker: ['tag-bad', 'Engel olarak seçildi'], 'met-lower': ['tag-info', 'Sağlandı, önceliği düşük'],
  unknown: ['tag-warn', 'Bilinmiyor'], unmet: ['tag-wait', 'Sağlanmadı'], conflict: ['tag-bad', 'Çelişiyor'],
};
const WHO = {
  ika: ['flow-who-ika', 'IKA karar verir'], user: ['flow-who-user', 'Siz karar verirsiniz'],
  none: ['flow-who-none', 'Kimse karar vermez'], 'ika-then-user': ['flow-who-ika', 'IKA yaptı. Sonraki adım sizde'],
};
const FLOW_OP = { all: 'VE: hepsi sağlanmalı', any: 'VEYA: biri yeter', not: 'DEĞİL: sonuç tersine döner' };

function flowRunSim(key) {
  const sim = E.SIMS.find(x => x.key === key); if (!sim) return;
  const label = sim.label(s);
  const st = flowDry ? structuredClone(s) : s;
  const before = st.lastEval;
  const msg = sim.run(st);
  const res = st.lastEval !== before ? st.lastEval : null;
  setFlow(st, res, msg, flowDry, label);
}
function setFlow(st, res, msg, dry, label) {
  if (rd && rd.inFlow) rd = null;
  flow = { st, res, msg, dry, label, x: E.explainDecision(st, res) };
  if (view !== 'akis') showView('akis'); else render();
  const h = $('#flow-result'); if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}
function treeFields(n, out = new Set()) {
  if (n.all || n.any) (n.all || n.any).forEach(k => treeFields(k, out)); else if (n.not) treeFields(n.not, out); else out.add(n.field);
  return out;
}
function flowText(n, p) {
  if (n.all) return n.all.length === 1 ? flowText(n.all[0], p) : '(' + n.all.map(k => flowText(k, p)).join(' VE ') + ')';
  if (n.any) return n.any.length === 1 ? flowText(n.any[0], p) : '(' + n.any.map(k => flowText(k, p)).join(' VEYA ') + ')';
  if (n.not) return 'DEĞİL ' + flowText(n.not, p);
  return E.leafText(n, p);
}
function flowTree(node, facts, p, root, now) {
  const cls = 'tree' + (root ? ' tree-root' : '');
  const r = E.cond(node, facts, p);
  if (node.all || node.any || node.not) {
    const kids = node.all || node.any || [node.not], op = node.all ? 'all' : node.any ? 'any' : 'not';
    if ((op === 'all' || op === 'any') && kids.length === 1) return flowTree(kids[0], facts, p, root, now);
    return '<ul class="' + cls + '"><li><span class="leaf"><span class="op">' + FLOW_OP[op] + '</span>' + resChip(r) + '</span>' + kids.map(k => flowTree(k, facts, p, false, now)).join('') + '</li></ul>';
  }
  return '<ul class="' + cls + '"><li><span class="leaf"><span>' + esc(E.leafText(node, p)) + '</span><span class="soft">' + now + ': ' + esc(E.factValue(node.field, facts[node.field])) + '</span>' + resChip(r) + '</span></li></ul>';
}
function whoTitleOf(x) {
  if (x.conflict && x.conflict.length) return 'Kurallar çelişiyor: kimse karar vermez';
  return x.who === 'none' && x.outcome !== 'block' ? 'Karar gerekmedi' : x.who === 'none' && x.level === 'E' ? 'Engel: kimse karar veremez' : WHO[x.who][1];
}
function flowRule(r, x, p, now) {
  const t = STATUS_TAG[r.status], open = r.status === 'win' || r.status === 'blocker';
  const kindTag = '<span class="tag ' + (r.custom ? 'tag-human' : 'tag-wait') + '">' + esc(r.kind) + '</span>' + (r.locked ? ' <span class="tag tag-wait">Kilitli</span>' : '');
  const fail = r.failing.length ? '<div class="small"><p>' + (r.status === 'unknown' ? 'Sonucu bilinmeyen koşul:' : 'Sağlanmayan koşul:') + '</p><ul class="flow-why">' +
    r.failing.map(f => '<li>' + esc(flowText(f, p)) + (f.field ? '. ' + now + ': ' + esc(E.factValue(f.field, x.facts[f.field])) + '.' : '.') + '</li>').join('') + '</ul></div>' : '';
  const editing = rd && rd.inFlow && rd.id === r.id, live = E.ruleById(r.id, s);
  const editBtn = (rd && rd.inFlow) || !live || live.locked ? '' : '<div class="btn-row"><button type="button" class="btn" data-act="flow-edit" data-arg="' + r.id + '">Bu kuralı akışta düzenle</button></div>';
  return '<li class="flow-rule flow-rule-' + r.status + '"><div class="row-top"><span class="meta">' + levelTag(r.level) + '<strong>' + r.id + ': ' + esc(r.name) + '</strong></span><span class="tag ' + t[0] + '">' + t[1] + '</span></div>' +
    '<span class="meta">' + kindTag + '</span>' + fail +
    (editing ? '<div class="flow-edit"><div class="flow-edit-box" data-reditor>' + flowEditorHtml() + '</div><p class="sr-only" role="status" data-felive></p></div>'
      : '<details' + (open ? ' open' : '') + '><summary>Koşul ağacı</summary><div class="rule-tree">' + flowTree(r.tree, x.facts, p, true, now) + '</div></details>' + editBtn) + '</li>';
}
function flowResult() {
  const f = flow;
  if (!f) return '<div class="card"><h2>Akış</h2><p class="soft">Henüz örnek çalışmadı. Yukarıdan bir örnek seçin. IKA kararı adım adım burada gösterir.</p></div>';
  const head = '<div class="card-head"><h2 id="flow-result" tabindex="-1">Akış: ' + esc(f.label) + '</h2><span class="tag ' + (f.dry === true ? 'tag-info' : f.dry === 'past' ? 'tag-wait' : 'tag-warn') + '">' + (f.dry === true ? 'Deneme. Gerçek durum değişmedi.' : f.dry === 'past' ? 'Daha önce olan olay.' : 'Gerçek durum değişti.') + '</span></div>';
  if (!f.x) return '<div class="card">' + head + '<div class="verdict verdict-info"><strong>Olay kurallara gitmedi</strong><span>' + esc(f.msg) + '</span></div></div>';
  const x = f.x, p = x.params, now = f.dry === 'past' ? 'O an' : 'Şu an';
  const fields = new Set(); x.rules.forEach(r => treeFields(r.tree, fields));
  const facts = [...fields].filter(k => E.FACTS[k]).map(k => '<li><span>' + esc(E.FACTS[k][0]) + '</span><strong class="num">' + esc(E.factValue(k, x.facts[k])) + '</strong></li>').join('');
  const who = WHO[x.who], whoTitle = whoTitleOf(x);
  const strip = [
    ['Olay', x.evName], ['Denetlenen', x.rules.length + ' kural'], ['Sağlanan', x.selection.metCount + ' kural'],
    ['Seçilen', x.win ? x.win + (x.unknown ? ' (engel)' : '') : x.conflict && x.conflict.length ? 'Yok (çelişki)' : 'Yok'], ['Karar', whoTitle],
  ].map(([k, v], i) => '<li><span class="small soft">' + (i + 1) + '. ' + k + '</span><strong>' + esc(v) + '</strong></li>').join('');
  const order = x.order.map(r => '<li>' + r.id + ' (' + esc(r.kind.toLowerCase()) + ')' + (r.status === 'win' ? ': seçildi' : r.status === 'blocker' ? ': engel olarak seçildi' : r.status === 'conflict' ? ': çelişti' : ': bekledi') + '</li>').join('');
  const q = x.asks[0], qLive = !!q && f.st === s && s.queue.some(z => z.id === q.id);
  const result = '<p>' + esc(x.message || f.msg) + '</p>' + (x.action ? '<p class="small soft">Kuralın işi: ' + esc(x.action) + '</p>' : '') +
    (q ? '<div class="note-box"><p>"Kararlar" listesine bir soru ' + (f.dry === true ? 'girerdi' : 'girdi') + ': ' + esc(q.title) + '</p><p>Seçenekler: ' + esc(q.options.join(', ')) + '.</p><p>Süre dolarsa geçerli olacak seçenek: ' + esc(q.safe) + '.' + (q.timeout != null ? ' Süre: ' + timeText(q.timeout) + '.' : ' Süre yoktur.') + '</p></div>' : '') +
    repeatHtml(f) +
    (f.dry === true ? '<p class="small soft">Bu bir denemeydi. Kuyruk, portföy ve kayıt değişmedi.</p>' : qLive ? '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="nav" data-arg="kararlar">Kararı aç</button></div>' : q ? '<p class="small soft">Bu soru artık kuyrukta değil. Soru cevaplandı ya da süresi doldu.</p>' : '');
  const steps = [
    ['Olay geldi', '<p><strong>' + esc(x.evName) + '</strong></p>' + (facts ? '<p class="small soft">Kuralların baktığı bilgiler şunlardır:</p><ul class="kv flow-facts">' + facts + '</ul>' : '')],
    ['Koşullar denetlendi', '<p>Bu olayı ' + x.rules.length + ' açık kural dinliyor. Her koşulun yanında sonucu yazar.</p>' +
      (x.rules.some(r => { const l = E.ruleById(r.id, s); return l && !l.locked; }) ? '<p class="small soft">Bir kuralı buradan değiştirebilirsiniz. Değişikliğin bu örnekteki etkisini kaydetmeden önce görürsünüz.</p>' : '') + (x.rules.length ? '<ul class="trace">' + x.rules.map(r => flowRule(r, x, p, now)).join('') + '</ul>' : '')],
    ['Kural seçildi', '<p>' + esc(x.selection.reason) + '</p>' + (order ? '<p class="small soft">Öncelik sırası şöyleydi:</p><ol class="flow-order" role="list">' + order + '</ol>' : '') +
      '<p class="small soft">Genel sıra şöyledir: önce hazır engel ve koruma kuralları, sonra sizin koruyan kurallarınız, en son riski artıran kurallar.</p>'],
    ['Kararı kim verir', '<div class="flow-who ' + (x.who === 'none' && x.outcome !== 'block' ? 'flow-who-quiet' : who[0]) + '"><strong>' + esc(whoTitle) + '</strong>' + (x.level != null ? levelTag(x.level) : '') + '</div>' +
      '<ul class="flow-why">' + x.whyLevel.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>' +
      (x.timeout != null ? '<p class="small">Süre: ' + timeText(x.timeout) + '.' + (x.safe ? ' Süre dolarsa: ' + esc(x.safe) : '') + '</p>' : x.safe ? '<p class="small">Süre yoktur. Cevabınız gelene kadar iş bekler.</p>' : '')],
    ['Sonuç', result],
  ];
  if (f.editedQueued && !s.queue.some(q => q.id === f.editedQueued)) { f.edited = 'Son onay sorusu cevaplandı. Sonucu görmek için örneği yeniden çalıştırın.'; f.editedQueued = false; }
  const after = f.edited ? '<div class="note-box" role="status"><p>' + esc(f.edited) + '</p>' + (f.editedQueued ? '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="nav" data-arg="kararlar">Kararlara git</button></div>' : '') + '</div>' : '';
  return '<div class="card">' + head + after + '<ol class="flow-strip" role="list" aria-label="Akışın özeti">' + strip + '</ol>' +
    '<ol class="flow" role="list">' + steps.map(([t, b], i) => '<li class="flow-step"><span class="flow-num" aria-hidden="true">' + (i + 1) + '</span><section class="flow-body" aria-labelledby="fs' + i + '"><h3 id="fs' + i + '">' + (i + 1) + '. ' + t + '</h3>' + b + '</section></li>').join('') + '</ol></div>';
}
/* Aynı olay iki kez gelebilir. Bu düğme olayı aynı kimlikle yeniden iletir. IKA ikinci kez iş yapmamalıdır. */
function repeatHtml(f) {
  const id = f.res && f.res.eventId;
  if (!id || !f.st.seenEvents || !f.st.seenEvents[id]) return '';
  return '<p class="small soft">Olay kimliği: ' + esc(id) + '. Aynı kimlikle gelen olay ikinci kez iş yaptırmaz.</p>' +
    (f.repeatMsg ? '<div class="note-box" role="status"><p>' + esc(f.repeatMsg) + '</p></div>' : '') +
    '<div class="btn-row"><button type="button" class="btn" data-act="flow-repeat">Aynı olayı yeniden ilet</button></div>';
}
function viewAkis() {
  // Kurallar bu taslak açıldıktan sonra değiştiyse taslak eskidir. Taslak atılır.
  if (rd && rd.inFlow && rd.ver !== s.rulesVersion) { rd = null; if (flow) flow.edited = 'Kurallar başka yerde değişti. Açık kalan düzenleme kapatıldı. Kuralı yeniden açabilirsiniz.'; }
  const groups = [...new Set(E.SIMS.map(x => x.group))].map(g => '<div class="sim-group"><h3>' + esc(g) + '</h3>' +
    E.SIMS.filter(x => x.group === g).map(x => '<button type="button" class="btn" data-act="flow-run" data-arg="' + x.key + '">' + esc(x.label(s)) + '</button>').join('') + '</div>').join('');
  return pagehead('akis', 'Karar akışı', 'Bir örnek seçin. IKA kararını adım adım gösterir. Hangi koşulun sağlandığını, hangi kuralın seçildiğini ve kararı kimin verdiğini görürsünüz.') +
    '<div class="card"><div class="card-head"><h2 id="flow-mode-h">Örnek seçin</h2></div>' +
    '<button type="button" class="switch" role="switch" aria-checked="' + flowDry + '" aria-labelledby="flow-mode-l" aria-describedby="flow-mode-d" data-act="flow-dry"><span class="switch-track"><span class="switch-thumb"></span></span><span id="flow-mode-l">Deneme modu</span></button>' +
    '<p class="small soft" id="flow-mode-d">' + (flowDry ? 'Deneme modu açık. Örnek gerçek durumu değiştirmez.' : 'Deneme modu kapalı. Örnek gerçek durumu değiştirir. Kararlar listesine soru girebilir.') + '</p>' +
    (s.lastEval ? '<div class="btn-row"><button type="button" class="btn btn-quiet" data-act="flow-last">Son gerçek olayın akışını göster</button></div>' : '') +
    '<div class="sim-groups">' + groups + '</div></div>' + flowResult();
}
/* ---------- Akış içinden düzenleme ----------
   Kural, örneğin o anki bilgileriyle düzenlenir. Her değişiklikte motor örneği kopyada yeniden oynatır.
   "Şimdi" ve "Değişiklikten sonra" yan yana görünür. Kaydetmeden gerçek kural değişmez. */
function openFlowEdit(id) {
  if (!flow || !flow.res) return;
  const next = buildRd(id); if (!next) return;
  const base = E.replayDecision(s, flow.res).x;
  const stale = base.win !== flow.x.win || base.who !== flow.x.who || base.level !== flow.x.level ||
    base.rules.some(r => { const o = flow.x.rules.find(z => z.id === r.id); return !o || o.result !== r.result; });
  rd = Object.assign(next, { inFlow: true, facts: flow.x.facts, params: flow.x.params, baseX: base, stale, ver: s.rulesVersion });
  focusAfter = null; render();
  const h = $('#fe-title'); if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}
function flowEditorHtml() {
  const levels = levelsFor();
  if (!levels.includes(rd.level)) rd.level = levels.includes(1) ? 1 : levels[0];
  const st = rd.lastSt = flowPreviewState();
  return '<h4 id="fe-title" tabindex="-1">Kuralı düzenleyin: ' + rd.id + '</h4>' +
    '<p class="small soft">Değişikliğin etkisini önce bu örnekte görürsünüz. Kaydetmeden gerçek kural değişmez.</p>' +
    (rd.stale ? '<div class="note-box"><p>Kurallar bu örnekten sonra değişti. "Önce" sütunu bugünkü kurallarla hesaplandı. Bu yüzden akıştaki sonuçtan farklı olabilir.</p></div>' : '') +
    (rd.enabled ? '' : '<div class="note-box"><p>Bu kural şu an kapalı. Kapalı kural denetlenmez. Kaydederseniz kural kapalı kalır. Açmak için "Kurallar" bölümünü kullanın.</p></div>') +
    '<section class="re-step" aria-labelledby="fe-c"><h5 id="fe-c">Koşul</h5><p class="small soft">VE seçilirse koşulların hepsi sağlanmalı. VEYA seçilirse biri yeter. DEĞİL sonucu tersine çevirir.</p>' + coreHtml() + groupHtml(rd.root, []) + '</section>' +
    '<section class="re-step" aria-labelledby="fe-l"><h5 id="fe-l">Kim karar verir?</h5><div class="choices" role="radiogroup" aria-labelledby="fe-l">' +
    levels.map(lv => radio('r-level', String(lv), rd.level === lv, (lv === 'E' ? 'Engel' : 'Düzey ' + lv) + ': ' + E.LEVELS[lv].name, LEVEL_WHO[lv] + (lv === 2 ? ' Süre: ' + timeText(rdTimeout()) + '.' : ''))).join('') + '</div></section>' +
    '<section class="re-step" aria-labelledby="fe-p"><h5 id="fe-p">Bu örnekte ne değişir?</h5><div data-rpreview>' + st.html + '</div></section>' +
    '<div data-rerrors aria-live="polite">' + st.err + '</div>' +
    '<div class="btn-row"><button type="button" class="btn" data-act="flow-edit-cancel">Vazgeç</button><button type="button" class="btn btn-primary" data-act="r-save" data-rsave' + (st.disabled ? ' disabled' : '') + '>' + st.label + '</button></div>';
}
function flowPreviewState() {
  const d = ruleDraft(), p = E.previewRuleChange(s, flow.res, d);
  if (!p.ok) return { say: 'Kaydetmeden önce düzeltin. ' + p.errors[0], html: '<p class="small soft">Önce hataları düzeltin. Sonra etkisini burada görürsünüz.</p>', disabled: true, label: 'Kaydet',
    err: '<div class="verdict verdict-no"><strong>Kaydetmeden önce düzeltin</strong><ul>' + p.errors.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' };
  const a = rd.baseX, b = p.x, ra = a.rules.find(r => r.id === rd.id), rb = b.rules.find(r => r.id === rd.id);
  const rows = [
    ['Bu kuralın koşulu', ra ? resChip(ra.result) : '<span>Yok</span>', rb ? resChip(rb.result) : '<span>Yok</span>', (ra && ra.result) !== (rb && rb.result)],
    ['Seçilen kural', esc(a.win || 'Yok'), esc(b.win || 'Yok'), a.win !== b.win],
    ['Kararı kim verir', esc(whoTitleOf(a)), esc(whoTitleOf(b)), whoTitleOf(a) !== whoTitleOf(b)],
    ['Karar düzeyi', a.level != null ? levelTag(a.level) : '<span>Yok</span>', b.level != null ? levelTag(b.level) : '<span>Yok</span>', a.level !== b.level],
  ];
  const changed = rows.slice(1).some(r => r[3]), condOnly = !changed && rows[0][3];
  const summary = changed ? 'Bu değişiklik bu örneğin sonucunu değiştirir.' : condOnly ? 'Bu kuralın koşul sonucu değişir. Ama seçilen kural ve karar aynı kalır.' : 'Bu örneğin sonucu değişmez.';
  const html = '<ul class="flow-compare" role="list">' + rows.map(([k, x, y, ch]) => '<li><span class="small soft">' + k + '</span><div class="flow-compare-row"><span class="small">Önce:</span> ' + x + '</div><div class="flow-compare-row"><span class="small">Sonra:</span> ' + y + '</div>' + (ch ? '<span class="tag tag-warn">Değişir</span>' : '') + '</li>').join('') + '</ul>' +
    '<p>' + esc(summary) + '</p>' +
    (b.whyLevel.length ? '<p class="small soft">' + esc(b.whyLevel[0]) + '</p>' : '');
  const err = conflictHtml(ruleDraft()) + (p.risk === 'up' ? '<div class="note-box">Bu değişiklik riski artırabilir. Son onayı "Kararlar" bölümünde verirsiniz.</div>'
    : p.risk === 'down' ? '<div class="note-box">Bu değişiklik riski artırmaz. Kaydedince hemen geçerli olur.</div>' : '');
  return { html, err, say: summary + ' ' + (p.risk === 'up' ? 'Kaydetmek son onay ister.' : p.risk === 'down' ? 'Kaydedince hemen geçerli olur.' : 'Değişiklik yok.'), disabled: p.risk === 'none', label: p.risk === 'up' ? 'Son onaya gönder' : p.risk === 'none' ? 'Değişiklik yok' : 'Kaydet' };
}
function fillFlowPreview(fresh) {
  const st = fresh || !rd.lastSt ? flowPreviewState() : rd.lastSt, btn = $('[data-rsave]');
  rd.lastSt = null;
  if (fresh) { $('[data-rpreview]').innerHTML = st.html; $('[data-rerrors]').innerHTML = st.err; btn.disabled = st.disabled; btn.textContent = st.label; refreshChips(); }
  const live = $('[data-felive]'); if (live) live.textContent = st.say;
}
/* Sayı yazılırken koşul sonuçları da yenilenir. Kutu yeniden çizilmez. Böylece imleç yerinde kalır. */
function refreshChips() {
  $$('[data-chip]').forEach(el => {
    const n = nodeAt(parsePath(el.dataset.chip)); let r = null;
    try { r = E.cond(toEngine(n), rd.facts, rd.params); } catch (e) { r = null; }
    el.innerHTML = resChip(r);
  });
}
function saveFlowRule() {
  const id = rd.id, r = E.submitRule(s, ruleDraft());
  if (!r.ok) { toast(r.msg); return; }
  rd = null; toast(r.msg);
  if (r.queued) { const q = s.queue[0]; flow.edited = id + ' için değişiklik son onay bekliyor. "Kararlar" bölümünde onaylarsanız geçerli olur. Akış eski kuralla kaldı.'; flow.editedQueued = q ? q.id : true; render(); }
  else {
    const rp = E.replayDecision(s, flow.res);
    flow = { st: rp.st, res: rp.res, msg: rp.res.message, dry: true, label: flow.label, x: rp.x, edited: id + ' değişti. Akış aynı örnekle yeni kurala göre yeniden çalıştı. Bu bir denemedir. Gerçek durum değişmedi.' };
    render();
  }
  const h = $('#flow-result'); if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start' }); }
}
const FLOW_ACTIONS = {
  'flow-edit': a => openFlowEdit(a),
  'flow-edit-cancel': () => { const id = rd && rd.id; rd = null; render(); const b = $$('[data-act="flow-edit"]').find(x => x.dataset.arg === id); (b || $('#flow-result')).focus({ preventScroll: true }); },
  'flow-run': a => flowRunSim(a),
  'flow-dry': () => { flowDry = !flowDry; render(); },
  'flow-repeat': () => {
    if (!flow || !flow.res) return;
    const r = E.redeliver(flow.st, flow.res.eventId);
    flow.repeatMsg = r.message + (flow.st === s ? ' Gerçek kayda bu tekrar için bir satır eklendi. Portföy ve kararlar değişmedi.' : ' Bu bir denemeydi. Gerçek durum değişmedi.');
    render();
    const b = $('[data-act="flow-repeat"]'); if (b) b.focus({ preventScroll: true });
  },
  'flow-last': () => { const r = s.lastEval; if (!r) return; setFlow(s, r, r.message, 'past', 'Son gerçek olay: ' + E.EVENTS[r.ev]); },
};
