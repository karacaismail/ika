'use strict';
/* ============================================================
   IKA arayüzü. Motoru (IkaEngine) kullanır. Durumu yalnız motor değiştirir.
   ============================================================ */
(() => {
const E = globalThis.IkaEngine;
const { nf, money, r2, total, findCoin, unitText } = E;
let s = E.initialState();
let view = 'ozet';
let whoFilter = 'Hepsi';
let draft = { ...s.params };
let formVersion = -1;
let returnFocus = null;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (a, b) => b > 0 ? r2(a / b * 100) : 0;

/* ---------- Simgeler ---------- */
const ICON = {
  ozet: '<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="11" y="3" width="6" height="6" rx="1.5"/><rect x="3" y="11" width="6" height="6" rx="1.5"/><rect x="11" y="11" width="6" height="6" rx="1.5"/>',
  kararlar: '<circle cx="10" cy="10" r="7"/><path d="M7 10.2l2.1 2.1L13.2 8"/>',
  coinler: '<circle cx="10" cy="10" r="7"/><path d="M8 6.5h3a1.75 1.75 0 010 3.5H8h3.5a1.75 1.75 0 010 3.5H8zM9.5 5v1.5M9.5 13.5V15"/>',
  emirler: '<path d="M6 5h11M6 10h11M6 15h11"/><circle cx="3" cy="5" r=".6"/><circle cx="3" cy="10" r=".6"/><circle cx="3" cy="15" r=".6"/>',
  olaylar: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.5 2"/>',
  kurallar: '<circle cx="5" cy="5" r="2"/><circle cx="5" cy="15" r="2"/><circle cx="15" cy="10" r="2"/><path d="M5 7v6M7 5h3a3 3 0 013 3v0M7 15h3a3 3 0 003-3"/>',
  ayarlar: '<path d="M4 6h7M15 6h1M4 14h1M9 14h7"/><circle cx="13" cy="6" r="2"/><circle cx="7" cy="14" r="2"/>',
};
const icon = k => '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>';

const VIEWS = [
  ['ozet', 'Özet'], ['kararlar', 'Kararlar'], ['coinler', 'Coinler'], ['emirler', 'Emirler'],
  ['olaylar', 'Olaylar'], ['kurallar', 'Kurallar'], ['ayarlar', 'Ayarlar'],
];

/* ---------- Ortak parçalar ---------- */
function botPill() {
  if (s.bot === 'running') return '<span class="pill pill-run"><span class="dot"></span>Alım açık</span>';
  if (s.bot === 'stopentry') return '<span class="pill tag-warn"><span class="dot"></span>Yeni alım kapalı</span>';
  return '<span class="pill pill-stop"><span class="dot"></span>IKA durdu</span>';
}
function levelTag(lv) {
  const L = E.LEVELS[lv];
  return '<span class="level ' + L.cls + '">' + (lv === 'E' ? 'Engel' : 'Düzey ' + lv) + '</span>';
}
function coinSymbol(id) {
  return '<span class="coin-symbol" style="background:var(--coin-' + id.toLowerCase() + ')" aria-hidden="true">' + esc(id.slice(0, 3)) + '</span>';
}
function pagehead(id, title, text, actions = '') {
  return '<div class="pagehead"><div><h1 id="h-' + id + '" tabindex="-1">' + esc(title) + '</h1>' + (text ? '<p class="soft">' + esc(text) + '</p>' : '') + '</div>' + actions + '</div>';
}
function meter(value, limit) {
  const w = Math.min(100, pct(value, limit));
  return '<div class="meter' + (value >= limit ? ' is-bad' : '') + '" role="img" aria-label="Sınırın yüzde ' + nf(w, 0) + ' kısmı doldu"><span style="width:' + w + '%"></span></div>';
}
function timeText(min) {
  if (min == null) return 'Süre yok. Karar sizde bekler.';
  return min >= 1440 ? nf(min / 1440) + ' gün' : nf(min) + ' dakika';
}
function quoteText() {
  if (s.quoteAge == null) return '<span class="tag tag-bad">Fiyat verisi yok</span>';
  if (s.quoteAge > s.params.quoteMax) return '<span class="tag tag-bad">Fiyat verisi ' + nf(s.quoteAge) + ' saniye eski</span>';
  return 'Fiyat verisi ' + nf(s.quoteAge) + ' saniye önce geldi';
}

/* ---------- Kabuk ---------- */
function renderShell() {
  const n = s.queue.length;
  const navHtml = VIEWS.map(([k, label]) =>
    '<li><button type="button" class="nav-item" data-act="nav" data-arg="' + k + '"' + (view === k ? ' aria-current="page"' : '') + '>' + icon(k) +
    '<span class="nav-label">' + label + '</span>' + (k === 'kararlar' ? '<span class="count" data-n="' + n + '" aria-label="' + n + ' karar bekliyor">' + n + '</span>' : '') + '</button></li>').join('');
  $$('[data-nav]').forEach(el => { el.innerHTML = navHtml; });
  const foot = '<div class="side-state"><span class="small soft">IKA durumu</span>' + botPill() +
    (s.stopReason ? '<span class="small">' + esc(s.stopReason) + '</span>' : '') + '</div>' +
    '<p class="sample-note">Sanal işlem. Bu sayfa örnek veriyle çalışır. Gerçek borsaya bağlı değildir.</p>';
  $$('[data-sidefoot]').forEach(el => { el.innerHTML = foot; });
  $('[data-botpill]').innerHTML = botPill();
  $('[data-status]').innerHTML = '<span class="pill pill-mode"><span class="dot"></span>Sanal işlem</span>' + botPill() +
    (n ? '<span class="pill tag-human"><span class="dot"></span>' + n + ' karar bekliyor</span>' : '') +
    '<span class="pill"><span class="soft">Ayar sürümü</span> ' + s.paramsVersion + '</span>';
  $('[data-dataage]').innerHTML = quoteText();
}

/* ---------- Özet ---------- */
function viewOzet() {
  const eq = total(s), p = s.params, open = s.coins.filter(c => c.trade).length, risk = E.openRiskPct(s);
  const held = s.coins.filter(c => c.value > 0);
  const bar = held.map(c => '<span style="flex-basis:' + pct(c.value, eq) + '%;background:var(--coin-' + c.id.toLowerCase() + ')"></span>').join('') +
    '<span style="flex-basis:' + pct(s.cash, eq) + '%;background:var(--coin-cash)"></span>';
  const rows = held.map(c => '<tr><td><span class="swatch" style="background:var(--coin-' + c.id.toLowerCase() + ')"></span>' + esc(c.name) + '</td><td class="r">' + money(c.value) + '</td><td class="r">%' + nf(pct(c.value, eq), 1) + '</td><td class="r">%' + nf(c.cap) + '</td></tr>').join('') +
    '<tr><td><span class="swatch" style="background:var(--coin-cash)"></span>Nakit (USDT)</td><td class="r">' + money(s.cash) + '</td><td class="r">%' + nf(pct(s.cash, eq), 1) + '</td><td class="r">En az %' + nf(p.minCash) + '</td></tr>';
  const asks = s.queue.slice(0, 3).map(q => '<li><span class="ask-top">' + levelTag(E.ruleById(q.ruleId).level) + '<span class="small soft">' + q.ruleId + '</span></span><strong>' + esc(q.title) + '</strong></li>').join('');
  const health = [['ft', 'Freqtrade', s.health.ft === 'ok' ? 'Çalışıyor' : 'Yanıt yok'], ['exch', 'Binance bağlantısı', s.health.exch === 'ok' ? 'Bağlı' : 'Kopuk'],
    ['data', 'Fiyat verisi', s.quoteAge == null ? 'Yok' : s.quoteAge > p.quoteMax ? 'Eski' : nf(s.quoteAge) + ' saniye'], ['stops', 'Koruyucu satış emirleri', s.health.stops === 'ok' ? 'Borsada' : 'Eksik'],
    ['balance', 'Bakiye uyuşması', s.health.balance === 'ok' ? 'Uyuşuyor' : s.health.balance === 'warn' ? 'İnceleniyor' : 'Uyuşmuyor'], ['usdt', 'USDT fiyatı', nf(s.usdtPrice, 3) + ' dolar'],
    ['key', 'Borsa anahtarı', s.health.key === 'ok' ? 'Çalışıyor' : 'Çalışmıyor']];
  const led = k => k === 'data' ? (s.quoteAge == null || s.quoteAge > p.quoteMax ? 'bad' : 'ok') : k === 'usdt' ? (s.usdtPrice < p.usdtFloor ? 'bad' : 'ok') : s.health[k] === 'ok' ? 'ok' : s.health[k] === 'warn' ? 'warn' : 'bad';
  const ledWord = { ok: 'Sorun yok', warn: 'Uyarı', bad: 'Sorun var' };
  const feed = s.events.slice(0, 6).map(e => '<li><time>' + e.time + '</time><div><div>' + esc(e.text) + '</div><div class="meta"><span>' + esc(e.ruleId) + '</span><span>' + esc(e.who) + '</span></div></div></li>').join('');
  const emergency = s.halted
    ? '<button type="button" class="btn btn-primary" data-act="resume">Yeniden başlatmayı iste</button>'
    : (s.bot === 'running' ? '<button type="button" class="btn" data-act="stop-entry">Yeni alımı durdur</button>' : '<button type="button" class="btn btn-primary" data-act="resume">Yeni alımı aç</button>') +
      '<button type="button" class="btn btn-danger" data-act="sell-all">Hepsini sat ve durdur</button>';
  return pagehead('ozet', 'Özet', 'Portföyün ve sistemin şu anki durumu.') +
  '<div class="kpis">' +
    '<div class="kpi"><span class="kpi-label">Toplam portföy</span><span class="kpi-value">' + nf(eq) + '<span class="unit">USDT</span></span><span class="small soft">Nakit payı %' + nf(pct(s.cash, eq), 1) + '. En az %' + nf(p.minCash) + ' olmalı.</span></div>' +
    '<div class="kpi"><span class="kpi-label">Açık işlemlerin olası kaybı</span><span class="kpi-value">%' + nf(risk) + '<span class="unit">sınır %' + nf(p.openRisk) + '</span></span>' + meter(risk, p.openRisk) + '<span class="small soft">' + open + ' işlem açık.</span></div>' +
    '<div class="kpi"><span class="kpi-label">Bugünkü kayıp</span><span class="kpi-value">%' + nf(s.dayLossPct) + '<span class="unit">sınır %' + nf(p.dayLoss) + '</span></span>' + meter(s.dayLossPct, p.dayLoss) + '<span class="small soft">Sınıra ulaşınca yeni alım gün boyu durur.</span></div>' +
    '<div class="kpi"><span class="kpi-label">Tepeden düşüş</span><span class="kpi-value">%' + nf(s.ddPct) + '<span class="unit">sınır %' + nf(p.drawdown) + '</span></span>' + meter(s.ddPct, p.drawdown) + '<span class="small soft">Sınıra ulaşınca IKA her şeyi satar ve durur.</span></div>' +
  '</div>' +
  '<div class="grid grid-main">' +
    '<div class="card card-flush"><div class="card-head"><h2>Dağılım</h2><span class="small soft">Pay ve üst sınır</span></div>' +
      '<div style="padding:0 var(--space-5) var(--space-4)"><div class="alloc-bar" role="img" aria-label="Portföy dağılımı. Ayrıntı aşağıdaki tabloda.">' + bar + '</div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th scope="col">Varlık</th><th scope="col" class="r">Değer</th><th scope="col" class="r">Pay</th><th scope="col" class="r">Sınır</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
    '<div class="grid">' +
      '<div class="card"><div class="card-head"><h2>Bekleyen kararlar</h2><span class="small soft">' + s.queue.length + ' karar</span></div>' +
        (asks ? '<ul class="mini-asks">' + asks + '</ul><button type="button" class="btn" data-act="nav" data-arg="kararlar">Kararları aç</button>' : '<p class="soft">Şu an sizden beklenen karar yok.</p>') + '</div>' +
      '<div class="card"><div class="card-head"><h2>Acil işlemler</h2><p class="small soft">Bu düğmeler riski azaltır. IKA hemen uygular.</p></div><div class="btn-row">' + emergency + '</div></div>' +
    '</div>' +
  '</div>' +
  '<div class="grid grid-half">' +
    '<div class="card"><div class="card-head"><h2>Sistem sağlığı</h2>' + (() => { const op = E.openProblems(s); return op.length ? '<p class="small loss">Açık sorun: ' + op.map(x => esc(x.name)).join(', ') + '.</p>' : '<p class="small soft">Açık sorun yok.</p>'; })() + '</div><ul class="list">' + health.map(([k, label, val]) => { const l = led(k); return '<li><span class="led led-' + l + '" role="img" aria-label="' + ledWord[l] + '"></span><span>' + label + '</span><strong>' + esc(val) + '</strong></li>'; }).join('') + '</ul></div>' +
    '<div class="card"><div class="card-head"><h2>Son olaylar</h2><button type="button" class="btn btn-quiet" data-act="nav" data-arg="olaylar">Hepsini gör</button></div>' + (feed ? '<ul class="feed">' + feed + '</ul>' : '<p class="soft">Henüz olay yok. Kurallar bölümünden bir olay deneyin.</p>') + '</div>' +
  '</div>';
}

/* ---------- Kararlar ---------- */
function optionKind(o) {
  if (o.protect) return ['btn-danger-soft', 'Koruma adımı'];
  if (o.risk) return ['btn-primary', 'Riski artırır'];
  return ['btn', 'Güvenli seçenek'];
}
function askCard(q) {
  const r = E.ruleById(q.ruleId), safe = E.safeOption(q);
  const opts = q.options.map((o, i) => { const [cls, note] = optionKind(o); return '<button type="button" class="btn btn-option ' + cls + '" data-act="ask" data-arg="' + q.id + ':' + i + '"><span>' + esc(o.label) + '</span><span class="opt-note">' + note + '</span></button>'; }).join('');
  return '<article class="ask" aria-labelledby="t-' + q.id + '"><div class="ask-top"><span class="meta">' + levelTag(r.level) + '<span>' + q.ruleId + ': ' + esc(r.name) + '</span></span><span class="small soft">' + q.created + '</span></div>' +
    '<h2 id="t-' + q.id + '">' + esc(q.title) + '</h2><p>' + esc(q.body) + '</p>' +
    '<div class="note-box">' + (q.timeout == null ? 'Süre yok. Karar sizde bekler.' : 'Karar süresi ' + timeText(q.timeout) + '. Süre dolunca "' + esc(safe.label) + '" uygulanır.') +
    (q.options.some(o => o.risk) ? ' Onay verdiğiniz anda kurallar yeniden denetlenir.' : '') + '</div>' +
    '<div class="btn-row">' + opts + '</div>' +
    (q.timeout != null ? '<button type="button" class="btn btn-quiet" data-act="timeout" data-arg="' + q.id + '">Süre dolmuş gibi dene</button>' : '') + '</article>';
}
function viewKararlar() {
  const done = s.done.slice(0, 30);
  const table = '<table class="data"><thead><tr><th scope="col">Saat</th><th scope="col">Kural</th><th scope="col">Karar</th><th scope="col">Sonuç</th><th scope="col">Yapan</th></tr></thead><tbody>' +
    done.map(d => '<tr><td class="nowrap">' + d.created + '</td><td class="nowrap">' + d.ruleId + '</td><td>' + esc(d.title) + '</td><td>' + esc(d.result) + '</td><td class="nowrap">' + esc(d.by) + '</td></tr>').join('') + '</tbody></table>';
  const rows = '<ul class="rows">' + done.map(d => '<li><div class="row-top"><strong>' + esc(d.title) + '</strong><span class="small soft">' + d.ruleId + '</span></div><span>' + esc(d.result) + '</span><span class="meta"><span>' + d.created + '</span><span>' + esc(d.by) + '</span></span></li>').join('') + '</ul>';
  return pagehead('kararlar', 'Kararlar', 'IKA kritik durumda sizin kararınızı ister. Riski artıran seçenek mavi düğmededir.') +
    (s.queue.length ? '<div class="ask-grid">' + s.queue.map(askCard).join('') + '</div>' : '<div class="card"><p class="soft">Şu an sizden beklenen karar yok. IKA kendi işlerini yapıyor.</p></div>') +
    '<div class="card card-flush"><div class="card-head"><h2>Verilen kararlar</h2><span class="small soft">' + s.done.length + ' kayıt</span></div>' +
    (done.length ? '<div class="only-wide table-wrap">' + table + '</div><div class="only-narrow">' + rows + '</div>' : '<p class="empty">Henüz karar verilmedi.</p>') + '</div>';
}

/* ---------- Coinler ---------- */
function coinStatus(c) {
  if (c.out) return '<span class="tag tag-wait">Listede değil</span>';
  if (c.pending) return '<span class="tag tag-info">Emir bekliyor</span>';
  if (c.lock) return '<span class="tag tag-warn">Alım kilitli</span>';
  if (c.trade) return '<span class="tag tag-ok">İşlem açık</span>';
  return '<span class="tag tag-wait">Sinyal bekleniyor</span>';
}
function viewCoinler() {
  const eq = total(s);
  const res = c => c.trade ? '<span class="' + (c.trade.now >= c.trade.entry ? 'gain' : 'loss') + '">%' + nf(r2((c.trade.now / c.trade.entry - 1) * 100)) + '</span>' : '<span class="soft">İşlem yok</span>';
  const stop = c => c.trade ? nf(c.trade.stop) + ' USDT' : '<span class="soft">Yok</span>';
  const table = '<table class="data"><thead><tr><th scope="col">Coin</th><th scope="col" class="r">Değer</th><th scope="col" class="r">Pay ve sınır</th><th scope="col">Durum</th><th scope="col" class="r">Sonuç</th><th scope="col" class="r">Koruyucu satış</th><th scope="col"><span class="sr-only">Eylem</span></th></tr></thead><tbody>' +
    s.coins.map(c => '<tr><td><span class="coin-cell">' + coinSymbol(c.id) + '<span><span class="coin-name">' + esc(c.name) + '</span><span class="small soft">' + c.id + '</span></span></span></td><td class="r">' + money(c.value) + '</td><td class="r">%' + nf(pct(c.value, eq), 1) + ' / %' + nf(c.cap) + '</td><td>' + coinStatus(c) + '</td><td class="r">' + res(c) + '</td><td class="r">' + stop(c) + '</td><td class="r"><button type="button" class="btn" data-act="coin" data-arg="' + c.id + '">Yönet</button></td></tr>').join('') + '</tbody></table>';
  const rows = '<ul class="rows">' + s.coins.map(c => '<li><div class="row-top"><span class="coin-cell">' + coinSymbol(c.id) + '<span><span class="coin-name">' + esc(c.name) + '</span><span class="small soft">' + c.id + '</span></span></span>' + coinStatus(c) + '</div>' +
    '<dl class="facts"><div><dt>Değer</dt><dd>' + money(c.value) + '</dd></div><div><dt>Pay ve sınır</dt><dd>%' + nf(pct(c.value, eq), 1) + ' / %' + nf(c.cap) + '</dd></div><div><dt>Sonuç</dt><dd>' + res(c) + '</dd></div><div><dt>Koruyucu satış</dt><dd>' + stop(c) + '</dd></div></dl>' +
    '<button type="button" class="btn" data-act="coin" data-arg="' + c.id + '">' + esc(c.name) + ' yönet</button></li>').join('') + '</ul>';
  return pagehead('coinler', 'Coinler', 'Her coinin payı, üst sınırı ve işlemi. Bir coini yönetmek için düğmesine basın.') +
    '<div class="card card-flush"><div class="card-head"><h2>Portföydeki coinler</h2><span class="small soft">' + E.activeCoins(s).length + ' coin. En çok ' + s.params.maxCoins + '.</span></div>' +
    '<div class="only-wide table-wrap">' + table + '</div><div class="only-narrow">' + rows + '</div></div>';
}

/* ---------- Emirler ---------- */
function orderButtons(o) {
  if (o.status === 'unknown') return '<button type="button" class="btn btn-primary" data-act="reply" data-arg="' + o.id + ':query">Borsadan sorgula</button>';
  if (o.status !== 'open' && o.status !== 'partial') return '<span class="soft small">Bitti</span>';
  return '<div class="btn-row"><button type="button" class="btn" data-act="reply" data-arg="' + o.id + ':partial">Kısmen gerçekleşti</button><button type="button" class="btn" data-act="reply" data-arg="' + o.id + ':fill">Tamamlandı</button><button type="button" class="btn" data-act="reply" data-arg="' + o.id + ':cancel">İptal oldu</button><button type="button" class="btn" data-act="reply" data-arg="' + o.id + ':unknown">Yanıt gelmedi</button></div>';
}
function viewEmirler() {
  const st = o => { const [t, c] = E.ORDER_STATUS[o.status]; return '<span class="tag ' + c + '">' + t + '</span>'; };
  const side = o => o.side === 'sell' ? 'Satış' : 'Alım';
  const table = '<table class="data"><thead><tr><th scope="col">Emir</th><th scope="col">Coin</th><th scope="col">Yön</th><th scope="col" class="r">Tutar</th><th scope="col" class="r">Gerçekleşen</th><th scope="col">Durum</th><th scope="col">Veren</th><th scope="col">Borsa yanıtı (örnek)</th></tr></thead><tbody>' +
    s.orders.map(o => '<tr><td class="nowrap">' + o.id + '</td><td>' + o.coin + '</td><td>' + side(o) + '</td><td class="r">' + money(o.amount) + '</td><td class="r">' + money(o.filled) + '</td><td>' + st(o) + '</td><td>' + esc(o.by) + '</td><td>' + orderButtons(o) + '</td></tr>').join('') + '</tbody></table>';
  const rows = '<ul class="rows">' + s.orders.map(o => '<li><div class="row-top"><strong>' + o.id + ' · ' + o.coin + ' ' + side(o).toLowerCase() + '</strong>' + st(o) + '</div>' +
    '<dl class="facts"><div><dt>Tutar</dt><dd>' + money(o.amount) + '</dd></div><div><dt>Gerçekleşen</dt><dd>' + money(o.filled) + '</dd></div><div><dt>Veren</dt><dd>' + esc(o.by) + '</dd></div><div><dt>Saat</dt><dd>' + o.time + '</dd></div></dl>' + orderButtons(o) + '</li>').join('') + '</ul>';
  return pagehead('emirler', 'Emirler', 'Borsaya giden her emir burada görünür. Bakiyeye yalnız gerçekleşen kısım işlenir.') +
    '<div class="card"><div class="card-head"><h2>Emrin beş durumu</h2></div><ul class="kv">' +
      '<li><span>Emir borsaya gitti ve bekliyor.</span><strong><span class="tag tag-info">Açık</span></strong></li>' +
      '<li><span>Emrin bir kısmı gerçekleşti. Kalan kısım bekliyor.</span><strong><span class="tag tag-warn">Kısmen gerçekleşti</span></strong></li>' +
      '<li><span>Emrin hepsi gerçekleşti.</span><strong><span class="tag tag-ok">Tamamlandı</span></strong></li>' +
      '<li><span>Kalan kısım iptal oldu. Gerçekleşen kısım korunur.</span><strong><span class="tag tag-wait">İptal</span></strong></li>' +
      '<li><span>Borsa yanıt vermedi. IKA emri yeniden göndermez. Önce borsadan sorgular. Bu sırada yeni risk açılmaz.</span><strong><span class="tag tag-bad">Sonucu bilinmiyor</span></strong></li>' +
    '</ul></div>' +
    '<div class="card card-flush"><div class="card-head"><h2>Emir listesi</h2><p class="small soft">Örnekte borsa yanıtını siz seçersiniz. Gerçek sistemde yanıt Binance\'ten gelir.</p></div>' +
    (s.orders.length ? '<div class="only-wide table-wrap">' + table + '</div><div class="only-narrow">' + rows + '</div>' : '<p class="empty">Henüz emir yok. Coinler bölümünden bir satış deneyin.</p>') + '</div>';
}

/* ---------- Olaylar ---------- */
function viewOlaylar() {
  const list = s.events.filter(e => whoFilter === 'Hepsi' || e.who === whoFilter);
  const seg = ['Hepsi', 'IKA', 'Siz', 'Olay', 'Süre doldu'].map(w => '<button type="button" data-act="filter" data-arg="' + w + '" aria-pressed="' + (whoFilter === w) + '">' + w + '</button>').join('');
  const table = '<table class="data"><thead><tr><th scope="col">Sıra</th><th scope="col">Saat</th><th scope="col">Kural</th><th scope="col">Olay</th><th scope="col">Yapan</th></tr></thead><tbody>' +
    list.map(e => '<tr><td class="r">' + e.n + '</td><td class="nowrap">' + e.time + '</td><td class="nowrap">' + esc(e.ruleId) + '</td><td>' + esc(e.text) + '</td><td class="nowrap">' + esc(e.who) + '</td></tr>').join('') + '</tbody></table>';
  const rows = '<ul class="rows">' + list.map(e => '<li><span>' + esc(e.text) + '</span><span class="meta"><span>' + e.time + '</span><span>' + esc(e.ruleId) + '</span><span>' + esc(e.who) + '</span></span></li>').join('') + '</ul>';
  return pagehead('olaylar', 'Olaylar', 'Her iş kaydedilir. Kayıt silinmez.', '<button type="button" class="btn" data-act="csv"' + (s.events.length ? '' : ' disabled') + '>CSV olarak indir</button>') +
    '<div class="card card-flush"><div class="card-head"><h2>Olay kaydı</h2><div class="seg" role="group" aria-label="Yapana göre süz">' + seg + '</div></div>' +
    (list.length ? '<div class="only-wide table-wrap">' + table + '</div><div class="only-narrow">' + rows + '</div>' : '<p class="empty">Bu süzgeçte kayıt yok.</p>') + '</div>';
}

/* ---------- Kurallar ---------- */
const OP_TEXT = { all: 'Hepsi sağlanmalı', any: 'En az biri sağlanmalı', not: 'Şu sağlanmamalı' };
function resChip(v) {
  if (v === true) return '<span class="res res-yes">Sağlandı</span>';
  if (v === false) return '<span class="res res-no">Sağlanmadı</span>';
  return '<span class="res res-unk">Bilinmiyor</span>';
}
function treeHtml(node, facts, root) {
  const cls = 'tree' + (root ? ' tree-root' : '');
  if (node.all || node.any || node.not) {
    const kids = node.all || node.any || [node.not], op = node.all ? 'all' : node.any ? 'any' : 'not';
    return '<ul class="' + cls + '"><li><span class="leaf"><span class="op">' + OP_TEXT[op] + '</span>' + (facts ? resChip(E.cond(node, facts)) : '') + '</span>' +
      kids.map(k => treeHtml(k, facts, false)).join('') + '</li></ul>';
  }
  return '<ul class="' + cls + '"><li><span class="leaf"><span>' + esc(E.leafText(node)) + '</span>' +
    (facts ? '<span class="soft">Şu an: ' + esc(E.factValue(node.field, facts[node.field])) + '</span>' + resChip(E.cond(node, facts)) : '') + '</span></li></ul>';
}
function treeText(node) {
  if (node.all) return node.all.map(treeText).join(' ve ');
  if (node.any) return '(' + node.any.map(treeText).join(' veya ') + ')';
  if (node.not) return 'değil: ' + treeText(node.not);
  return E.leafText(node);
}
function lastEvalCard() {
  const r = s.lastEval;
  if (!r) return '<div class="card"><div class="card-head"><h2>Son değerlendirme</h2></div><p class="soft">Henüz olay yok. Aşağıdan bir olay deneyin. IKA her kuralı nasıl denetlediğini burada gösterir.</p></div>';
  const verdict = { auto: ['verdict-ok', 'IKA kendisi yaptı'], ask: ['verdict-info', 'IKA güvenli adımı attı ve size sordu'], human: ['verdict-human', 'Karar sizde'], block: ['verdict-no', 'Engellendi'], none: ['verdict-info', 'Kural çalışmadı'] }[r.outcome];
  const items = r.trace.map(t => { const rule = E.ruleById(t.id); return '<li' + (t.id === r.win ? ' class="win"' : '') + '><div class="row-top"><span class="meta">' + levelTag(rule.level) + '<strong>' + t.id + ': ' + esc(rule.name) + '</strong></span>' + resChip(t.result) + '</div>' +
    (t.id === r.win ? '<span class="small">Bu kural seçildi.</span>' : '') + '<div class="rule-tree">' + treeHtml(t.tree, r.facts, true) + '</div></li>'; }).join('');
  return '<div class="card"><div class="card-head"><h2>Son değerlendirme</h2><span class="small soft">Olay: ' + esc(E.EVENTS[r.ev]) + '</span></div>' +
    '<div class="verdict ' + verdict[0] + '"><strong>' + verdict[1] + (r.win ? ': ' + r.win : '') + '</strong><span>' + esc(r.message) + '</span></div>' +
    '<p class="small soft">Olayı dinleyen ' + r.trace.length + ' kural denetlendi. Güvenlik kuralı önce gelir. Bilinmeyen veri yeni riski engeller.</p>' +
    (items ? '<ul class="trace">' + items + '</ul>' : '') + '</div>';
}
function viewKurallar() {
  const levels = E.LEVEL_ORDER.map(lv => { const L = E.LEVELS[lv]; const n = E.RULES.filter(r => r.level === lv).length;
    return '<div class="level-card">' + levelTag(lv) + '<h3>' + esc(L.name) + '</h3><p class="small soft">' + esc(L.text) + '</p><span class="small">' + n + ' kural</span></div>'; }).join('');
  const groups = [...new Set(E.SIMS.map(x => x.group))].map(g => '<div class="sim-group"><h3>' + esc(g) + '</h3>' +
    E.SIMS.filter(x => x.group === g).map(x => '<button type="button" class="btn" data-act="sim" data-arg="' + x.key + '">' + esc(x.label(s)) + '</button>').join('') + '</div>').join('');
  const p = s.params;
  const table = '<table class="data"><thead><tr><th scope="col">Kural</th><th scope="col">Koşul</th><th scope="col">Düzey</th><th scope="col">IKA ne yapar</th><th scope="col">Güvenli seçenek</th></tr></thead><tbody>' +
    E.RULES.map(r => '<tr><td><strong>' + r.id + '</strong><br>' + esc(r.name) + '</td><td class="small">' + esc(treeText(r.when(p, r.events[0]))) + '</td><td class="nowrap">' + levelTag(r.level) + '</td><td>' + esc(r.action) + '</td><td>' + esc(r.safe) + (r.tkey ? '<br><span class="small soft">Süre: ' + timeText(E.ruleTimeout(s, r)) + '</span>' : '') + '</td></tr>').join('') + '</tbody></table>';
  const rows = '<ul class="rows">' + E.RULES.map(r => '<li><div class="row-top"><strong>' + r.id + ': ' + esc(r.name) + '</strong>' + levelTag(r.level) + '</div><span class="small soft">Koşul: ' + esc(treeText(r.when(p, r.events[0]))) + '</span><span>' + esc(r.action) + '</span><span class="small">Güvenli seçenek: ' + esc(r.safe) + '</span></li>').join('') + '</ul>';
  return pagehead('kurallar', 'Kurallar', 'Olay gelir. Kural koşulu denetler. Kural işi IKA\'ya ya da size verir.') +
    '<div class="levels">' + levels + '</div>' + lastEvalCard() +
    '<div class="card"><div class="card-head"><h2>Olay dene</h2><p class="small soft">Bir olay seçin. Sonucu "Son değerlendirme" kartında görün. Veriler örnektir.</p></div><div class="sim-groups">' + groups + '</div>' +
    '<div class="btn-row"><button type="button" class="btn btn-quiet" data-act="reset-demo">Örneği baştan başlat</button></div></div>' +
    '<div class="card card-flush"><div class="card-head"><h2>Kural listesi</h2><span class="small soft">' + E.RULES.length + ' kural</span></div><div class="only-wide table-wrap">' + table + '</div><div class="only-narrow">' + rows + '</div></div>';
}

/* ---------- Ayarlar ---------- */
const fmt = (d, v) => Number.isFinite(v) ? new Intl.NumberFormat('tr-TR', { useGrouping: false, maximumFractionDigits: d.dec }).format(v) : '';
const parse = t => { const x = String(t).trim().replace(',', '.'); return x === '' || !/^-?\d*\.?\d+$/.test(x) ? NaN : Number(x); };
const RISK_WORD = { up: 'Değeri artırmak riski artırır.', down: 'Değeri azaltmak riski artırır.', none: 'Bu değer riski değiştirmez.' };
function fieldHtml(d) {
  return '<div class="field" data-field="' + d.key + '"><label for="p-' + d.key + '">' + esc(d.label) + '</label>' +
    '<div class="input-wrap"><input id="p-' + d.key + '" name="' + d.key + '" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="' + fmt(d, draft[d.key]) + '" aria-describedby="hint-' + d.key + ' err-' + d.key + '"><span class="unit">' + esc(d.unit === '%' ? 'yüzde' : d.unit) + '</span></div>' +
    '<span class="hint" id="hint-' + d.key + '">' + unitText(d.min, d.unit) + ' ile ' + unitText(d.max, d.unit) + ' arası. ' + RISK_WORD[d.risk] + '</span><span class="err" id="err-' + d.key + '" aria-live="polite"></span></div>';
}
function freqtradeKv() {
  const p = s.params;
  const kv = [['max_open_trades', p.maxCoins, 'Aynı anda en çok işlem'], ['stoploss', '-' + nf(p.maxStop / 100, 3).replace(',', '.'), 'En büyük koruyucu satış mesafesi'],
    ['tradable_balance_ratio', nf(1 - p.minCash / 100, 2).replace(',', '.'), 'İşlemde kullanılabilen para oranı'], ['unfilledtimeout.entry', p.entryTimeout, 'Alım emrinin bekleme süresi, saniye'],
    ['dry_run', 'true', 'Sanal işlem açık'], ['trading_mode', '"spot"', 'Yalnız spot işlem']];
  return '<ul class="kv">' + kv.map(([k, v, t]) => '<li><span>' + esc(t) + '</span><strong class="num">' + esc(v) + '</strong><span class="key">' + esc(k) + '</span></li>').join('') + '</ul>';
}
function viewAyarlar() {
  const groups = [...new Set(E.PARAMS.map(d => d.group))];
  const pending = s.queue.find(q => q.ruleId === 'K15');
  const gates = E.GATES.map(([st, name, text]) => '<li><span><strong>' + esc(name) + '</strong><br><span class="small soft">' + esc(text) + '</span></span><strong>' +
    (st === 'ok' ? '<span class="tag tag-ok">Geçti</span>' : st === 'wait' ? '<span class="tag tag-wait">Sürüyor</span>' : '<span class="tag tag-bad">Yapılmadı</span>') + '</strong></li>').join('');
  return pagehead('ayarlar', 'Ayarlar', 'Değerleri siz değiştirirsiniz. Riski azaltan değişiklik hemen uygulanır. Riski artıran değişiklik son onayınızı bekler.',
      '<button type="button" class="btn btn-quiet" data-act="defaults">Başlangıç değerlerini yükle</button>') +
    (pending ? '<div class="note-box">Bir ayar değişikliği son onayınızı bekliyor. <button type="button" class="btn btn-quiet" data-act="nav" data-arg="kararlar">Kararı aç</button></div>' : '') +
    '<div class="param-groups">' + groups.map(g => '<fieldset class="card"><legend class="sr-only">' + esc(g) + '</legend><div class="card-head"><h2 aria-hidden="true">' + esc(g) + '</h2></div><div class="fields">' +
      E.PARAMS.filter(d => d.group === g).map(fieldHtml).join('') + '</div></fieldset>').join('') +
    '<div class="card"><div class="card-head"><h2>Değişmeyen kurallar</h2><p class="small soft">Bu kurallar ayarla değiştirilemez.</p></div><ul class="kv">' +
      ['Kaldıraç kullanılmaz.', 'Borsa anahtarında para çekme izni kapalıdır.', 'Yalnız spot işlem yapılır.', 'Bot durumu yalnız sertleşir. Durmuş bot kendiliğinden riske girmez.',
       'İşlem kaydı silinmez.', 'Veri bilinmiyorsa yeni risk açılmaz.'].map(t => '<li><span>' + t + '</span><strong><span class="tag tag-wait">Kilitli</span></strong></li>').join('') + '</ul></div>' +
    '</div>' +
    '<div class="grid grid-half">' +
      '<div class="card"><div class="card-head"><h2>Freqtrade ayarları</h2><p class="small soft">Bu değerler yukarıdaki ayarlardan çıkar. Elle yazılmaz.</p></div>' + freqtradeKv() + '</div>' +
      '<div class="card"><div class="card-head"><h2>Gerçek paraya geçiş</h2><p class="small soft">Bütün kapılar geçilmeden gerçek paraya geçilmez. Onay bu kuralı kaldırmaz.</p></div><ul class="kv">' + gates + '</ul>' +
        '<button type="button" class="btn btn-primary" data-act="live">Gerçek paraya geçişi iste</button></div>' +
    '</div>';
}
function paramState() {
  const dirty = [], bad = [];
  for (const d of E.PARAMS) {
    const v = draft[d.key];
    if (!Number.isFinite(v) || v < d.min || v > d.max) bad.push(d.key);
    if (v !== s.params[d.key]) dirty.push(d.key);
  }
  return { dirty, bad };
}
function syncFields() {
  const { dirty, bad } = paramState();
  for (const d of E.PARAMS) {
    const f = $('[data-field="' + d.key + '"]'); if (!f) continue;
    const isBad = bad.includes(d.key);
    f.classList.toggle('changed', dirty.includes(d.key) && !isBad);
    f.classList.toggle('invalid', isBad);
    $('input', f).setAttribute('aria-invalid', String(isBad));
    $('.err', f).textContent = isBad ? (Number.isFinite(draft[d.key]) ? unitText(d.min, d.unit) + ' ile ' + unitText(d.max, d.unit) + ' arasında bir değer yazın.' : 'Bir sayı yazın. Örnek: ' + fmt(d, d.def) + '.') : (dirty.includes(d.key) ? 'Şimdiki değer: ' + unitText(s.params[d.key], d.unit) + '.' : '');
  }
  const bar = $('[data-savebar]');
  const show = view === 'ayarlar' && dirty.length > 0;
  bar.hidden = !show;
  if (show) bar.innerHTML = '<span><strong>' + dirty.length + ' değişiklik</strong>' + (bad.length ? ' <span class="loss">' + bad.length + ' alan hatalı</span>' : '') + '</span>' +
    '<div class="btn-row"><button type="button" class="btn" data-act="discard">Vazgeç</button><button type="button" class="btn btn-primary" data-act="review">Değişiklikleri incele</button></div>';
}

/* ---------- Çizim ---------- */
const VIEW_FN = { ozet: viewOzet, kararlar: viewKararlar, coinler: viewCoinler, emirler: viewEmirler, olaylar: viewOlaylar, kurallar: viewKurallar, ayarlar: viewAyarlar };
function render() {
  const active = document.activeElement;
  const fk = active && active.dataset && active.dataset.act ? [active.dataset.act, active.dataset.arg || ''] : null;
  const keepInput = active && active.tagName === 'INPUT' && view === 'ayarlar';
  renderShell();
  for (const sec of $$('[data-view]')) {
    const k = sec.dataset.view;
    sec.hidden = k !== view;
    if (k !== view) continue;
    if (k === 'ayarlar' && keepInput && formVersion === s.paramsVersion) continue;
    if (k === 'ayarlar') formVersion = s.paramsVersion;
    sec.innerHTML = VIEW_FN[k]();
  }
  syncFields();
  if (active && active.id && active.id.startsWith('h-') && !document.contains(active)) { const h = $('#h-' + view); if (h) h.focus({ preventScroll: true }); }
  if (fk && !document.contains(active)) {
    const again = $$('[data-act="' + fk[0] + '"]').find(el => (el.dataset.arg || '') === fk[1] && el.offsetParent !== null);
    (again || $('#h-' + view)).focus({ preventScroll: true });
  }
}
function showView(k, focusHead) {
  if (!VIEW_FN[k]) k = 'ozet';
  if (k === 'ayarlar' && view !== 'ayarlar') { draft = { ...s.params }; formVersion = -1; }
  view = k;
  history.replaceState(null, '', '#' + k);
  render();
  if (focusHead) { $('#h-' + k).focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }
}

/* ---------- Bildirim ---------- */
let toastTimer = 0;
function toast(msg) {
  const t = $('[data-toast]');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}

/* ---------- Diyalog ---------- */
const dlg = $('#dlg');
function openDialog(html, wide) {
  if (!dlg.open) returnFocus = document.activeElement;
  dlg.classList.toggle('wide', !!wide);
  $('[data-dlgbody]').innerHTML = html;
  if (!dlg.open) dlg.showModal();
  const first = $('[data-autofocus]', dlg) || $('h2', dlg);
  first.setAttribute('tabindex', first.getAttribute('tabindex') || '-1');
  first.focus();
}
function closeDialog() { if (dlg.open) dlg.close(); }
dlg.addEventListener('close', () => {
  const back = returnFocus && document.contains(returnFocus) && returnFocus.offsetParent !== null ? returnFocus : $('#h-' + view);
  back.focus({ preventScroll: true }); returnFocus = null;
});
dlg.addEventListener('click', e => { if (e.target === dlg) closeDialog(); });
const drawer = $('#drawer');
drawer.addEventListener('click', e => { if (e.target === drawer) drawer.close(); });
const wideMq = matchMedia('(min-width: 64rem)');
const closeIfWide = () => { if (wideMq.matches && drawer.open) drawer.close(); };
wideMq.addEventListener('change', closeIfWide);
addEventListener('resize', closeIfWide);
drawer.addEventListener('close', () => { const b = $('[data-act="menu"]'); if (b && b.offsetParent !== null && document.activeElement === document.body) b.focus(); });

function head(title, sub) { return '<div class="dialog-head"><h2 id="dlg-title" tabindex="-1">' + esc(title) + '</h2>' + (sub ? '<p class="soft">' + esc(sub) + '</p>' : '') + '</div>'; }

function coinDialog(id) {
  const c = findCoin(s, id), eq = total(s), p = s.params, busy = !!c.pending, empty = c.value <= 0;
  const facts = [['Değer', money(c.value)], ['Pay', '%' + nf(pct(c.value, eq), 1)], ['Üst sınır', '%' + nf(c.cap)], ['Koruyucu satış', c.trade ? nf(c.trade.stop) + ' USDT' : 'Yok']];
  const can = !c.out;
  openDialog(head(c.name + ' (' + c.id + ')', c.why) +
    '<dl class="facts">' + facts.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>' + coinStatus(c) +
    (busy ? '<div class="note-box">Bu coin için bekleyen emir var. Emir bitmeden yeni satış verilmez. Emirler bölümünden borsa yanıtını seçin.</div>' : '') +
    (can ? '<h3>Pay sınırı</h3><div class="btn-row">' +
      '<button type="button" class="btn btn-option btn-primary" data-act="raise" data-arg="' + id + '"' + (c.cap + p.raiseStep > p.maxCoin ? ' disabled' : '') + '><span>Payı %' + nf(c.cap + p.raiseStep) + ' yap</span><span class="opt-note">Riski artırır. Son onay ister.</span></button>' +
      '<button type="button" class="btn btn-option" data-act="lower" data-arg="' + id + '"' + (c.cap <= 0 ? ' disabled' : '') + '><span>Payı %' + nf(Math.max(0, c.cap - p.raiseStep)) + ' yap</span><span class="opt-note">Riski azaltır. Hemen uygulanır.</span></button></div>' +
      '<h3>Alım izni</h3><div class="btn-row">' + (c.lock
        ? '<button type="button" class="btn btn-option btn-primary" data-act="unlock" data-arg="' + id + '"><span>Alımı yeniden aç</span><span class="opt-note">Riski artırır</span></button>'
        : '<button type="button" class="btn btn-option" data-act="lock" data-arg="' + id + '"><span>Alımı dondur</span><span class="opt-note">Riski azaltır</span></button>') + '</div>' : '') +
    '<h3>Satış</h3><div class="btn-row">' +
      '<button type="button" class="btn btn-option btn-danger-soft" data-act="sell" data-arg="' + id + ':half"' + (busy || empty ? ' disabled' : '') + '><span>Yarısını sat</span><span class="opt-note">Satış emri gider</span></button>' +
      '<button type="button" class="btn btn-option btn-danger-soft" data-act="sell" data-arg="' + id + ':full"' + (busy || empty ? ' disabled' : '') + '><span>Tamamen sat</span><span class="opt-note">Satış emri gider</span></button></div>' +
    '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Kapat</button></div>');
}
function sellDialog(id, kind) {
  const c = findCoin(s, id), amt = kind === 'half' ? r2(c.value / 2) : c.value, fee = r2(amt * E.FEE);
  openDialog(head(kind === 'half' ? c.name + ' yarısı satılsın mı?' : c.name + ' tamamen satılsın mı?', 'Emir borsaya gider. Bakiye borsa yanıt verince değişir.') +
    '<table class="report-table"><tbody><tr><th scope="row">Satılacak tutar</th><td>' + money(amt) + '</td></tr><tr><th scope="row">Tahmini komisyon</th><td>' + money(fee) + '</td></tr><tr><th scope="row">Satıştan sonra kalan</th><td>' + money(r2(c.value - amt)) + '</td></tr></tbody></table>' +
    (kind === 'full' ? '<div class="note-box">Tamamen satışta coinin üst sınırı sıfır olur. IKA bu coinde yeniden alım yapmaz.</div>' : '') +
    '<div class="btn-row"><button type="button" class="btn" data-act="coin" data-arg="' + id + '">Geri</button><button type="button" class="btn btn-danger" data-act="sell-go" data-arg="' + id + ':' + kind + '" data-autofocus>Satış emrini gönder</button></div>');
}
function failedLeaves(node, facts, out = []) {
  if (node.all || node.any) (node.all || node.any).forEach(n => failedLeaves(n, facts, out));
  else if (node.not) failedLeaves(node.not, facts, out);
  else if (E.cond(node, facts) !== true) out.push(E.leafText(node) + '. Şu an: ' + E.factValue(node.field, facts[node.field]) + '.');
  return out;
}
function raiseDialog(id) {
  const c = findCoin(s, id), newCap = c.cap + s.params.raiseStep, f = E.capFacts(s, id, newCap);
  const dry = E.evaluate(s, 'CAP_RAISE', f, { dry: true }), ok = dry.win === 'K16';
  const why = ok ? '' : dry.win ? E.ruleById(dry.win).name + '.' : failedLeaves(dry.trace.find(t => t.id === 'K16').tree, dry.facts).join(' ');
  openDialog(head(c.name + ' üst sınırı artırılsın mı?', 'Bu birinci adımdır. İkinci adımda son onayı Kararlar bölümünde verirsiniz.') +
    '<table class="report-table"><tbody><tr><th scope="row">Şimdiki sınır</th><td>%' + nf(c.cap) + '</td></tr><tr><th scope="row">Yeni sınır</th><td>%' + nf(newCap) + '</td></tr>' +
    '<tr><th scope="row">IKA\'nın en çok ek alımı</th><td>' + money(f.extraBuy) + '</td></tr><tr><th scope="row">Bütün sınırların toplamı</th><td>%' + nf(f.capSum) + ' / %' + nf(100 - s.params.minCash) + '</td></tr></tbody></table>' +
    '<div class="verdict ' + (ok ? 'verdict-human' : 'verdict-no') + '"><strong>' + (ok ? 'Kurallar izin veriyor' : 'Kurallar izin vermiyor') + '</strong><span>' + esc(ok ? 'Onay hemen alım yapmaz. IKA uygun sinyali bekler.' : why) + '</span></div>' +
    '<div class="btn-row"><button type="button" class="btn" data-act="coin" data-arg="' + id + '">Geri</button><button type="button" class="btn btn-primary" data-act="raise-go" data-arg="' + id + '" data-autofocus' + (ok ? '' : ' disabled') + '>Son onaya gönder</button></div>');
}
function sellAllDialog() {
  const sum = r2(s.coins.filter(c => c.value > 0 && !c.pending).reduce((a, c) => a + c.value, 0));
  openDialog(head('Hepsi satılsın ve IKA dursun mu?', 'Her coin için satış emri gider. IKA durur. Yeniden başlatmayı yalnız siz yaparsınız.') +
    '<table class="report-table"><tbody><tr><th scope="row">Satılacak toplam</th><td>' + money(sum) + '</td></tr><tr><th scope="row">Tahmini komisyon</th><td>' + money(r2(sum * E.FEE)) + '</td></tr></tbody></table>' +
    '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Vazgeç</button><button type="button" class="btn btn-danger" data-act="sell-all-go" data-autofocus>Hepsini sat ve durdur</button></div>');
}
function reviewDialog() {
  const v = E.validateDraft(s, draft), riskUp = v.changes.some(c => c.dir === 'up');
  const effect = c => c.dir === 'up' ? '<span class="tag tag-warn">Riski artırır</span>' : c.dir === 'down' ? '<span class="tag tag-ok">Riski azaltır</span>' : '<span class="tag tag-wait">Riski değiştirmez</span>';
  const rows = v.changes.map(c => { const d = E.PARAM_BY_KEY[c.key]; return '<tr><th scope="row">' + esc(d.label) + '</th><td>' + unitText(c.old, d.unit) + '</td><td>' + unitText(c.val, d.unit) + '</td><td>' + effect(c) + '</td></tr>'; }).join('');
  openDialog(head('Değişiklikleri inceleyin', riskUp ? 'Riski artıran değişiklik var. Değişiklik son onayınızı bekleyecek.' : 'Değişiklikler riski artırmıyor. Hemen uygulanır.') +
    '<div class="table-wrap"><table class="report-table cols"><thead><tr><th scope="col">Ayar</th><th scope="col">Şimdi</th><th scope="col">Yeni</th><th scope="col">Etki</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    v.errors.map(e => '<div class="verdict verdict-no"><strong>Düzeltilmeli</strong><span>' + esc(e) + '</span></div>').join('') +
    (v.warnings.length ? '<div class="note-box"><strong>Uygulanınca olacaklar:</strong><ul>' + v.warnings.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul></div>' : '') +
    '<div class="btn-row"><button type="button" class="btn" data-act="dlg-close">Geri</button><button type="button" class="btn btn-primary" data-act="submit" data-autofocus' + (v.errors.length ? ' disabled' : '') + '>' + (riskUp ? 'Son onaya gönder' : 'Uygula') + '</button></div>', true);
}

/* ---------- Kullanıcının risk artıran doğrudan işleri ---------- */
function userRiskBlock() {
  if (s.halted) return 'IKA durdu. Önce yeniden başlatma kararı gerekir.';
  const ap = E.evaluate(s, 'APPROVAL', {}, { dry: true });
  if (ap.outcome === 'block') return E.ruleById(ap.win).name + '. Onay bu engeli kaldırmaz.';
  const pr = E.problems(s);
  if (pr.length) return 'Önce şu sorun çözülmeli: ' + pr.map(k => E.HEALTH_NAMES[k]).join(', ') + '.';
  return null;
}

/* ---------- Tıklamalar ---------- */
const ACTIONS = {
  nav: a => { if (drawer.open) drawer.close(); showView(a, true); },
  menu: () => { drawer.showModal(); const cur = $('[aria-current="page"]', drawer); (cur || $('button', drawer)).focus(); },
  'drawer-close': () => drawer.close(),
  'dlg-close': () => closeDialog(),
  ask: a => {
    const [qid, i] = a.split(':'); const q = s.queue.find(x => x.id === qid); if (!q) return;
    const opt = q.options[+i], msg = E.resolve(s, q, opt, false);
    toast(msg || 'Karar kaydedildi: ' + opt.label + '.');
    if (!msg && q.ruleId === 'K15') { draft = { ...s.params }; formVersion = -1; }
    render();
  },
  timeout: a => { const q = s.queue.find(x => x.id === a); if (!q) return; E.resolve(s, q, E.safeOption(q), true); toast('Süre doldu. Güvenli seçenek uygulandı.'); render(); },
  coin: a => coinDialog(a),
  sell: a => { const [id, kind] = a.split(':'); sellDialog(id, kind); },
  'sell-go': a => { const [id, kind] = a.split(':'); const r = E.userSell(s, id, kind); closeDialog(); toast(r.ok ? 'Satış emri ' + r.order.id + ' gönderildi. Durumu Emirler bölümünde görün.' : r.msg); render(); },
  raise: a => raiseDialog(a),
  'raise-go': a => {
    const c = findCoin(s, a), r = E.evaluate(s, 'CAP_RAISE', E.capFacts(s, a, c.cap + s.params.raiseStep));
    closeDialog(); toast(r.message); render(); if (r.win === 'K16') showView('kararlar', true);
  },
  lower: a => {
    const c = findCoin(s, a), eq = total(s); c.cap = Math.max(0, c.cap - s.params.raiseStep); s.pv++;
    E.log(s, '-', c.id + ' üst sınırı yüzde ' + nf(c.cap) + ' oldu.', 'Siz');
    const extra = r2(c.value - eq * c.cap / 100);
    if (extra > 0.01 && !c.pending) E.systemSell(s, c, 'K11', extra >= c.value ? null : extra);
    closeDialog(); toast(c.id + ' üst sınırı yüzde ' + nf(c.cap) + ' oldu.'); render();
  },
  lock: a => { const c = findCoin(s, a); c.lock = true; c.why = 'Alımı siz dondurdunuz.'; E.log(s, '-', c.id + ' için alımı siz dondurdunuz: "/locks".', 'Siz'); coinDialog(a); render(); },
  unlock: a => {
    const why = userRiskBlock(); if (why) { toast(why); return; }
    const c = findCoin(s, a); c.lock = false; c.why = 'Alım izni açık. IKA uygun sinyali bekliyor.'; E.log(s, '-', c.id + ' kilidi açıldı: "/locks/delete".', 'Siz'); coinDialog(a); render();
  },
  'stop-entry': () => { E.setBot(s, 'stopentry', 'Yeni alımı siz durdurdunuz.', 'user'); E.log(s, '-', 'Yeni alımlar durduruldu: "/stopentry".', 'Siz'); toast('Yeni alımlar durdu. Açık işlemler korunuyor.'); render(); },
  resume: () => {
    if (s.halted) {
      if (s.queue.some(q => q.options.some(o => o.act === 'resume_halt'))) { showView('kararlar', true); return; }
      E.ask(s, 'K05', 'IKA yeniden başlatılsın mı?', 'IKA durdu. Yeniden başlatma riski yeniden açar. Bu kararı yalnız siz verirsiniz.', [{ label: 'Yeniden başlat', act: 'resume_halt', risk: true }, { label: 'Durmuş kalsın', act: 'noop' }]);
      showView('kararlar', true); return;
    }
    const why = userRiskBlock(); if (why) { toast(why); return; }
    s.bot = 'running'; s.stopReason = ''; s.stopSrc = ''; E.log(s, '-', 'Yeni alımlar açıldı: "/start".', 'Siz'); toast('Yeni alımlar açıldı.'); render();
  },
  'sell-all': () => sellAllDialog(),
  'sell-all-go': () => { E.sellAll(s); closeDialog(); toast('Satış emirleri gönderildi. IKA durdu.'); render(); },
  reply: a => { const [id, rep] = a.split(':'); toast(E.exchangeReply(s, id, rep)); render(); },
  filter: a => { whoFilter = a; render(); },
  sim: a => { const x = E.SIMS.find(y => y.key === a); toast(x.run(s)); render(); },
  'reset-demo': () => { s = E.initialState(); draft = { ...s.params }; formVersion = -1; toast('Örnek baştan başladı.'); render(); },
  csv: () => {
    // Hücre "=", "+", "-" ya da "@" ile başlarsa Excel onu formül sayar. Başa konan kesme işareti bunu önler.
    const safe = v => { const t = String(v); return /^[=+\-@\t\r]/.test(t) && t !== '-' ? "'" + t : t; };
    const q = v => '"' + safe(v).replace(/"/g, '""') + '"';
    const body = '﻿' + ['Sıra;Saat;Kural;Olay;Yapan', ...s.events.slice().reverse().map(e => [e.n, e.time, e.ruleId, e.text, e.who].map(q).join(';'))].join('\r\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'ika-olaylar.csv'; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  defaults: () => { draft = E.defaultParams(); formVersion = -1; render(); toast('Başlangıç değerleri forma yüklendi. Henüz uygulanmadı.'); },
  discard: () => { draft = { ...s.params }; formVersion = -1; render(); $('#h-ayarlar').focus(); },
  review: () => reviewDialog(),
  submit: () => { const r = E.submitDraft(s, draft); closeDialog(); toast(r.msg); if (r.ok) { draft = { ...s.params }; formVersion = -1; } render(); if (r.queued) showView('kararlar', true); },
  live: () => { const r = E.evaluate(s, 'LIVE_REQUEST'); toast(r.message || 'İstek engellendi.'); render(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const fn = ACTIONS[b.dataset.act];
  if (fn) fn(b.dataset.arg || '');
});
document.addEventListener('input', e => {
  const inp = e.target.closest('[data-field] input'); if (!inp) return;
  draft[inp.name] = parse(inp.value);
  syncFields();
});

/* ---------- Klavye modu ----------
   Görünür odak yalnız Tab ve Shift+Tab ile açılır. Fare ve dokunma yalnız kapatır. */
document.addEventListener('keydown', e => { if (e.key === 'Tab') document.documentElement.classList.add('kbd'); }, true);
['pointerdown', 'touchstart'].forEach(t => document.addEventListener(t, () => document.documentElement.classList.remove('kbd'), { capture: true, passive: true }));

/* Örnek saat: veri yaşı ilerler. Yalnız sayfa açıkken çalışır. */
setInterval(() => {
  if (s.quoteAge != null && s.quoteAge <= s.params.quoteMax) { s.quoteAge = s.quoteAge >= 4 ? 1 : s.quoteAge + 1; $('[data-dataage]').innerHTML = quoteText(); }
}, 1000);

globalThis.IkaTest = { get state() { return s; }, set state(v) { s = v; render(); }, render, showView, E, get draft() { return draft; } };
showView((location.hash || '#ozet').slice(1));
})();
