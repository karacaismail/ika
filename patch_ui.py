import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
p=H+'ui.js'; s=open(p).read()
def rep(old,new,cnt=1):
    global s
    assert old in s, 'MISSING: '+old[:100]
    s=s.replace(old,new,cnt)

rep("let returnFocus = null;","let returnFocus = null;\nlet returnKey = null;\nlet rawInputs = {};\nlet rd = null;          // kural düzenleyicinin taslağı\nconst csReg = {};       // açılır listeler")
s=s.replace("E.ruleById(q.ruleId)","E.ruleById(q.ruleId, s)")
rep("""const asks = s.queue.slice(0, 3).map(q => '<li><span class="ask-top">' + levelTag(E.ruleById(q.ruleId, s).level)""","""const asks = s.queue.slice(0, 3).map(q => '<li><span class="ask-top">' + levelTag(E.effLevel(s, E.ruleById(q.ruleId, s)))""")
rep("""'<article class="ask" aria-labelledby="t-' + q.id + '"><div class="ask-top"><span class="meta">' + levelTag(r.level)""","""'<article class="ask" aria-labelledby="t-' + q.id + '"><div class="ask-top"><span class="meta">' + levelTag(E.effLevel(s, r))""")
rep("""function optionKind(o) {
  if (o.protect) return ['btn-danger-soft', 'Koruma adımı'];""","""function optionKind(o) {
  if (o.protect) return ['btn-danger-soft', 'Koruma adımı'];
  if (o.keepRisk) return ['btn', 'Korumayı atlar'];""")
rep("""    : (s.bot === 'running' ? '<button type="button" class="btn" data-act="stop-entry">Yeni alımı durdur</button>' : '<button type="button" class="btn btn-primary" data-act="resume">Yeni alımı aç</button>') +""",
"""    : (s.stops.some(x => x.src === 'user') ? '' : '<button type="button" class="btn" data-act="stop-entry">Yeni alımı durdur</button>') +
      (s.bot === 'running' ? '' : '<button type="button" class="btn btn-primary" data-act="resume">Yeni alımı aç</button>') +""")
rep("""    return '<ul class="' + cls + '"><li><span class="leaf"><span class="op">' + OP_TEXT[op] + '</span>' + (facts ? resChip(E.cond(node, facts)) : '') + '</span>' +""",
"""    return '<ul class="' + cls + '"><li><span class="leaf"><span class="op">' + OP_TEXT[op] + '</span>' + (facts ? resChip(E.cond(node, facts, s.params)) : '') + '</span>' +""")
rep("""  return '<ul class="' + cls + '"><li><span class="leaf"><span>' + esc(E.leafText(node)) + '</span>' +
    (facts ? '<span class="soft">Şu an: ' + esc(E.factValue(node.field, facts[node.field])) + '</span>' + resChip(E.cond(node, facts)) : '') + '</span></li></ul>';""",
"""  return '<ul class="' + cls + '"><li><span class="leaf"><span>' + esc(E.leafText(node, s.params)) + '</span>' +
    (facts ? '<span class="soft">Şu an: ' + esc(E.factValue(node.field, facts[node.field])) + '</span>' + resChip(E.cond(node, facts, s.params)) : '') + '</span></li></ul>';""")
rep("""function treeText(node) {
  if (node.all) return node.all.map(treeText).join(' ve ');
  if (node.any) return '(' + node.any.map(treeText).join(' veya ') + ')';
  if (node.not) return 'değil: ' + treeText(node.not);
  return E.leafText(node);
}""","""function treeText(node) {
  if (node.all) return node.all.length === 1 ? treeText(node.all[0]) : '(' + node.all.map(treeText).join(' VE ') + ')';
  if (node.any) return node.any.length === 1 ? treeText(node.any[0]) : '(' + node.any.map(treeText).join(' VEYA ') + ')';
  if (node.not) return 'DEĞİL ' + treeText(node.not);
  return E.leafText(node, s.params);
}""")
rep("""  const items = r.trace.map(t => { const rule = E.ruleById(t.id); return '<li' + (t.id === r.win ? ' class="win"' : '') + '><div class="row-top"><span class="meta">' + levelTag(rule.level)""",
"""  const items = r.trace.map(t => { const rule = E.ruleById(t.id, s) || { name: 'Silinmiş kural' }; return '<li' + (t.id === r.win ? ' class="win"' : '') + '><div class="row-top"><span class="meta">' + levelTag(t.level)""")
rep("""  const levels = E.LEVEL_ORDER.map(lv => { const L = E.LEVELS[lv]; const n = E.RULES.filter(r => r.level === lv).length;""",
"""  const rulesNow = E.allRules(s);
  const levels = E.LEVEL_ORDER.map(lv => { const L = E.LEVELS[lv]; const n = rulesNow.filter(r => E.ruleEnabled(s, r) && E.effLevel(s, r) === lv).length;""")
rep("""  const table = '<table class="data"><thead><tr><th scope="col">Kural</th><th scope="col">Koşul</th><th scope="col">Düzey</th><th scope="col">IKA ne yapar</th><th scope="col">Güvenli seçenek</th></tr></thead><tbody>' +
    E.RULES.map(r => '<tr><td><strong>' + r.id + '</strong><br>' + esc(r.name) + '</td><td class="small">' + esc(treeText(r.when(p, r.events[0]))) + '</td><td class="nowrap">' + levelTag(r.level) + '</td><td>' + esc(r.action) + '</td><td>' + esc(r.safe) + (r.tkey ? '<br><span class="small soft">Süre: ' + timeText(E.ruleTimeout(s, r)) + '</span>' : '') + '</td></tr>').join('') + '</tbody></table>';
  const rows = '<ul class="rows">' + E.RULES.map(r => '<li><div class="row-top"><strong>' + r.id + ': ' + esc(r.name) + '</strong>' + levelTag(r.level) + '</div><span class="small soft">Koşul: ' + esc(treeText(r.when(p, r.events[0]))) + '</span><span>' + esc(r.action) + '</span><span class="small">Güvenli seçenek: ' + esc(r.safe) + '</span></li>').join('') + '</ul>';""",
"""  const tag = r => (r.custom ? '<span class="tag tag-human">Sizin kuralınız</span> ' : '') + (E.ruleEnabled(s, r) ? '' : '<span class="tag tag-wait">Kapalı</span> ') + (r.locked ? '<span class="tag tag-wait">Kilitli</span>' : '');
  const editBtn = r => r.locked ? '' : '<button type="button" class="btn" data-act="rule-edit" data-arg="' + r.id + '">Düzenle</button>';
  const cond = r => esc(treeText(E.ruleTree(s, r, r.events[0])));
  const evText = r => r.events.map(e => E.EVENTS[e]).join(', ');
  const tm = r => E.ruleTimeout(s, r) != null ? '. Süre: ' + timeText(E.ruleTimeout(s, r)) : '';
  const table = '<table class="data"><thead><tr><th scope="col">Kural</th><th scope="col">Olay</th><th scope="col">Koşul</th><th scope="col">Kim karar verir</th><th scope="col">IKA ne yapar</th><th scope="col"><span class="sr-only">Eylem</span></th></tr></thead><tbody>' +
    rulesNow.map(r => { const lv = E.effLevel(s, r); return '<tr><td><strong>' + r.id + '</strong><br>' + esc(r.name) + '<br>' + tag(r) + '</td><td class="small">' + esc(evText(r)) + '</td><td class="small">' + cond(r) + '</td><td>' + levelTag(lv) + '<br><span class="small soft">' + esc(E.LEVELS[lv].name) + tm(r) + '</span></td><td>' + esc(r.action) + '</td><td class="r">' + editBtn(r) + '</td></tr>'; }).join('') + '</tbody></table>';
  const rows = '<ul class="rows">' + rulesNow.map(r => { const lv = E.effLevel(s, r); return '<li><div class="row-top"><strong>' + r.id + ': ' + esc(r.name) + '</strong>' + levelTag(lv) + '</div>' + (tag(r) ? '<span>' + tag(r) + '</span>' : '') + '<span class="small soft">Olay: ' + esc(evText(r)) + '</span><span class="small soft">Koşul: ' + cond(r) + '</span><span>' + esc(r.action) + '</span><span class="small">Karar: ' + esc(E.LEVELS[lv].name) + tm(r) + '.</span>' + editBtn(r) + '</li>'; }).join('') + '</ul>';""")
rep("""  return pagehead('kurallar', 'Kurallar', 'Olay gelir. Kural koşulu denetler. Kural işi IKA\\'ya ya da size verir.') +""",
"""  return pagehead('kurallar', 'Kurallar', 'Olay gelir. Kural koşulu denetler. Kural işi IKA\\'ya ya da size verir. Kuralları siz değiştirebilirsiniz.', '<button type="button" class="btn btn-primary" data-act="rule-new">Yeni kural</button>') +""")
rep("""'<div class="card card-flush"><div class="card-head"><h2>Kural listesi</h2><span class="small soft">' + E.RULES.length + ' kural</span></div>""",
"""'<div class="card card-flush"><div class="card-head"><h2>Kural listesi</h2><span class="small soft">' + rulesNow.length + ' kural. Kural sürümü ' + s.rulesVersion + '.</span><p class="small soft">Kilitli kurallar güvenlik içindir. Bu kurallar değiştirilemez.</p></div>""")
rep("""value="' + fmt(d, draft[d.key]) + '" aria-describedby""","""value="' + esc(rawInputs[d.key] ?? fmt(d, draft[d.key])) + '" aria-describedby""")
rep("""       'İşlem kaydı silinmez.', 'Veri bilinmiyorsa yeni risk açılmaz.']""","""       'İşlem kaydı silinmez.', 'Veri bilinmiyorsa yeni risk açılmaz.', 'K15, K16, K19, K20 ve K22 kuralları kilitlidir.']""")
s=s.replace("draft = { ...s.params }; formVersion = -1;","draft = { ...s.params }; rawInputs = {}; formVersion = -1;")
rep("defaults: () => { draft = E.defaultParams(); formVersion = -1;","defaults: () => { draft = E.defaultParams(); rawInputs = {}; formVersion = -1;")
rep("""  draft[inp.name] = parse(inp.value);
  syncFields();""","""  draft[inp.name] = parse(inp.value); rawInputs[inp.name] = inp.value;
  syncFields();""")
rep("""document.addEventListener('input', e => {
  const inp = e.target.closest('[data-field] input'); if (!inp) return;""","""document.addEventListener('input', e => {
  if (e.target.closest('[data-rf]')) { ruleInput(e.target); return; }
  const inp = e.target.closest('[data-field] input'); if (!inp) return;""")
rep("""function toast(msg) {
  const t = $('[data-toast]');""","""function toast(msg) {
  if (dlg.open) {
    let st = $('[data-dlgstatus]', dlg);
    if (!st) { st = document.createElement('p'); st.className = 'note-box'; st.setAttribute('role', 'status'); st.dataset.dlgstatus = ''; const h = $('.dialog-head', dlg); h ? h.after(st) : $('[data-dlgbody]').prepend(st); }
    st.textContent = msg; return;
  }
  const t = $('[data-toast]');""")
rep("""  if (!dlg.open) returnFocus = document.activeElement;""","""  if (!dlg.open) { returnFocus = document.activeElement; const a = returnFocus && returnFocus.dataset; returnKey = a && a.act ? [a.act, a.arg || ''] : null; }""")
rep("""  const back = returnFocus && document.contains(returnFocus) && returnFocus.offsetParent !== null ? returnFocus : $('#h-' + view);
  back.focus({ preventScroll: true }); returnFocus = null;""","""  let back = returnFocus && document.contains(returnFocus) && returnFocus.offsetParent !== null ? returnFocus : null;
  if (!back && returnKey) back = $$('[data-act="' + returnKey[0] + '"]').find(el => (el.dataset.arg || '') === returnKey[1] && el.offsetParent !== null);
  (back || $('#h-' + view)).focus({ preventScroll: true }); returnFocus = null; returnKey = null; rd = null;""")
rep("""      '<h3>Alım izni</h3><div class="btn-row">' + (c.lock
        ? '<button type="button" class="btn btn-option btn-primary" data-act="unlock" data-arg="' + id + '"><span>Alımı yeniden aç</span><span class="opt-note">Riski artırır</span></button>'
        : '<button type="button" class="btn btn-option" data-act="lock" data-arg="' + id + '"><span>Alımı dondur</span><span class="opt-note">Riski azaltır</span></button>') + '</div>' : '') +""",
"""      '<h3>Alım izni</h3>' + (c.lock ? '<p class="small soft">Kilit nedeni: ' + esc(Object.keys(c.locks || {}).map(k => k === 'user' ? 'siz' : k === 'rule' ? 'sizin kuralınız' : k).join(', ')) + '.</p>' : '') + '<div class="btn-row">' +
        ((c.locks || {}).user ? '' : '<button type="button" class="btn btn-option" data-act="lock" data-arg="' + id + '"><span>Alımı dondur</span><span class="opt-note">Riski azaltır</span></button>') +
        (c.lock ? '<button type="button" class="btn btn-option btn-primary" data-act="unlock" data-arg="' + id + '"><span>Alımı yeniden aç</span><span class="opt-note">Riski artırır</span></button>' : '') + '</div>' : '') +""")
rep("""lock: a => { const c = findCoin(s, a); c.lock = true; c.why""","""lock: a => { const c = findCoin(s, a); E.lockCoin(c, 'user'); c.why""")
rep("""    const c = findCoin(s, a); c.lock = false; c.why = 'Alım izni açık. IKA uygun sinyali bekliyor.'; E.log(s, '-', c.id + ' kilidi açıldı: "/locks/delete".', 'Siz'); coinDialog(a); render();""",
"""    const c = findCoin(s, a); E.unlockCoin(c, ['user', 'K12', 'rule']);
    if (c.lock) { coinDialog(a); render(); toast('Şu kilit sürüyor: ' + Object.keys(c.locks).join(', ') + '. Bu kilit kendi süresi dolunca açılır.'); return; }
    c.why = 'Alım izni açık. IKA uygun sinyali bekliyor.'; E.log(s, '-', c.id + ' kilidi açıldı: "/locks/delete".', 'Siz'); coinDialog(a); render();""")
rep("""'stop-entry': () => { E.setBot(s, 'stopentry', 'Yeni alımı siz durdurdunuz.', 'user');""","""'stop-entry': () => { E.setBot(s, 'stopentry', 'Yeni alımı siz durdurdunuz.', 'user', 'user');""")
rep("""    const why = userRiskBlock(); if (why) { toast(why); return; }
    s.bot = 'running'; s.stopReason = ''; s.stopSrc = ''; E.log(s, '-', 'Yeni alımlar açıldı: "/start".', 'Siz'); toast('Yeni alımlar açıldı.'); render();""",
"""    if (s.stops.some(x => x.src === 'loss')) { toast('Günlük kayıp sınırı dolu. Yeni alım yarın açılır.'); return; }
    if (s.queue.some(q => q.options.some(o => o.act === 'resume_entry'))) { toast('Önce bekleyen kararı verin. Kararlar bölümüne bakın.'); return; }
    const why = userRiskBlock(); if (why) { toast(why); return; }
    E.clearStops(s, x => x.src !== 'loss'); E.log(s, '-', 'Yeni alımlar açıldı: "/start".', 'Siz'); toast('Yeni alımlar açıldı.'); render();""")
rep("""  if (ap.outcome === 'block') return E.ruleById(ap.win).name + '. Onay bu engeli kaldırmaz.';""","""  if (ap.outcome === 'block') return (ap.win ? E.ruleById(ap.win, s).name + '. ' : '') + 'Onay bu engeli kaldırmaz.';""")
rep("""  const why = ok ? '' : dry.win ? E.ruleById(dry.win).name + '.' : failedLeaves(dry.trace.find(t => t.id === 'K16').tree, dry.facts).join(' ');""",
"""  const k16 = dry.trace.find(t => t.id === 'K16');
  const why = ok ? '' : dry.win ? E.ruleById(dry.win, s).name + '.' : k16 ? failedLeaves(k16.tree, dry.facts).join(' ') : 'Kurallar izin vermiyor.';""")
rep("""  else if (E.cond(node, facts) !== true) out.push(E.leafText(node) + '. Şu an: '""","""  else if (E.cond(node, facts, s.params) !== true) out.push(E.leafText(node, s.params) + '. Şu an: '""")
# rule editor code and actions
rep("/* ---------- Tıklamalar ---------- */", open(H+'rule-editor.js').read() + "\n/* ---------- Tıklamalar ---------- */")
rep("""  live: () => {""","""  ...RULE_ACTIONS,
  live: () => {""")
open(p,'w').write(s); print('ok')
