/* IKA yeni düzen taslağı.
   Menü beş bölümdür. Her işin tek bir yeri vardır. Açıklamalar "Rehber" bölümündedir.
   Veri, panelin kural motorundan gelir. Düğmeler yalnız örnek veriyi değiştirir. */
(function () {
  const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim, W = globalThis.IkaW3;
  const $ = (q, el = document) => el.querySelector(q);
  const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = (n, d = 0) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  const nf1 = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n);
  const pct = (a, b) => (b ? (a / b) * 100 : 0);

  // Kurallar bu tarayıcıda saklanır. Sayfa açılırken bildirim alanı henüz hazır değildir. Bu yüzden bildirim bir adım sonra gösterilir.
  const store = Y.ruleStore({ storage: (() => { try { return localStorage; } catch (e) { return null; } })(), E, toast: m => setTimeout(() => toast(m)) });
  addEventListener('storage', e => store.otherTab(e));
  // Örnek durum: Freqtrade sessiz kaldı. Böylece bir açık sorun ve bir bekleyen karar vardır. Kayıtlı kurallar önce yüklenir.
  // Kayıt yarıda okunduysa durum karışık olabilir. O zaman durum hazır kurallarla yeniden kurulur.
  const freshState = load => { let x = E.initialState(); if (load && !store.load(x)) x = E.initialState(); E.SIMS.find(k => k.key === 'ft_silent').run(x); return x; };
  let s = freshState(true);

  let r = Y.route(location.hash), firstRender = true;
  let decTab = 'bekleyen', ruleWho = 'hepsi', histTab = 'olay', whoF = 'Hepsi';
  let draft = { ...s.params }, draftBase = { ...s.params }, raw = {};

  /* ---------- Simgeler ---------- */
  const ICON = {
    durum: '<path d="M3 10.5 10 4l7 6.5"/><path d="M5 9v7h10V9"/>',
    kararlar: '<circle cx="10" cy="10" r="7"/><path d="m7 10 2 2 4-4"/>',
    coinler: '<circle cx="10" cy="10" r="7"/><path d="M8 6.5h3a1.75 1.75 0 010 3.5H8h3.5a1.75 1.75 0 010 3.5H8zM9.5 5v1.5M9.5 13.5V15"/>',
    kurallar: '<path d="M4 5h12M4 10h12M4 15h7"/>',
    diger: '<circle cx="5" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/>',
    ileri: '<path d="m8 5 5 5-5 5"/>',
    geri: '<path d="m12 5-5 5 5 5"/>',
    asagi: '<path d="m5 8 5 5 5-5"/>',
  };
  const icon = k => '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>';

  /* ---------- Ortak parçalar ---------- */
  const total = () => s.cash + s.coins.reduce((a, c) => a + c.value, 0);
  const levelName = lv => (lv === 'E' ? 'Engel: onay bile yetmez' : E.LEVELS[lv].name);
  const head = (title, back) => (back ? '<a class="btn btn-quiet t-back" href="#' + esc(back[0]) + '">' + icon('geri') + esc(back[1]) + '</a>' : '') +
    '<h1 id="h-ekran" tabindex="-1">' + esc(title) + '</h1>';
  const seg = (act, items, cur, label) => '<div class="seg" role="group" aria-label="' + esc(label) + '">' +
    items.map(([k, t]) => '<button type="button" data-act="' + act + '" data-arg="' + k + '" aria-pressed="' + (k === cur) + '">' + esc(t) + '</button>').join('') + '</div>';
  const rowLink = (href, title, sub, side) => '<li><a class="t-row" href="' + href + '"><span class="t-row-main"><span class="t-row-title">' + title + '</span>' +
    (sub ? '<span class="t-row-sub">' + sub + '</span>' : '') + '</span><span class="t-row-side">' + (side || '') + icon('ileri') + '</span></a></li>';
  function measure(label, val, limit, unit, note) {
    const w = Math.min(100, pct(val, limit));
    return '<div class="t-measure"><div class="t-measure-top"><span>' + esc(label) + '</span><strong>' + unit + nf1(val) + ' / ' + unit + nf1(limit) + '</strong></div>' +
      '<div class="meter' + (val >= limit ? ' is-bad' : '') + '" role="img" aria-label="Sınırın yüzde ' + nf(w) + ' kısmı doldu"><span style="width:' + w + '%"></span></div>' +
      (val >= limit ? '<p class="t-answer is-bad">Sınır doldu.</p>' : '') + '<p class="small soft">' + esc(note) + '</p></div>';
  }
  const timeText = m => m == null ? 'Süre yok. Karar sizde bekler.' : m >= 1440 ? nf(m / 1440) + ' gün' : nf(m) + ' dakika';
  // Coinin simgesi ve adı yan yana durur. Simge yalnız süstür. Ekran okuyucu adı okur.
  const coinName = (id, text, small) => '<span class="coin-cell' + (small === false ? '' : ' coin-cell-sm') + '">' + W.coinSymbol(id, small !== false) + '<span>' + text + '</span></span>';
  // Durum işareti: renk tek başına bilgi taşımaz. İşaretin adı ekran okuyucuya söylenir ve yanında yazı vardır.
  const STATE_PATH = { ok: '<path d="m6 10.5 2.5 2.5L14 7.5"/>', warn: '<path d="M10 6v5M10 14h.01"/>', bad: '<path d="m7 7 6 6M13 7l-6 6"/>' };
  const stateMark = (st, word) => '<svg class="t-mark is-' + st + '" viewBox="0 0 20 20" role="img" aria-label="' + esc(word) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5" stroke-width="1.6"/>' + STATE_PATH[st] + '</svg>';
  function botPill() {
    if (s.bot === 'running') return '<span class="pill pill-run"><span class="dot"></span>Alım açık</span>';
    if (s.bot === 'stopentry') return '<span class="pill tag-warn"><span class="dot"></span>Yeni alım kapalı</span>';
    return '<span class="pill pill-stop"><span class="dot"></span>IKA durdu</span>';
  }

  /* ---------- 1. Durum ---------- */
  function vDurum() {
    const probs = E.openProblems(s), q = s.queue.length, eq = total(), p = s.params;
    let answer;
    if (s.halted) answer = '<p class="t-answer is-bad">IKA durdu. Alım ve satım yapılmıyor.</p><div class="btn-row"><button type="button" class="btn" data-act="resume">Yeniden başlatmayı iste</button></div>';
    else if (probs.length) answer = '<p class="t-answer is-bad">' + probs.length + ' sorun var: ' + esc(probs.map(x => x.name).join(', ')) + '.</p>';
    else answer = '<p class="t-answer is-ok">Her şey yolunda.</p>';
    const userStop = s.stops.some(x => x.src === 'user') && !s.halted;
    const health = Y.healthRows(s), alloc = Y.allocation(s), risk = E.openRiskPct(s), openN = s.coins.filter(c => c.trade).length;
    // Renk adı yalnız harf ve rakamdır. Başka bir şey stile yazılmaz.
    const swatch = id => { const k = id === 'USDT' ? 'cash' : String(id).toLowerCase(); return /^[a-z0-9]+$/.test(k) ? 'var(--coin-' + k + ', var(--color-surface-raised))' : 'var(--color-surface-raised)'; };
    const feed = s.events.slice(0, 5);
    return head('Durum') +
      '<section class="t-block" aria-labelledby="d1"><h2 id="d1">Her şey yolunda mı?</h2>' + answer +
        (s.stops.length ? '<ul class="t-list">' + Y.stopReasons(s).map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' : '') +
        (userStop ? '<p>Yeni alımı siz durdurdunuz. Açık işlemler sürüyor.</p><div class="btn-row"><button type="button" class="btn" data-act="resume">Yeni alımı aç</button></div>' : '') +
        '<details class="t-group" data-group="sistem"><summary>Sistemin ayrıntıları' + icon('asagi') + '</summary><div class="t-group-body"><ul class="t-facts t-health">' +
          health.map(h => '<li>' + stateMark(h.state, h.word) + '<span class="k">' + (h.glyph ? W.w3(h.glyph, 't-glyph') : '') + esc(h.label) + '</span><span' + (h.label === 'Fiyat verisi' ? ' data-age' : '') + '>' + esc(h.value) + '</span></li>').join('') + '</ul>' +
          '<p class="small soft">Ayar sürümü ' + s.paramsVersion + '. Kural sürümü ' + s.rulesVersion + '.</p></div></details>' +
      '</section>' +
      '<section class="t-block" aria-labelledby="d2"><h2 id="d2">Sizden beklenen</h2>' +
        (q ? '<p class="t-answer is-human">' + q + ' karar sizi bekliyor.</p><ul class="t-list">' + s.queue.slice(0, 3).map(x => '<li>' + esc(x.title) + '</li>').join('') + '</ul>' +
          (q > 3 ? '<p class="small soft">' + (q - 3) + ' karar daha var.</p>' : '') + '<div class="btn-row"><a class="btn btn-primary" href="#kararlar">' + (q > 1 ? 'Kararları aç' : 'Kararı aç') + '</a></div>'
           : '<p>Şu an sizden beklenen karar yok.</p>') +
      '</section>' +
      '<section class="t-block" aria-labelledby="d3"><h2 id="d3">Para</h2>' +
        '<p class="t-big">' + nf(eq) + '<span class="unit">USDT</span></p>' +
        '<p class="small soft">Nakit ' + nf(s.cash) + ' USDT. Nakit en az yüzde ' + nf(p.minCash) + ' olmalı.</p>' +
        measure('Bugünkü kayıp', s.dayLossPct, p.dayLoss, '%', 'Sınıra ulaşınca yeni alım gün boyu durur.') +
        measure('Tepeden düşüş', s.ddPct, p.drawdown, '%', 'Sınıra ulaşınca IKA her şeyi satar ve durur.') +
        measure('Açık işlemlerin olası kaybı', risk, p.openRisk, '%', openN + ' işlem açık. Sınır dolacaksa IKA yeni alım yapmaz.') +
        '<details class="t-group" data-group="dagilim"><summary>Paranın dağılımı' + icon('asagi') + '</summary><div class="t-group-body">' +
          '<div class="alloc-bar" role="img" aria-label="Paranın dağılımı. Ayrıntı aşağıdaki listededir.">' + alloc.map(a => '<span style="flex-basis:' + a.share + '%;background:' + swatch(a.id) + '"></span>').join('') + '</div>' +
          '<ul class="t-facts">' + alloc.map(a => '<li><span class="k">' + coinName(a.id, esc(a.name)) + '</span><span>' + nf(a.value) + ' USDT. Pay yüzde ' + nf1(a.share) + '.</span>' +
            '<span class="small soft">' + (a.cap == null ? 'Nakit en az yüzde ' + nf(p.minCash) + ' olmalı.' : 'Üst sınır yüzde ' + nf(a.cap) + '.') + '</span></li>').join('') + '</ul></div></details>' +
      '</section>' +
      '<section class="t-block" aria-labelledby="d4"><h2 id="d4">Son olaylar</h2>' +
        (feed.length ? '<ul class="t-feed">' + feed.map(e => '<li><span class="small soft">Saat ' + esc(e.time) + '. ' + esc(Y.whoSentence(e.who)) + '</span><span>' + esc(e.text) + '</span></li>').join('') + '</ul>'
          : '<p>Henüz olay yok.</p>') +
        '<div class="btn-row"><a class="btn" href="#gecmis">Bütün kaydı gör</a></div></section>';
  }

  /* ---------- 2. Kararlar ---------- */
  function vKararlar() {
    const pend = s.queue, done = s.done;
    let body;
    if (decTab === 'bekleyen') {
      body = pend.length ? pend.map(q => {
        const rule = E.ruleById(q.ruleId, s);
        const safe = E.safeOption(q), qid = esc(q.id);
        return '<section class="t-block" aria-labelledby="q-' + qid + '">' + (q.coin ? coinName(q.coin, esc(q.coin)) : '') +
          '<span class="small soft">Saat ' + esc(q.created) + '. Kural ' + esc(q.ruleId) + ': ' + (rule ? esc(rule.name) + '. ' + esc(levelName(E.effLevel(s, rule))) + '.' : 'Bu kural silindi.') + '</span>' +
          '<h2 id="q-' + qid + '">' + esc(q.title) + '</h2><div class="t-ask-body"><p>' + esc(q.body) + '</p>' +
          '<p class="small soft">' + (q.timeout != null ? 'Karar süresi ' + timeText(q.timeout) + '. Süre dolarsa IKA "' + esc(safe.label) + '" seçeneğini uygular. Örnekte süre kendiliğinden dolmaz.' : 'Bu kararın süresi yok. Karar sizde bekler.') + '</p>' +
          (q.options.some(o => o.risk) ? '<p class="small soft">Onay verdiğiniz anda kurallar yeniden denetlenir.</p>' : '') + '</div>' +
          '<ul class="t-opts">' + q.options.map((o, i) => { const k = Y.optionKind(o); return '<li><button type="button" class="btn' + (k.cls ? ' ' + k.cls : '') + '" data-act="karar" data-arg="' + qid + '|' + i + '" aria-describedby="on-' + qid + '-' + i + '">' + esc(o.label) + '</button>' +
            '<span class="small soft" id="on-' + qid + '-' + i + '">' + esc(k.note) + '</span></li>'; }).join('') + '</ul>' +
          (q.timeout != null ? '<div class="btn-row"><button type="button" class="btn btn-quiet" data-act="timeout" data-arg="' + esc(q.id) + '">Süre dolmuş gibi dene</button></div>' : '') + '</section>';
      }).join('') : '<section class="t-block"><p>Şu an sizden beklenen karar yok.</p></section>';
    } else {
      body = done.length ? '<ul class="t-rows">' + done.map(q => '<li class="t-block"><span class="t-row-title">' + esc(q.title) + '</span><span>' + esc(q.result || '') + '</span><span class="small soft">Saat ' + esc(q.created || '') + '. ' + esc(Y.ruleSentence(q.ruleId)) + ' Karar veren: ' + esc(q.by || '') + '.</span></li>').join('') + '</ul>'
        : '<section class="t-block"><p>Henüz verilmiş karar yok.</p></section>';
    }
    return head('Kararlar') + seg('dec-tab', [['bekleyen', 'Bekleyen (' + pend.length + ')'], ['verilen', 'Verilen (' + done.length + ')']], decTab, 'Kararları süz') + body;
  }

  /* ---------- 3. Coinler ---------- */
  function vCoinler() {
    const eq = total();
    return head('Coinler') + '<p class="soft">Portföyde ' + E.activeCoins(s).length + ' coin var. En çok ' + nf(s.params.maxCoins) + ' coin olabilir.</p><p class="soft">Bir coine dokunun. Coinin fiyatı ve işlemi açılır.</p>' +
      '<ul class="t-rows">' + s.coins.map(c => rowLink('#coin/' + esc(encodeURIComponent(c.id)), coinName(c.id, esc(c.name) + ' (' + esc(c.id) + ')'), esc(Y.coinStatus(c)) + ' Üst sınır yüzde ' + nf(c.cap) + '.',
        '<span>' + nf(c.value) + ' USDT</span><span class="small soft">Pay yüzde ' + nf1(pct(c.value, eq)) + '</span>')).join('') +
      '<li class="t-block">' + coinName('USDT', 'Nakit (USDT)') + '<span class="small soft">' + nf(s.cash) + ' USDT. Pay yüzde ' + nf1(pct(s.cash, eq)) + '. Nakit en az yüzde ' + nf(s.params.minCash) + ' olmalı.</span></li></ul>';
  }
  function vCoin(id) {
    const c = s.coins.find(x => x.id === id);
    if (!c) return head('Coin bulunamadı', ['coinler', 'Coinler']) + '<p>Bu coin portföyde yok.</p>';
    const eq = total(), t = c.trade;
    return head(c.name + ' (' + c.id + ')', ['coinler', 'Coinler']) +
      '<div class="t-coin-head">' + W.coinSymbol(c.id) + '<p>' + esc(Y.coinStatus(c)) + '</p></div>' +
      '<section class="t-block" aria-labelledby="c1"><h2 id="c1">Canlı fiyat</h2>' +
        '<p class="small soft">Bu fiyat Binance\'in herkese açık fiyatıdır. IKA bu taslakta bu fiyatı kullanmaz.</p>' +
        '<div data-gr-slot></div>' + packNote('grafik') +
        '<p class="small soft">Grafik <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a> ile çizilir. Copyright (c) 2025 TradingView, Inc. Apache 2.0 lisansı.</p>' +
      '</section>' +
      '<section class="t-block" aria-labelledby="c2"><h2 id="c2">IKA\'daki durum</h2><p class="small soft">Bu bölümdeki sayılar örnek veridir.</p><ul class="t-facts">' +
        (t ? '<li><span class="k">Örnek fiyat</span><span>' + nf1(t.now) + ' USDT</span></li>' : '<li><span class="k">İşlem</span><span>Bu coinde açık işlem yok.</span></li>') +
        '<li><span class="k">Değer</span><span>' + nf(c.value) + ' USDT</span></li>' +
        '<li><span class="k">Pay</span><span>Yüzde ' + nf1(pct(c.value, eq)) + '. Üst sınır yüzde ' + nf(c.cap) + '.</span></li>' +
        (t ? '<li><span class="k">Alış fiyatı</span><span>' + nf1(t.entry) + ' USDT</span></li><li><span class="k">Koruyucu satış</span><span>' + nf1(t.stop) + ' USDT. Fiyat buraya inerse IKA satar.</span></li>' : '') +
        '<li><span class="k">IKA ne yapıyor</span><span>' + esc(c.why) + '</span></li>' +
      '</ul></section>' + coinActions(c);
  }
  // Coin sayfasındaki işler. Her iş türü ayrı bir parçadır. Riski artıran iş son onaya gider.
  function coinActions(c) {
    const p = s.params, busy = !!c.pending, empty = c.value <= 0, id = esc(c.id);
    const part = (k, title, text, btns) => '<div class="t-act"><h3 id="ca-' + k + '">' + title + '</h3><p class="small soft">' + text + '</p><div class="btn-row">' + btns + '</div></div>';
    const up = c.cap + p.raiseStep, down = Math.max(0, c.cap - p.raiseStep);
    return '<section class="t-block" aria-labelledby="c3"><h2 id="c3">Ne yapabilirsiniz?</h2>' +
      (busy ? '<div class="note-box"><p>Bu coin için bekleyen emir var. Emir bitmeden yeni satış verilmez. Borsa yanıtını "Geçmiş" bölümünde seçin.</p></div>' : '') +
      part('sat', 'Satış', 'Satış emri borsaya gider. Bakiye borsa yanıt verince değişir.',
        '<button type="button" class="btn btn-danger-soft" data-act="sell" data-arg="' + id + ':half" aria-haspopup="dialog"' + (busy || empty ? ' disabled' : '') + '>Yarısını sat</button>' +
        '<button type="button" class="btn btn-danger-soft" data-act="sell" data-arg="' + id + ':full" aria-haspopup="dialog"' + (busy || empty ? ' disabled' : '') + '>Tamamen sat</button>') +
      (c.out ? '' : part('sinir', 'Üst sınır', 'Üst sınır, coinin portföydeki en büyük payıdır. Şimdi yüzde ' + nf(c.cap) + '.',
        '<button type="button" class="btn" data-act="raise" data-arg="' + id + '" aria-haspopup="dialog" aria-describedby="ca-up"' + (up > p.maxCoin ? ' disabled' : '') + '>Sınırı artır</button>' +
        '<button type="button" class="btn" data-act="lower" data-arg="' + id + '" aria-describedby="ca-down"' + (c.cap <= 0 ? ' disabled' : '') + '>Sınırı azalt</button>') +
        '<p class="small soft" id="ca-up">' + (up > p.maxCoin ? 'Sınır artırılamaz. Bir coinin sınırı en çok yüzde ' + nf(p.maxCoin) + ' olabilir.' : 'Artırırsanız yeni sınır yüzde ' + nf(up) + ' olur. Bu, riski artırır. Son onayı "Kararlar" bölümünde verirsiniz.') + '</p>' +
        '<p class="small soft" id="ca-down">Azaltırsanız yeni sınır yüzde ' + nf(down) + ' olur. Bu hemen uygulanır.</p>' +
      part('izin', 'Alım izni', c.lock ? 'Bu coinde alım donduruldu. IKA bu coini almaz. ' + Y.lockReasons(c) : 'Alım izni açık. IKA uygun sinyali bekler.',
        ((c.locks || {}).user ? '' : '<button type="button" class="btn" data-act="lock" data-arg="' + id + '">Alımı dondur</button>') +
        (c.lock ? '<button type="button" class="btn" data-act="unlock" data-arg="' + id + '">Alımı yeniden aç</button>' : ''))) +
      '</section>';
  }

  /* ---------- 4. Kurallar ---------- */
  function vKurallar() {
    const list = Y.filterRules(E.allRules(s), ruleWho);
    return head('Kurallar') +
      '<div class="btn-row"><a class="btn btn-primary" href="#editor/yeni">Yeni kural</a></div>' +
      seg('rule-who', [['hepsi', 'Hepsi'], ['size', 'Size soranlar'], ['ika', "IKA'nın işleri"]], ruleWho, 'Kuralları karar sahibine göre süz') +
      '<p class="small soft">' + list.length + ' kural gösteriliyor. Kural sürümü ' + s.rulesVersion + '.</p>' +
      '<p class="small soft">Kurallarınız bu tarayıcıda saklanır. Sayfayı yenileseniz de kurallar kalır.</p>' +
      '<ul class="t-rows">' + list.map(x => rowLink('#kural/' + esc(encodeURIComponent(x.id)), esc(x.id) + ' ' + esc(x.name),
        esc(levelName(E.effLevel(s, x))) + '.<br>Şu olayda çalışır: ' + esc(x.events.map(e => E.EVENTS[e] || e).join(', ')) + '.' + Y.ruleNotes(s, x).map(t => '<br>' + esc(t)).join(''))).join('') + '</ul>' +
      '<p><a class="btn btn-quiet" href="#rehber">Bu düzeyler ne demek?</a></p>';
  }
  function vKural(id) {
    const x = E.ruleById(id, s);
    if (!x) return head('Kural bulunamadı', ['kurallar', 'Kurallar']) + '<p>Bu kural yok.</p>';
    const tree = E.ruleUserTree(s, x, x.events[0]), leaves = !tree ? [] : tree.all ? tree.all : tree.any ? tree.any : [tree];
    const joiner = tree && tree.any ? 'Şu koşullardan biri yeterlidir:' : leaves.length > 1 ? 'Şu koşulların hepsi gerekir:' : 'Şu koşul gerekir:';
    const params = Y.paramsOf(tree).map(k => E.PARAM_BY_KEY[k]).filter(Boolean);
    return head(x.name, ['kurallar', 'Kurallar']) +
      '<section class="t-block" aria-labelledby="k1"><h2 id="k1">Kim karar verir?</h2><p>' + esc(levelName(E.effLevel(s, x))) + '.</p>' +
        (E.ruleTimeout(s, x) != null ? '<p>Karar süresi ' + timeText(E.ruleTimeout(s, x)) + '. Süre dolarsa IKA güvenli seçeneği uygular.</p>' : '') +
        Y.ruleNotes(s, x).map(t => '<p class="small soft">' + esc(t) + '</p>').join('') + (x.locked ? '<p class="small soft">Bu kural değiştirilemez.</p>' : '') + '</section>' +
      '<section class="t-block" aria-labelledby="k0"><h2 id="k0">Hangi olayda çalışır?</h2><ul>' + x.events.map(e => '<li>' + esc(E.EVENTS[e] || e) + '</li>').join('') + '</ul></section>' +
      (leaves.length ? '<section class="t-block" aria-labelledby="k2"><h2 id="k2">Ne zaman çalışır?</h2><p>' + joiner + '</p><ul>' +
        leaves.map(n => '<li>' + esc(n.field || n.ref ? E.leafText(n, s.params, s) : 'Birden çok koşul. Ayrıntı editördedir.') + '</li>').join('') + '</ul></section>' : '') +
      (() => { const l = Y.ruleLinks(s, x); return '<section class="t-block" aria-labelledby="k5"><h2 id="k5">Kuralın yapısı</h2><p>Koşulda ' + l.parts + ' parça var. Bir kuralda en çok 24 parça olabilir.</p>' +
        '<p>' + (l.uses.length ? 'Bu kural şu kuralların koşulunu kullanıyor: ' + l.uses.map(id => '<a href="#kural/' + esc(id) + '">' + esc(id) + '</a>').join(', ') + '.' : 'Bu kural başka bir kuralın koşulunu kullanmıyor.') + '</p>' +
        '<p>' + (l.usedBy.length ? 'Şu kurallar bu kuralı kullanıyor: ' + l.usedBy.map(id => '<a href="#kural/' + esc(id) + '">' + esc(id) + '</a>').join(', ') + '. Bu yüzden bu kural silinemez.' : 'Başka bir kural bu kuralı kullanmıyor.') + '</p>' +
        (x.custom && E.effLevel(s, x) === 2 ? '<p>Yanıt gelmezse ' + (x.timeoutAct === 'skip' ? 'iş yapılmaz.' : 'iş yapılır.') + '</p>' : '') + '</section>'; })() +
      '<section class="t-block" aria-labelledby="k3"><h2 id="k3">Ne yapar?</h2><p>' + esc(x.action || '') + '</p>' +
        (x.safe ? '<p class="small soft">Güvenli seçenek: ' + esc(x.safe) + '</p>' : '') + '</section>' +
      (params.length ? '<section class="t-block" aria-labelledby="k4"><h2 id="k4">Kullandığı ayar</h2>' +
        params.map(d => '<p>' + esc(d.label) + ': ' + (d.unit === '%' ? 'yüzde ' + nf1(s.params[d.key]) : nf1(s.params[d.key]) + ' ' + esc(d.unit)) + '.</p>' +
          '<div class="btn-row"><a class="btn" href="#ayarlar" data-act="focus-param" data-arg="' + esc(d.key) + '">Bu ayarı değiştir</a></div>').join('') + '</section>' : '') +
      (x.locked ? '' : '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="edit-visual" data-arg="' + esc(x.id) + '" aria-haspopup="dialog">Editörde düzenle</button>' +
        '<button type="button" class="btn" data-act="rule-dialog" data-arg="' + esc(x.id) + '" aria-haspopup="dialog">Pencerede düzenle</button></div>' + packNote('editor')) +
      (E.copyRuleDraft(s, x.id) ? '<div class="btn-row"><button type="button" class="btn btn-quiet" data-act="rule-copy" data-arg="' + esc(x.id) + '" aria-haspopup="dialog">Kopyasını oluştur</button></div>' : '');
  }
  function vEditor(id) {
    // "#editor/K04" gibi eski adresler kural sayfasına gider. Editör o sayfanın üstünde açılır.
    const x = id === 'yeni' ? null : E.ruleById(id, s);
    if (id !== 'yeni') return head('Kuralı düzenle', ['kurallar', 'Kurallar']) +
      '<section class="t-block"><p>' + (x ? 'Bu kural kilitlidir. Bu kural değiştirilemez.' : 'Bu kural bulunamadı.') + '</p></section>';
    return head('Yeni kural', ['kurallar', 'Kurallar']) +
      '<div data-ed-slot></div>' + packNote('editor');
  }

  /* ---------- 5. Diğer ---------- */
  function vDiger() {
    return head('Diğer') + '<ul class="t-rows">' +
      rowLink('#gecmis', 'Geçmiş', 'Olaylar ve emirler') +
      rowLink('#ayarlar', 'Ayarlar', 'Sınırlar ve süreler') +
      rowLink('#deneme', 'Deneme', 'Örnek olayları çalıştırın') +
      rowLink('#rehber', 'Rehber', 'Sistem nasıl çalışır') + '</ul>';
  }
  function vDeneme() {
    const groups = [...new Set(E.SIMS.map(x => x.group))];
    const r = s.lastEval;
    const last = r ? '<section class="t-block" aria-labelledby="dn2"><h2 id="dn2">Son olay</h2><p><strong>' + esc(E.EVENTS[r.ev] || r.ev) + '.</strong></p><p>' + esc(r.message || '') + '</p>' +
        '<p class="small soft">Bu olayı ' + r.trace.length + ' kural denetledi. ' + (r.win ? 'IKA "' + esc((E.ruleById(r.win, s) || { name: r.win }).name) + '" kuralını seçti. Kuralın kimliği ' + esc(r.win) + '.' : 'Hiçbir kural seçilmedi.') + '</p>' +
        '<details class="t-group" data-group="iz"><summary>Kararın beş adımı' + icon('asagi') + '</summary><div class="t-group-body">' + stepsHtml(r) + '</div></details>' +
        (r.eventId ? '<div class="t-act"><p class="small soft">Telegram ya da borsa aynı mesajı iki kez gönderebilir. IKA aynı olayı ikinci kez işlemez. Bunu deneyebilirsiniz. Deneme kayda gerçek bir satır ekler.</p>' +
          '<div class="btn-row"><button type="button" class="btn" data-act="redeliver" data-arg="' + esc(r.eventId) + '">Aynı olayı yeniden ilet</button></div></div>' : '') +
        '<div class="btn-row">' + (r.win ? '<a class="btn" href="#kural/' + esc(r.win) + '">Seçilen kuralı aç</a>' : '') + (s.queue.length ? '<a class="btn btn-primary" href="#kararlar">Kararları aç</a>' : '') + '</div></section>' : '';
    return head('Deneme', ['diger', 'Diğer']) +
      '<div class="note-box"><p>Bu düğmeler örnek durumu değiştirir. Kurallar gerçek gibi çalışır. Kararlar listesine soru girebilir.</p><p>Bir kuralı değiştirmeden denemek için editördeki "Örnekte dene" bölümünü kullanın.</p></div>' +
      last +
      groups.map((g, i) => '<details class="t-group" data-group="sim-' + i + '"><summary>' + esc(g) + icon('asagi') + '</summary><div class="t-group-body"><div class="btn-row">' +
        E.SIMS.filter(x => x.group === g).map(x => '<button type="button" class="btn" data-act="sim" data-arg="' + esc(x.key) + '">' + esc(x.label(s)) + '</button>').join('') + '</div></div></details>').join('') +
      '<section class="t-block" aria-labelledby="dn3"><h2 id="dn3">Baştan başlat</h2><p>Örnek ilk haline döner. Kurallardaki ve ayarlardaki değişiklikler silinir. Tarayıcıda saklanan kurallar da silinir.</p>' +
        '<div class="btn-row"><button type="button" class="btn" data-act="reset-demo">Örneği baştan başlat</button></div></section>';
  }
  // Koşul ağacı: her koşulun yanında şu anki değer ve sonuç yazar.
  const OP_LONG = { all: 'Hepsi sağlanmalı', any: 'En az biri sağlanmalı', not: 'Şu sağlanmamalı' };
  const resChip = v => v === true ? '<span class="res res-yes">Sağlandı</span>' : v === false ? '<span class="res res-no">Sağlanmadı</span>' : '<span class="res res-unk">Bilinmiyor</span>';
  function treeHtml(node, facts, root, params = s.params, when = 'Şu an') {
    const cls = 'tree' + (root ? ' tree-root' : '');
    if (node.all || node.any || node.not) {
      const kids = node.all || node.any || [node.not], op = node.all ? 'all' : node.any ? 'any' : 'not';
      return '<ul class="' + cls + '"><li><span class="leaf"><span class="op">' + OP_LONG[op] + '</span>' + resChip(E.cond(node, facts, params)) + '</span>' + kids.map(k => treeHtml(k, facts, false, params, when)).join('') + '</li></ul>';
    }
    return '<ul class="' + cls + '"><li><span class="leaf"><span>' + esc(E.leafText(node, params, s)) + '</span>' +
      (node.field ? '<span class="soft">' + when + ' ' + esc(E.factValue(node.field, facts[node.field])) + '.</span>' : '') + resChip(E.cond(node, facts, params)) + '</span></li></ul>';
  }
  // Son kararın beş adımı. Değerler olay anındaki değerlerdir.
  function stepsHtml(r) {
    const st = Y.decisionSteps(s, r), p = r.params || s.params;
    return '<ol class="t-steps">' + st.map((x, i) => '<li><h3>' + (i + 1) + '. ' + esc(x.title) + '</h3>' + x.lines.map(l => '<p>' + esc(l) + '</p>').join('') +
      (x.rules ? '<ul class="t-facts">' + x.rules.map(k => '<li><span class="t-row-title">' + esc(k.text) + '</span>' + k.why.map(w => '<span class="small soft">' + esc(w) + '</span>').join('') +
        '<div class="rule-tree">' + treeHtml(k.tree, r.facts, true, p, 'O an') + '</div></li>').join('') + '</ul>' : '') + '</li>').join('') + '</ol>';
  }
  function vGecmis() {
    let body;
    if (histTab === 'olay') {
      const list = Y.filterEvents(s.events, whoF);
      body = seg('filter', Y.WHO.map(w => [w, w]), whoF, 'Kaydı yapana göre süz') +
        '<div class="btn-row"><button type="button" class="btn" data-act="csv" aria-describedby="csv-h"' + (s.events.length ? '' : ' disabled') + '>Kaydı tablo dosyası olarak indir</button></div>' +
        '<p class="small soft" id="csv-h">Dosya CSV biçimindedir. Excel ve benzeri programlar bu dosyayı açar.</p>' +
        (list.length ? '<ul class="t-rows">' + list.map(e => '<li class="t-block"><span class="small soft">Saat ' + esc(e.time) + '. ' + esc(Y.whoSentence(e.who)) + (Y.ruleSentence(e.ruleId) ? ' ' + esc(Y.ruleSentence(e.ruleId)) : '') + '</span><span>' + esc(e.text) + '</span></li>').join('') + '</ul>'
        : '<section class="t-block"><p>' + (s.events.length ? 'Bu süzgeçte kayıt yok.' : 'Henüz olay yok.') + '</p></section>');
    } else {
      body = s.orders.length ? '<p class="small soft">Örnekte borsa yanıtını siz seçersiniz. Gerçek sistemde yanıt Binance\'ten gelir.</p><ul class="t-rows">' + s.orders.map(o => {
          const rep = Y.orderReplies(o);
          return '<li class="t-block">' + coinName(o.coin, '<span class="t-row-title">' + esc(o.coin) + ' ' + (o.side === 'sell' ? 'satış' : 'alış') + ' emri</span>') + '<span class="small soft">Emir numarası ' + esc(o.id) + '. ' + nf(o.amount) + ' USDT. Bunun ' + nf(o.filled) + ' USDT kısmı gerçekleşti. Emrin durumu "' + esc((E.ORDER_STATUS[o.status] || [o.status])[0]) + '". Saat ' + esc(o.time) + '. ' + esc(Y.whoSentence(o.by)) + '</span>' +
            (rep.length ? '<div class="btn-row" role="group" aria-label="' + esc(o.id) + ' için borsa yanıtı">' + rep.map(([k, t]) => '<button type="button" class="btn" data-act="reply" data-arg="' + esc(o.id) + ':' + k + '">' + esc(t) + '</button>').join('') + '</div>' : '') + '</li>';
        }).join('') + '</ul>'
        : '<section class="t-block"><p>Henüz emir yok.</p></section>';
    }
    return head('Geçmiş', ['diger', 'Diğer']) + seg('hist-tab', [['olay', 'Olaylar'], ['emir', 'Emirler']], histTab, 'Geçmişi süz') + body;
  }
  // Ayarlar başka yerden değiştiyse taslak yeni değerlere uyar. Kullanıcının yazdığı değer korunur.
  function syncDraft() {
    if (E.PARAMS.every(d => draftBase[d.key] === s.params[d.key])) return;
    draft = Y.rebaseDraft(draftBase, draft, s.params); draftBase = { ...s.params };
  }
  function changes() { return E.PARAMS.filter(d => draft[d.key] !== s.params[d.key] || raw[d.key] !== undefined); }
  const savebar = n => '<div class="t-savebar" data-savebar><span data-savecount>' + n + ' ayar değişti.</span><div class="btn-row"><button type="button" class="btn" data-act="draft-reset">Vazgeç</button><button type="button" class="btn btn-primary" data-act="draft-review">Değişikliği incele</button></div></div>';
    const field = d => {
      const v = raw[d.key] !== undefined ? raw[d.key] : Y.inputNum(draft[d.key]), bad = raw[d.key] !== undefined && Number.isNaN(Y.num(raw[d.key]));
      const ch = !bad && draft[d.key] !== s.params[d.key];
      return '<div class="field' + (bad ? ' invalid' : ch ? ' changed' : '') + '"><label for="p-' + esc(d.key) + '">' + esc(d.label) + '</label>' +
        '<div class="input-wrap"><input id="p-' + esc(d.key) + '" inputmode="decimal" autocomplete="off" data-param="' + esc(d.key) + '" value="' + esc(v) + '" aria-describedby="h-' + esc(d.key) + '"' + (bad ? ' aria-invalid="true"' : '') + '><span class="unit">' + esc(d.unit === '%' ? 'yüzde' : d.unit) + '</span></div>' +
        '<span class="hint" id="h-' + esc(d.key) + '">' + (bad ? '<span class="err">Bir sayı yazın. Örneğin 1,5.</span> ' : '') + 'En az ' + nf1(d.min) + ', en çok ' + nf1(d.max) + '. Şimdi ' + nf1(s.params[d.key]) + '. ' + esc(Y.riskWord(d)) + '</span></div>';
    };
  function vAyarlar() {
    syncDraft();
    const groups = [...new Set(E.PARAMS.map(d => d.group))], n = changes().length;
    const pending = s.queue.find(q => q.ruleId === 'K15');
    return head('Ayarlar', ['diger', 'Diğer']) + '<p class="soft">Bir grubu açın. Değeri değiştirin. Sonra "Değişikliği incele" düğmesine basın.</p>' +
      '<p class="soft">Riski azaltan değişiklik hemen uygulanır. Riski artıran değişiklik son onayınızı bekler.</p>' +
      (pending ? '<div class="note-box"><p>Bir ayar değişikliği son onayınızı bekliyor.</p><div class="btn-row"><a class="btn" href="#kararlar">Kararı aç</a></div></div>' : '') +
      '<div class="btn-row"><button type="button" class="btn btn-quiet" data-act="defaults">Başlangıç değerlerini forma yükle</button></div>' +
      groups.map(g => '<details class="t-group" data-group="' + esc(g) + '"' + (openGroup === g ? ' open' : '') + '><summary>' + esc(g) + icon('asagi') + '</summary><div class="t-group-body fields">' +
        E.PARAMS.filter(d => d.group === g).map(field).join('') + '</div></details>').join('') +
      '<details class="t-group" data-group="sabit"><summary>Değişmeyen kurallar' + icon('asagi') + '</summary><div class="t-group-body"><p>Bu kurallar ayarla değiştirilemez.</p><ul>' +
        Y.FIXED_RULES.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul></div></details>' +
      '<details class="t-group" data-group="freqtrade"><summary>Freqtrade ayarları' + icon('asagi') + '</summary><div class="t-group-body"><p>Bu değerler yukarıdaki ayarlardan çıkar. Elle yazılmaz.</p><ul class="t-facts">' +
        Y.freqtradeKv(s.params).map(([k, v, t]) => '<li><span class="t-row-title">' + esc(t) + '</span><span>Değer ' + esc(v) + '.</span><code class="small">' + esc(k) + '</code></li>').join('') + '</ul></div></details>' +
      (n ? savebar(n) : '');
  }
  function vRehber() {
    // Her konu ayrı bir gruptur. Okur yalnız merak ettiği konuyu açar.
    const topic = (k, title, body) => '<details class="t-group" data-group="' + k + '"><summary>' + esc(title) + icon('asagi') + '</summary><div class="t-group-body">' + body + '</div></details>';
    const steps = Y.strategySteps(s.params);
    // Hazır kural değiştiyse ya da kapandıysa bu adım artık tam doğru olmayabilir. Ekran bunu söyler.
    const changedNote = ids => { const c = ids.filter(id => { const k = E.ruleById(id, s); return k && (s.ruleEdits[id] || !E.ruleEnabled(s, k)); });
      return c.length ? '<p class="small soft">' + c.join(', ') + ' kuralını değiştirdiniz ya da kapattınız. Bu adım hazır kuralı anlatır. Kuralın bugünkü hâli "Kurallar" bölümündedir.</p>' : ''; };
    const strat = '<div class="note-box"><p><strong>Bu strateji henüz gerçek veride denenmedi.</strong></p><p>Sayılar başlangıç ayarıdır. Test kötü sonuç verirse sayılar değişir.</p></div>' +
      '<ol class="t-steps">' + steps.map((x, i) => '<li><h3>' + (i + 1) + '. ' + esc(x.title) + '</h3><p>' + esc(x.intro) + '</p><ul>' + x.items.map(it => '<li>' + esc(it) + '</li>').join('') + '</ul>' +
        (x.ids.length ? '<p class="small soft">İlgili kural: ' + x.ids.map(id => '<a href="#kural/' + esc(id) + '">' + esc(id) + '</a>').join(', ') + '.</p>' : '') + changedNote(x.ids) + '</li>').join('') + '</ol>';
    return head('Rehber', ['diger', 'Diğer']) + '<p class="soft">Bir konuya dokunun. Konu açılır.</p>' +
      topic('strateji', 'IKA nasıl alır ve satar?', strat) +
      topic('duzey', 'Kim karar verir?', '<p>Her kuralın bir karar düzeyi vardır. Düzey, kararı kimin vereceğini söyler.</p><ul class="t-facts">' +
        E.LEVEL_ORDER.map(k => { const n = E.allRules(s).filter(x => E.ruleEnabled(s, x) && E.effLevel(s, x) === k).length;
          return '<li><span class="t-row-title">' + esc(levelName(k)) + '</span><span>' + esc(E.LEVELS[k].text) + '</span><span class="small soft">Bu düzeyde ' + n + ' açık kural var.</span></li>'; }).join('') + '</ul>') +
      topic('emir', 'Emrin durumları', '<p>IKA borsaya emir gönderir. Emrin durumu şunlardan biridir:</p><ul class="t-facts">' +
        [['open', 'Emir borsaya gitti ve bekliyor.'], ['partial', 'Emrin bir kısmı gerçekleşti. Kalan kısım bekliyor.'], ['filled', 'Emrin hepsi gerçekleşti.'],
          ['cancelled', 'Kalan kısım iptal oldu. Gerçekleşen kısım korunur.'], ['unknown', 'Borsa yanıt vermedi. IKA emri yeniden göndermez. Önce borsaya sorar. Bu sırada yeni risk açılmaz.']]
          .map(([k, t]) => '<li><span class="t-row-title">' + esc(E.ORDER_STATUS[k][0]) + '</span><span>' + esc(t) + '</span></li>').join('') + '</ul>' +
        '<p class="small soft">Bakiyeye yalnız gerçekleşen kısım işlenir.</p>') +
      topic('gecis', 'Gerçek paraya geçiş', '<p>Bütün denemeler geçilmeden gerçek paraya geçilmez. Onayınız bu kuralı kaldırmaz.</p><ul class="t-facts">' +
        E.GATES.map(([st, name, text]) => '<li><span class="t-row-title">' + esc(name) + '</span><span>' + esc(text) + '</span><span class="small soft">Durum: ' + (st === 'ok' ? 'Geçti' : st === 'wait' ? 'Sürüyor' : 'Yapılmadı') + '.</span></li>').join('') + '</ul>' +
        '<div class="btn-row"><button type="button" class="btn" data-act="live">Gerçek paraya geçişi iste</button></div>') +
      topic('ornek', 'Örnek veri ne demek?', '<p>Bu taslak gerçek borsaya bağlı değildir. Sayılar örnektir. Düğmeler yalnız örneği değiştirir.</p><p>Kurallarınız bu tarayıcıda saklanır. Sayfayı yenileyince portföy, kararlar ve kayıt baştan başlar. Kurallar kalır.</p>' +
        '<p>Coin sayfasındaki canlı fiyat ayrıdır. O fiyat Binance\'ten gelir. IKA bu taslakta o fiyatı kullanmaz.</p>');
  }

  /* ---------- Editör ve grafik ----------
     İkisi de ayrı dosyadır: ika-editor.js ve ika-grafik.js. Bu dosyalar ika-taslak.html ile aynı klasörde durur.
     Taslak dosyayı yalnız gerekince yükler. Editör ve grafik sayfa yeniden çizilince kaybolmaz. Bu yüzden ikisi ayrı bir kapta durur. */
  const PACK = {
    editor: { src: 'ika-editor.js', global: 'IkaEditor', state: 'idle', what: 'Editör' },
    grafik: { src: 'ika-grafik.js', global: 'IkaGrafik', state: 'idle', what: 'Grafik' },
  };
  // Her paket için bekleyen işler. Aynı anahtarla gelen yeni iş eskisinin yerine geçer.
  const waiting = { editor: new Map(), grafik: new Map() };
  function packNote(k) {
    const p = PACK[k];
    if (p.state === 'loading') return '<p class="small soft" role="status">' + p.what + ' yükleniyor.</p>';
    if (p.state !== 'missing' && p.state !== 'broken') return '';
    const why = p.state === 'missing' ? '"' + p.src + '" dosyası bulunamadı. Dosya "ika-taslak.html" ile aynı klasörde olmalı.' : '"' + p.src + '" dosyası yüklendi ama çalışmadı. Dosya bozuk ya da eski olabilir.';
    return '<div class="note-box" role="alert"><p><strong>' + p.what + ' açılamadı.</strong></p><p>' + esc(why) + '</p><div class="btn-row"><button type="button" class="btn" data-act="pack-retry" data-arg="' + k + '">Yeniden dene</button></div></div>';
  }
  function loadPack(k, then, key = 'iş') {
    const p = PACK[k];
    if (p.state === 'missing' || p.state === 'broken') return;
    if (globalThis[p.global]) { p.state = 'ready'; then(); return; }
    waiting[k].set(key, then);
    if (p.state === 'loading') return;
    // Sayfa bu sırada çiziliyor olabilir. Yükleme notu bir sonraki adımda çizilir.
    p.state = 'loading'; queueMicrotask(() => render(true));
    const sc = document.createElement('script'); sc.src = p.src;
    sc.onload = () => { p.state = globalThis[p.global] ? 'ready' : 'broken'; const w = [...waiting[k].values()]; waiting[k].clear(); render(true); if (p.state === 'ready') w.forEach(f => f()); };
    sc.onerror = () => { p.state = 'missing'; waiting[k].clear(); sc.remove(); render(true); };
    document.head.appendChild(sc);
  }
  // Editörün kabı. Kural sayfasında boş durur. Editör penceresi bu kaptan açılır.
  const edHost = $('[data-ed-host]'), edPark = edHost.parentNode;
  let edMounted = false;
  function edReady() {
    if (!edMounted) {
      globalThis.IkaEditor.configure({ flow: true, quickAdd: false, table: false, focusFallback: 'h-ekran', ownMsg: false, portal: true,
        focusFor: id => (id ? $('[data-act="edit-visual"][data-arg="' + CSS.escape(id) + '"]') : null) });
      globalThis.IkaEditor.mount(edHost); edMounted = true;
    }
    globalThis.IkaEditor.configure({ quickAdd: r.view === 'editor' && r.id === 'yeni' });
  }
  // Dosya yüklenirken okur başka sayfaya geçebilir. O zaman editör açılmaz.
  function openEditor(id) {
    const at = r.view + '/' + r.id;
    loadPack('editor', () => { edReady(); if (r.view + '/' + r.id === at) globalThis.IkaEditor.open(id); }, 'aç');
  }
  // Grafiğin kabı. Coin sayfası açılınca sayfaya taşınır. Sayfadan çıkınca canlı bağlantı kapanır.
  const grHost = document.createElement('div'); grHost.className = 'gr-mount';
  let grCoin = '';
  function showGrafik(id) {
    loadPack('grafik', () => {
      if (r.view !== 'coin' || r.id !== id) return;
      if (!grCoin) { try { globalThis.IkaGrafik.mount(grHost, { coins: [id] }); } catch (e) { PACK.grafik.state = 'broken'; queueMicrotask(() => render(true)); return; } }
      else globalThis.IkaGrafik.refresh({ coins: [id] });
      grCoin = id;
    }, 'göster');
  }
  // Sayfa çizilmeden önce kaplar sayfadan çıkarılır. Çizimden sonra yerlerine geri konur.
  function parkPacks() { if (edHost.parentNode !== edPark) edPark.appendChild(edHost); grHost.remove(); }
  function placePacks() {
    const es = $('[data-ed-slot]'); if (es) es.appendChild(edHost);
    if (edMounted) globalThis.IkaEditor.configure({ quickAdd: !!es });
    const gs = $('[data-gr-slot]');
    if (gs) { gs.appendChild(grHost); showGrafik(r.id); }
    else if (grCoin && globalThis.IkaGrafik) globalThis.IkaGrafik.pause();
    if (es && PACK.editor.state === 'idle') loadPack('editor', edReady, 'hazırla');
  }
  // Editör bu yolla sayfanın durumunu okur ve sayfayı yeniler.
  globalThis.IkaPanel = { get state() { return s; }, render: () => render(true), toast: m => toast(m), showView: k => { location.hash = '#' + k; } };

  /* ---------- Diyaloglar ---------- */
  const dlg = $('#dlg'); let returnFocus = null, returnKey = null, ruleOpener = null, acilChoice = 'entry';
  // Pencere kapanınca odak, pencereyi açan düğmeye döner. Safari tıklanan düğmeye odak vermez. Bu yüzden düğme açıkça verilir.
  function openDialog(html, opener) { if (!dlg.open) { returnFocus = opener || document.activeElement; const d = returnFocus && returnFocus.dataset; returnKey = d && d.act ? [d.act, d.arg || ''] : null; } $('[data-dlgbody]').innerHTML = html; if (!dlg.open) dlg.showModal(); const f = $('[data-autofocus]', dlg) || $('h2', dlg); if (f) f.focus(); }
  function closeDialog() { if (dlg.open) dlg.close(); }
  // Ekran yeniden çizildiyse eski düğme sayfada yoktur. O zaman aynı işi yapan yeni düğme bulunur.
  dlg.addEventListener('close', () => {
    const b = returnFocus, k = returnKey; returnFocus = null; returnKey = null; RE.rd = null;
    const again = b && b.isConnected ? b : k ? $('[data-act="' + k[0] + '"][data-arg="' + CSS.escape(k[1]) + '"]') : null;
    // İşten sonra düğme kapanmış olabilir. Örneğin satıştan sonra satış düğmesi kapanır. O zaman odak başlığa gider.
    if (again && !again.disabled) again.focus(); else focusHead();
  });
  // Yalnız pencerenin dışına dokunmak pencereyi kapatır.
  dlg.addEventListener('click', e => {
    if (e.target !== dlg) return;
    const b = dlg.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) closeDialog();
  });

  // Pencere içindeki duyuru alanı baştan boş durur. Ekran okuyucu sonra gelen yazıyı okur.
  const dlgStatus = '<p role="status" data-dlgstatus></p>';
  function acilHtml() {
    const block = E.stopEngineBlock(s), sellSum = s.coins.filter(c => c.value > 0 && !c.pending).reduce((a, c) => a + c.value, 0);
    const opts = [['entry', 'Yeni alımı durdur', 'IKA yeni coin almaz. Açık işlemler sürer. Koruyucu satış emirleri borsada kalır.'],
      ['all', 'Hepsini sat ve durdur', 'IKA bütün coinleri satar. Sonra tamamen durur. Satılacak toplam ' + nf1(sellSum) + ' USDT. Tahmini komisyon ' + nf1(sellSum * E.FEE) + ' USDT.'],
      ['engine', 'Motoru durdur', block ? 'Şu an seçilemez. ' + block : 'IKA tamamen durur. Açık işlem yoktur.']];
    return '<div class="dialog-head"><h2 id="dlg-title" tabindex="-1">Acil durdur</h2><p class="soft">Ne yapılsın? Birini seçin.</p>' + dlgStatus + '</div>' +
      '<div class="choices" role="radiogroup" aria-labelledby="dlg-title">' + opts.map(([k, t, d]) => {
        const off = k === 'engine' && block, on = acilChoice === k;
        return '<button type="button" class="choice" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '"' + (off ? ' aria-disabled="true"' : '') + ' data-act="acil-pick" data-arg="' + k + '"' + (on ? ' data-autofocus' : '') + '><span class="choice-title">' + esc(t) + '</span><span class="choice-text">' + esc(d) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Vazgeç</button><button type="button" class="btn btn-danger" data-act="acil-ok">Onayla</button></div>';
  }
  function reviewHtml() {
    const v = E.validateDraft(s, draft), ch = changes(), riskUp = v.changes.some(c => c.dir === 'up');
    const dirOf = k => v.changes.find(c => c.key === k) || { dir: 'none' };
    const unit = d => (d.unit === '%' ? 'yüzde ' : '');
    return '<div class="dialog-head"><h2 id="dlg-title" tabindex="-1">Değişikliği inceleyin</h2>' + dlgStatus + '</div>' +
      '<div class="table-wrap"><table class="t-cmp"><thead><tr><th scope="col">Ayar</th><th scope="col">Şimdi</th><th scope="col">Yeni</th><th scope="col">Etki</th></tr></thead><tbody>' +
        ch.map(d => '<tr><th scope="row">' + esc(d.label) + '</th><td>' + unit(d) + nf1(s.params[d.key]) + '</td><td>' + unit(d) + nf1(draft[d.key]) + '</td><td>' + esc(Y.changeEffect(dirOf(d.key))) + '</td></tr>').join('') + '</tbody></table></div>' +
      (v.errors.length ? '<div class="note-box" role="alert"><p><strong>Kaydedilemez.</strong></p>' + v.errors.map(e => '<p>' + esc(e) + '</p>').join('') + '</div>' : '') +
      (v.warnings.length ? '<div class="note-box">' + v.warnings.map(e => '<p>' + esc(e) + '</p>').join('') + '</div>' : '') +
      '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Geri dön</button>' + (v.errors.length ? '' : '<button type="button" class="btn btn-primary" data-act="draft-save" data-autofocus>' + (riskUp ? 'Son onaya gönder' : 'Uygula') + '</button>') + '</div>';
  }

  // Satış penceresi: tutar, komisyon ve kalan önce görünür.
  function sellHtml(id, kind) {
    const c = s.coins.find(x => x.id === id), v = Y.sellPreview(c, kind);
    return '<div class="dialog-head"><h2 id="dlg-title" tabindex="-1">' + esc(c.name) + (kind === 'half' ? ' yarısı satılsın mı?' : ' tamamen satılsın mı?') + '</h2><p class="soft">Emir borsaya gider. Bakiye borsa yanıt verince değişir.</p>' + dlgStatus + '</div>' +
      '<ul class="t-facts"><li><span class="k">Satılacak tutar</span><span>' + nf1(v.amount) + ' USDT</span></li><li><span class="k">Tahmini komisyon</span><span>' + nf1(v.fee) + ' USDT</span></li><li><span class="k">Satıştan sonra kalan</span><span>' + nf1(v.left) + ' USDT</span></li></ul>' +
      (kind === 'full' ? '<div class="note-box"><p>Tamamen satışta coinin üst sınırı sıfır olur. IKA bu coini yeniden almaz.</p></div>' : '') +
      '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Vazgeç</button><button type="button" class="btn btn-danger" data-act="sell-go" data-arg="' + esc(id) + ':' + kind + '" data-autofocus>Satış emrini gönder</button></div>';
  }
  // Üst sınır penceresi: kurallar önce sorulur. İzin varsa istek son onaya gider.
  function raiseHtml(id) {
    const c = s.coins.find(x => x.id === id), v = Y.raiseCheck(s, id);
    return '<div class="dialog-head"><h2 id="dlg-title" tabindex="-1">' + esc(c.name) + ' üst sınırı artırılsın mı?</h2><p class="soft">Bu birinci adımdır. İkinci adımda son onayı "Kararlar" bölümünde verirsiniz.</p>' + dlgStatus + '</div>' +
      '<ul class="t-facts"><li><span class="k">Şimdiki sınır</span><span>Yüzde ' + nf(c.cap) + '</span></li><li><span class="k">Yeni sınır</span><span>Yüzde ' + nf(v.newCap) + '</span></li>' +
      '<li><span class="k">IKA en çok bu kadar ek alım yapar</span><span>' + nf1(v.facts.extraBuy) + ' USDT</span></li><li><span class="k">Bütün sınırların toplamı</span><span>Yüzde ' + nf(v.facts.capSum) + '. En çok yüzde ' + nf(100 - s.params.minCash) + ' olabilir.</span></li></ul>' +
      '<div class="note-box"><p><strong>' + (v.ok ? 'Kurallar izin veriyor.' : 'Kurallar izin vermiyor.') + '</strong></p><p>' + esc(v.ok ? 'Onay hemen alım yapmaz. IKA uygun sinyali bekler.' : v.why) + '</p></div>' +
      '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Vazgeç</button>' + (v.ok ? '<button type="button" class="btn btn-primary" data-act="raise-go" data-arg="' + esc(id) + '" data-autofocus>Son onaya gönder</button>' : '') + '</div>';
  }

  /* ---------- Bildirim ---------- */
  let toastT = 0;
  function toast(m) {
    if (dlg.open) { const st = $('[data-dlgstatus]', dlg); if (st) { st.className = 'note-box'; st.textContent = m; return; } }
    const t = $('[data-toast]'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 5000);
  }

  /* ---------- Pencereli kural düzenleyici ----------
     Düzenleyici kural-penceresi.js dosyasındadır. Bugünkü panel de aynı dosyayı kullanır.
     Taslak düzenleyiciye kendi penceresini, bildirimini ve çizimini verir. */
  const OP_TEXT = { all: ' VE ', any: ' VEYA ' };
  function treeText(n) {
    if (n.all || n.any) { const k = n.all || n.any; return k.length === 1 ? treeText(k[0]) : '(' + k.map(treeText).join(OP_TEXT[n.all ? 'all' : 'any']) + ')'; }
    if (n.not) return 'DEĞİL ' + treeText(n.not);
    return E.leafText(n, s.params);
  }
  const RE = globalThis.IkaKuralPenceresi.create({
    state: () => s, esc, toast,
    head: (t, sub) => '<div class="dialog-head"><h2 id="dlg-title" tabindex="-1">' + esc(t) + '</h2>' + (sub ? '<p class="soft">' + esc(sub) + '</p>' : '') + dlgStatus + '</div>',
    openDialog: html => { dlg.classList.add('wide'); openDialog(html, ruleOpener); },
    closeDialog,
    // Kayıttan sonra pencere kapanır ve ekran yeniden çizilir. Odak yeni "Pencerede düzenle" düğmesine döner.
    // Tarayıcı pencerenin kapanma işini bazen çizimden önce yapar. Bu yüzden odak burada da düzeltilir.
    render: () => {
      render(false);
      const f = document.activeElement;
      if (!f || f === document.body || !f.isConnected || dlg.contains(f)) { const btn = $('[data-act="rule-dialog"]'); if (btn) btn.focus({ preventScroll: true }); else focusHead(); }
    },
    afterQueued: () => { location.hash = '#kararlar'; },
    onLinkedRule: id => openEditor(id),
    timeText: m => m == null ? 'Süre yok. Karar sizde bekler.' : m >= 1440 ? nf(m / 1440) + ' gün' : nf(m) + ' dakika',
    treeText,
    resChip: v => v === true ? '<span class="res res-yes">Sağlandı</span>' : v === false ? '<span class="res res-no">Sağlanmadı</span>' : '<span class="res res-unk">Bilinmiyor</span>',
    parse: t => Y.num(t),
    get dlg() { return dlg; },
  });
  dlg.addEventListener('close', () => dlg.classList.remove('wide'));

  /* ---------- Örnek saat ----------
     Fiyat verisinin yaşı her saniye ilerler. Yalnız o yazı değişir. Sayfa yeniden çizilmez. Ekran okuyucu bu değişikliği okumaz. */
  setInterval(() => {
    if (s.quoteAge == null || s.quoteAge > s.params.quoteMax) return;
    s.quoteAge = s.quoteAge >= 4 ? 1 : s.quoteAge + 1;
    const el = $('[data-age]'); if (el) el.textContent = Y.healthRows(s).find(h => h.label === 'Fiyat verisi').value;
  }, 1000);

  /* ---------- Çizim ---------- */
  let openGroup = '', focusParam = '';
  const VIEW = { durum: vDurum, kararlar: vKararlar, coinler: vCoinler, coin: vCoin, kurallar: vKurallar, kural: vKural, editor: vEditor, diger: vDiger, gecmis: vGecmis, ayarlar: vAyarlar, rehber: vRehber, deneme: vDeneme };
  // İşten sonra düğme değişir. Odak, yerine gelen düğmeye gider. Düğme yoksa başlığa gider.
  function focusIn(sel) { const b = $(sel); if (b && !b.disabled) b.focus({ preventScroll: true }); else focusHead(); }
  function focusHead() { const h = $('#h-ekran'); if (h) h.focus({ preventScroll: true }); }
  function renderShell() {
    $('[data-botpill]').innerHTML = botPill();
    const cur = Y.tabOf(r.view), q = s.queue.length;
    $('[data-tabs]').innerHTML = Y.TABS.map(([k, t]) => '<li><a class="t-tab" href="#' + k + '"' + (k === cur ? ' aria-current="' + (k === r.view ? 'page' : 'true') + '"' : '') + '>' + icon(k) + '<span>' + esc(t) + '</span>' +
      (k === 'kararlar' && q ? '<span class="t-badge" aria-hidden="true">' + q + '</span><span class="sr-only">, ' + q + ' karar bekliyor</span>' : '') + '</a></li>').join('');
  }
  function render(keepFocus) {
    // Her çizimden önce kurallar tarayıcıya yazılır. Kural değişmediyse kayıt aynı kalır.
    store.save(s);
    const a = document.activeElement, key = a && a.dataset ? [a.dataset.act || '', a.dataset.arg || '', a.dataset.param || ''] : null;
    const opened = [...document.querySelectorAll('details[data-group][open]')].map(d => d.dataset.group);
    renderShell();
    parkPacks();
    $('[data-main]').innerHTML = VIEW[r.view](r.id);
    placePacks();
    document.title = ($('#h-ekran') ? $('#h-ekran').textContent + '. ' : '') + 'IKA yeni düzen taslağı';
    opened.forEach(g => { const d = document.querySelector('details[data-group="' + CSS.escape(g) + '"]'); if (d) d.open = true; });
    if (keepFocus && a && a !== document.body && a.isConnected && document.activeElement !== a) a.focus({ preventScroll: true });
    else if (keepFocus && key && !document.contains(a)) {
      const sel = key[2] ? '[data-param="' + key[2] + '"]' : '[data-act="' + key[0] + '"][data-arg="' + CSS.escape(key[1]) + '"]';
      const again = key[0] || key[2] ? $(sel) : null;
      // İşten sonra düğme kapanmış olabilir. Kapalı düğme odak almaz. O zaman odak başlığa gider.
      (again && !again.disabled ? again : $('#h-ekran')).focus({ preventScroll: true });
    }
  }
  function go() {
    r = Y.route(location.hash);
    let edit = '';
    if (r.view === 'editor' && r.id !== 'yeni') { const x = E.ruleById(r.id, s); if (x && !x.locked) { edit = x.id; history.replaceState(null, '', '#kural/' + encodeURIComponent(x.id)); r = Y.route(location.hash); } }
    if (r.view !== 'ayarlar') openGroup = '';
    render(false);
    const fp = focusParam && r.view === 'ayarlar' ? $('#p-' + focusParam) : null; focusParam = '';
    if (fp) { fp.focus({ preventScroll: true }); fp.scrollIntoView({ block: 'center' }); }
    else if (!firstRender) { window.scrollTo({ top: 0 }); focusHead(); }
    firstRender = false;
    if (edit) openEditor(edit);
  }
  addEventListener('hashchange', go);

  /* ---------- Eylemler ---------- */
  const ACT = {
    acil: (a, el) => { acilChoice = 'entry'; openDialog(acilHtml(), el); },
    'acil-pick': a => { if (a === 'engine' && E.stopEngineBlock(s)) { toast('"Motoru durdur" şu an seçilemez. Nedeni seçeneğin altında yazıyor.'); $('[aria-checked="true"]', dlg).focus(); return; } acilChoice = a; openDialog(acilHtml()); $('[aria-checked="true"]', dlg).focus(); },
    'acil-ok': () => {
      let msg;
      if (acilChoice === 'entry') { E.setBot(s, 'stopentry', 'Yeni alımı siz durdurdunuz.', 'user', 'user'); E.log(s, '-', 'Yeni alımlar durduruldu.', 'Siz'); msg = 'Yeni alım durdu. Açık işlemler sürüyor.'; }
      else if (acilChoice === 'all') { E.sellAll(s); msg = 'Satış emirleri gönderildi. IKA durdu.'; }
      else { msg = E.stopEngine(s).msg; }
      closeDialog(); render(false); toast(msg);
    },
    // Bugünkü paneldeki korumalar aynen uygulanır. IKA durduysa yeniden başlatma sorusu K05 ile sorulur.
    resume: () => {
      if (s.halted) {
        if (!s.queue.some(q => q.options.some(o => o.act === 'resume_halt')))
          E.ask(s, 'K05', 'IKA yeniden başlatılsın mı?', 'IKA durdu. Yeniden başlatma riski yeniden açar. Bu kararı yalnız siz verirsiniz.', [{ label: 'Yeniden başlat', act: 'resume_halt', risk: true }, { label: 'Durmuş kalsın', act: 'noop' }]);
        location.hash = '#kararlar'; return;
      }
      if (s.stops.some(x => x.src === 'loss')) { toast('Günlük kayıp sınırı dolu. Yeni alım yarın açılır.'); return; }
      if (s.queue.some(q => q.options.some(o => o.act === 'resume_entry'))) { toast('Önce bekleyen kararı verin. Kararlar bölümüne bakın.'); return; }
      const why = Y.userRiskBlock(s); if (why) { toast(why); return; }
      E.clearStops(s, x => x.src === 'user'); E.log(s, '-', 'Yeni alımı siz açtınız.', 'Siz'); render(true); toast('Yeni alım açıldı.');
    },
    'dlg-close': () => closeDialog(),
    'edit-visual': a => openEditor(a),
    ...RE.actions,
    'rule-dialog': (a, el) => { ruleOpener = el; RE.openRuleEditor(a); ruleOpener = null; },
    'rule-copy': (a, el) => { ruleOpener = el; RE.openRuleCopy(a); ruleOpener = null; },
    // Coin işleri. Bugünkü paneldeki işlerle aynı motor işlerini kullanır.
    sell: (a, el) => { const [id, kind] = a.split(':'); openDialog(sellHtml(id, kind), el); },
    'sell-go': a => { const [id, kind] = a.split(':'), res = E.userSell(s, id, kind); closeDialog(); render(false); toast(res.ok ? 'Satış emri ' + res.order.id + ' gönderildi. Durumu "Geçmiş" bölümündeki "Emirler" listesinde görün.' : res.msg); },
    raise: (a, el) => openDialog(raiseHtml(a), el),
    'raise-go': a => {
      const c = s.coins.find(x => x.id === a), res = E.evaluate(s, 'CAP_RAISE', E.capFacts(s, a, c.cap + s.params.raiseStep));
      closeDialog(); render(false); toast(res.message); if (res.win === 'K16') location.hash = '#kararlar';
    },
    lower: a => {
      const c = s.coins.find(x => x.id === a); c.cap = Math.max(0, c.cap - s.params.raiseStep); s.pv++;
      E.log(s, '-', c.id + ' üst sınırı yüzde ' + nf(c.cap) + ' oldu.', 'Siz');
      const extra = Math.round((c.value - total() * c.cap / 100) * 100) / 100;
      if (extra > 0.01 && !c.pending) E.systemSell(s, c, 'K11', extra >= c.value ? null : extra);
      render(true); toast(c.id + ' üst sınırı yüzde ' + nf(c.cap) + ' oldu.');
    },
    lock: a => { const c = s.coins.find(x => x.id === a); E.lockCoin(c, 'user'); c.why = 'Alımı siz dondurdunuz.'; E.log(s, '-', c.id + ' için alımı siz dondurdunuz.', 'Siz'); render(true); focusIn('[data-act="unlock"]'); toast(c.id + ' için alım donduruldu.'); },
    unlock: a => {
      const why = Y.userRiskBlock(s); if (why) { toast(why); return; }
      const c = s.coins.find(x => x.id === a); E.unlockCoin(c, ['user', 'K12', 'rule']);
      if (c.lock) { render(true); focusIn('[data-act="unlock"]'); toast('Bir kilit daha sürüyor. ' + Y.lockReasons(c) + ' Bu kilit kendi süresi dolunca açılır.'); return; }
      c.why = 'Alım izni açık. IKA uygun sinyali bekliyor.'; E.log(s, '-', c.id + ' için alım yeniden açıldı.', 'Siz'); render(true); focusIn('[data-act="lock"]'); toast(c.id + ' için alım yeniden açıldı.');
    },
    redeliver: a => { const res = E.redeliver(s, a); render(true); toast(res.message || 'Olay yeniden iletildi.'); },
    timeout: a => { const q = s.queue.find(x => x.id === a); if (!q) return; E.resolve(s, q, E.safeOption(q), true); render(false); focusHead(); toast('Süre doldu. Güvenli seçenek uygulandı.'); },
    // Geçmiş işleri
    reply: a => { const [id, rep] = a.split(':'); const m = E.exchangeReply(s, id, rep); render(true); toast(m); },
    filter: a => { whoF = a; render(true); },
    csv: () => {
      const url = URL.createObjectURL(new Blob([Y.eventsCsv(s.events)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = 'ika-olaylar.csv'; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Kayıt dosyası hazırlandı. Dosyanın adı "ika-olaylar.csv".');
    },
    // Deneme işleri
    sim: a => { const x = E.SIMS.find(y => y.key === a); if (!x) return; const m = x.run(s); render(true); toast(m || 'Olay işlendi.'); },
    'reset-demo': () => {
      store.reset(); s = freshState(false); draft = { ...s.params }; draftBase = { ...s.params }; raw = {}; RE.rd = null; whoF = 'Hepsi';
      try { localStorage.removeItem('ika-editor-taslak-v1'); } catch (e) { /* tarayıcı kayda izin vermiyor */ }
      render(false); focusHead(); toast('Örnek baştan başladı.');
    },
    // Ayar işleri
    defaults: () => { draft = E.defaultParams(); draftBase = { ...s.params }; raw = {}; render(true); toast('Başlangıç değerleri forma yüklendi. Henüz kaydedilmedi.'); },
    live: () => { const res = E.evaluate(s, 'LIVE_REQUEST'); render(true); toast(res.message || 'İstek engellendi.'); },
    'pack-retry': a => { PACK[a].state = 'idle'; if (a === 'grafik') { grCoin = ''; if (globalThis.IkaGrafik && globalThis.IkaGrafik.destroy) try { globalThis.IkaGrafik.destroy(); } catch (e) { /* bozuk dosya */ } } if (a === 'editor') { if (r.view === 'kural') openEditor(r.id); else render(true); } else render(true); focusHead(); },
    karar: a => {
      const [id, i] = a.split('|'), q = s.queue.find(x => x.id === id); if (!q) return;
      const opt = q.options[Number(i)], msg = E.resolve(s, q, opt);
      render(false); focusHead(); toast(typeof msg === 'string' && msg ? msg : 'Kararınız uygulandı: ' + opt.label + '.');
    },
    'dec-tab': a => { decTab = a; render(true); },
    'rule-who': a => { ruleWho = a; render(true); },
    'hist-tab': a => { histTab = a; render(true); },
    'focus-param': a => { openGroup = E.PARAM_BY_KEY[a].group; focusParam = a; },
    'draft-reset': () => { draft = { ...s.params }; draftBase = { ...s.params }; raw = {}; render(false); focusHead(); },
    'draft-review': (a, el) => {
      syncDraft(); const bad = Object.keys(raw)[0];
      if (bad) { toast('Önce hatalı alanı düzeltin: ' + E.PARAM_BY_KEY[bad].label + '.'); $('#p-' + bad).focus(); return; }
      openDialog(reviewHtml(), el);
    },
    'draft-save': () => {
      const res = E.submitDraft(s, draft); closeDialog();
      if (res.ok) { draft = { ...s.params }; draftBase = { ...s.params }; raw = {}; }
      render(false); focusHead(); toast(res.msg);
      if (res.ok && res.queued) location.hash = '#kararlar';
    },
  };
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || !ACT[el.dataset.act]) return;
    if (el.tagName !== 'A') e.preventDefault();
    // Safari tıklanan düğmeye odak vermez. Düğme burada odak alır. Böylece iş bitince odak doğru yere döner.
    if (el.tagName === 'BUTTON' && document.activeElement !== el) el.focus({ preventScroll: true });
    ACT[el.dataset.act](el.dataset.arg || '', el);
  });
  // Ayar alanı: yazı sayıya çevrilir. Bozuk yazı alanda kalır ve uyarı gösterilir.
  document.addEventListener('change', e => {
    const k = e.target.dataset && e.target.dataset.param; if (!k) return;
    const v = Y.num(e.target.value);
    if (Number.isNaN(v)) { raw[k] = e.target.value; draft[k] = s.params[k]; } else { delete raw[k]; draft[k] = v; }
    openGroup = E.PARAM_BY_KEY[k].group;
    // Sayfanın tamamı yeniden çizilmez. Telefonda kullanıcı o anda başka bir düğmeye dokunuyor olabilir.
    const had = document.activeElement === e.target, box = e.target.closest('.field');
    if (box) { box.outerHTML = field(E.PARAM_BY_KEY[k]); if (had) $('#p-' + k).focus({ preventScroll: true }); }
    const n = changes().length, bar = $('[data-savebar]');
    if (n && bar) $('[data-savecount]', bar).textContent = n + ' ayar değişti.';
    else if (n) $('[data-main]').insertAdjacentHTML('beforeend', savebar(n));
    else if (bar) { const inBar = bar.contains(document.activeElement); bar.remove(); if (inBar) focusHead(); }
  });
  // Seçenek grubu: oklar seçimi taşır.
  document.addEventListener('keydown', e => {
    if (!e.target.closest || e.target.closest('[data-reditor]')) return;
    const g = e.target.closest('[role="radiogroup"]'); if (!g || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const items = [...g.querySelectorAll('[role="radio"]:not([aria-disabled="true"])')];
    let i = items.indexOf(e.target); if (i < 0) i = items.findIndex(x => x.getAttribute('aria-checked') === 'true'); if (i < 0) return;
    e.preventDefault();
    const next = e.key === 'Home' ? items[0] : e.key === 'End' ? items[items.length - 1] : items[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
    ACT[next.dataset.act](next.dataset.arg);
  });
  // Düzenleyicinin tuşları, alanları ve açılır listeleri yalnız düzenleyicinin içinde çalışır.
  document.addEventListener('keydown', e => { if (e.target.closest && e.target.closest('[data-reditor]')) RE.keydown(e); });
  document.addEventListener('input', e => { if (e.target.closest && e.target.closest('[data-rf]')) RE.ruleInput(e.target); });
  document.addEventListener('pointerdown', e => RE.pointerdown(e));
  dlg.addEventListener('cancel', e => RE.cancel(e));
  // Klavye odağı: yalnız Tab ve Shift+Tab görünür odak modunu açar.
  document.addEventListener('keydown', e => { if (e.key === 'Tab') document.documentElement.classList.add('kbd'); }, true);
  ['pointerdown', 'touchstart'].forEach(t => document.addEventListener(t, () => document.documentElement.classList.remove('kbd'), { capture: true, passive: true }));

  // Üst ve alt çubuğun gerçek yüksekliği ölçülür. Yazı büyüyünce de odaktaki alan çubukların altında kalmaz.
  const root = document.documentElement;
  const measureBars = () => { root.style.setProperty('--t-top-h', $('.t-top').offsetHeight + 'px'); root.style.setProperty('--t-tabs-h', (getComputedStyle($('.t-tabs')).position === 'fixed' ? $('.t-tabs').offsetHeight : 0) + 'px'); };
  if ('ResizeObserver' in window) new ResizeObserver(measureBars).observe($('.t-tabs'));
  if ('ResizeObserver' in window) new ResizeObserver(measureBars).observe($('.t-top'));
  addEventListener('resize', measureBars); measureBars();

  go();
})();
