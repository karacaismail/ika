/* ---------- Pencereli kural düzenleyici ----------
   Bugünkü panel ve yeni düzen taslağı bu dosyayı birlikte kullanır.
   Dosya ekrana kendiliğinden dokunmaz. Sayfa "create" ile bir düzenleyici kurar ve kendi araçlarını verir.
   Sayfanın verdiği araçlar "host" nesnesindedir:
   state, esc, toast, openDialog, closeDialog, render, afterQueued, onLinkedRule, head, timeText, treeText, resChip, parse, dlg, flow.
   "flow" yalnız bugünkü panelde vardır. Akış içinden düzenleme o yolu kullanır. */
(function () {
  function create(host) {
    const E = globalThis.IkaEngine;
    const S = () => host.state();
    const esc = host.esc;
    const $ = (q, el = document) => el.querySelector(q);
    const $$ = (q, el = document) => [...el.querySelectorAll(q)];
    const csReg = {};       // açılır listeler
    let rd = null;          // düzenleyicinin taslağı

    /* ---------- Kural düzenleyici ----------
       Koşullar bir ağaçtır. Grup VE ya da VEYA olur. DEĞİL bir koşulu ya da grubu tersine çevirir.
       Kural kaydedilince motor taslağı denetler. Riski artırabilecek değişiklik K15 son onayına gider. */
    const LEVEL_WHO = {
      0: 'IKA işi yapar. Size haber vermez.',
      1: 'IKA işi yapar. Sonra size haber verir.',
      2: 'IKA size sorar. Süre dolunca güvenli seçenek uygulanır.',
      3: 'IKA size sorar ve cevabınızı bekler. Süre yoktur.',
      E: 'IKA işi engeller. Onayınız da bu engeli kaldırmaz.',
    };
    const RISK_NOTE = { up: 'Riski artırır', down: 'Riski azaltır', none: 'Riski değiştirmez' };
    const OP_WORD = { gte: '≥ en az', gt: '> büyük', lte: '≤ en çok', lt: '< küçük', eq: '= eşit' };
    const UNIT_WORD = { '%': 'yüzde' };
    const unitOf = f => (E.FACTS[f] || ['', ''])[1];
    const fmtNum = v => Number.isFinite(v) ? new Intl.NumberFormat('tr-TR', { useGrouping: false, maximumFractionDigits: 4 }).format(v) : '';
    let focusAfter = null;

    function fromEngine(n, neg = false) {
      if (n.not) return fromEngine(n.not, !neg);
      if (n.all || n.any) return { t: 'g', op: n.all ? 'all' : 'any', neg, kids: (n.all || n.any).map(k => fromEngine(k)) };
      const val = typeof n.value === 'boolean' ? { kind: 'bool', b: n.value }
        : n.value && typeof n.value === 'object' ? { kind: 'param', key: n.value.param }
        : { kind: 'num', n: n.value, raw: fmtNum(n.value) };
      return { t: 'l', field: n.field, op: n.op, neg, val };
    }
    function toEngine(m) {
      const x = m.t === 'g'
        ? (m.op === 'all' ? E.ALL(...m.kids.map(toEngine)) : E.ANY(...m.kids.map(toEngine)))
        : E.F(m.field, m.op, m.val.kind === 'bool' ? m.val.b : m.val.kind === 'param' ? E.P(m.val.key) : m.val.n);
      return m.neg ? E.NOT(x) : x;
    }
    const nodeAt = path => path.reduce((n, i) => n.kids[i], rd.root);
    const pathStr = path => path.length ? path.join('.') : 'root';
    const parsePath = a => a === 'root' ? [] : a.split('.').map(Number);
    function newLeaf(f) {
      return unitOf(f) === 'bool'
        ? { t: 'l', field: f, op: 'eq', neg: false, val: { kind: 'bool', b: true } }
        : { t: 'l', field: f, op: 'gte', neg: false, val: { kind: 'num', n: NaN, raw: '' } };
    }

    function buildRd(id) {
      const base = id ? E.ruleById(id, S()) : null;
      if (id && !base) { host.toast('Bu kural artık yok.'); return null; }
      if (base && base.locked) { host.toast('Bu kural kilitlidir. Değiştirilemez.'); return null; }
      let rd;
      if (base) {
        // Düzenleyici yalnız düzenlenebilir kısmı alır. Temel koşullar ayrı ve kilitli gösterilir.
        let root = fromEngine(E.ruleUserTree(S(), base, base.events[0]) || E.ALL());
        if (root.t !== 'g') root = { t: 'g', op: 'all', neg: false, kids: [root] };
        rd = { isNew: false, custom: !!base.custom, id: base.id, name: base.name, ev: base.events[0], events: base.events, root,
          level: E.effLevel(S(), base), act: base.act || null, coin: base.coin || null, enabled: E.ruleEnabled(S(), base), base };
      } else {
        rd = { isNew: true, custom: true, id: 'K' + (S().ruleSeq + 1), name: '', ev: 'DAY_LOSS', events: ['DAY_LOSS'],
          root: { t: 'g', op: 'all', neg: false, kids: [{ t: 'l', field: 'dayLossPct', op: 'gte', neg: false, val: { kind: 'num', n: 1.5, raw: '1,5' } }] },
          level: 1, act: 'stop_entry', coin: null, enabled: true, base: null };
      }
      return rd;
    }
    /* Kopya taslağından düzenleyici. Hazır kuralın işi katalogda yoktur. Bu yüzden riski azaltan iş seçili gelir ve not gösterilir. */
    function rdFromDraft(d) {
      let root = fromEngine(d.tree); if (root.t !== 'g') root = { t: 'g', op: 'all', neg: false, kids: [root] };
      const act = d.act || 'stop_entry', c = E.ACTION_CATALOG[act];
      return { isNew: true, custom: true, id: d.id, name: d.name, ev: d.events[0], events: d.events, root,
        level: c.levels.includes(d.level) ? d.level : c.levels.includes(1) ? 1 : c.levels[0], act, coin: c.coin ? (d.coin || '*') : null, enabled: true, base: null,
        copyNote: d.act ? 'Bu kural bir kopyadır. Kaydetmeden önce adını ve koşullarını kontrol edin.'
          : 'Bu kural hazır bir kuralın kopyasıdır. Hazır kuralın temel koşulları da sıradan koşul olarak geldi. Hazır kuralın işi kopyalanamaz. "Yeni alımları durdur" seçili geldi. IKA\'nın yapacağı işi 4. adımda seçin.' };
    }
    function openRuleCopy(id) {
      const d = E.copyRuleDraft(S(), id); if (!d) { host.toast('Bu kural kopyalanamaz.'); return; }
      rd = rdFromDraft(d);
      host.openDialog('<div class="rule-editor-wrap" data-reditor>' + editorHtml() + '</div>', true);
      updateRulePreview();
    }
    function hasRefs(id) { const r = E.ruleById(id, S()); return !!r && E.treeRefs(E.ruleUserTree(S(), r, r.events[0]) || E.ALL()).length > 0; }
    function openRuleEditor(id) {
      if (hasRefs(id)) { host.toast('Bu kural başka bir kurala bağlı. Bağlantılı kural görsel editörde açılır.'); host.onLinkedRule(id); return; }
      const next = buildRd(id); if (!next) return;
      rd = next;
      host.openDialog('<div class="rule-editor-wrap" data-reditor>' + editorHtml() + '</div>', true);
      updateRulePreview();
    }
    function ruleDraft() {
      const tree = toEngine(rd.root);
      if (rd.custom) return { custom: true, isNew: rd.isNew, id: rd.id, name: rd.name, events: [rd.ev], tree, level: rd.level, act: rd.act, coin: rd.coin, enabled: rd.enabled };
      return { id: rd.id, tree, level: rd.level, enabled: rd.enabled };
    }
    const levelsFor = () => rd.custom ? E.ACTION_CATALOG[rd.act].levels : E.allowedLevels(rd.base);
    function rdTimeout() {
      if (rd.base && rd.base.tkey) { const v = S().params[rd.base.tkey]; return rd.base.tkey === 't14' ? v * 1440 : v; }
      return S().params.tGeneric;
    }
    function factOptions() {
      const evs = rd.custom ? [rd.ev] : rd.events;
      const set = new Set(evs.flatMap(e => E.factsForEvent(e)));
      (function walk(n) { if (n.t === 'g') n.kids.forEach(walk); else set.add(n.field); })(rd.root);
      return [...set].filter(f => E.FACTS[f]).map(f => [f, E.FACTS[f][0]]).sort((a, b) => a[1].localeCompare(b[1], 'tr'));
    }

    /* Markalı açılır liste. İşletim sisteminin menüsü kullanılmaz. */
    function cselect(id, labelId, options, value, extraCls = '') {
      csReg[id] = { options, value };
      const cur = options.find(o => o[0] === value);
      return '<div class="cs ' + extraCls + '"><button type="button" class="cs-btn" id="csb-' + id + '" aria-haspopup="listbox" aria-expanded="false" aria-controls="csl-' + id + '" aria-labelledby="' + labelId + ' csb-' + id + '" data-act="cs-open" data-arg="' + id + '"><span>' + esc(cur ? cur[1] : 'Seçin') + '</span>' +
        '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 8l4 4 4-4"/></svg></button>' +
        '<ul class="cs-list" role="listbox" id="csl-' + id + '" aria-labelledby="' + labelId + '" hidden>' +
        options.map((o, i) => '<li role="option" id="cso-' + id + '-' + i + '" tabindex="-1" aria-selected="' + (o[0] === value) + '" data-act="cs-pick" data-arg="' + id + '|' + i + '">' + esc(o[1]) + '</li>').join('') + '</ul></div>';
    }
    function csClose(list, focusBtn) {
      if (!list || list.hidden) return;
      list.hidden = true;
      const b = list.previousElementSibling; b.setAttribute('aria-expanded', 'false');
      if (focusBtn) b.focus();
    }
    function csOpen(id) {
      $$('.cs-list').forEach(l => { if (l.id !== 'csl-' + id) csClose(l); });
      const list = document.getElementById('csl-' + id), btn = document.getElementById('csb-' + id);
      if (!list.hidden) { csClose(list, true); return; }
      list.hidden = false; btn.setAttribute('aria-expanded', 'true');
      // Liste ekranın sağından taşarsa düğmenin sağ kenarına hizalanır. Sayfa yana kaymaz.
      list.classList.remove('cs-list-end');
      if (list.getBoundingClientRect().right > document.documentElement.clientWidth - 8) list.classList.add('cs-list-end');
      (list.querySelector('[aria-selected="true"]') || list.querySelector('[role="option"]')).focus();
    }
    function csPick(id, i) {
      const v = csReg[id].options[i][0];
      if (id === 'ev') rd.ev = v;
      else if (id === 'coin') rd.coin = v;
      else {
        const [kind, ps] = id.split(':'), n = nodeAt(parsePath(ps));
        if (kind === 'f') {
          n.field = v; const u = unitOf(v);
          if (u === 'bool') { n.op = 'eq'; if (n.val.kind !== 'bool') n.val = { kind: 'bool', b: true }; }
          else {
            if (!E.OPS_FOR(v).includes(n.op) || n.val.kind === 'bool') n.op = 'gte';
            if (n.val.kind === 'bool' || (n.val.kind === 'param' && E.PARAM_BY_KEY[n.val.key].unit !== u)) n.val = { kind: 'num', n: NaN, raw: '' };
          }
        }
        if (kind === 'o') n.op = v;
        if (kind === 'v') { if (v === 'num') { if (n.val.kind !== 'num') n.val = { kind: 'num', n: NaN, raw: '' }; } else n.val = { kind: 'param', key: v.slice(2) }; }
      }
      focusAfter = ['cs-open', id];
      rerenderEditor();
    }

    function radio(act, val, checked, title, text) {
      return '<button type="button" class="choice" role="radio" aria-checked="' + checked + '" tabindex="' + (checked ? 0 : -1) + '" data-act="' + act + '" data-arg="' + val + '"><span class="choice-title">' + esc(title) + '</span><span class="choice-text">' + esc(text) + '</span></button>';
    }
    function leafHtml(m, path) {
      const ps = pathStr(path), u = unitOf(m.field), lid = 'lbl-' + ps;
      const facts = rd.inFlow ? rd.facts : E.baseFacts(S()), params = rd.inFlow ? rd.params : S().params;
      const known = rd.inFlow ? facts[m.field] !== undefined : E.BASE_FACTS.includes(m.field), nowWord = rd.inFlow ? 'Bu örnekte' : 'Şu an';
      let h = '<li class="rl"><span class="sr-only" id="' + lid + '">Koşul ' + path.map(i => i + 1).join('.') + '</span><span class="sr-only" id="lf-' + ps + '">bilgi</span><span class="sr-only" id="lo-' + ps + '">karşılaştırma</span><span class="sr-only" id="lv-' + ps + '">değer türü</span><div class="rl-row">' + cselect('f:' + ps, lid + ' lf-' + ps, factOptions(), m.field);
      if (u === 'bool') {
        h += '<button type="button" class="switch" role="switch" aria-checked="' + (m.val.b === true) + '" aria-label="Değer" data-act="r-bool" data-arg="' + ps + '|' + (m.val.b === true ? '0' : '1') + '"><span class="switch-track"><span class="switch-thumb"></span></span><span aria-hidden="true">' + (m.val.b === true ? 'Evet' : 'Hayır') + '</span></button>';
      } else {
        h += cselect('o:' + ps, lid + ' lo-' + ps, E.OPS_FOR(m.field).map(o => [o, OP_WORD[o]]), m.op, 'cs-narrow');
        const params = E.PARAMS.filter(d => d.unit === u);
        h += cselect('v:' + ps, lid + ' lv-' + ps, [['num', 'Bu sayı']].concat(params.map(d => ['p:' + d.key, 'Ayar: ' + d.label])), m.val.kind === 'param' ? 'p:' + m.val.key : 'num');
        if (m.val.kind === 'num') h += '<div class="input-wrap"><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="Koşulun sayısı" data-rf="num" data-arg="' + ps + '" value="' + esc(m.val.raw) + '"><span class="unit">' + esc(UNIT_WORD[u] || u) + '</span></div>';
      }
      h += '<div class="seg"><button type="button" data-act="r-neg" data-arg="' + ps + '" aria-pressed="' + m.neg + '">DEĞİL</button></div>' +
        '<button type="button" class="btn btn-quiet" data-act="r-del" data-arg="' + ps + '">Koşulu sil</button></div>';
      let res = null; try { res = E.cond(toEngine(m), facts, params); } catch (e) { res = null; }
      h += '<span class="meta">' + (m.neg ? '<span>Tersine çevrildi.</span>' : '') + '<span>' + (known ? nowWord + ': ' + esc(E.factValue(m.field, facts[m.field])) + '.' : rd.inFlow ? 'Bu bilgi bu örnekte yok.' : 'Bu bilgi olayla gelir.') + '</span>' + (rd.inFlow ? '<span data-chip="' + ps + '">' + host.resChip(res) + '</span>' : known ? host.resChip(res) : '') + '</span></li>';
      return h;
    }
    function groupHtml(m, path) {
      const ps = pathStr(path), root = !path.length, join = m.op === 'all' ? 'VE' : 'VEYA';
      return '<div class="rg" role="group" aria-label="' + (root ? 'Ana koşul grubu' : 'Alt koşul grubu') + '">' +
        '<div class="rg-head"><div class="seg" role="radiogroup" aria-label="Koşulları bağla">' +
        [['all', 'VE'], ['any', 'VEYA']].map(([op, w]) => '<button type="button" role="radio" data-act="r-op" data-arg="' + ps + '|' + op + '" aria-checked="' + (m.op === op) + '" tabindex="' + (m.op === op ? 0 : -1) + '">' + w + '</button>').join('') +
        '</div><div class="seg"><button type="button" data-act="r-neg" data-arg="' + ps + '" aria-pressed="' + m.neg + '" aria-label="Grubu tersine çevir: DEĞİL">DEĞİL</button></div>' +
        '<span class="small soft">' + (!m.kids.length ? 'Ek koşul yok.' : m.op === 'all' ? 'Hepsi sağlanmalı.' : 'En az biri yeter.') + (m.neg ? ' Sonra grubun sonucu tersine çevrilir.' : '') + '</span>' +
        (root ? '<span class="small soft" data-parts>Parça: ' + rdParts() + ' / ' + E.TREE_MAX_PARTS + '</span>' : '') +
        (rd.inFlow ? '<span class="meta"><span>' + (root ? 'Kuralın sonucu bu örnekte:' : 'Grubun sonucu:') + '</span><span data-chip="' + ps + '">' + host.resChip(groupResult(m)) + '</span></span>' : '') + '</div>' +
        '<ol class="rg-kids">' + m.kids.map((k, i) => (i ? '<li class="rg-join" aria-hidden="true">' + join + '</li>' : '') + (k.t === 'g' ? '<li>' + groupHtml(k, path.concat(i)) + '</li>' : leafHtml(k, path.concat(i)))).join('') + '</ol>' +
        '<div class="btn-row"><button type="button" class="btn" data-act="r-add-leaf" data-arg="' + ps + '"' + (rdParts() + 1 > E.TREE_MAX_PARTS ? ' disabled' : '') + '>Koşul ekle</button>' +
        (path.length < 2 ? '<button type="button" class="btn" data-act="r-add-group" data-arg="' + ps + '"' + (rdParts() + 2 > E.TREE_MAX_PARTS ? ' disabled' : '') + '>Grup ekle</button>' : '') +
        (root ? '' : '<button type="button" class="btn btn-quiet" data-act="r-del" data-arg="' + ps + '">Grubu sil</button>') + '</div></div>';
    }
    function rdCore() { return rd.custom ? E.ruleCore({ custom: true, act: rd.act }) : E.ruleCore(rd.base); }
    function rdParts() { try { return E.treeParts(toEngine(rd.root)); } catch (e) { return 0; } }
    function coreHtml() {
      const core = rdCore(); if (!core.length) return '';
      const p = rd.inFlow ? rd.params : S().params;
      return '<div class="re-core"><p><strong>Temel koşullar</strong> <span class="tag tag-wait">Kilitli</span></p>' +
        '<p class="small soft">Bu koşullar her zaman geçerlidir. Silinemez ve değiştirilemez. Sayılarını "Ayarlar" bölümünden değiştirirsiniz.</p><ul class="re-core-list">' +
        core.map(n => { let r = null; if (rd.inFlow) { try { r = E.cond(n, rd.facts, p); } catch (e) { r = null; } }
          return '<li><span>' + esc(E.leafText(n, p)) + '</span>' + (rd.inFlow ? host.resChip(r) : '') + '</li>'; }).join('') + '</ul>' +
        '<p class="small soft">Aşağıdaki koşullar da sağlanmalı. Ek koşul eklemek zorunlu değildir.</p></div>';
    }
    function conflictHtml(d) {
      const ids = E.ruleConflicts(S(), d); if (!ids.length) return '';
      return '<div class="note-box"><p>Bu kural ' + ids.join(', ') + ' ile çelişebilir. İkisinin önceliği aynıdır ama karar sahibi farklıdır. İkisi aynı anda sağlanırsa hiçbiri çalışmaz.</p></div>';
    }
    function groupResult(m) { try { return E.cond(toEngine(m), rd.facts, rd.params); } catch (e) { return null; } }
    function editorHtml() {
      const levels = levelsFor();
      if (!levels.includes(rd.level)) rd.level = levels.includes(1) ? 1 : levels[0];
      let h = host.head(rd.isNew ? 'Yeni kural' : 'Kuralı düzenle: ' + rd.id,
        rd.custom ? 'Bu kuralın her parçasını siz seçersiniz.' : 'Bu kural hazır gelir. Koşulu, karar verecek kişiyi ve açık olmasını değiştirebilirsiniz.');
      if (rd.copyNote) h += '<div class="note-box"><p>' + esc(rd.copyNote) + '</p></div>';
      h += '<div class="rule-editor">';
      h += '<section class="re-step" aria-labelledby="re1"><h3 id="re1">1. Olay</h3>';
      if (rd.custom) h += '<div class="field"><label for="rname">Kuralın adı</label><div class="input-wrap"><input id="rname" type="text" data-rf="name" value="' + esc(rd.name) + '" autocomplete="off" placeholder="Örnek: Kayıp artınca alımı durdur"></div></div>' +
        '<div class="field"><span class="field-label" id="lbl-ev">Hangi olay gelince denetlensin?</span>' + cselect('ev', 'lbl-ev', E.CUSTOM_EVENTS.map(e => [e, E.EVENTS[e]]), rd.ev) + '</div>';
      else h += '<p class="re-fixed"><strong>' + esc(rd.name) + '</strong><br>Olay: ' + esc(rd.events.map(e => E.EVENTS[e]).join(', ')) + '</p>';
      h += '</section>';
      h += '<section class="re-step" aria-labelledby="re2"><h3 id="re2">2. Koşul</h3><p class="small soft">VE seçilirse koşulların hepsi sağlanmalı. VEYA seçilirse biri yeter. DEĞİL koşulu tersine çevirir. Bir bilgi gelmezse sonuç "Bilinmiyor" olur. Bilinmeyen sonuç işi başlatmaz.</p>' + coreHtml() + groupHtml(rd.root, []) + '</section>';
      h += '<section class="re-step" aria-labelledby="re3"><h3 id="re3">3. Kim karar verir?</h3><div class="choices" role="radiogroup" aria-labelledby="re3">' +
        levels.map(lv => radio('r-level', String(lv), rd.level === lv, (lv === 'E' ? 'Engel' : 'Düzey ' + lv) + ': ' + E.LEVELS[lv].name, LEVEL_WHO[lv] + (lv === 2 ? ' Süre: ' + host.timeText(rdTimeout()) + '.' : ''))).join('') + '</div></section>';
      h += '<section class="re-step" aria-labelledby="re4"><h3 id="re4">4. IKA ne yapsın?</h3>';
      if (rd.custom) {
        h += '<div class="choices" role="radiogroup" aria-labelledby="re4">' + Object.entries(E.ACTION_CATALOG).map(([k, c]) => radio('r-act', k, rd.act === k, c.label,
          RISK_NOTE[c.risk] + '.' + (c.levels.length === 1 ? ' Yalnız Engel düzeyiyle çalışır.' : c.levels.length === 2 ? ' Yalnız düzey 0 ve 1 ile çalışır.' : ''))).join('') + '</div>';
        if (E.ACTION_CATALOG[rd.act].coin) h += '<div class="field"><span class="field-label" id="lbl-coin">Hangi coin?</span>' + cselect('coin', 'lbl-coin', [['*', 'Olaydaki coin']].concat(E.activeCoins(S()).map(c => [c.id, c.name + ' (' + c.id + ')'])), rd.coin) + '</div>';
      } else h += '<p class="re-fixed">' + esc(rd.base.action) + '</p>';
      h += '</section>';
      h += '<section class="re-step" aria-labelledby="re5"><h3 id="re5">5. Kural çalışsın mı?</h3><button type="button" class="switch" role="switch" aria-checked="' + rd.enabled + '" aria-labelledby="re5" data-act="r-enabled"><span class="switch-track"><span class="switch-thumb"></span></span><span aria-hidden="true">' + (rd.enabled ? 'Açık' : 'Kapalı') + '</span></button></section>';
      h += '<section class="re-step re-preview" aria-labelledby="re6"><h3 id="re6">Kural nasıl okunur</h3><div data-rpreview></div></section>';
      h += '<div data-rerrors aria-live="polite"></div>';
      h += '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Vazgeç</button>' + (rd.custom && !rd.isNew ? '<button type="button" class="btn btn-danger-soft" data-act="r-remove">' + (E.ruleChangeRisk(S(), { custom: true, id: rd.id, remove: true }) === 'up' ? 'Silmeyi onaya gönder' : 'Kuralı sil') + '</button>' : '') +
        '<button type="button" class="btn btn-primary" data-act="r-save" data-rsave>Kaydet</button></div></div>';
      return h;
    }
    function rerenderEditor() {
      const box = $('[data-reditor]'); if (!box || !rd) return;
      const a = document.activeElement, key = focusAfter || (a && a.dataset && a.dataset.act ? [a.dataset.act, a.dataset.arg || ''] : null);
      focusAfter = null;
      const body = rd.inFlow ? null : $('.dialog-body', host.dlg), top = body ? body.scrollTop : 0;
      box.innerHTML = rd.inFlow ? host.flow.editorHtml() : editorHtml();
      if (body) body.scrollTop = top;
      if (rd.inFlow) host.flow.fillPreview(false); else updateRulePreview();
      const el = key && $$('[data-act="' + key[0] + '"]', box).find(x => (x.dataset.arg || '') === key[1]);
      (el || $(rd.inFlow ? '#fe-title' : '#dlg-title')).focus({ preventScroll: true });
    }
    function updateRulePreview() {
      const box = $('[data-rpreview]'); if (!box || !rd) return;
      if (rd.inFlow) { host.flow.fillPreview(true); return; }
      const d = ruleDraft(), errs = E.validateRule(S(), d);
      const ev = rd.custom ? E.EVENTS[rd.ev] : rd.events.map(e => E.EVENTS[e]).join(' ya da ');
      const what = rd.custom ? E.ACTION_CATALOG[rd.act].label + (E.ACTION_CATALOG[rd.act].coin ? ' (' + (rd.coin === '*' ? 'olaydaki coin' : rd.coin || 'coin seçilmedi') + ')' : '') + '.' : rd.base.action;
      let res = null; try { res = E.cond(d.tree, E.baseFacts(S()), S().params); } catch (e) { res = null; }
      box.innerHTML = '<div class="note-box"><p>"' + esc(ev) + '" olayı gelince IKA koşula bakar.</p><p>Koşul: ' + esc(host.treeText(d.tree)) + '.</p><p>Koşul sağlanırsa karar: ' + esc(LEVEL_WHO[rd.level]) + '</p><p>İş: ' + esc(what) + '</p>' +
        (rd.enabled ? '<p>Aynı olayda birden çok kural sağlanabilir. O zaman yalnız önceliği en yüksek kural çalışır. Hazır koruma kuralları sizin kuralınızdan önce çalışır. Riski artıran kurallar en son çalışır.</p>' : '<p>Kural kapalı. IKA bu kuralı denetlemez.</p>') + '</div><p class="meta"><span>Şu anki verilerle koşul:</span>' + host.resChip(res) + '</p>';
      const btn = $('[data-rsave]');
      const er = $('[data-rerrors]');
      if (errs.length) {
        er.innerHTML = '<div class="verdict verdict-no"><strong>Kaydetmeden önce düzeltin</strong><ul>' + errs.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
        btn.disabled = true; btn.textContent = 'Kaydet'; return;
      }
      const risk = E.ruleChangeRisk(S(), d);
      btn.disabled = risk === 'none';
      btn.textContent = risk === 'up' ? 'Son onaya gönder' : risk === 'none' ? 'Değişiklik yok' : 'Kaydet';
      er.innerHTML = conflictHtml(d) + (risk === 'up' ? '<div class="note-box">Bu değişiklik riski artırabilir. Son onayı "Kararlar" bölümünde verirsiniz.</div>'
        : risk === 'down' ? '<div class="note-box">Bu değişiklik riski artırmaz. Kaydedince hemen geçerli olur.</div>' : '');
    }
    function ruleInput(t) {
      if (!rd) return;
      if (t.dataset.rf === 'name') rd.name = t.value;
      if (t.dataset.rf === 'num') { const n = nodeAt(parsePath(t.dataset.arg)); n.val = { kind: 'num', raw: t.value, n: host.parse(t.value) }; }
      updateRulePreview();
    }
    function saveRule(remove) {
      if (rd.inFlow) { host.flow.save(); return; }
      const d = remove ? { custom: true, id: rd.id, remove: true } : ruleDraft();
      if (!remove) { const errs = E.validateRule(S(), d); if (errs.length) { updateRulePreview(); return; } }
      const r = E.submitRule(S(), d);
      if (!r.ok) { host.toast(r.msg); return; }
      host.closeDialog(); host.toast(r.msg); host.render();
      if (r.queued) host.afterQueued();
    }

    // Düzenleyicinin düğmeleri. Sayfa bu eylemleri kendi tıklama tablosuna ekler.
    const actions = {
    'cs-open': a => csOpen(a),
    'cs-pick': a => { const [id, i] = a.split('|'); csPick(id, +i); },
    'r-op': a => { const [ps, op] = a.split('|'); nodeAt(parsePath(ps)).op = op; rerenderEditor(); },
    'r-neg': a => { const n = nodeAt(parsePath(a)); n.neg = !n.neg; rerenderEditor(); },
    'r-bool': a => { const [ps, b] = a.split('|'); nodeAt(parsePath(ps)).val = { kind: 'bool', b: b === '1' }; rerenderEditor(); },
    'r-add-leaf': a => { const p = parsePath(a), g = nodeAt(p); g.kids.push(newLeaf(factOptions()[0][0])); focusAfter = ['cs-open', 'f:' + pathStr(p.concat(g.kids.length - 1))]; rerenderEditor(); },
    'r-add-group': a => { const p = parsePath(a), g = nodeAt(p); g.kids.push({ t: 'g', op: g.op === 'all' ? 'any' : 'all', neg: false, kids: [newLeaf(factOptions()[0][0])] }); focusAfter = ['r-op', pathStr(p.concat(g.kids.length - 1)) + '|' + (g.op === 'all' ? 'any' : 'all')]; rerenderEditor(); },
    'r-del': a => { const p = parsePath(a), parent = nodeAt(p.slice(0, -1)); parent.kids.splice(p[p.length - 1], 1); focusAfter = ['r-add-leaf', pathStr(p.slice(0, -1))]; rerenderEditor(); },
    'r-level': a => { rd.level = a === 'E' ? 'E' : +a; rerenderEditor(); },
    'r-act': a => { rd.act = a; const c = E.ACTION_CATALOG[a]; if (!c.levels.includes(rd.level)) rd.level = c.levels.includes(1) ? 1 : c.levels[0]; rd.coin = c.coin ? (rd.coin || '*') : null; rerenderEditor(); },
    'r-enabled': () => { rd.enabled = !rd.enabled; rerenderEditor(); },
    'r-save': () => saveRule(false),
    'r-remove': () => saveRule(true),
    };
    /* Klavye: açılır listede oklar, Home, End, Enter ve Escape çalışır. Seçim kartlarında oklar seçimi taşır. */
    function keydown(e) {
      const t = e.target;
      if (!t.matches) return;
      if (t.matches('[role="option"]')) {
        const list = t.closest('[role="listbox"]'), opts = $$('[role="option"]', list), i = opts.indexOf(t);
        if (e.key === 'ArrowDown') { e.preventDefault(); (opts[i + 1] || t).focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); (opts[i - 1] || t).focus(); }
        else if (e.key === 'Home') { e.preventDefault(); opts[0].focus(); }
        else if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1].focus(); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); csClose(list, true); }
        else if (e.key === 'Tab') { e.preventDefault(); csClose(list, true); }
        return;
      }
      if (t.matches('.cs-btn') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); csOpen(t.dataset.arg); return; }
      if (t.matches('[role="radio"]') && ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) {
        e.preventDefault();
        const g = $$('[role="radio"]', t.closest('[role="radiogroup"]')), i = g.indexOf(t);
        const next = g[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + g.length) % g.length];
        focusAfter = [next.dataset.act, next.dataset.arg];
        next.click();
      }
    }
    // Açılır listenin dışına dokunulunca liste kapanır.
    function pointerdown(e) { if (!e.target.closest('.cs')) $$('.cs-list').forEach(l => csClose(l)); }
    // Açık liste varken Escape önce listeyi kapatır.
    function cancel(e) { const open = $$('.cs-list', host.dlg).find(l => !l.hidden); if (open) { e.preventDefault(); csClose(open, true); } }

    return {
      get rd() { return rd; }, set rd(v) { rd = v; },
      get focusAfter() { return focusAfter; }, set focusAfter(v) { focusAfter = v; },
      actions, keydown, pointerdown, cancel,
      openRuleEditor, openRuleCopy, buildRd, ruleDraft, saveRule, ruleInput,
      fromEngine, toEngine, nodeAt, parsePath, pathStr, newLeaf, factOptions,
      editorHtml, rerenderEditor, updateRulePreview, cselect, csClose, csOpen, radio, leafHtml, groupHtml, coreHtml, conflictHtml,
      levelsFor, rdTimeout, hasRefs, LEVEL_WHO,
    };
  }
  globalThis.IkaKuralPenceresi = { create };
})();
