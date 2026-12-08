'use strict';
/* ============================================================
   IKA kural motoru. Sayfadan bağımsızdır. Testler doğrudan çağırır.
   ============================================================ */

/* ---------- 1. Düzeyler ---------- */
const LEVELS = {
  0: { name: 'IKA yapar', cls: 'lv0', text: 'IKA işi yapar ve kaydeder. Size haber vermez.' },
  1: { name: 'IKA yapar ve haber verir', cls: 'lv1', text: 'IKA işi hemen yapar. Sonra size Telegram ile haber verir.' },
  2: { name: 'Size sorar, süre dolunca güvenli seçenek', cls: 'lv2', text: 'IKA önce güvenli adımı atar. Sonra size sorar. Siz cevap vermezseniz güvenli seçenek kalır.' },
  3: { name: 'Yalnız siz', cls: 'lv3', text: 'IKA bu işi kendisi yapmaz. Sizin cevabınızı bekler.' },
  E: { name: 'Engel: onay bile yetmez', cls: 'lvE', text: 'IKA işlemi yapmaz. Sizin onayınız da bu engeli kaldırmaz. Önce sorun çözülür.' },
};
const LEVEL_ORDER = [0, 1, 2, 3, 'E'];

/* ---------- 2. Değiştirilebilir parametreler ---------- */
// risk: 'up' değer büyüyünce risk artar. 'down' değer küçülünce risk artar. 'none' riski değiştirmez.
const PARAMS = [
  { group: 'Para ve pay', key: 'maxCoin', label: 'Tek coinin en büyük payı', unit: '%', def: 25, min: 5, max: 30, dec: 0, risk: 'up' },
  { group: 'Para ve pay', key: 'minCash', label: 'En az nakit payı', unit: '%', def: 20, min: 10, max: 80, dec: 0, risk: 'down' },
  { group: 'Para ve pay', key: 'maxCoins', label: 'En çok coin sayısı', unit: 'adet', def: 8, min: 1, max: 12, dec: 0, risk: 'up' },
  { group: 'Para ve pay', key: 'newCoinCap', label: 'Yeni coinin başlangıç payı', unit: '%', def: 4, min: 1, max: 10, dec: 0, risk: 'up' },
  { group: 'Para ve pay', key: 'raiseStep', label: 'Pay artırma ve azaltma adımı', unit: 'puan', def: 2, min: 1, max: 5, dec: 0, risk: 'up' },
  { group: 'Kayıp sınırları', key: 'tradeRisk', label: 'Tek işlemde göze alınan kayıp', unit: '%', def: 0.5, min: 0.1, max: 1, dec: 2, risk: 'up' },
  { group: 'Kayıp sınırları', key: 'openRisk', label: 'Açık işlemlerin toplam olası kaybı', unit: '%', def: 2, min: 0.5, max: 5, dec: 1, risk: 'up' },
  { group: 'Kayıp sınırları', key: 'dayLoss', label: 'Günlük kayıp sınırı', unit: '%', def: 2, min: 0.5, max: 5, dec: 1, risk: 'up' },
  { group: 'Kayıp sınırları', key: 'drawdown', label: 'Tepeden düşüş sınırı', unit: '%', def: 10, min: 3, max: 20, dec: 0, risk: 'up' },
  { group: 'Alım ve satım', key: 'atrMult', label: 'Koruyucu satış mesafesi, oynaklığın katı', unit: 'kat', def: 2, min: 1, max: 4, dec: 1, risk: 'up' },
  { group: 'Alım ve satım', key: 'maxStop', label: 'En büyük koruyucu satış mesafesi', unit: '%', def: 8, min: 2, max: 15, dec: 0, risk: 'up' },
  { group: 'Alım ve satım', key: 'volMult', label: 'Alım için gereken hacim katı', unit: 'kat', def: 1.2, min: 1, max: 3, dec: 1, risk: 'down' },
  { group: 'Alım ve satım', key: 'entryTimeout', label: 'Alım emrinin bekleme süresi', unit: 'saniye', def: 60, min: 10, max: 300, dec: 0, risk: 'none' },
  { group: 'Alım ve satım', key: 'offerTtl', label: 'Pay artırma teklifinin geçerlilik süresi', unit: 'dakika', def: 5, min: 1, max: 30, dec: 0, risk: 'up' },
  { group: 'Karar süreleri', key: 't02', label: 'K02: Freqtrade yeniden başlatma kararı', unit: 'dakika', def: 15, min: 5, max: 120, dec: 0, risk: 'none' },
  { group: 'Karar süreleri', key: 't06', label: 'K06: Bakiye farkı kararı', unit: 'dakika', def: 60, min: 10, max: 240, dec: 0, risk: 'none' },
  { group: 'Karar süreleri', key: 't07', label: 'K07: Dışarıdan işlem kararı', unit: 'dakika', def: 30, min: 5, max: 120, dec: 0, risk: 'none' },
  { group: 'Karar süreleri', key: 't12', label: 'K12: Kötü satıştan sonra devam kararı', unit: 'dakika', def: 240, min: 30, max: 1440, dec: 0, risk: 'none' },
  { group: 'Karar süreleri', key: 't13', label: 'K13: USDT değer kaybı kararı', unit: 'dakika', def: 30, min: 5, max: 120, dec: 0, risk: 'none' },
  { group: 'Karar süreleri', key: 'tGeneric', label: 'Diğer kurallarda karar süresi', unit: 'dakika', def: 30, min: 5, max: 240, dec: 0, risk: 'none' },
  { group: 'Karar süreleri', key: 't14', label: 'K14: Yeni coin önerisinin süresi', unit: 'gün', def: 7, min: 1, max: 30, dec: 0, risk: 'none' },
  { group: 'Sistem eşikleri', key: 'ftSilent', label: 'Freqtrade sessiz sayılma süresi', unit: 'dakika', def: 5, min: 2, max: 30, dec: 0, risk: 'up' },
  { group: 'Sistem eşikleri', key: 'quoteMax', label: 'Fiyat verisinin en büyük yaşı', unit: 'saniye', def: 10, min: 3, max: 60, dec: 0, risk: 'up' },
  { group: 'Sistem eşikleri', key: 'balanceDiff', label: 'İzin verilen bakiye farkı', unit: '%', def: 0.5, min: 0.1, max: 2, dec: 1, risk: 'up' },
  { group: 'Sistem eşikleri', key: 'usdtFloor', label: 'USDT için en düşük fiyat', unit: 'dolar', def: 0.98, min: 0.95, max: 0.995, dec: 3, risk: 'down' },
  { group: 'Sistem eşikleri', key: 'cancelCount', label: 'Coini kilitleyen iptal sayısı', unit: 'adet', def: 3, min: 1, max: 10, dec: 0, risk: 'up' },
];
const PARAM_BY_KEY = Object.fromEntries(PARAMS.map(p => [p.key, p]));
const defaultParams = () => Object.fromEntries(PARAMS.map(p => [p.key, p.def]));

/* ---------- 3. Sayı biçimi ---------- */
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const nf = (n, d = 2) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(n);
const money = n => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + ' USDT';
const unitText = (v, unit) => unit === '%' ? '%' + nf(v) : unit === 'dolar' ? nf(v, 3) + ' dolar' : nf(v) + ' ' + unit;
const FEE = 0.001;

/* ---------- 4. Örnek durum ---------- */
function initialState() {
  return {
    params: defaultParams(), paramsVersion: 1,
    pv: 1,                       // portföy sürümü: alım, satım, sınır ve ayar değişince artar
    bot: 'running', stops: [], stopReason: '', halted: false,
    cash: 4100, peak: 10165, dayLossPct: 0.3, ddPct: 1.6,
    quoteAge: 2, accountAge: 3, balanceDiff: 0.05, usdtPrice: 1.0,
    health: { ft: 'ok', ftLast: 12, exch: 'ok', stops: 'ok', balance: 'ok', usdt: 'ok', key: 'ok' },
    coins: [
      { id: 'BTC', name: 'Bitcoin', value: 2400, cap: 25, lock: false, out: false, trade: { id: 41, entry: 96200, now: 97350, stop: 95300, onExch: true }, why: 'İşlem açık. Koruyucu satış emri Binance\'te bekliyor.' },
      { id: 'ETH', name: 'Ethereum', value: 1800, cap: 20, lock: false, out: false, trade: { id: 42, entry: 3610, now: 3655, stop: 3560, onExch: true }, why: 'İşlem açık. Fiyat yükseldikçe koruyucu satış seviyesi de yükseliyor.' },
      { id: 'SOL', name: 'Solana', value: 1000, cap: 12, lock: false, out: false, trade: { id: 43, entry: 228, now: 224.5, stop: 219, onExch: true }, why: 'İşlem açık. Koruyucu satış emri Binance\'te bekliyor.' },
      { id: 'LINK', name: 'Chainlink', value: 700, cap: 8, lock: false, out: false, trade: { id: 44, entry: 24.1, now: 24.6, stop: 23.9, onExch: true }, why: 'İşlem açık. Koruyucu satış emri Binance\'te bekliyor.' },
      { id: 'LTC', name: 'Litecoin', value: 0, cap: 6, lock: false, out: false, trade: null, why: 'Alım yok. Alım sinyali bekleniyor.' },
      { id: 'AVAX', name: 'Avalanche', value: 0, cap: 5, lock: false, out: false, trade: null, why: 'Alım yok. 4 saatlik fiyat son 20 dönemin tepesini aşmadı.' },
    ],
    orders: [], orderSeq: 100, tradeSeq: 44,
    queue: [], done: [], events: [], seq: 0, minute: 9 * 60 + 12, lastEval: null, seen: {},
    seenEvents: {}, seenOrder: [], eventSeq: 0,      // işlenen olaylar: aynı olay iki kez gelirse ikinci kez iş yapılmaz
    ruleEdits: {}, customRules: [], rulesVersion: 1, ruleSeq: 23,
  };
}
const total = s => r2(s.cash + s.coins.reduce((a, c) => a + c.value, 0));
const findCoin = (s, id) => s.coins.find(c => c.id === id);
const activeCoins = s => s.coins.filter(c => !c.out);
/* Portföydeki coinler. Canlı bağlantıda liste Freqtrade'in bütün paritelerini taşır.
   O zaman yalnız açık işlemi olan coin portföyde sayılır. */
const heldCoins = s => (s.live ? activeCoins(s).filter(c => c.trade) : activeCoins(s));
const clock = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const openRiskPct = s => { const eq = total(s); if (!(eq > 0)) return 0; return r2(s.coins.filter(c => c.trade).reduce((a, c) => a + c.value * (c.trade.stop == null || !(c.trade.now > 0) ? 1 : Math.max(0, (c.trade.now - c.trade.stop) / c.trade.now)), 0) / eq * 100); };
const problems = s => Object.entries(s.health).filter(([k, v]) => k !== 'ftLast' && (v === 'bad' || v === 'warn')).map(([k]) => k);
const HEALTH_NAMES = { ft: 'Freqtrade', exch: 'Binance bağlantısı', stops: 'Koruyucu satış emirleri', balance: 'Bakiye uyuşması', usdt: 'USDT fiyatı', key: 'Borsa anahtarı', data: 'Fiyat verisi' };
/* Özet ekranındaki açık sorunlar. Fiyat verisi ve USDT fiyatı ayarlardaki sınırla ölçülür. */
function openProblems(s) {
  const keys = problems(s);
  if ((s.quoteAge == null || s.quoteAge > s.params.quoteMax) && !keys.includes('data')) keys.push('data');
  if (s.usdtPrice < s.params.usdtFloor && !keys.includes('usdt')) keys.push('usdt');
  return keys.map(key => ({ key, name: HEALTH_NAMES[key] || key }));
}

function log(s, ruleId, text, who) {
  // Örnekte saat her kayıtta bir dakika ilerler. Canlı bağlantıda saat gerçek saattir.
  s.seq++; if (!s.live) s.minute++;
  // Canlı kayıt günlerce saklanır. Bu yüzden canlıda saatin yanında gün de yazılır.
  s.events.unshift({ n: s.seq, time: (s.live && s.dayText ? s.dayText + ' ' : '') + clock(s.minute), ruleId, text, who });
}
/* Güvenli olan kazanır: bot durumu yalnız sertleşir. */
/* Her durdurma nedeni ayrı kaydedilir. Bot ancak hiçbir neden kalmayınca çalışır. */
function syncBot(s) {
  s.bot = s.halted || s.stops.some(x => x.level === 'stopped') ? 'stopped' : s.stops.length ? 'stopentry' : 'running';
  s.stopReason = s.stops.map(x => x.reason).join(' ');
}
function setBot(s, next, reason, src, key) {
  if (next === 'running') return false;
  key = key || reason;
  if (s.stops.some(x => x.key === key)) return false;
  s.stops.push({ key, level: next, src: src || 'machine', reason: reason || '' });
  syncBot(s);
  return true;
}
function clearStops(s, pred) { const n = s.stops.length; s.stops = s.stops.filter(x => !pred(x)); syncBot(s); return n - s.stops.length; }
/* Kilitler de kaynağına göre ayrı tutulur. Bir kilidi açmak ötekileri açmaz. */
function lockCoin(c, src) { c.locks = c.locks || {}; c.locks[src] = true; c.lock = true; }
function unlockCoin(c, srcs) { c.locks = c.locks || {}; [].concat(srcs).forEach(k => delete c.locks[k]); c.lock = Object.keys(c.locks).length > 0; }

/* ---------- 5. Emir yaşam döngüsü ----------
   Durumlar: açık, kısmen, tamamlandı, iptal, bilinmiyor.
   Bakiyeye yalnız gerçekleşen kısım işlenir. */
const ORDER_STATUS = {
  open: ['Açık', 'tag-info'], partial: ['Kısmen gerçekleşti', 'tag-warn'], filled: ['Tamamlandı', 'tag-ok'],
  cancelled: ['İptal', 'tag-wait'], unknown: ['Sonucu bilinmiyor', 'tag-bad'],
};
function placeOrder(s, { coin, side, amount, by, kind }) {
  const o = { id: 'E-' + (++s.orderSeq), coin, side, kind, amount: r2(amount), filled: 0, fee: 0, status: 'open', by, time: clock(s.minute + 1) };
  s.orders.unshift(o);
  const c = findCoin(s, coin); if (c) c.pending = o.id;
  return o;
}
function applyFill(s, o, ratio) {
  const c = findCoin(s, o.coin);
  const target = r2(o.amount * ratio);
  let delta = r2(target - o.filled);
  if (o.side === 'sell') delta = Math.min(delta, c.value);   // elde olandan fazlası satılamaz
  if (delta <= 0) return 0;
  const feeNow = r2(delta * FEE);
  if (o.side === 'sell') { c.value = r2(Math.max(0, c.value - delta)); s.cash = r2(s.cash + delta - feeNow); }
  else { c.value = r2(c.value + delta - feeNow); s.cash = r2(s.cash - delta); }
  o.filled = r2(o.filled + delta); o.fee = r2(o.fee + feeNow);
  s.pv++;
  return delta;
}
function settle(s, o, status) {
  o.status = status;
  const c = findCoin(s, o.coin);
  if (status === 'filled' || status === 'cancelled') {
    if (c && c.pending === o.id) delete c.pending;
    if (c && o.side === 'sell' && c.value <= 0.01) { c.value = 0; c.trade = null; if (o.kind === 'full' || o.kind === 'all') { c.out = o.kind === 'full'; } }
  }
}
/* IKA'nın kendi koruma satışı. Örnekte borsa hemen yanıt verir. */
function systemSell(s, c, ruleId, amount, why) {
  if (c.pending) {
    const po = s.orders.find(o => o.id === c.pending);
    if (po && po.status === 'unknown') { log(s, ruleId, c.id + ': emir ' + po.id + ' sonucu bilinmiyor. IKA önce emri sorgular. Satış yapılmadı.', 'IKA'); return 0; }
    if (po) { settle(s, po, 'cancelled'); log(s, ruleId, 'Bekleyen emir ' + po.id + ' iptal edildi. Gerçekleşen kısım korundu.', 'IKA'); }
  }
  if (c.value <= 0) return 0;
  const o = placeOrder(s, { coin: c.id, side: 'sell', amount: amount ?? c.value, by: 'IKA', kind: amount ? 'part' : 'exit' });
  applyFill(s, o, 1); settle(s, o, 'filled');
  if (!amount) { c.trade = null; c.value = 0; }
  if (why) c.why = why;
  log(s, ruleId, c.id + ' satıldı: ' + money(o.filled) + '. Emir ' + o.id + ' tamamlandı. Freqtrade komutu: "/forceexit".', 'IKA');
  return o.filled;
}

/* ---------- 6. Koşul ağacı ----------
   Sonuç üç değerlidir: true (evet), false (hayır), null (bilinmiyor). */
const F = (field, op, value) => ({ field, op, value });
const ALL = (...all) => ({ all });
const ANY = (...any) => ({ any });
const NOT = not => ({ not });
const P = param => ({ param });   // değer bir ayardan gelir
const REF = ref => ({ ref });      // başka bir kuralın koşulu: o kuralın koşulu sağlanırsa bu parça da sağlanır
const leafValue = (n, params) => n.value && typeof n.value === 'object' ? (params ? params[n.value.param] : undefined) : n.value;
function cond(node, facts, params) {
  if (node.all) { const v = node.all.map(n => cond(n, facts, params)); return v.includes(false) ? false : v.includes(null) ? null : true; }
  if (node.any) { const v = node.any.map(n => cond(n, facts, params)); return v.includes(true) ? true : v.includes(null) ? null : false; }
  if (node.not) { const v = cond(node.not, facts, params); return v === null ? null : !v; }
  if (node.ref) return null;          // bağlantı önce ruleTree içinde açılır. Açılmamışsa sonuç bilinmez.
  const v = facts[node.field], want = leafValue(node, params);
  if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) return null;
  if (want === undefined || want === null || (typeof want === 'number' && !Number.isFinite(want))) return null;
  switch (node.op) {
    case 'eq': return v === want; case 'gt': return v > want; case 'gte': return v >= want;
    case 'lt': return v < want; case 'lte': return v <= want; default: return null;
  }
}

const FACTS = {
  stopMissingSec: ['Koruyucu emrin borsada olmadığı süre', 'saniye'], positionOpen: ['Açık işlem var', 'bool'],
  ftSilentMin: ['Freqtrade\'in sessiz kaldığı süre', 'dakika'], exchangeUp: ['Binance bağlantısı var', 'bool'],
  exchDownMin: ['Bağlantısız geçen süre', 'dakika'], dayLossPct: ['Bugünkü kayıp', '%'], ddPct: ['Tepeden düşüş', '%'],
  balanceDiffPct: ['Bakiye farkı', '%'], byIka: ['İşlemi IKA yaptı', 'bool'], keyOk: ['Borsa anahtarı çalışıyor', 'bool'],
  coinHeld: ['Coin portföyde', 'bool'], delistAnnounced: ['Binance çıkarma tarihi açıkladı', 'bool'],
  cancelCount: ['Bugün iptal olan alım emri', 'adet'], overBy: ['Sınırı aşan pay', 'puan'], lossRatio: ['Gerçek kaybın plana oranı', 'kat'],
  usdtPrice: ['USDT fiyatı', 'dolar'], coinCount: ['Portföydeki coin sayısı', 'adet'], ageDays: ['Coinin Binance\'teki yaşı', 'gün'],
  spreadPct: ['Alış ve satış farkı', '%'], changeCount: ['Değişen ayar sayısı', 'adet'], riskUp: ['Riski artıran değişiklik var', 'bool'],
  newCap: ['Yeni üst sınır', '%'], capSum: ['Bütün üst sınırların toplamı', '%'], botStopped: ['IKA durdu', 'bool'],
  gatesPassed: ['Bütün geçiş kapıları geçildi', 'bool'], botRunning: ['Yeni alımlar açık', 'bool'], coinAllowed: ['Coinde alım izni var', 'bool'],
  capRoomPct: ['Üst sınırda kalan pay', 'puan'], cashAfterPct: ['Alımdan sonra kalan nakit', '%'], tradeRiskPct: ['Bu işlemin olası kaybı', '%'],
  openRiskPct: ['Açık işlemlerin toplam olası kaybı', '%'], stopDistPct: ['Koruyucu satış mesafesi', '%'], volRatio: ['Hacim, ortalamanın katı', 'kat'],
  protectionActive: ['Freqtrade koruması devrede', 'bool'], quoteAgeSec: ['Fiyat verisinin yaşı', 'saniye'], unknownOrders: ['Sonucu bilinmeyen emir', 'adet'],
  filledPct: ['Emrin gerçekleşen kısmı', '%'], deleteRecord: ['Kayıt silme isteği', 'bool'], otherProblems: ['Süren başka sorun', 'adet'],
  stopByMachine: ['Durdurmayı bir sistem sorunu yaptı', 'bool'], cashPct: ['Nakit payı', '%'],
  newCoinRoom: ['Yeni coin eklenince boş kalan pay', 'puan'], stake: ['Alım tutarı', 'USDT'],
  // Codex panelinden alınan değerler
  accountAgeSec: ['Hesap verisinin yaşı', 'saniye'], reconciled: ['Hesap ile borsa kaydı eşleşti', 'bool'],
  coinAfterPct: ['Alımdan sonra coinin payı', '%'], expectedSlipPct: ['Beklenen fiyat kayması', '%'],
  minNotionalOk: ['Borsanın en küçük emir tutarı uygun', 'bool'], marketActive: ['Parite işleme açık', 'bool'],
  orderPending: ['Bu coinde bekleyen emir var', 'bool'], entryFailStreak: ['Arka arkaya gerçekleşmeyen alım', 'adet'],
  realizedSlipPct: ['Gerçekleşen fiyat kayması', '%'], coinEligible: ['Coin seçim ölçütlerine uyuyor', 'bool'],
};
/* Her olayda her zaman bilinen gerçekler. Diğerleri yalnız belirli olaylarda gelir. */
const BASE_FACTS = ['botRunning', 'botStopped', 'ftSilentMin', 'exchangeUp', 'keyOk', 'quoteAgeSec', 'dayLossPct', 'ddPct', 'balanceDiffPct',
  'usdtPrice', 'unknownOrders', 'otherProblems', 'stopByMachine', 'coinCount', 'openRiskPct', 'gatesPassed', 'capSum', 'cashPct', 'newCoinRoom',
  'accountAgeSec', 'reconciled'];
const EVENT_FACTS = {
  ENTRY_SIGNAL: ['coinAllowed', 'stake', 'volRatio', 'stopDistPct', 'capRoomPct', 'cashAfterPct', 'tradeRiskPct',
    'coinAfterPct', 'expectedSlipPct', 'minNotionalOk', 'marketActive', 'orderPending'],
  STOP_MISSING: ['positionOpen', 'stopMissingSec'], EXCH_DOWN: ['exchDownMin'], EXTERNAL_TRADE: ['byIka'],
  DELIST: ['coinHeld', 'delistAnnounced'], ENTRY_CANCEL: ['cancelCount', 'entryFailStreak'], OVER_CAP: ['overBy'], BAD_FILL: ['lossRatio', 'realizedSlipPct'],
  NEW_COIN: ['ageDays', 'spreadPct', 'coinEligible'], CONFIG_CHANGE: ['changeCount', 'riskUp'], CAP_RAISE: ['newCap', 'coinEligible'], PROTECTION: ['protectionActive'],
  PARTIAL_FILL: ['filledPct'], DELETE_RECORD: ['deleteRecord'],
};
const factsForEvent = ev => [...BASE_FACTS, ...(EVENT_FACTS[ev] || [])];
/* Sizin kurallarınızın yapabileceği işler. risk: 'down' riski azaltır, 'up' artırır. */
const ACTION_CATALOG = {
  notify: { label: 'Yalnız kaydet ve haber ver', risk: 'none', levels: [0, 1] },
  stop_entry: { label: 'Yeni alımları durdur', risk: 'down', levels: [0, 1, 2, 3] },
  lock_coin: { label: 'Coinde alımı dondur', risk: 'down', coin: true, levels: [0, 1, 2, 3] },
  sell_half: { label: 'Coinin yarısını sat', risk: 'down', coin: true, levels: [0, 1, 2, 3] },
  sell_coin: { label: 'Coini tamamen sat', risk: 'down', coin: true, levels: [0, 1, 2, 3] },
  sell_all: { label: 'Her şeyi sat ve IKA\'yı durdur', risk: 'down', levels: [0, 1, 2, 3] },
  block: { label: 'İşlemi engelle ve yeni alımı durdur', risk: 'down', levels: ['E'] },
  resume_entry: { label: 'Yeni alımları yeniden aç', risk: 'up', levels: [0, 1, 2, 3] },
  unlock_coin: { label: 'Coinde alımı yeniden aç', risk: 'up', coin: true, levels: [0, 1, 2, 3] },
};
/* Sizin kurallarınızın dinleyebileceği olaylar */
const CUSTOM_EVENTS = ['ENTRY_SIGNAL', 'DAY_LOSS', 'DRAWDOWN', 'OVER_CAP', 'BAD_FILL', 'USDT_DEPEG', 'EXCH_DOWN', 'FT_SILENT', 'DATA_STALE',
  'BALANCE_DIFF', 'PROTECTION', 'ENTRY_CANCEL', 'STOP_MISSING', 'EXTERNAL_TRADE', 'DELIST', 'RECOVERED', 'NEW_COIN', 'CAP_RAISE'];
// Onay anı olayı özel kurallara açık değildir. Böyle bir kural bütün onayları kalıcı kilitleyebilirdi.
const OPS_FOR = field => (FACTS[field] || [])[1] === 'bool' ? ['eq'] : ['gte', 'gt', 'lte', 'lt', 'eq'];
const OPS = { eq: '=', gt: '>', gte: '≥', lt: '<', lte: '≤' };
function factValue(field, v) {
  if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) return 'bilinmiyor';
  const u = (FACTS[field] || [field, ''])[1];
  if (u === 'bool') return v ? 'evet' : 'hayır';
  return unitText(v, u);
}
function leafText(n, params, s) {
  if (n.ref) { const r = ruleById(n.ref, s); return n.ref + ' kuralının koşulu sağlanır' + (r ? ' (' + r.name + ')' : ''); }
  const [label, u] = FACTS[n.field] || [n.field, ''];
  if (u === 'bool') return label + (n.value ? ': evet' : ': hayır');
  if (n.value && typeof n.value === 'object') {
    const d = PARAM_BY_KEY[n.value.param];
    return label + ' ' + OPS[n.op] + ' ' + (d ? d.label.toLowerCase() : n.value.param) + (params && d ? ' (' + unitText(params[d.key], d.unit) + ')' : '');
  }
  return label + ' ' + OPS[n.op] + ' ' + unitText(n.value, u);
}

/* Olay adları */
const EVENTS = {
  STOP_MISSING: 'Koruyucu emir kayboldu', FT_SILENT: 'Freqtrade sessiz', EXCH_DOWN: 'Binance bağlantısı koptu',
  DAY_LOSS: 'Günlük kayıp değişti', DRAWDOWN: 'Tepeden düşüş değişti', BALANCE_DIFF: 'Bakiye karşılaştırıldı',
  EXTERNAL_TRADE: 'Hesapta yeni işlem görüldü', KEY_ERROR: 'Borsa yetki hatası verdi', DELIST: 'Binance listeden çıkarma duyurdu',
  ENTRY_CANCEL: 'Alım emri iptal oldu', OVER_CAP: 'Coin payı ölçüldü', BAD_FILL: 'Koruyucu satış gerçekleşti',
  USDT_DEPEG: 'USDT fiyatı ölçüldü', NEW_COIN: 'Yeni coin adayı', CONFIG_CHANGE: 'Ayar değişikliği istendi',
  CAP_RAISE: 'Pay artırma istendi', LIVE_REQUEST: 'Gerçek paraya geçiş istendi', ENTRY_SIGNAL: 'Alım sinyali geldi',
  PROTECTION: 'Freqtrade koruması tetiklendi', DATA_STALE: 'Fiyat verisi denetlendi', ORDER_UNKNOWN: 'Emir sonucu alınamadı',
  PARTIAL_FILL: 'Emir kısmen gerçekleşti', DELETE_RECORD: 'Kayıt silme istendi', RECOVERED: 'Bağlantı ve veri düzeldi',
  APPROVAL: 'Onay anı denetimi',
};
// Hiçbir kural sağlanmazsa bu olaylarda IKA risk almaz.
const RISK_EVENTS = ['ENTRY_SIGNAL', 'NEW_COIN', 'CAP_RAISE', 'LIVE_REQUEST'];

/* ---------- 7. Kurallar ----------
   when(p, ev) koşul ağacını verir. prio küçük olan önce gelir. Güvenlik kuralları küçük prio taşır. */
const RULES = [
  { id: 'K01', name: 'Koruyucu satış emri kayboldu', level: 1, prio: 1, events: ['STOP_MISSING'],
    tree: ALL(F('positionOpen', 'eq', true), F('stopMissingSec', 'gte', 60)),
    action: 'Coinde alımı kilitler. Emri yeniden kurar ("/trades/{id}/reload"). 5 dakikada kuramazsa işlemi kapatır.', safe: 'İşlem kapatılır.',
    run(s, x) {
      const c = findCoin(s, x.facts.coin); s.health.stops = 'bad'; c.trade.onExch = false; lockCoin(c, 'K01');
      log(s, 'K01', c.id + ' yeni alıma kilitlendi. Emir yeniden kuruluyor: "/trades/' + c.trade.id + '/reload".', 'IKA');
      c.trade.onExch = true; s.health.stops = 'ok'; unlockCoin(c, 'K01');
      log(s, 'K01', c.id + ' koruyucu satış emri yeniden kuruldu. Kilit açıldı.', 'IKA');
      return 'IKA emri yeniden kurdu. Size haber verdi.';
    } },
  { id: 'K02', name: 'Freqtrade yanıt vermiyor', level: 2, prio: 2, events: ['FT_SILENT'], tkey: 't02',
    tree: F('ftSilentMin', 'gte', P('ftSilent')),
    action: 'Size haber verir. Koruyucu emirler borsada çalışmaya devam eder. Yeniden başlatmayı sorar.', safe: 'Yeniden başlatma yapılmaz. Sunucu yöneticisine haber gider.',
    run(s, x) {
      ask(s, 'K02', 'Freqtrade yeniden başlatılsın mı?', 'Freqtrade ' + nf(x.facts.ftSilentMin) + ' dakikadır yanıt vermiyor. Açık işlemlerin koruyucu emirleri Binance\'te duruyor.',
        [{ label: 'Yeniden başlat', act: 'restart_ft', risk: true }, { label: 'Bekle', act: 'noop' }]);
      return 'IKA size sordu.';
    } },
  { id: 'K03', name: 'Binance bağlantısı yok', level: 1, prio: 2, events: ['EXCH_DOWN'],
    tree: ALL(F('exchangeUp', 'eq', false), F('exchDownMin', 'gte', 2)),
    action: 'Yeni alımları durdurur ("/stopentry"). Bağlantı gelince bakiye ve emirleri karşılaştırır.', safe: 'Yeni alım kapalı kalır.',
    run(s) { setBot(s, 'stopentry', 'Binance bağlantısı yok.', 'machine', 'K03'); log(s, 'K03', 'Yeni alımlar durduruldu: "/stopentry".', 'IKA'); return 'IKA yeni alımları durdurdu.'; } },
  { id: 'K04', name: 'Günlük kayıp sınırı', level: 1, prio: 3, events: ['DAY_LOSS', 'ENTRY_SIGNAL'],
    tree: F('dayLossPct', 'gte', P('dayLoss')),
    action: 'Yeni alımları gün sonuna kadar durdurur. Ertesi gün kendisi açar.', safe: 'Yeni alım gün boyu kapalı.',
    run(s, x) {
      if (setBot(s, 'stopentry', 'Günlük kayıp sınırına ulaşıldı.', 'loss', 'K04')) log(s, 'K04', 'Yeni alımlar gün sonuna kadar durduruldu: "/stopentry".', 'IKA');
      if (x.ev === 'ENTRY_SIGNAL') log(s, 'K04', x.facts.coin + ' alım sinyali yok sayıldı. Günlük kayıp sınırı dolu.', 'IKA');
      return 'IKA bugün yeni alım yapmayacak.';
    } },
  { id: 'K05', name: 'Tepeden düşüş sınırı', level: 3, prio: 0, events: ['DRAWDOWN'],
    tree: F('ddPct', 'gte', P('drawdown')),
    action: 'Bütün işlemleri kapatır ve botu durdurur. Yeniden başlatmayı yalnız siz yaparsınız.', safe: 'Bot durmuş kalır.',
    run(s) {
      s.coins.forEach(c => systemSell(s, c, 'K05', null, 'Tepeden düşüş sınırı nedeniyle satıldı.'));
      s.halted = true; setBot(s, 'stopped', 'Tepeden düşüş sınırı aşıldı.', 'loss', 'K05');
      log(s, 'K05', 'Bot durduruldu: "/stop". Yeniden başlatma yalnız sizin onayınızla olur.', 'IKA');
      return 'IKA her şeyi sattı ve durdu.';
    } },
  { id: 'K06', name: 'Bakiye uyuşmuyor', level: 2, prio: 2, events: ['BALANCE_DIFF'], tkey: 't06',
    tree: F('balanceDiffPct', 'gt', P('balanceDiff')),
    action: 'Yeni alımları durdurur. Farkı size gösterir. Devam edilip edilmeyeceğini sorar.', safe: 'Yeni alım kapalı kalır.',
    run(s, x) {
      s.health.balance = 'bad'; setBot(s, 'stopentry', 'Bakiye uyuşmuyor.', 'decision', 'K06'); log(s, 'K06', 'Yeni alımlar durduruldu: "/stopentry".', 'IKA');
      ask(s, 'K06', 'Bakiye farkı incelendi mi?', 'Binance bakiyesi IKA\'nın kaydından yüzde ' + nf(x.facts.balanceDiffPct) + ' farklı. Fark çözülmeden yeni alım yapılmaz.',
        [{ label: 'Farkı anladım, devam et', act: 'resume_entry', health: 'balance', risk: true }, { label: 'Durdurulmuş kalsın', act: 'noop' }]);
      return 'IKA yeni alımları durdurdu ve size sordu.';
    } },
  { id: 'K07', name: 'Dışarıdan yapılan işlem', level: 2, prio: 2, events: ['EXTERNAL_TRADE'], tkey: 't07',
    tree: F('byIka', 'eq', false),
    action: 'Yeni alımları durdurur. İşlemi sizin yapıp yapmadığınızı sorar.', safe: 'Yeni alım kapalı kalır. Anahtar için uyarı gider.',
    run(s) {
      if (s.health.balance === 'ok') s.health.balance = 'warn'; setBot(s, 'stopentry', 'Dışarıdan işlem görüldü.', 'decision', 'K07'); log(s, 'K07', 'Yeni alımlar durduruldu: "/stopentry".', 'IKA');
      ask(s, 'K07', 'Bu işlemi siz mi yaptınız?', 'Binance hesabında IKA\'nın yapmadığı bir satış var. İşlemi siz yapmadıysanız anahtar çalınmış olabilir.',
        [{ label: 'Evet, ben yaptım', act: 'resume_entry', health: 'balance', risk: true }, { label: 'Hayır, ben yapmadım', act: 'key_alarm', protect: true }]);
      return 'IKA yeni alımları durdurdu ve size sordu.';
    } },
  { id: 'K08', name: 'Borsa anahtarı yetkisini kaybetti', level: 1, prio: 1, events: ['KEY_ERROR'],
    tree: F('keyOk', 'eq', false),
    action: 'Yeni alımları durdurur. Size yeni anahtar gerektiğini bildirir.', safe: 'Yeni alım kapalı kalır.',
    run(s) { setBot(s, 'stopentry', 'Borsa anahtarı çalışmıyor.', 'decision', 'K08'); log(s, 'K08', 'Yeni alımlar durduruldu. Yeni anahtar gerekiyor.', 'IKA'); return 'IKA yeni alımları durdurdu.'; } },
  { id: 'K09', name: 'Coin listeden çıkarılacak', level: 1, prio: 2, events: ['DELIST'],
    tree: ALL(F('coinHeld', 'eq', true), F('delistAnnounced', 'eq', true)),
    action: 'Coini kilitler. Açık işlemi kapatır. Coini listeden çıkarır ("/blacklist").', safe: 'Coin satılır.',
    run(s, x) {
      const c = findCoin(s, x.facts.coin); lockCoin(c, 'K09'); systemSell(s, c, 'K09', null, 'Binance listeden çıkarıyor. IKA sattı.');
      c.out = true; c.cap = 0; s.pv++; log(s, 'K09', c.id + ' kara listeye eklendi: "/blacklist".', 'IKA');
      return 'IKA ' + c.id + '\'i sattı ve listeden çıkardı.';
    } },
  { id: 'K10', name: 'Alım emri tekrar tekrar gerçekleşmiyor', level: 1, prio: 4, events: ['ENTRY_CANCEL'],
    tree: F('cancelCount', 'gte', P('cancelCount')),
    action: 'Coini 24 saat kilitler ("/locks").', safe: 'Coin 24 saat kilitli.',
    run(s, x) { const c = findCoin(s, x.facts.coin); lockCoin(c, 'K10'); c.why = 'Alım emirleri gerçekleşmedi. Coin 24 saat kilitli.'; log(s, 'K10', c.id + ' 24 saat kilitlendi: "/locks".', 'IKA'); return 'IKA ' + c.id + '\'i 24 saat kilitledi.'; } },
  { id: 'K11', name: 'Pay sınırı aşıldı', level: 1, prio: 4, events: ['OVER_CAP'],
    tree: F('overBy', 'gt', 2),
    action: 'Fazla kısmı satar ("/forceexit" ve "amount"). Bu bir kısmi satıştır.', safe: 'Fazla kısım satılır.',
    run(s, x) { const c = findCoin(s, x.facts.coin), extra = r2(c.value - total(s) * c.cap / 100); systemSell(s, c, 'K11', extra); return 'IKA ' + c.id + '\'nin fazla kısmını sattı.'; } },
  { id: 'K12', name: 'Satış beklenenden kötü oldu', level: 2, prio: 3, events: ['BAD_FILL'], tkey: 't12',
    tree: F('lossRatio', 'gt', 1.5),
    action: 'Bu coinde yeni alımı dondurur. Coinin devam edip etmeyeceğini sorar.', safe: 'Coinde alım donmuş kalır.',
    run(s, x) {
      const c = findCoin(s, x.facts.coin); lockCoin(c, 'K12'); log(s, 'K12', c.id + ' için yeni alım donduruldu.', 'IKA');
      ask(s, 'K12', c.name + ' ile devam edilsin mi?', 'Fiyat çok hızlı düştü. Satış planlanandan kötü fiyattan oldu. IKA bu coinde alımı dondurdu.',
        [{ label: 'Alımı yeniden aç', act: 'unlock', risk: true }, { label: 'Donmuş kalsın', act: 'noop' }], { coin: c.id });
      return 'IKA ' + c.id + '\'u dondurdu ve size sordu.';
    } },
  { id: 'K13', name: 'USDT değer kaybediyor', level: 2, prio: 1, events: ['USDT_DEPEG'], tkey: 't13',
    tree: F('usdtPrice', 'lt', P('usdtFloor')),
    action: 'Yeni alımları durdurur. Size ne yapılacağını sorar.', safe: 'Yeni alım kapalı kalır.',
    run(s) {
      s.health.usdt = 'bad'; setBot(s, 'stopentry', 'USDT değer kaybediyor.', 'decision', 'K13'); log(s, 'K13', 'Yeni alımlar durduruldu: "/stopentry".', 'IKA');
      ask(s, 'K13', 'USDT değer kaybediyor. Ne yapılsın?', 'Nakit USDT olarak duruyor. USDT ' + nf(s.params.usdtFloor, 3) + ' doların altına indi.',
        [{ label: 'Durumu izle, alım kapalı kalsın', act: 'noop' }, { label: 'Alımları yeniden aç', act: 'resume_entry', health: 'usdt', risk: true }]);
      return 'IKA yeni alımları durdurdu ve size sordu.';
    } },
  { id: 'K14', name: 'Yeni coin adayı bulundu', level: 3, prio: 5, events: ['NEW_COIN'], tkey: 't14',
    tree: ALL(F('coinCount', 'lt', P('maxCoins')), F('newCoinRoom', 'gte', 0), F('ageDays', 'gte', 365), F('spreadPct', 'lte', 0.15)),
    action: 'Raporu hazırlar ve onayınızı ister. Onay gelirse coin listeye girer.', safe: 'Öneri reddedilir.',
    run(s, x) {
      // Canlıda aday nöbetçiden gelir ve olay coinin adını taşır. Örnekte aday Cardano'dur.
      ask(s, 'K14', (x.facts.coin ? x.facts.coin : 'Cardano (ADA)') + ' portföye eklensin mi?', 'Coin ' + nf(x.facts.ageDays) + ' gündür Binance\'te. Alış ve satış farkı yüzde ' + nf(x.facts.spreadPct) + '. Onaylarsanız üst sınır yüzde ' + nf(s.params.newCoinCap) + ' olur. Onay hemen alım yapmaz.',
        [{ label: 'Onayla', act: 'add_coin', risk: true }, { label: 'Reddet', act: 'noop' }], x.facts.coin ? { coin: x.facts.coin } : {});
      return 'IKA size yeni coin önerdi.';
    } },
  { id: 'K15', name: 'Ayar ya da kural değişikliği', level: 3, prio: 5, locked: true, events: ['CONFIG_CHANGE'],
    tree: ALL(F('changeCount', 'gt', 0), F('riskUp', 'eq', true)),
    action: 'Riski artıran değişikliği son onayınıza sunar. Riski azaltan değişiklik onay beklemez.', safe: 'Eski ayar geçerli kalır.',
    run(s, x) {
      const isRule = !!x.facts.ruleDraft;
      const it = ask(s, 'K15', isRule ? 'Kural değişikliği onaylansın mı?' : 'Ayar değişikliği onaylansın mı?', x.facts.summary + (isRule ? ' Bu değişiklik riski artırabilir.' : ' Bu değişiklik riski artırır.'),
        [{ label: 'Son onay', act: isRule ? 'apply_rule' : 'apply_params', risk: true }, { label: 'Vazgeç', act: 'noop' }]);
      it.draft = x.facts.draft; it.ruleDraft = x.facts.ruleDraft;
      return 'Değişiklik son onayınızı bekliyor.';
    } },
  { id: 'K16', name: 'Pay artırma ya da gerçek paraya geçiş', level: 3, prio: 5, locked: true, events: ['CAP_RAISE', 'LIVE_REQUEST'],
    when: (p, ev) => ev === 'LIVE_REQUEST' ? F('gatesPassed', 'eq', true)
      : ALL(F('botStopped', 'eq', false), F('newCap', 'lte', p.maxCoin), F('capSum', 'lte', 100 - p.minCash)),
    action: 'İki adımlı onay ister. Onay gelirse ayar değişir. Onay hemen alım yapmaz.', safe: 'Hiçbir şey değişmez.',
    run(s, x) {
      if (x.ev === 'LIVE_REQUEST') { ask(s, 'K16', 'Gerçek paraya geçilsin mi?', 'Bütün kapılar geçildi.', [{ label: 'Son onay', act: 'go_live', risk: true }, { label: 'Vazgeç', act: 'noop' }]); return 'Son onayınız bekleniyor.'; }
      const c = findCoin(s, x.facts.coin);
      const it = ask(s, 'K16', c.name + ' üst sınırı yüzde ' + nf(x.facts.newCap) + ' olsun mu?', 'Bu bir risk artıran karardır. Son onayı burada verin.',
        [{ label: 'Son onay', act: 'raise', risk: true }, { label: 'Vazgeç', act: 'noop' }], { coin: c.id });
      it.newCap = x.facts.newCap;
      return 'Karar kuyruğa eklendi. Son onayı verin.';
    } },
  { id: 'K17', name: 'Normal alım', level: 0, prio: 9, riskUp: true, events: ['ENTRY_SIGNAL'],
    // Temel koşullar kilitlidir. Bu sınırları yalnız "Ayarlar" bölümündeki sayılar değiştirir. Düzenlenen kısım hacim koşuludur.
    core: [F('botRunning', 'eq', true), F('coinAllowed', 'eq', true), F('stake', 'gt', 0), F('stopDistPct', 'lte', P('maxStop')), F('capRoomPct', 'gte', 0),
      F('cashAfterPct', 'gte', P('minCash')), F('tradeRiskPct', 'lte', P('tradeRisk')), F('openRiskPct', 'lte', P('openRisk')),
      F('marketActive', 'eq', true), F('minNotionalOk', 'eq', true), F('orderPending', 'eq', false)],
    tree: F('volRatio', 'gte', P('volMult')),
    action: 'Freqtrade limitli alım emri gönderir. IKA kararı ve nedenini kaydeder.', safe: 'Alım yapılmaz.',
    run(s, x) {
      const c = findCoin(s, x.facts.coin), amt = x.facts.stake;
      const o = placeOrder(s, { coin: c.id, side: 'buy', amount: amt, by: 'IKA', kind: 'entry' });
      applyFill(s, o, 1); settle(s, o, 'filled');
      c.trade = { id: ++s.tradeSeq, entry: x.facts.price, now: x.facts.price, stop: r2(x.facts.price * (1 - x.facts.stopDistPct / 100)), onExch: true };
      c.why = 'İşlem açık. Koruyucu satış emri Binance\'te bekliyor.';
      log(s, 'K17', c.id + ' alındı: ' + money(amt) + '. Emir ' + o.id + ' tamamlandı. Koruyucu satış borsaya kondu.', 'IKA');
      return 'IKA ' + c.id + ' aldı.';
    } },
  { id: 'K18', name: 'Freqtrade koruması devreye girdi', level: 0, prio: 6, events: ['PROTECTION'],
    tree: F('protectionActive', 'eq', true),
    action: 'Freqtrade coini ya da botu belirli süre kilitler. IKA kaydeder.', safe: 'Kilit süresi dolunca açılır.',
    run(s, x) { const c = findCoin(s, x.facts.coin); lockCoin(c, 'K18'); c.why = 'Freqtrade koruması 12 saat kilitledi. Kilit kendiliğinden açılır.'; log(s, 'K18', c.id + ' 12 saat kilitlendi. Neden: art arda zararlar.', 'IKA'); return 'Freqtrade ' + c.id + '\'u kilitledi.'; } },
  { id: 'K19', name: 'Fiyat verisi eski ya da yok', level: 'E', prio: 0, unknownBlocks: true, locked: true,
    events: ['DATA_STALE', 'ENTRY_SIGNAL', 'NEW_COIN', 'CAP_RAISE', 'APPROVAL', 'RECOVERED'],
    tree: F('quoteAgeSec', 'gt', P('quoteMax')),
    action: 'Yeni riski engeller. Yeni alımları durdurur. Koruyucu satışlar sürer.', safe: 'Yeni risk kapalı kalır.',
    run(s, x) {
      if (setBot(s, 'stopentry', 'Fiyat verisi eski ya da yok.', 'machine', 'K19')) log(s, 'K19', 'Yeni alımlar durduruldu: "/stopentry".', 'IKA');
      if (x.ev !== 'DATA_STALE' && x.ev !== 'RECOVERED') log(s, 'K19', EVENTS[x.ev] + ': engellendi. Fiyat verisi güvenilir değil.', 'IKA');
      return 'Engel: fiyat verisi güvenilir değil. Yeni risk açılmadı.';
    } },
  { id: 'K20', name: 'Sonucu bilinmeyen emir', level: 'E', prio: 0, locked: true, events: ['ORDER_UNKNOWN', 'ENTRY_SIGNAL', 'NEW_COIN', 'CAP_RAISE', 'APPROVAL', 'RECOVERED'],
    tree: F('unknownOrders', 'gt', 0),
    action: 'Yeni alımları durdurur. Emri yeniden göndermez. Emri borsadan sorgular.', safe: 'Yeni risk kapalı kalır.',
    run(s, x) {
      if (setBot(s, 'stopentry', 'Sonucu bilinmeyen emir var.', 'machine', 'K20')) log(s, 'K20', 'Yeni alımlar durduruldu: "/stopentry".', 'IKA');
      log(s, 'K20', x.ev === 'ORDER_UNKNOWN' ? 'Emir yeniden gönderilmedi. IKA emri borsadan sorgulayacak.' : EVENTS[x.ev] + ': engellendi. Önce bilinmeyen emir çözülmeli.', 'IKA');
      return 'Engel: sonucu bilinmeyen emir var.';
    } },
  { id: 'K21', name: 'Emir kısmen gerçekleşti', level: 0, prio: 7, events: ['PARTIAL_FILL'],
    tree: ALL(F('filledPct', 'gt', 0), F('filledPct', 'lt', 100)),
    action: 'Yalnız gerçekleşen kısmı bakiyeye işler. Kalan kısmı izler.', safe: 'Kalan kısım beklenir.',
    run(s, x) { log(s, 'K21', 'Emir ' + x.facts.order + ' yüzde ' + nf(x.facts.filledPct) + ' gerçekleşti. Yalnız bu kısım bakiyeye işlendi.', 'IKA'); return 'Kısmi gerçekleşme kaydedildi.'; } },
  { id: 'K22', name: 'Kesin yasak', level: 'E', prio: 0, locked: true, events: ['DELETE_RECORD', 'LIVE_REQUEST'],
    tree: ANY(F('deleteRecord', 'eq', true), NOT(F('gatesPassed', 'eq', true))),
    action: 'İsteği reddeder. İşlem kaydı silinmez. Kapılar geçilmeden gerçek paraya geçilmez.', safe: 'Hiçbir şey değişmez.',
    run(s, x) { log(s, 'K22', EVENTS[x.ev] + ': engellendi.', 'IKA'); return 'Engel: bu istek kesin yasak.'; } },
  { id: 'K23', name: 'Sorun düzelince devam', level: 1, prio: 8, riskUp: true, events: ['RECOVERED'],
    // Bütün koşullar temel koşuldur. Siz yalnız ek koşul ekleyebilirsiniz.
    core: [F('exchangeUp', 'eq', true), F('quoteAgeSec', 'lte', P('quoteMax')), F('unknownOrders', 'eq', 0), F('otherProblems', 'eq', 0), F('stopByMachine', 'eq', true)],
    tree: null,
    action: 'Yeni alımları yeniden açar ("/start"). Bunu yalnız sistem sorunu durdurduysa yapar.', safe: 'Yeni alım kapalı kalır.',
    run(s) {
      clearStops(s, x => x.src === 'machine');
      if (s.bot === 'running') { log(s, 'K23', 'Sorun düzeldi. Yeni alımlar açıldı: "/start".', 'IKA'); return 'IKA yeni alımları yeniden açtı.'; }
      log(s, 'K23', 'Sistem sorunu düzeldi. Başka durdurma nedeni sürüyor: ' + s.stopReason, 'IKA');
      return 'Sistem sorunu düzeldi. Yeni alım kapalı kalıyor.';
    } },
];

/* ---------- 7b. Kuralları siz değiştirirsiniz ----------
   Yerleşik kuralda koşul, karar düzeyi ve açık ya da kapalı olma değişir. İşi kodda yazılıdır.
   Sizin kuralınızda olay, koşul, karar düzeyi ve iş değişir. Kilitli kurallar değişmez. */
const isProtective = r => r.custom ? ACTION_CATALOG[r.act].risk !== 'up' : !r.riskUp;
function allowedLevels(r) {
  if (r.locked) return [r.level];
  if (r.custom) return ACTION_CATALOG[r.act].levels;
  return [0, 1].includes(r.level) ? [0, 1, 2, 3] : [2, 3];
}
const ruleEdit = (s, id) => (s && s.ruleEdits[id]) || {};
const effLevel = (s, r) => r.custom ? r.level : (ruleEdit(s, r.id).level ?? r.level);
const ruleEnabled = (s, r) => r.custom ? r.enabled !== false : ruleEdit(s, r.id).enabled !== false;
/* Temel koşullar kilitlidir. Kural düzenlenince de ağaçta kalırlar.
   Riski artıran kendi kuralınız da bu üç temel koşulu alır. */
const CUSTOM_UP_CORE = [F('exchangeUp', 'eq', true), F('quoteAgeSec', 'lte', P('quoteMax')), F('unknownOrders', 'eq', 0)];
function ruleCore(r) {
  if (r.custom) return ACTION_CATALOG[r.act] && ACTION_CATALOG[r.act].risk === 'up' ? CUSTOM_UP_CORE : [];
  return r.core || [];
}
const isEmptyTree = n => !n || ((n.all || n.any) && !(n.all || n.any).length);
// Düzenlenebilir kısım. Temel koşulları içermez.
function ruleUserTree(s, r, ev) {
  if (r.custom) return r.tree;
  const ed = ruleEdit(s, r.id);
  if (ed.tree) return ed.tree;
  if (r.tree !== undefined) return r.tree || ALL();
  return r.when((s && s.params) || defaultParams(), ev);
}
// Değerlendirilen ağaç: temel koşullar ve düzenlenebilir kısım birlikte.
function ruleTree(s, r, ev, seen) {
  const u = expandRefs(s, ruleUserTree(s, r, ev), new Set([...(seen || []), r.id])), core = ruleCore(r);
  if (!core.length) return u;
  return ALL(...core, ...(isEmptyTree(u) ? [] : [u]));
}
/* Bağlantıyı açar: bağlı kuralın bütün koşulu (temel koşullar dahil) bu noktaya gelir.
   Açılan grup "refOf" bilgisini taşır. Döngü varsa bu parça bilinmiyor sayılır. */
function expandRefs(s, n, seen) {
  if (!n || typeof n !== 'object') return n;
  if (n.ref) {
    const r = ruleById(n.ref, s);
    if (!r || seen.has(r.id)) return { ref: n.ref, broken: true };
    const sub = ruleTree(s, r, r.events[0], seen);
    return { all: [sub], refOf: r.id };
  }
  if (n.all) return { ...n, all: n.all.map(k => expandRefs(s, k, seen)) };
  if (n.any) return { ...n, any: n.any.map(k => expandRefs(s, k, seen)) };
  if (n.not) return { not: expandRefs(s, n.not, seen) };
  return n;
}
function treeRefs(n, out = []) { if (!n || typeof n !== 'object') return out; if (n.ref) out.push(n.ref); else if (n.all || n.any) (n.all || n.any).forEach(k => treeRefs(k, out)); else if (n.not) treeRefs(n.not, out); return out; }
/* Kural bağlantıları: bu kural kimi kullanıyor, kim bu kuralı kullanıyor. */
function ruleLinks(s, id) {
  const r = ruleById(id, s);
  const uses = r ? [...new Set(treeRefs(ruleUserTree(s, r, r.events[0])))] : [];
  const usedBy = allRules(s).filter(x => x.id !== id && treeRefs(ruleUserTree(s, x, x.events[0])).includes(id)).map(x => x.id);
  return { uses, usedBy };
}
/* Bağlantı zinciri bu kurala geri dönüyor mu? */
function refCycle(s, startId, refs, seen = new Set()) {
  for (const id of refs) {
    if (id === startId) return true;
    if (seen.has(id)) continue; seen.add(id);
    const r = ruleById(id, s); if (!r) continue;
    if (refCycle(s, startId, treeRefs(ruleUserTree(s, r, r.events[0])), seen)) return true;
  }
  return false;
}
function coinOf(s, d, x) { const id = d.coin === '*' ? x.facts.coin : d.coin; return id ? findCoin(s, id) : null; }
function runCustom(s, d, x) {
  const c = coinOf(s, d, x), cat = ACTION_CATALOG[d.act];
  if (cat.coin && !c) { log(s, d.id, 'Olayda coin yok. İş yapılmadı.', 'IKA'); return 'Olayda coin yok. İş yapılmadı.'; }
  switch (d.act) {
    case 'notify': log(s, d.id, d.name + '. Size haber verildi.', 'IKA'); break;
    case 'stop_entry': if (setBot(s, 'stopentry', d.name + '.', 'rule', d.id)) log(s, d.id, 'Yeni alımlar durduruldu: "/stopentry".', 'IKA'); break;
    case 'block': setBot(s, 'stopentry', d.name + '.', 'rule', d.id); log(s, d.id, EVENTS[x.ev] + ': engellendi.', 'IKA'); break;
    case 'lock_coin': lockCoin(c, 'rule'); c.why = d.name + '. Alım donduruldu.'; log(s, d.id, c.id + ' için alım donduruldu: "/locks".', 'IKA'); break;
    case 'sell_half': if (c.pending || c.value <= 0) return 'Satılacak tutar yok ya da emir bekliyor.'; systemSell(s, c, d.id, r2(c.value / 2)); break;
    case 'sell_coin': if (c.pending || c.value <= 0) return 'Satılacak tutar yok ya da emir bekliyor.'; systemSell(s, c, d.id, null, d.name + '. IKA sattı.'); break;
    case 'sell_all': s.coins.filter(k => !k.pending).forEach(k => systemSell(s, k, d.id, null, d.name + '. IKA sattı.')); s.halted = true; setBot(s, 'stopped', d.name + '.', 'rule', d.id); log(s, d.id, 'Bot durduruldu: "/stop".', 'IKA'); break;
    case 'resume_entry':
      if (s.halted || !clearStops(s, x => x.src === 'rule')) return 'Bu kuralın açabileceği durdurma yok.';
      log(s, d.id, s.bot === 'running' ? 'Yeni alımlar açıldı: "/start".' : 'Kural durdurmaları kalktı. Başka neden sürüyor: ' + s.stopReason, 'IKA'); break;
    case 'unlock_coin': unlockCoin(c, 'rule'); c.why = 'Alım izni açık. IKA uygun sinyali bekliyor.'; log(s, d.id, c.id + ' kilidi açıldı: "/locks/delete".', 'IKA'); break;
  }
  return d.name + ': ' + cat.label.toLowerCase() + '.';
}
function materialize(d) {
  // Hazır koruma kuralları her zaman önce gelir (öncelik 0 ile 7). Sonra sizin koruyan kuralınız gelir. Riski artıran kurallar en sonda gelir (K23: 8, K17: 9, sizin risk kuralınız: 9,5).
  const prio = d.level === 'E' ? 7.2 : ACTION_CATALOG[d.act].risk === 'up' ? 9.5 : 7.5;
  return { ...d, custom: true, prio, action: ACTION_CATALOG[d.act].label + '.', safe: ACTION_CATALOG[d.act].risk === 'up' || d.timeoutAct === 'skip' ? 'İş yapılmaz.' : 'İş yapılır.', run: (s, x) => runCustom(s, d, x) };
}
function ruleById(id, s) {
  const b = RULES.find(r => r.id === id);
  if (b) return b;
  const d = s && s.customRules.find(r => r.id === id);
  return d ? materialize(d) : null;
}
const idNum = id => { const n = parseInt(String(id).slice(1), 10); return Number.isFinite(n) ? n : 1e9; };
const allRules = s => RULES.concat((s ? s.customRules : []).map(materialize));


/* ---------- 8. Durumdan gerçekler ---------- */
function baseFacts(s) {
  const eq = total(s);
  return {
    botRunning: s.bot === 'running', botStopped: s.halted,
    ftSilentMin: r2(s.health.ftLast / 60), exchangeUp: s.health.exch === 'ok', keyOk: s.health.key === 'ok',
    quoteAgeSec: s.quoteAge, dayLossPct: s.dayLossPct, ddPct: s.ddPct, balanceDiffPct: s.balanceDiff, usdtPrice: s.usdtPrice,
    unknownOrders: s.orders.filter(o => o.status === 'unknown').length,
    otherProblems: problems(s).filter(k => k !== 'exch').length,
    stopByMachine: s.stops.some(x => x.src === 'machine'),
    newCoinRoom: r2(100 - s.params.minCash - heldCoins(s).reduce((a, c) => a + c.cap, 0) - s.params.newCoinCap),
    coinCount: heldCoins(s).length, openRiskPct: openRiskPct(s), gatesPassed: GATES.every(g => g[0] === 'ok'),
    capSum: heldCoins(s).reduce((a, c) => a + c.cap, 0), cashPct: r2(s.cash / eq * 100),
    accountAgeSec: s.accountAge, reconciled: s.health.balance === 'ok',
  };
}

/* ---------- 9. Değerlendirme ----------
   Olay gelir. Olayı dinleyen kurallar koşul ağacıyla denetlenir.
   Bilinmeyen veri "unknownBlocks" kuralında engel olur. Sağlanan kurallardan prio'su en küçük olan kazanır. */
/* Aynı olay iki kez gelebilir. Örneğin Telegram ya da borsa aynı mesajı yeniden gönderir.
   Her olay bir kimlik alır. Kimliği görülmüş olay ikinci kez iş yaptırmaz. */
const SEEN_MAX = 200;
function evaluate(s, ev, extra = {}, opts = {}) {
  if (!opts.dry && opts.eventId && s.seenEvents && s.seenEvents[opts.eventId]) {
    const prev = s.seenEvents[opts.eventId];
    const message = 'Aynı olay tekrar geldi. Olay kimliği ' + opts.eventId + '. Bu olay daha önce işlendi. Yeni karar oluşmadı. İş tekrar yapılmadı.';
    log(s, '-', message, 'IKA');
    // Tekrar gelen olayda kural seçilmez. İlk seferki kural yalnız bilgi olarak verilir.
    return { ok: true, duplicate: true, eventId: opts.eventId, ev: prev.ev, win: null, firstWin: prev.win, outcome: 'none', ran: false, message, trace: [], asks: [] };
  }
  const p = s.params, facts = { ...baseFacts(s), ...extra };
  const rules = allRules(s).filter(r => r.events.includes(ev) && ruleEnabled(s, r));
  // Kural kimlikle aranmaz. İz kaydı kural nesnesini taşır. Böylece aynı kimlik iki kuralı karıştıramaz.
  const traceFull = rules.map(r => { const tree = ruleTree(s, r, ev); return { rule: r, id: r.id, tree, result: cond(tree, facts, p), level: effLevel(s, r) }; });
  const trace = traceFull.map(({ rule, ...x }) => x);
  let win = null, unknown = false, conflict = [], tie = [];
  const blocker = traceFull.find(t => t.rule.unknownBlocks && t.result === null);
  if (blocker) { win = blocker.rule; unknown = true; }
  else {
    // Önceliği en yüksek kurallar aynı öncelikteyse: karar sahibi farklıysa çelişki vardır. Hiçbiri çalışmaz.
    // Karar sahibi aynıysa kimlik sırası seçer.
    const met = traceFull.filter(t => t.result === true).sort((a, b) => a.rule.prio - b.rule.prio || idNum(a.id) - idNum(b.id));
    if (met.length) {
      const top = met.filter(t => t.rule.prio === met[0].rule.prio);
      if (new Set(top.map(t => String(t.level))).size > 1) conflict = top.map(t => t.id);
      else { win = top[0].rule; if (top.length > 1) tie = top.map(t => t.id); }
    }
  }
  const lv = win ? effLevel(s, win) : null;
  // Kural işi kendisi yapıyorsa ama siz karar düzeyini 2 ya da 3 seçtiyseniz IKA önce sorar.
  const wrapAsk = !!win && [2, 3].includes(lv) && (win.custom || [0, 1].includes(win.level));
  // O anın kopyası: ayarlar ve kural bilgisi. Akış geçmiş olayı bu kopyayla anlatır.
  const meta = Object.fromEntries(traceFull.map(t => { const r = t.rule, ed = s.ruleEdits[r.id];
    return [r.id, { name: r.name, kind: ruleKind(r), prio: r.prio, custom: !!r.custom, locked: !!r.locked, riskUp: !!r.riskUp || (r.custom && ACTION_CATALOG[r.act].risk === 'up'),
      baseLevel: r.level, edited: !!(ed && ed.level !== undefined && ed.level !== r.level), action: r.action, safe: r.safe, timeout: ruleTimeout(s, r) }]; }));
  const res = { ev, facts, trace, win: win ? win.id : null, level: lv, unknown, outcome: 'none', message: '', params: { ...p }, meta, wrapAsk, ran: false, asks: [], dry: !!opts.dry, conflict, tie };
  if (win) res.outcome = lv === 'E' ? 'block' : lv === 3 ? 'human' : lv === 2 ? 'ask' : 'auto';
  else if (conflict.length) { res.outcome = RISK_EVENTS.includes(ev) ? 'block' : 'none'; res.message = 'Kurallar çelişiyor: ' + conflict.join(', ') + '. Karar sahipleri farklı. IKA hiçbir kuralı çalıştırmadı.'; }
  else if (RISK_EVENTS.includes(ev)) { res.outcome = 'block'; res.message = 'Gerekli koşullar sağlanmadı. IKA risk almadı.'; }
  if (opts.dry) return res;
  if (!s.seenEvents) s.seenEvents = {};
  if (!s.seenOrder) s.seenOrder = [];
  if (opts.eventId) res.eventId = String(opts.eventId);
  else { do { s.eventSeq = (s.eventSeq || 0) + 1; res.eventId = 'O-' + s.eventSeq; } while (s.seenEvents[res.eventId]); }
  log(s, win ? win.id : '-', EVENTS[ev] + '. Olay kimliği ' + res.eventId + '.', 'Olay');
  const seen = new Set(s.queue.map(q => q.id));
  if (win && wrapAsk) res.message = askToRun(s, win, { ev, facts, p });
  else if (win) {
    res.message = (unknown ? 'Gerekli bir veri bilinmiyor. ' : '') + win.run(s, { ev, facts, p });
    res.ran = true;
    if (lv === 1 && (win.custom || win.level !== 1)) log(s, win.id, 'Telegram ile size haber verildi.', 'IKA');
  }
  else if (conflict.length || res.outcome === 'block') log(s, '-', res.message, 'IKA');
  else res.message = 'Hiçbir kural çalışmadı. Durum değişmedi.';
  // Bu olayda oluşan sorular o anki haliyle saklanır.
  res.asks = s.queue.filter(q => !seen.has(q.id)).map(q => ({ id: q.id, ruleId: q.ruleId, title: q.title, options: q.options.map(o => o.label), safe: safeOption(q).label, timeout: q.timeout }));
  s.seenEvents[res.eventId] = { ev, extra: JSON.parse(JSON.stringify(extra)), win: res.win, outcome: res.outcome };
  // Sayı gibi görünen kimlikler nesnede öne dizilir. Bu yüzden sıra ayrı bir listede tutulur.
  s.seenOrder.push(res.eventId);
  while (s.seenOrder.length > SEEN_MAX) delete s.seenEvents[s.seenOrder.shift()];
  s.lastEval = res;
  return res;
}
/* Aynı olayı aynı kimlikle yeniden iletir. Örnek panelde tekrar gelen mesajı canlandırır. */
function redeliver(s, eventId) {
  const prev = s.seenEvents && s.seenEvents[eventId];
  if (!prev) return { ok: false, duplicate: false, ran: false, message: 'Bu olay kimliği bulunamadı.' };
  return evaluate(s, prev.ev, prev.extra, { eventId });
}


/* ---------- 10b. Karar akışı açıklaması ----------
   Açıklama düzeyden tahmin edilmez. Olay anında ne olduğu kaydedilir: soru oluştu mu, iş yapıldı mı.
   Geçmiş olay o anki ayar ve kural kopyasıyla anlatılır. */
function ruleKind(r) { return r.custom ? 'Sizin kuralınız' : r.riskUp ? 'Riski artıran hazır kural' : r.level === 'E' ? 'Hazır engel kuralı' : 'Hazır koruma kuralı'; }
function failingParts(n, facts, p) {
  if (cond(n, facts, p) === true) return [];
  if (n.all) return n.all.flatMap(k => failingParts(k, facts, p));
  if (n.any) return n.any.flatMap(k => failingParts(k, facts, p));
  return [n];
}
function unknownParts(n, facts, p) {
  if (cond(n, facts, p) !== null) return [];
  if (n.all) return n.all.flatMap(k => unknownParts(k, facts, p));
  if (n.any) return n.any.flatMap(k => unknownParts(k, facts, p));
  return [n];
}
const LEVEL_NUM = l => l === 'E' ? 'Engel' : 'düzey ' + l;
function explainDecision(s, res) {
  if (!res) return null;
  const p = res.params || s.params, facts = res.facts;
  const metaOf = id => (res.meta && res.meta[id]) || (() => { const r = ruleById(id, s); return r ? { name: r.name, kind: ruleKind(r), prio: r.prio, custom: !!r.custom, locked: !!r.locked, riskUp: !!r.riskUp, baseLevel: r.level, edited: false, action: r.action, safe: r.safe, timeout: ruleTimeout(s, r) } : { name: 'Silinmiş kural', kind: '', prio: 99 }; })();
  const ORDER = { blocker: 0, win: 0, conflict: 0, 'met-lower': 1, unknown: 2, unmet: 3 };
  const conflict = res.conflict || [], tie = res.tie || [];
  const rules = res.trace.map(t => {
    const m = metaOf(t.id);
    const status = res.unknown && t.id === res.win ? 'blocker' : t.id === res.win ? 'win' : conflict.includes(t.id) ? 'conflict' : t.result === true ? 'met-lower' : t.result === null ? 'unknown' : 'unmet';
    return { id: t.id, name: m.name, kind: m.kind, prio: m.prio, custom: !!m.custom, locked: !!m.locked, result: t.result, level: t.level, status, tree: t.tree,
      failing: status === 'unmet' ? failingParts(t.tree, facts, p) : status === 'unknown' ? unknownParts(t.tree, facts, p) : [] };
  }).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.prio - b.prio || idNum(a.id) - idNum(b.id));
  const order = rules.filter(r => ['blocker', 'win', 'conflict', 'met-lower'].includes(r.status));
  const metCount = rules.filter(r => r.result === true).length;
  const w = res.win ? metaOf(res.win) : null, lv = res.level, id = res.win;
  let reason;
  if (!rules.length) reason = 'Bu olayı dinleyen açık kural yok.';
  else if (res.unknown) reason = id + ' kuralının koşulu "Bilinmiyor" çıktı. Bu kural bilinmeyen veride yeni riski engeller. Bu yüzden ' + id + ' öteki kurallardan önce seçildi.';
  else if (conflict.length) reason = 'Kurallar çelişiyor. Koşulu sağlanan ve önceliği aynı olan kurallar var: ' + conflict.join(', ') + '. Bu kuralların karar sahibi farklı. IKA hangisine uyacağını bilemez. Bu yüzden hiçbir kural çalışmadı. Kurallardan birini değiştirin ya da kapatın.';
  else if (w && tie.length > 1) reason = 'Koşulu sağlanan ' + metCount + ' kural vardı: ' + order.map(r => r.id).join(', ') + '. ' + tie.join(', ') + ' aynı öncelikte ve aynı karar sahibindeydi. Bu durumda kimlik sırası kullanılır. Bu yüzden ' + id + ' seçildi.';
  else if (w && metCount > 1) reason = 'Koşulu sağlanan ' + metCount + ' kural vardı: ' + order.map(r => r.id).join(', ') + '. Aynı anda yalnız bir kural çalışır. ' + id + ' kuralının önceliği en yüksekti. Bu yüzden ' + id + ' seçildi.';
  else if (w) reason = 'Koşulu sağlanan tek kural ' + id + ' oldu. Bu yüzden ' + id + ' seçildi.';
  else if (res.outcome === 'block') reason = 'Hiçbir kuralın koşulu sağlanmadı. Bu olay yeni risk açar. IKA izin veren bir kural olmadan risk almaz.';
  else reason = 'Hiçbir kuralın koşulu sağlanmadı. IKA bir şey yapmadı.';
  const asks = res.asks || [];
  const asked = res.wrapAsk || asks.length > 0 || (res.dry && (lv === 2 || lv === 3) && !w);
  let who;
  if (!w || lv === 'E') who = 'none';
  else if (res.wrapAsk) who = 'user';
  else if (lv === 0 || lv === 1) who = 'ika';
  else if (asks.length || res.dry) who = 'user';
  else who = 'ika-then-user';
  const q = asks.find(a => a.ruleId === id) || asks[0] || null;
  const whyLevel = [];
  if (!w) whyLevel.push(conflict.length ? 'Kurallar çelişiyor. Kimse karar vermez. İş yapılmaz.' : res.outcome === 'block' ? 'Kimse karar vermez. İş yapılmaz.' : 'Karar gerekmedi. Durum değişmedi.');
  else {
    if (res.unknown) whyLevel.push('Gerekli bir veri bilinmiyor.');
    if (lv === 'E') whyLevel.push('Engel düzeyinde IKA riskli isteği yapmaz. Sizin onayınız da bu engeli kaldırmaz. Kural koruma adımını yine yapar.');
    else if (res.wrapAsk) whyLevel.push('Düzey ' + lv + ': IKA işi yapmadan önce size sorar.' + (lv === 3 ? ' Cevabınızı bekler.' : ''));
    else if (lv === 0) whyLevel.push('Düzey 0: IKA işi kendisi yapar ve kaydeder.');
    else if (lv === 1) whyLevel.push('Düzey 1: IKA işi kendisi yapar ve size haber verir.');
    else if (who === 'user') whyLevel.push('Düzey ' + lv + ': IKA güvenli adımı atar. Sonra kararı size sorar.');
    else whyLevel.push('Düzey ' + lv + ': Bu kural koruma adımını beklemeden atar. Sonraki adımın kararı sizindir.');
    if (w.locked) whyLevel.push('Bu kural kilitli. Düzeyi güvenlik için değiştirilemez.');
    else if (w.custom) whyLevel.push('Bu kuralı siz yazdınız. Karar düzeyini de siz seçtiniz.');
    else if (w.edited) whyLevel.push('Bu kuralın hazır düzeyi ' + LEVEL_NUM(w.baseLevel) + ' idi. Siz bunu ' + LEVEL_NUM(lv) + ' yaptınız.');
    else if (lv === 0 || lv === 1) whyLevel.push(w.riskUp ? 'Bu, kuralın hazır düzeyidir. Bütün risk sınırları sağlandığı için IKA kendisi yapar.' : 'Bu, kuralın hazır düzeyidir. İş riski azaltır. Bu yüzden IKA beklemeden yapar.');
    else if (lv !== 'E') whyLevel.push('Bu, kuralın hazır düzeyidir. Kararın sonucu büyüktür. Bu yüzden son söz sizindir.');
    if (who === 'user' && !q && !res.dry) whyLevel.push('Bu olayda yeni soru oluşmadı. Aynı konuda bekleyen bir soru olabilir.');
  }
  const timeout = q ? q.timeout : (who === 'user' && res.dry && w ? w.timeout : null);
  return { ev: res.ev, evName: EVENTS[res.ev], facts, params: p, rules, order, win: id, winName: w ? w.name : null, action: w ? w.action : null,
    selection: { reason, metCount }, level: lv, who, whyLevel, timeout: who === 'user' ? timeout : null, safe: q ? q.safe : null, asks,
    outcome: res.outcome, message: res.message, unknown: res.unknown, ran: !!res.ran, asked, conflict, tie };
}

/* ---------- 10. Karar kuyruğu ---------- */
function ruleTimeout(s, r) {
  const lv = effLevel(s, r);
  if (lv === 3 && r.level !== 3) return null;              // siz 3 seçtiniz: süre yok
  if (r.tkey) { const v = s.params[r.tkey]; return r.tkey === 't14' ? v * 1440 : v; }
  return lv === 2 ? (r.custom && r.timeoutMin ? r.timeoutMin : s.params.tGeneric) : null;
}
function askToRun(s, r, x) {
  const up = !isProtective(r);
  const what = r.custom ? ACTION_CATALOG[r.act].label : r.action;
  const c = r.custom ? coinOf(s, r, x) : (x.facts.coin ? findCoin(s, x.facts.coin) : null);
  const skip = r.custom && r.timeoutAct === 'skip';
  const opts = up
    ? [{ label: 'Evet, yap', act: 'run_rule', risk: true }, { label: 'Hayır, yapma', act: 'noop', timeoutDefault: true }]
    : [{ label: 'Evet, yap', act: 'run_rule', timeoutDefault: !skip }, { label: 'Hayır, yapma', act: 'noop', keepRisk: true, timeoutDefault: skip }];
  const it = ask(s, r.id, r.name + ': IKA bu işi yapsın mı?', 'Olay: ' + EVENTS[x.ev] + '. Koşul sağlandı. IKA şunu yapacak: ' + what + (c ? ' Coin: ' + c.id + '.' : ''), opts, { coin: c ? c.id : null });
  it.ctx = x;
  return 'Kural ' + r.id + ' sizin kararınızı bekliyor.';
}
function ask(s, ruleId, title, body, options, extra = {}) {
  const r = ruleById(ruleId, s);
  const item = { id: 'q' + (++s.seq), ruleId, title, body, options, pv: s.pv, paramsVersion: s.paramsVersion, rulesVersion: s.rulesVersion, timeout: ruleTimeout(s, r), coin: extra.coin || null, created: clock(s.minute) };
  s.queue.unshift(item);
  log(s, ruleId, 'Kararınız istendi: ' + title, 'IKA');
  return item;
}
function safeOption(item) { return item.options.find(o => o.timeoutDefault && !o.risk) || item.options.find(o => !o.risk && !o.keepRisk) || item.options.find(o => !o.risk) || item.options[item.options.length - 1]; }

/* Onay anı denetimi: kurallar onay verildiği anda yeniden çalışır. */
function approvalCheck(s, item, opt) {
  if (!opt.risk) return null;
  // IKA durmuşken sorunu gideren karar çalışabilir. IKA yine durmuş kalır, alım yapmaz.
  const repair = opt.act === 'restart_ft' || !!opt.health;
  if (s.halted && opt.act !== 'resume_halt' && !repair) return { msg: 'IKA durdu. Önce yeniden başlatma kararı gerekir.' };
  const ap = evaluate(s, 'APPROVAL', {}, { dry: true });
  if (ap.outcome === 'block' && !(s.halted && repair)) return { msg: (ap.win ? ruleById(ap.win, s).name + '. ' : '') + 'Onay bu engeli kaldırmaz. Önce sorun çözülmeli.' };
  if (['raise', 'add_coin', 'apply_params', 'apply_rule', 'run_rule', 'unlock', 'resume_entry'].includes(opt.act) && (item.pv !== s.pv || item.paramsVersion !== s.paramsVersion || item.rulesVersion !== s.rulesVersion))
    return { msg: 'Portföy, ayarlar ya da kurallar değişti. Bu karar eskidi. Yeniden isteyin.', stale: true };
  const others = problems(s).filter(k => k !== opt.health && !(opt.act === 'restart_ft' && k === 'ft'));
  if (opt.act !== 'restart_ft' && others.length) return { msg: 'Önce şu sorun çözülmeli: ' + others.map(k => HEALTH_NAMES[k]).join(', ') + '.' };
  if (opt.act === 'raise') { const r = evaluate(s, 'CAP_RAISE', capFacts(s, item.coin, item.newCap), { dry: true }); if (r.win !== 'K16') return { msg: 'Güncel kurallar bu artışa izin vermiyor.' }; }
  if (opt.act === 'add_coin') { const r = evaluate(s, 'NEW_COIN', { ageDays: 420, spreadPct: 0.08, coinEligible: true }, { dry: true }); if (r.win !== 'K14') return { msg: 'Güncel kurallar yeni coine izin vermiyor.' }; }
  if (opt.act === 'apply_params') { const v = validateDraft(s, item.draft); if (v.errors.length) return { msg: 'Ayar taslağı artık geçerli değil: ' + v.errors[0] }; }
  if (opt.act === 'apply_rule') { const v = checkRuleDraft(s, item.ruleDraft); if (v.length) return { msg: 'Kural taslağı artık geçerli değil: ' + v[0] }; }
  return null;
}
function resolve(s, item, opt, byTimeout) {
  if (!s.queue.includes(item)) return 'Bu karar daha önce işlendi.';
  if (!byTimeout) {
    const chk = approvalCheck(s, item, opt);
    if (chk) {
      if (chk.stale) { s.queue = s.queue.filter(q => q !== item); item.result = 'Eskidi. Onay uygulanmadı.'; item.by = 'IKA'; s.done.unshift(item); log(s, item.ruleId, 'Karar eskidiği için uygulanmadı.', 'IKA'); }
      return chk.msg;
    }
  }
  s.queue = s.queue.filter(q => q !== item);
  const who = byTimeout ? 'Süre doldu' : 'Siz';
  item.result = (byTimeout ? 'Süre doldu. Güvenli seçenek: ' : 'Seçiminiz: ') + opt.label + '.'; item.by = who;
  s.done.unshift(item);
  switch (opt.act) {
    case 'restart_ft': s.health.ft = 'ok'; s.health.ftLast = 4; log(s, item.ruleId, 'Freqtrade yeniden başlatıldı. Açık emirler borsayla karşılaştırıldı.', who); break;
    case 'resume_entry':
      if (opt.health && !s.queue.some(q => q.options.some(o => o.health === opt.health))) s.health[opt.health] = 'ok';
      clearStops(s, x => x.key === item.ruleId);
      if (s.bot !== 'running') { log(s, item.ruleId, 'Bu kuralın durdurması kalktı. Başka neden sürüyor: ' + s.stopReason, who); break; }
      log(s, item.ruleId, 'Yeni alımlar yeniden açıldı: "/start".', who); break;
    case 'key_alarm': s.health.key = 'bad'; log(s, item.ruleId, 'Anahtar çalınmış olabilir. Anahtarı Binance\'ten silin ve yenisini oluşturun.', who); break;
    case 'unlock': { const c = findCoin(s, item.coin); unlockCoin(c, item.ruleId); c.why = 'Alım izni yeniden açıldı. IKA uygun koşulu bekliyor.'; log(s, item.ruleId, c.id + ' kilidi açıldı: "/locks/delete".', who); break; }
    case 'add_coin': {
      const id = item.coin || 'ADA', name = item.coin || 'Cardano';
      if (!findCoin(s, id)) s.coins.push({ id, name, value: 0, cap: s.params.newCoinCap, lock: false, out: false, trade: null, why: 'Yeni onaylandı. IKA alım koşulunu bekliyor.' });
      s.pv++; log(s, item.ruleId, name + ' listeye eklendi. Üst sınır yüzde ' + nf(s.params.newCoinCap) + '. Henüz alım yapılmadı.', who); break;
    }
    case 'resume_halt': {
      // Motoru siz durdurduysanız kayıp sayılmaz. Tepe değeri ve öteki durdurma nedenleri korunur.
      const userStop = s.stops.some(x => x.key === 'user-engine') && !s.stops.some(x => x.src === 'loss');
      s.halted = false;
      if (userStop) { s.stops = s.stops.filter(x => x.key !== 'user-engine'); syncBot(s); log(s, item.ruleId, 'Bot yeniden başlatıldı: "/start". Tepe değeri korundu.', who); break; }
      s.stops = []; syncBot(s); s.ddPct = 0; s.peak = total(s); log(s, item.ruleId, 'Bot yeniden başlatıldı: "/start". Tepe değeri sıfırlandı.', who); break;
    }
    case 'raise': { const c = findCoin(s, item.coin); c.cap = item.newCap; s.pv++; log(s, item.ruleId, c.id + ' üst sınırı yüzde ' + nf(item.newCap) + ' oldu. Henüz alım yapılmadı.', who); break; }
    case 'apply_params': applyParams(s, item.draft, who); break;
    case 'apply_rule': applyRule(s, item.ruleDraft, who); break;
    case 'run_rule': { const r = ruleById(item.ruleId, s); if (r) { const m = r.run(s, item.ctx); log(s, item.ruleId, 'Onaylandı: ' + m, who); } break; }
    case 'go_live': log(s, item.ruleId, 'Gerçek paraya geçiş onaylandı.', who); break;
    default: log(s, item.ruleId, 'Karar: ' + opt.label + '. Güvenli durum korundu.', who);
  }
  return null;
}

/* ---------- 11. Pay artırma gerçekleri ---------- */
function capFacts(s, coinId, newCap) {
  const c = findCoin(s, coinId);
  return { coin: coinId, newCap, coinEligible: !c.lock && !c.out, capSum: heldCoins(s).filter(x => x.id !== coinId).reduce((a, x) => a + x.cap, 0) + newCap, botStopped: s.halted, extraBuy: r2(total(s) * (newCap - c.cap) / 100) };
}

/* ---------- 12. Ayar taslağı ---------- */
function validateDraft(s, draft) {
  const p = s.params, errors = [], warnings = [], changes = [];
  for (const d of PARAMS) {
    const v = draft[d.key];
    if (typeof v !== 'number' || !Number.isFinite(v)) { errors.push(d.label + ': bir sayı yazın.'); continue; }
    const f = 10 ** d.dec;
    if (Math.round(v * f) / f !== v) errors.push(d.label + ': en çok ' + d.dec + ' ondalık basamak yazın.');
    if (v < d.min || v > d.max) errors.push(d.label + ': ' + unitText(d.min, d.unit) + ' ile ' + unitText(d.max, d.unit) + ' arasında olmalı.');
    if (v !== p[d.key]) changes.push({ key: d.key, old: p[d.key], val: v, dir: d.risk === 'none' ? 'none' : ((v > p[d.key]) === (d.risk === 'up') ? 'up' : 'down') });
  }
  if (errors.length) return { errors, warnings, changes };
  if (draft.tradeRisk > draft.openRisk) errors.push('Tek işlem kaybı, toplam olası kayıptan büyük olamaz.');
  if (draft.dayLoss >= draft.drawdown) errors.push('Günlük kayıp sınırı, tepeden düşüş sınırından küçük olmalı.');
  if (draft.newCoinCap > draft.maxCoin) errors.push('Yeni coinin başlangıç payı, tek coinin en büyük payını geçemez.');
  if (draft.maxCoins < heldCoins(s).length) errors.push('Portföyde ' + heldCoins(s).length + ' coin var. En çok coin sayısı bundan az olamaz.');
  const capSum = heldCoins(s).reduce((a, c) => a + Math.min(c.cap, draft.maxCoin), 0);
  const nowOver = Math.max(0, heldCoins(s).reduce((a, c) => a + c.cap, 0) - (100 - p.minCash));
  if (capSum > 100 - draft.minCash && capSum - (100 - draft.minCash) <= nowOver) warnings.push('Coin sınırlarının toplamı hâlâ fazla. Bir coinin payını azaltın.');
  else if (capSum > 100 - draft.minCash) errors.push('Coin sınırlarının toplamı yüzde ' + nf(capSum) + '. Nakit için yüzde ' + nf(draft.minCash) + ' kalmalı. Önce bir coinin payını azaltın.');
  activeCoins(s).filter(c => c.cap > draft.maxCoin).forEach(c => warnings.push(c.id + ' üst sınırı yüzde ' + nf(draft.maxCoin) + ' olur. ' + (s.live ? 'Pay sınırı aşarsa IKA satış için kararınızı sorar.' : 'Fazla kısım satılır.')));
  if (draft.dayLoss <= s.dayLossPct) warnings.push('Bugünkü kayıp yeni sınıra ulaştı. Yeni alımlar bugün durur.');
  if (draft.drawdown <= s.ddPct) warnings.push(s.live ? 'Tepeden düşüş yeni sınıra ulaştı. IKA yeni alımı durdurur ve satış için kararınızı sorar.' : 'Tepeden düşüş yeni sınıra ulaştı. IKA her şeyi satar ve durur.');
  return { errors, warnings, changes };
}
function applyParams(s, draft, who) {
  const v = validateDraft(s, draft);
  s.params = { ...draft }; s.paramsVersion++; s.pv++;
  log(s, 'K15', 'Ayar sürümü ' + s.paramsVersion + ' geçerli oldu. ' + v.changes.length + ' değer değişti.', who);
  const eq = total(s);
  activeCoins(s).filter(c => c.cap > draft.maxCoin).forEach(c => {
    c.cap = draft.maxCoin;
    const extra = r2(c.value - eq * c.cap / 100);
    if (extra > 0) systemSell(s, c, 'K11', extra);
  });
  if (s.dayLossPct >= draft.dayLoss) evaluate(s, 'DAY_LOSS');
  if (s.ddPct >= draft.drawdown) evaluate(s, 'DRAWDOWN');
}
/* Taslak riski artırıyorsa K15 son onayı ister. Artırmıyorsa hemen uygulanır. */
const LIVE_READONLY = 'Canlı bağlantıda kayıt bu yoldan yapılmaz. Panel canlı kayıt yolunu bulamadı.';
function submitDraft(s, draft, opts) {
  // Motor canlı durumu doğrudan değiştirmez. Panel taslağı durumun bir kopyasında işler ve bunu "copy" ile söyler.
  if (s.live && !(opts && opts.copy)) return { ok: false, msg: LIVE_READONLY };
  const v = validateDraft(s, draft);
  if (v.errors.length) return { ok: false, msg: v.errors[0] };
  if (!v.changes.length) return { ok: false, msg: 'Değişiklik yok.' };
  const riskUp = v.changes.some(c => c.dir === 'up');
  const summary = v.changes.map(c => PARAM_BY_KEY[c.key].label + ': ' + unitText(c.old, PARAM_BY_KEY[c.key].unit) + ' yerine ' + unitText(c.val, PARAM_BY_KEY[c.key].unit) + '.').join(' ');
  if (riskUp) { const r = evaluate(s, 'CONFIG_CHANGE', { changeCount: v.changes.length, riskUp, summary, draft: { ...draft } }); return { ok: true, queued: true, msg: r.message }; }
  log(s, 'K15', 'Riski azaltan ayar değişikliği istendi.', 'Siz');
  applyParams(s, draft, 'Siz');
  return { ok: true, queued: false, msg: 'Değişiklik hemen uygulandı. Riski artırmıyor.' };
}

/* ---------- 12b. Kural taslağı ----------
   Taslak: { id, name, events, tree, level, act, coin, enabled, custom, remove } */
function treeLeaves(n, out = []) { if (n.all || n.any) (n.all || n.any).forEach(k => treeLeaves(k, out)); else if (n.not) treeLeaves(n.not, out); else out.push(n); return out; }
function treeGroupsOk(n, emptyRootOk) { if (n.all || n.any) { const k = n.all || n.any; return (k.length > 0 || emptyRootOk === true) && k.every(c => treeGroupsOk(c)); } if (n.not) return treeGroupsOk(n.not); return true; }
/* Ağaç sınırı: en çok 4 katman ve 24 parça. Gruplar da parça sayılır. DEĞİL katman ya da parça sayılmaz. */
const TREE_MAX_DEPTH = 4, TREE_MAX_PARTS = 24, NAME_MAX = 80;
function treeDepth(n) { if (n.not) return treeDepth(n.not); const k = n.all || n.any; return k ? 1 + Math.max(0, ...k.map(treeDepth)) : 0; }
function treeParts(n) { if (n.not) return treeParts(n.not); const k = n.all || n.any; return k ? 1 + k.reduce((a, c) => a + treeParts(c), 0) : 1; }
/* Kayıttan gelen ağaç her biçimde olabilir. Önce biçimi denetlenir. */
/* Her parçanın alanları kesindir. Tanınmayan alan, kaydın bozuk ya da elle değiştirilmiş olduğunu gösterir. */
const onlyKeys = (n, keys) => Object.keys(n).every(k => keys.includes(k));
function treeShapeOk(n, depth = 0) {
  if (!n || typeof n !== 'object' || Array.isArray(n) || depth > 20) return false;
  if ('all' in n || 'any' in n) { if (!onlyKeys(n, ['all']) && !onlyKeys(n, ['any'])) return false; const k = n.all || n.any; return Array.isArray(k) && k.every(c => treeShapeOk(c, depth + 1)); }
  if ('not' in n) return onlyKeys(n, ['not']) && treeShapeOk(n.not, depth + 1);
  if ('ref' in n) return onlyKeys(n, ['ref']) && typeof n.ref === 'string';
  if (!onlyKeys(n, ['field', 'op', 'value'])) return false;
  if (n.value && typeof n.value === 'object' && (Array.isArray(n.value) || !onlyKeys(n.value, ['param']) || typeof n.value.param !== 'string')) return false;
  return typeof n.field === 'string';
}
/* load: kayıtlı kural yüklenirken bazı denetimler gevşer. Örneğin sonradan eklenen coin yeni durumda henüz yoktur.
   Böylece geçerli bir kural yeniden yüklemede kaybolmaz. Kaydederken bütün denetimler çalışır. */
function validateRule(s, d, opts = {}) {
  const errors = [];
  if (!d || typeof d !== 'object') return ['Kural taslağı geçersiz.'];
  const base = d.custom ? null : RULES.find(r => r.id === d.id);
  if (!d.custom && (!base || base.locked)) return ['Bu kural kilitlidir. Değiştirilemez.'];
  if (d.custom) {
    if (typeof d.name !== 'string' || !d.name.trim()) errors.push('Kurala bir ad verin.');
    else if (d.name.trim().length > NAME_MAX) errors.push('Kuralın adı en çok ' + NAME_MAX + ' karakter olabilir.');
    if (!Array.isArray(d.events) || !d.events.length || !CUSTOM_EVENTS.includes(d.events[0])) return errors.concat('Bir olay seçin.');
    if (typeof d.act !== 'string' || !Object.hasOwn(ACTION_CATALOG, d.act)) return errors.concat('IKA\'nın yapacağı işi seçin.');
    else if (ACTION_CATALOG[d.act].coin && !d.coin) errors.push('İşin hangi coinde yapılacağını seçin.');
    else if (!opts.load && ACTION_CATALOG[d.act].coin && d.coin !== '*' && !(s && s.coins.some(c => c.id === d.coin))) errors.push('Seçilen coin portföyde yok. Başka bir coin seçin.');
  }
  const r = d.custom ? (ACTION_CATALOG[d.act] ? { custom: true, act: d.act } : null) : base;
  if (r && !allowedLevels(d.custom ? { ...r, level: d.level } : base).includes(d.level)) errors.push('Bu iş için bu karar düzeyi seçilemez.');
  if (d.custom) {
    if (d.timeoutAct !== undefined && d.timeoutAct !== null && !['run', 'skip'].includes(d.timeoutAct)) errors.push('Yanıt gelmezse yapılacak işi seçin.');
    if (d.timeoutAct === 'run' && ACTION_CATALOG[d.act].risk === 'up') errors.push('Riski artıran işte yanıt gelmezse iş yapılamaz. "Yapma" seçin.');
    if (d.timeoutMin !== undefined && d.timeoutMin !== null && !(Number.isInteger(d.timeoutMin) && d.timeoutMin >= 1 && d.timeoutMin <= 1440)) errors.push('Bekleme süresi 1 ile 1440 dakika arasında tam sayı olmalı.');
  }
  if (!treeShapeOk(d.tree)) return errors.concat('Koşul ağacı geçersiz.');
  const hasCore = d.custom ? !!(ACTION_CATALOG[d.act] && ACTION_CATALOG[d.act].risk === 'up') : !!(base.core && base.core.length);
  const leaves = treeLeaves(d.tree);
  if (!leaves.length && !hasCore) errors.push('En az bir koşul ekleyin.');
  if (!treeGroupsOk(d.tree, hasCore)) errors.push('Boş grup kalmasın. Boş grubu silin ya da içine koşul ekleyin.');
  if (treeDepth(d.tree) > TREE_MAX_DEPTH) errors.push('Koşul ağacı en çok ' + TREE_MAX_DEPTH + ' katman olabilir.');
  const parts = treeParts(d.tree);
  if (parts > TREE_MAX_PARTS) errors.push('Koşul ağacı en çok ' + TREE_MAX_PARTS + ' parça olabilir. Şu an ' + parts + ' parça var. Gruplar da parça sayılır.');
  const ev = d.custom ? d.events[0] : base.events[0];
  const known = d.custom ? factsForEvent(ev) : null;
  const selfId = d.id;
  leaves.forEach(l => {
    if (l.ref) {
      const rr = ruleById(l.ref, s);
      if (!rr) { errors.push(l.ref + ' kuralı bulunamadı.'); return; }
      if (l.ref === selfId) { errors.push('Kural kendine bağlanamaz.'); return; }
      if (refCycle(s, selfId, [l.ref])) { errors.push(l.ref + ' bağlantısı döngü kurar. Bağlantı zinciri bu kurala geri dönüyor.'); return; }
      if (known) { const miss = treeLeaves(ruleTree(s, rr, rr.events[0])).filter(x => x.field && !known.includes(x.field)).map(x => FACTS[x.field] ? FACTS[x.field][0] : x.field);
        if (miss.length) errors.push(l.ref + ' kuralının "' + miss[0] + '" bilgisi bu olayda gelmez. Bağlantının sonucu hep "Bilinmiyor" olur.'); }
      return;
    }
    const f = FACTS[l.field];
    if (!f) { errors.push('Bir koşulda bilgi seçilmedi.'); return; }
    if (known && !known.includes(l.field)) errors.push('"' + f[0] + '" bilgisi bu olayda gelmez. Sonuç hep "Bilinmiyor" olur.');
    if (!OPS_FOR(l.field).includes(l.op)) errors.push('"' + f[0] + '" için karşılaştırma geçersiz.');
    const v = l.value;
    if (f[1] === 'bool') { if (typeof v !== 'boolean') errors.push('"' + f[0] + '" için evet ya da hayır seçin.'); }
    else if (v && typeof v === 'object') {
      if (!PARAM_BY_KEY[v.param]) errors.push('"' + f[0] + '" için geçerli bir ayar seçin.');
      else if (PARAM_BY_KEY[v.param].unit !== f[1]) errors.push('"' + f[0] + '" için seçilen ayarın birimi uymuyor. Aynı birimde bir ayar seçin.');
    }
    else if (typeof v !== 'number' || !Number.isFinite(v)) errors.push('"' + f[0] + '" için bir sayı yazın.');
  });
  return [...new Set(errors)];
}
/* Ağacı aynı biçime getirir. Tek çocuklu grup açılır. İki DEĞİL birbirini götürür. */
function normTree(n) {
  if (n.not) { const k = normTree(n.not); return k.not ? k.not : { not: k }; }
  const kids = n.all || n.any;
  if (kids) { const m = kids.map(normTree); return m.length === 1 ? m[0] : n.all ? { all: m } : { any: m }; }
  return n;
}
const sameTree = (a, b) => JSON.stringify(normTree(a)) === JSON.stringify(normTree(b));
/* Her yolda aynı denetim: kaydetme, risk ölçümü ve onay anı. */
function checkRuleDraft(s, d) {
  if (!d || typeof d.id !== 'string') return ['Kural taslağı geçersiz.'];
  if (d.custom) {
    const old = s.customRules.find(r => r.id === d.id);
    if (RULES.some(r => r.id === d.id)) return ['Bu kimlik hazır bir kurala ait.'];
    if (d.remove) { if (!old) return ['Silinecek kural bulunamadı.']; const by = ruleLinks(s, d.id).usedBy; return by.length ? ['Bu kurala bağlı kural var: ' + by.join(', ') + '. Önce bağlantıyı kaldırın.'] : []; }
    if (!d.isNew && !old) return ['Değiştirilecek kural bulunamadı.'];
    if (d.isNew && old) return ['Bu kimlik başka bir kurala ait.'];
  } else if (d.remove) return ['Hazır kural silinemez. Kuralı kapatabilirsiniz.'];
  return validateRule(s, d);
}
/* Değişiklik riski artırabilir mi? Kuşkulu durumda "evet" denir ve son onay istenir. */
function ruleChangeRisk(s, d) {
  const r = ruleChangeRiskBase(s, d);
  if (r === 'up' || d.remove) return r;
  // Yeni bir çelişki iki kuralı da susturur. Koruyan bir kural susabilir. Bu yüzden son onay istenir.
  const was = storedRuleDraft(s, d);
  const before = new Set(was ? ruleConflicts(s, was) : []);
  if (ruleConflicts(s, d).some(id => !before.has(id))) return 'up';
  // Engel kuralı sizin koruyan kuralınızın önüne geçer ve onu susturur. Yeni bir susturma son onay ister.
  const shadowed = x => (!x || !x.custom || x.enabled === false || x.level !== 'E' || !x.events ? []
    : allRules(s).filter(k => k.id !== x.id && ruleEnabled(s, k) && k.prio > 7.2 && isProtective(k) && k.events.some(e => x.events.includes(e))).map(k => k.id));
  const old = new Set(shadowed(was));
  return shadowed(d).some(id => !old.has(id)) ? 'up' : r;
}
function storedRuleDraft(s, d) {
  if (d.custom) { const old = s.customRules.find(r => r.id === d.id); return old && !d.isNew ? { ...old, custom: true } : null; }
  const base = RULES.find(r => r.id === d.id);
  return base ? { id: d.id, level: effLevel(s, base), enabled: ruleEnabled(s, base) } : null;
}
function ruleChangeRiskBase(s, d) {
  if (d.custom) {
    const old = s.customRules.find(r => r.id === d.id);
    if (d.remove) return old ? (ACTION_CATALOG[old.act].risk !== 'up' ? 'up' : 'down') : 'none';
    if (!old || d.isNew) return ACTION_CATALOG[d.act] && ACTION_CATALOG[d.act].risk === 'up' ? 'up' : 'down';
    const prot = ACTION_CATALOG[old.act].risk !== 'up';
    if (old.act !== d.act || (old.coin || null) !== (d.coin || null) || old.events[0] !== d.events[0] || !sameTree(old.tree, d.tree)) return 'up';
    const lr0 = levelRisk(prot, old.level, d.level, old.enabled !== false, d.enabled !== false);
    const tr = timeoutRisk(prot, old, d, s.params.tGeneric);
    const lr = lr0 === 'up' || tr === 'up' ? 'up' : lr0 === 'down' || tr === 'down' ? 'down' : 'none';
    return lr === 'none' && (d.name || '').trim() !== old.name ? 'down' : lr;
  }
  const base = RULES.find(r => r.id === d.id), ed = ruleEdit(s, d.id);
  if (!base || base.locked) return 'up';
  if (!sameTree(ruleUserTree(s, base, base.events[0]) || ALL(), d.tree)) return 'up';
  return levelRisk(!base.riskUp, ed.level ?? base.level, d.level, ed.enabled !== false, d.enabled !== false);
}
/* Yanıt gelmezse: koruyan kural işi yapmazsa ya da daha geç yaparsa risk artar. */
function timeoutRisk(prot, old, d, def) {
  const oa = old.timeoutAct || 'run', na = d.timeoutAct || 'run', om = old.timeoutMin || def, nm = d.timeoutMin || def;
  if (!prot) return oa === na && om === nm ? 'none' : 'down';
  if (oa !== na) return na === 'skip' ? 'up' : 'down';
  if (om === nm) return 'none';
  if (na === 'skip') return 'down';
  return nm > om ? 'up' : 'down';
}
function levelRisk(prot, oldLv, newLv, oldOn, newOn) {
  const rank = l => l === 'E' ? -1 : l;
  if (oldOn !== newOn) return (prot ? !newOn : newOn) ? 'up' : 'down';
  if (oldLv === newLv) return 'none';
  // Koruyan kural geç davranırsa risk artar. Risk açan kural erken davranırsa risk artar.
  return prot ? (rank(newLv) > rank(oldLv) ? 'up' : 'down') : (rank(newLv) < rank(oldLv) ? 'up' : 'down');
}
function ruleSummary(s, d) {
  if (d.remove) return 'Kural ' + d.id + ' silinecek.';
  const lv = LEVELS[d.level] || { name: '?' };
  const name = d.name || (ruleById(d.id, s) || {}).name || '';
  return 'Kural ' + d.id + ' (' + name + '): karar düzeyi "' + lv.name + '". ' + (d.enabled === false ? 'Kural kapalı olacak.' : 'Kural açık olacak.');
}
function applyRule(s, d, who) {
  const bad = checkRuleDraft(s, d);
  if (bad.length) { log(s, 'K15', 'Kural değişikliği uygulanmadı: ' + bad[0], 'IKA'); return; }
  if (d.custom) {
    const i = s.customRules.findIndex(r => r.id === d.id);
    if (d.remove) { if (i >= 0) s.customRules.splice(i, 1); }
    else { const clean = { id: d.id, name: d.name.trim(), events: [d.events[0]], tree: d.tree, level: d.level, act: d.act, coin: d.coin || null, enabled: d.enabled !== false };
      if (d.timeoutAct) clean.timeoutAct = d.timeoutAct; if (d.timeoutMin) clean.timeoutMin = d.timeoutMin;
      if (i >= 0) s.customRules[i] = clean; else s.customRules.push(clean); }
  } else s.ruleEdits[d.id] = { tree: d.tree, level: d.level, enabled: d.enabled !== false };
  s.rulesVersion++;
  log(s, 'K15', ruleSummary(s, d) + ' Kural sürümü ' + s.rulesVersion + ' oldu.', who);
}
function newRuleId(s) { return 'K' + (++s.ruleSeq); }
function submitRule(s, d, opts) {
  /* Motor canlı durumu doğrudan değiştirmez. Panel kendi kayıt yolunu "liveRule" ile verir.
     O yol taslağı durumun kopyasında işler ve bunu "copy" ile söyler. Yol yoksa kayıt reddedilir. */
  if (s.live && !(opts && opts.copy)) return typeof globalThis.IkaEngine.liveRule === 'function' ? globalThis.IkaEngine.liveRule(s, d) : { ok: false, msg: LIVE_READONLY };
  // Yeni kuralın kimliğini motor verir. Dışarıdan gelen kimlik kullanılmaz.
  if (d && d.custom && d.isNew) d = { ...d, id: 'K' + (s.ruleSeq + 1) };
  const errs = checkRuleDraft(s, d);
  if (errs.length) return { ok: false, msg: errs[0], errors: errs };
  const risk = ruleChangeRisk(s, d);
  if (risk === 'none') return { ok: false, msg: 'Değişiklik yok.' };
  if (d.custom && d.isNew) s.ruleSeq++;
  if (risk === 'up') {
    const before = s.queue.length;
    const r = evaluate(s, 'CONFIG_CHANGE', { changeCount: 1, riskUp: true, summary: ruleSummary(s, d), ruleDraft: JSON.parse(JSON.stringify(d)) });
    if (r.win !== 'K15' || s.queue.length === before) return { ok: false, id: d.id, msg: 'Son onay kuralı çalışmadı. Değişiklik uygulanmadı.' };
    return { ok: true, id: d.id, queued: true, msg: r.message };
  }
  applyRule(s, d, 'Siz');
  return { ok: true, id: d.id, queued: false, msg: 'Kural değişikliği hemen uygulandı. Riski artırmıyor.' };
}

/* ---------- 12b. Akıştan düzenleme ----------
   Olay o anki bilgiler ve ayarlarla yeniden oynatılır. Oynatma durumun kopyasında olur. Gerçek durum değişmez. */
function replayOn(c, res) {
  c.params = { ...res.params };
  const r = evaluate(c, res.ev, res.facts);
  return { st: c, res: r, x: explainDecision(c, r) };
}
function replayDecision(s, res) { return replayOn(structuredClone(s), res); }
function previewRuleChange(s, res, d) {
  if (d && d.custom && d.isNew) d = { ...d, id: 'K' + (s.ruleSeq + 1) };
  const errors = checkRuleDraft(s, d);
  if (errors.length) return { ok: false, errors };
  const c = structuredClone(s);
  if (d.custom && d.isNew) c.ruleSeq++;
  applyRule(c, d, 'Önizleme');
  return { ok: true, risk: ruleChangeRisk(s, d), ...replayOn(c, res) };
}

/* ---------- 12c. Çelişki uyarısı ----------
   Kaydetmeden önce: aynı olayı dinleyen, önceliği aynı, karar sahibi farklı başka açık kural var mı? */
function ruleConflicts(s, d) {
  if (!d || d.enabled === false) return [];
  const me = d.custom ? (ACTION_CATALOG[d.act] ? materialize(d) : null) : RULES.find(r => r.id === d.id);
  if (!me) return [];
  const evs = d.custom ? d.events : me.events;
  return allRules(s).filter(r => r.id !== d.id && ruleEnabled(s, r) && r.prio === me.prio && r.events.some(e => evs.includes(e)) && String(effLevel(s, r)) !== String(d.level)).map(r => r.id);
}

/* ---------- 12d. Tarayıcıda saklama ----------
   Kurallar dışa aktarılır. Geri yüklerken her kural yeniden denetlenir. Bozuk, kilitli ya da hazır kimlikli kayıt atılır. */
function exportRules(s) {
  return JSON.parse(JSON.stringify({ v: 1, ruleSeq: s.ruleSeq, rulesVersion: s.rulesVersion, customRules: s.customRules, ruleEdits: s.ruleEdits }));
}
function importRules(s, data) {
  if (!data || typeof data !== 'object' || data.v !== 1 || !Array.isArray(data.customRules) || !data.ruleEdits || typeof data.ruleEdits !== 'object') return { ok: false, dropped: 0 };
  let dropped = 0; const seen = new Set();
  const valid = d => { try { return validateRule(s, d, { load: true }).length === 0; } catch (e) { return false; } };
  // Eski kayıttaki uzun ad kısaltılır. Kural bu yüzden kaybolmaz.
  const clip = d => (d && typeof d === 'object' && typeof d.name === 'string' && d.name.trim().length > NAME_MAX ? { ...d, name: d.name.trim().slice(0, NAME_MAX) } : d);
  data = { ...data, customRules: data.customRules.map(clip) };
  // Bir kural sonra gelen kurala bağlı olabilir. Bu yüzden ilerleme durana kadar birkaç tur denenir.
  let rest = data.customRules.slice(), progress = true;
  while (rest.length && progress) {
    progress = false; const next = [];
    for (const d of rest) {
      const ok = !!d && typeof d === 'object' && typeof d.id === 'string' && /^K\d+$/.test(d.id) && !RULES.some(r => r.id === d.id) && !seen.has(d.id) &&
        valid({ ...d, custom: true });
      if (!ok) { next.push(d); continue; }
      seen.add(d.id); progress = true;
      const rec = { id: d.id, name: String(d.name).trim(), events: [d.events[0]], tree: d.tree, level: d.level, act: d.act, coin: d.coin || null, enabled: d.enabled !== false };
      if (d.timeoutAct) rec.timeoutAct = d.timeoutAct; if (d.timeoutMin) rec.timeoutMin = d.timeoutMin;
      s.customRules.push(rec);
    }
    rest = next;
  }
  dropped += rest.length;
  for (const [id, ed] of Object.entries(data.ruleEdits)) {
    const base = RULES.find(r => r.id === id);
    if (!base || base.locked || !ed || typeof ed !== 'object') { dropped++; continue; }
    const d = { id, tree: ed.tree || ruleUserTree(s, base, base.events[0]) || ALL(), level: ed.level ?? base.level, enabled: ed.enabled !== false };
    if (!valid(d)) { dropped++; continue; }
    s.ruleEdits[id] = { tree: ed.tree || undefined, level: d.level, enabled: d.enabled };
    if (!ed.tree) delete s.ruleEdits[id].tree;
  }
  const maxId = Math.max(0, ...s.customRules.map(r => idNum(r.id)));
  s.ruleSeq = Math.max(s.ruleSeq, Number.isFinite(+data.ruleSeq) ? +data.ruleSeq : 0, maxId);
  s.rulesVersion = Math.max(s.rulesVersion, Number.isFinite(+data.rulesVersion) ? +data.rulesVersion : 0);
  return { ok: true, dropped, loaded: s.customRules.length + Object.keys(s.ruleEdits).length };
}

/* ---------- 13. Geçiş kapıları ---------- */
/* Örnek panelde hiçbir test çalıştırılmadı. Kapılar bu yüzden "Çalıştırılmadı" görünür.
   Test gerçekten yapılınca sonucu ve kanıtı buraya yazılır. Sahte ilerleme gösterilmez. */
const STRATEGY_TESTED = false;
const GATES = [
  ['no', 'Geçmiş test', 'Çalıştırılmadı. Son 3 yıl komisyon ve kayma dahil denenecek.'],
  ['no', 'Sızıntı testi', 'Çalıştırılmadı. Freqtrade "lookahead-analysis" ile denenecek.'],
  ['no', 'Zor koşul testi', 'Çalıştırılmadı. Komisyon iki katına çıkarılarak denenecek.'],
  ['no', 'Görülmemiş dönem testi', 'Çalıştırılmadı. Son 6 ay testten ayrı tutulacak.'],
  ['no', 'Kesinti denemesi', 'Çalıştırılmadı. Freqtrade yeniden başlatılarak denenecek.'],
  ['no', 'Bütçe kararı', 'Gerçek para tutarını siz belirlemediniz.'],
];

/* ---------- 14. Olay örnekleri ----------
   Her örnek durumu değiştirir. Sonra olayı motora verir. */
const SIMS = [
  { group: 'Sistem sorunları', key: 'stop_missing', label: () => 'BTC koruyucu emri kayboldu',
    run: s => { const c = findCoin(s, 'BTC'); if (!c.trade) return 'BTC için açık işlem yok.'; return evaluate(s, 'STOP_MISSING', { coin: 'BTC', positionOpen: true, stopMissingSec: 75 }).message; } },
  { group: 'Sistem sorunları', key: 'ft_silent', label: s => 'Freqtrade ' + (s.params.ftSilent + 1) + ' dakikadır yanıt vermiyor',
    run: s => { s.health.ft = 'bad'; s.health.ftLast = (s.params.ftSilent + 1) * 60; return evaluate(s, 'FT_SILENT').message; } },
  { group: 'Sistem sorunları', key: 'exch_down', label: () => 'Binance bağlantısı koptu',
    run: s => { s.health.exch = 'bad'; return evaluate(s, 'EXCH_DOWN', { exchDownMin: 2 }).message; } },
  { group: 'Sistem sorunları', key: 'data_stale', label: s => 'Fiyat verisi ' + (s.params.quoteMax * 4) + ' saniye eski',
    run: s => { s.quoteAge = s.params.quoteMax * 4; return evaluate(s, 'DATA_STALE').message; } },
  { group: 'Sistem sorunları', key: 'key_lost', label: () => 'Borsa anahtarı çalışmıyor',
    run: s => { s.health.key = 'bad'; return evaluate(s, 'KEY_ERROR').message; } },
  { group: 'Sistem sorunları', key: 'balance', label: () => 'Bakiye uyuşmuyor',
    run: s => { s.balanceDiff = r2(s.params.balanceDiff + 0.14); return evaluate(s, 'BALANCE_DIFF').message; } },
  { group: 'Sistem sorunları', key: 'external', label: () => 'Dışarıdan işlem yapıldı',
    run: s => evaluate(s, 'EXTERNAL_TRADE', { byIka: false }).message },
  { group: 'Sistem sorunları', key: 'usdt', label: s => 'USDT ' + nf(s.params.usdtFloor, 3) + ' doların altına indi',
    run: s => { s.usdtPrice = Math.round((s.params.usdtFloor - 0.01) * 1000) / 1000; return evaluate(s, 'USDT_DEPEG').message; } },
  { group: 'Sistem sorunları', key: 'recovered', label: () => 'Bağlantı ve fiyat verisi düzeldi',
    run: s => { s.health.exch = 'ok'; s.quoteAge = 2; return evaluate(s, 'RECOVERED').message; } },

  { group: 'Piyasa ve kayıp', key: 'day_loss', label: s => 'Günlük kayıp yüzde ' + nf(s.params.dayLoss) + '\'ye ulaştı',
    run: s => { s.dayLossPct = r2(s.params.dayLoss + 0.05); return evaluate(s, 'DAY_LOSS').message; } },
  { group: 'Piyasa ve kayıp', key: 'drawdown', label: s => 'Tepeden düşüş yüzde ' + nf(s.params.drawdown) + '\'a ulaştı',
    run: s => { s.ddPct = r2(s.params.drawdown + 0.2); return evaluate(s, 'DRAWDOWN').message; } },
  { group: 'Piyasa ve kayıp', key: 'protection', label: () => 'Freqtrade SOL için korumayı tetikledi',
    run: s => evaluate(s, 'PROTECTION', { coin: 'SOL', protectionActive: true }).message },
  { group: 'Piyasa ve kayıp', key: 'delist', label: () => 'Binance LINK\'i listeden çıkaracak',
    run: s => { const c = findCoin(s, 'LINK'); if (c.out) return 'LINK zaten listede değil.'; if (c.value <= 0 && !c.trade) return 'LINK portföyde yok. Kural gerekmedi.'; return evaluate(s, 'DELIST', { coin: 'LINK', coinHeld: c.value > 0 || !!c.trade, delistAnnounced: true }).message; } },
  { group: 'Piyasa ve kayıp', key: 'bad_fill', label: () => 'SOL satışı beklenenden kötü oldu',
    run: s => { const c = findCoin(s, 'SOL'); if (!c.trade) return 'SOL için açık işlem yok.'; systemSell(s, c, 'K12', null, 'Koruyucu satış çalıştı. Kayıp plandan büyük oldu.'); return evaluate(s, 'BAD_FILL', { coin: 'SOL', lossRatio: 1.8, realizedSlipPct: 1.2 }).message; } },
  { group: 'Piyasa ve kayıp', key: 'over_cap', label: () => 'ETH payı sınırı aştı',
    run: s => { const c = findCoin(s, 'ETH'); if (!c.trade) return 'ETH için açık işlem yok.'; const eq = total(s), add = r2(eq * (c.cap + 2.9) / 100 - c.value); c.value = r2(c.value + add); s.cash = r2(s.cash - add); return evaluate(s, 'OVER_CAP', { coin: 'ETH', overBy: 2.9 }).message; } },

  { group: 'Alım', key: 'entry_ok', label: () => 'LTC için alım sinyali geldi',
    run: s => evaluate(s, 'ENTRY_SIGNAL', entryFacts(s, 'LTC', 98.4, 6, 1.6)).message },
  { group: 'Alım', key: 'entry_dayloss', label: s => 'Günlük kayıp yüzde ' + nf(s.params.dayLoss) + ' iken LTC sinyali geldi',
    run: s => { s.dayLossPct = r2(s.params.dayLoss + 0.1); return evaluate(s, 'ENTRY_SIGNAL', entryFacts(s, 'LTC', 98.4, 6, 1.6)).message; } },
  { group: 'Alım', key: 'entry_lowvol', label: () => 'LTC sinyali geldi ama hacim düşük',
    run: s => evaluate(s, 'ENTRY_SIGNAL', entryFacts(s, 'LTC', 98.4, 6, 0.8)).message },
  { group: 'Alım', key: 'entry_nodata', label: () => 'AVAX sinyali geldi ama fiyat verisi yok',
    run: s => { s.quoteAge = null; return evaluate(s, 'ENTRY_SIGNAL', entryFacts(s, 'AVAX', 41.2, 5, 1.4)).message; } },
  { group: 'Alım', key: 'entry_cancel', label: s => 'AVAX alım emri ' + s.params.cancelCount + ' kez gerçekleşmedi',
    run: s => evaluate(s, 'ENTRY_CANCEL', { coin: 'AVAX', cancelCount: s.params.cancelCount, entryFailStreak: s.params.cancelCount }).message },
  { group: 'Alım', key: 'candidate', label: () => 'Yeni coin adayı bulundu',
    run: s => { if (s.queue.some(q => q.ruleId === 'K14') || findCoin(s, 'ADA')) return 'Bekleyen ya da onaylı aday zaten var.'; return evaluate(s, 'NEW_COIN', { ageDays: 420, spreadPct: 0.08, coinEligible: true }).message; } },

  { group: 'Emir ve kayıt', key: 'order_unknown', label: () => 'IKA\'nın emrine borsa yanıt vermedi',
    run: s => { const c = findCoin(s, 'ETH'); if (!c.trade || c.pending) return 'ETH için uygun işlem yok.'; const o = placeOrder(s, { coin: 'ETH', side: 'sell', amount: r2(c.value * 0.25), by: 'IKA', kind: 'part' }); o.status = 'unknown'; return evaluate(s, 'ORDER_UNKNOWN', { order: o.id }).message; } },
  { group: 'Emir ve kayıt', key: 'delete_record', label: () => 'Bir işlem kaydı silinmek istendi',
    run: s => evaluate(s, 'DELETE_RECORD', { deleteRecord: true }).message },
];
/* Alım sinyali için gerçekler: tutar kayıp bütçesine göre hesaplanır. */
/* Binance'in en küçük emir tutarı. Örnek değerdir. Gerçek değer her parite için borsadan okunur. */
const MIN_NOTIONAL = 5, SAMPLE_SLIP_PCT = 0.05, PENDING_STATUS = ['open', 'partial', 'unknown'];
function entryFacts(s, coinId, price, stopDistPct, volRatio) {
  const c = findCoin(s, coinId), eq = total(s), p = s.params;
  const byRisk = eq * p.tradeRisk / 100 / (stopDistPct / 100);
  const capRoom = eq * c.cap / 100 - c.value;
  const stake = r2(Math.max(0, Math.min(byRisk, capRoom, s.cash - eq * p.minCash / 100)));
  return {
    coin: coinId, price, stake, stopDistPct, volRatio,
    coinAllowed: !c.lock && !c.out && !c.pending && !c.trade, capRoomPct: r2((capRoom - stake) / eq * 100),
    cashAfterPct: r2((s.cash - stake) / eq * 100), tradeRiskPct: r2(stake * stopDistPct / 100 / eq * 100),
    openRiskPct: r2(openRiskPct(s) + stake * stopDistPct / 100 / eq * 100),
    coinAfterPct: r2((c.value + stake) / eq * 100), expectedSlipPct: SAMPLE_SLIP_PCT,
    minNotionalOk: stake >= MIN_NOTIONAL, marketActive: !c.out,
    orderPending: s.orders.some(o => o.coin === coinId && PENDING_STATUS.includes(o.status)),
  };
}

/* ---------- 15. Kullanıcının satışları ----------
   Satış emri açılır. Bakiye borsa yanıtına kadar değişmez. */
function userSell(s, coinId, kind) {
  const c = findCoin(s, coinId);
  if (!c || c.value <= 0) return { ok: false, msg: 'Satılacak tutar yok.' };
  if (c.pending) return { ok: false, msg: 'Bu coin için bekleyen emir var.' };
  if (kind === 'full') { lockCoin(c, 'user'); c.cap = 0; s.pv++; }
  const o = placeOrder(s, { coin: c.id, side: 'sell', amount: kind === 'half' ? r2(c.value / 2) : c.value, by: 'Siz', kind });
  log(s, 'K17', c.id + ' satış emri ' + o.id + ' gönderildi: ' + money(o.amount) + '. Borsa kabul etti. Bakiye henüz değişmedi.', 'Siz');
  return { ok: true, order: o };
}
/* Motoru durdurmak koruyucu satışların izlenmesini de durdurur.
   Bu yüzden açık işlem ya da bekleyen emir varken motor durdurulamaz. */
function stopEngineBlock(s) {
  if (s.halted) return 'IKA zaten durmuş.';
  const open = s.coins.filter(c => c.value > 0 || c.trade).map(c => c.id);
  const pending = s.orders.filter(o => ['open', 'partial', 'unknown'].includes(o.status)).map(o => o.id);
  if (open.length) return 'Açık işlem var: ' + open.join(', ') + '. Motor durursa koruyucu satışlar izlenmez. Önce işlemleri kapatın.';
  if (pending.length) return 'Bekleyen emir var: ' + pending.join(', ') + '. Önce emirlerin sonucunu alın.';
  return null;
}
function stopEngine(s) {
  const why = stopEngineBlock(s); if (why) return { ok: false, msg: why };
  s.halted = true; setBot(s, 'stopped', 'Siz motoru durdurdunuz.', 'user', 'user-engine');
  log(s, '-', 'Motor durduruldu. Açık işlem ve emir yoktu. Yeniden başlatma kararını siz verirsiniz.', 'Siz');
  return { ok: true, msg: 'Motor durdu. Açık işlem ve bekleyen emir yoktu.' };
}
/* Kural kopyası: yeni kural taslağıdır. Kaydetme yine her denetimden geçer. */
function copyRuleDraft(s, id) {
  const r = ruleById(id, s);
  if (!r || r.locked || !CUSTOM_EVENTS.includes(r.events[0])) return null;
  const ev = r.events[0], base = { custom: true, isNew: true, id: 'K' + (s.ruleSeq + 1), name: r.name + ' (kopya)', events: [ev], enabled: true };
  if (r.custom) return { ...base, tree: JSON.parse(JSON.stringify(r.tree)), level: r.level, act: r.act, coin: r.coin || null, ...(r.timeoutAct ? { timeoutAct: r.timeoutAct } : {}), ...(r.timeoutMin ? { timeoutMin: r.timeoutMin } : {}) };
  // Hazır kuralın işi kendi kural kataloğunda yoktur. İşi siz seçersiniz. Temel koşullar sıradan koşul olarak gelir.
  const lv = effLevel(s, r);
  const user = ruleUserTree(s, r, ev), kids = [...ruleCore(r), ...(!user ? [] : user.all ? user.all : [user])];
  return { ...base, tree: JSON.parse(JSON.stringify(kids.length === 1 ? kids[0] : ALL(...kids))), level: typeof lv === 'number' ? lv : 1, act: null, coin: null };
}
function sellAll(s) {
  s.coins.filter(c => c.value > 0 && !c.pending).forEach(c => { const o = placeOrder(s, { coin: c.id, side: 'sell', amount: c.value, by: 'Siz', kind: 'all' }); log(s, 'K05', c.id + ' için satış emri ' + o.id + ' gönderildi.', 'Siz'); });
  s.halted = true; setBot(s, 'stopped', 'Siz acil satış istediniz.', 'user', 'user-all');
  log(s, 'K05', 'Bot durduruldu: "/stop". Satış emirleri borsada.', 'Siz');
}
/* Borsa yanıtı. Örnekte siz seçersiniz. */
function exchangeReply(s, orderId, reply) {
  const o = s.orders.find(x => x.id === orderId);
  if (!o || !['open', 'partial', 'unknown'].includes(o.status)) return 'Bu emir artık açık değil.';
  if (reply === 'partial') {
    if (o.status === 'unknown') return 'Önce emri borsadan sorgulayın.';
    const ratio = Math.min(1, (o.filled / o.amount) + 0.5);
    applyFill(s, o, ratio); settle(s, o, ratio >= 1 ? 'filled' : 'partial');
    return evaluate(s, 'PARTIAL_FILL', { order: o.id, filledPct: r2(o.filled / o.amount * 100) }).message;
  }
  if (reply === 'fill') { if (o.status === 'unknown') return 'Önce emri borsadan sorgulayın.'; applyFill(s, o, 1); settle(s, o, 'filled'); log(s, 'K17', 'Emir ' + o.id + ' tamamlandı. Gerçekleşen tutar bakiyeye işlendi.', 'Olay'); return 'Emir tamamlandı.'; }
  if (reply === 'cancel') { if (o.status === 'unknown') return 'Önce emri borsadan sorgulayın.'; settle(s, o, 'cancelled'); log(s, 'K17', 'Emir ' + o.id + ' iptal oldu. Gerçekleşen kısım korundu.', 'Olay'); return 'Kalan kısım iptal oldu.'; }
  if (reply === 'unknown') { o.status = 'unknown'; return evaluate(s, 'ORDER_UNKNOWN', { order: o.id }).message; }
  if (reply === 'query') {
    if (o.status !== 'unknown') return 'Bu emrin sonucu zaten biliniyor.';
    applyFill(s, o, 1); settle(s, o, 'filled');
    log(s, 'K20', 'Emir ' + o.id + ' borsadan sorgulandı. Emir tamamlanmış. Bakiye düzeltildi.', 'IKA');
    if (o.coin === 'ETH' && o.by === 'IKA') { const c = findCoin(s, 'ETH'); c.why = 'İşlem açık. Payın bir kısmı satıldı.'; }
    return evaluate(s, 'RECOVERED').message;
  }
  return 'Bilinmeyen yanıt.';
}

globalThis.IkaEngine = {
  LEVELS, LEVEL_ORDER, PARAMS, PARAM_BY_KEY, RULES, EVENTS, RISK_EVENTS, FACTS, GATES, SIMS, ORDER_STATUS, HEALTH_NAMES,
  initialState, defaultParams, total, findCoin, activeCoins, openRiskPct, problems, cond, evaluate, ruleById,
  F, ALL, ANY, NOT, P, REF, ruleLinks, expandRefs, treeRefs, BASE_FACTS, EVENT_FACTS, factsForEvent, ACTION_CATALOG, CUSTOM_EVENTS, OPS, OPS_FOR, OPS_LIST: OPS, NAME_MAX,
  allowedLevels, effLevel, ruleEnabled, ruleTree, allRules, validateRule, checkRuleDraft, explainDecision, previewRuleChange, replayDecision, ruleCore, ruleUserTree, ruleConflicts, exportRules, importRules, materializeDraft: materialize, TREE_MAX_DEPTH, TREE_MAX_PARTS, treeParts, treeDepth, failingParts, unknownParts, ruleChangeRisk, submitRule, newRuleId, isProtective, baseFacts,
  openProblems, resolve, safeOption, approvalCheck, validateDraft, submitDraft, capFacts, entryFacts, userSell, sellAll, exchangeReply, redeliver, stopEngine, stopEngineBlock, copyRuleDraft, STRATEGY_TESTED,
  setBot, clearStops, lockCoin, unlockCoin, log, systemSell, ask, factValue, leafText, unitText, nf, money, r2, FEE, ruleTimeout,
};
