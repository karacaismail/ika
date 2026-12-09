/* Canlı veri: Freqtrade'in cevabı panelin durumuna çevrilir.
   Panel yalnız IKA'nın payını gösterir. Hesaptaki öteki para gösterilmez.
   Panelin kendi kayıtları korunur: coin sınırları, olay kaydı, kararlar ve kurallar. */
const NAMES = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', LINK: 'Chainlink', LTC: 'Litecoin', AVAX: 'Avalanche', BNB: 'BNB', XRP: 'XRP', ADA: 'Cardano', DOGE: 'Dogecoin', DOT: 'Polkadot', TRX: 'TRON' };
const r2 = n => Math.round(n * 100) / 100, r1 = n => Math.round(n * 10) / 10;
const clock = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

/* Canlı bağlantıda çalışan işler. Bu işler yalnız okur ya da yalnız ekranı değiştirir.
   Listede olmayan her iş kapalıdır. Yeni eklenen iş de kendiliğinden kapalıdır.
   Bir iş Freqtrade'e bağlanınca bu listeye eklenir. */
export const LIVE_ALLOWED = new Set(['sell', 'acil', 'acil-pick', 'filter', 'hist-tab', 'dec-tab', 'rule-who', 'fiyat-coin', 'coin-menu', 'rule-menu', 'csv', 'dlg-close', 'open-topic', 'pack-retry', 'baglan', 'baglanti-kes',
  // Sınır ve ayar panelin kendi kaydıdır. Bu düğmeler pencere açar ya da formu değiştirir.
  // Kural panelin kendi kaydıdır. Düzenleme düğmeleri pencere açar. Kaydı motor "liveRule" yoluna verir.
  'rule-dialog', 'edit-visual', 'rule-copy', 'cs-open', 'cs-pick', 'r-op', 'r-neg', 'r-bool', 'r-add-leaf', 'r-add-group', 'r-del', 'r-level', 'r-act', 'r-enabled', 'r-save', 'r-remove',
  'rule-level', 'rule-level-clear', 'durum-odak', 'raise', 'focus-param', 'defaults', 'draft-reset', 'draft-review', 'draft-save', 'yedek-al', 'yedek-yukle', 'yedek-onay', 'nobet-gonder', 'nobet-coin-cikar',
  // Vaka işleri nöbetçiye gider. Bu işler Freqtrade'e komut göndermez.
  'vaka-is', 'vaka-baska', 'vaka-sec', 'vaka-gonder',
  // "Özet" sayfasının dönem ve görünüm seçimi yalnız ekranı değiştirir.
  'ozet-donem', 'ozet-gorunum']);
export const liveBlocked = (model, act) => !!model.live && !LIVE_ALLOWED.has(act);
/* Canlı bağlantıda Freqtrade'e komut gönderen işler. Bu işler örnek veriyi değiştirmez. */
export const LIVE_COMMANDS = new Set(['karar', 'canli-onay', 'sell-go', 'acil-ok', 'acil-do', 'acil-go', 'lock', 'unlock', 'resume', 'lower', 'lower-go', 'raise-go', 'kara-al', 'kara-cikar', 'ayar-okut']);
export const PANEL_LOCK = 'IKA paneli';
/* Kuralın koyduğu kilidin nedeni. Panel bu kilidi kendi kilidi sayar ve kuralın adını bilir. */
export const RULE_LOCK = 'IKA kuralı ';
const lockKey = l => (l.reason === PANEL_LOCK ? 'user' : typeof l.reason === 'string' && l.reason.startsWith(RULE_LOCK) ? l.reason.slice(RULE_LOCK.length) : 'ft');
const LOCK_DAYS = 365;
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const num = x => typeof x === 'number' && Number.isFinite(x);
const obj = x => (x && typeof x === 'object' ? x : {});

export const CLOSED_MAX = 50;
export const DAYS_MAX = 28, TRADES_LIMIT = 500;
// Dış gözün bilgisi bu süreden eskiyse kullanılmaz.
export const DIS_MAX_MS = 180000;
// Cüzdan işlemin son değişiminden en az bu kadar sonra okunmuş olmalıdır.
const WALLET_LAG_MS = 10000;
// Cüzdandaki eksik bu kadar sürerse bakiye farkı sayılır.
const SHORT_WAIT_MS = 180000;
// Borsadaki satış bu kadar eskiyince Freqtrade'in emirleriyle karşılaştırılır.
const FILL_WAIT_MS = 60000;
const two = n => String(n).padStart(2, '0');
const whenText = ms => { const d = new Date(ms); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()); };
const baseOf = t => (typeof t.base_currency === 'string' && t.base_currency ? t.base_currency : typeof t.pair === 'string' ? t.pair.split('/')[0] : '');

export function applyLive(E, s, snap) {
  const config = obj(snap.config), health = obj(snap.health), balance = obj(snap.balance), whitelist = obj(snap.whitelist), locks = obj(snap.locks), profit = obj(snap.profit), daily = obj(snap.daily);
  const status = Array.isArray(snap.status) ? snap.status : [];
  const stake = balance.stake || config.stake_currency || 'USDT';
  const prev = new Map(s.live ? s.coins.map(c => [c.id, c]) : []);
  // Listeden çıkan coinin sınırı unutulmaz. Coin geri gelirse aynı sınırla gelir.
  s.capMemo = { ...(s.capMemo || {}), ...Object.fromEntries([...prev].map(([k, c]) => [k, c.cap])) };
  const capOf = id => (s.capMemo[id] != null ? Math.min(s.capMemo[id], s.params.maxCoin) : s.params.maxCoin);
  const open = status.filter(t => t && t.is_open !== false && t.base_currency);
  const ids = [...new Set([...(whitelist.whitelist || []).filter(p => typeof p === 'string' && p.endsWith('/' + stake)).map(p => p.split('/')[0]), ...open.map(t => t.base_currency)])];
  const activeLocks = (locks.locks || []).filter(l => l.active !== false);
  const orders = [];
  // Dolmadan kaybolan alım emri sayılır. K10 kuralı bu sayıya bakar. Sayı son 24 saati kapsar.
  const oldOrders = new Map(s.live ? s.orders.map(o => [o.id, o]) : []);
  const cancelLog = {}, since = {}, oldSince = s.live && s.tradeSince ? s.tradeSince : {};
  for (const [k, v] of Object.entries(s.live && s.cancelLog ? s.cancelLog : {})) { const a = v.filter(x => x > snap.at - 86400000); if (a.length) cancelLog[k] = a; }
  const soe = config.stoploss_on_exchange === true;
  // İki okuma arasında uzun süre geçtiyse eski sayaçlar sürmez.
  const gap = staleGap(s, snap.at);

  s.coins = ids.map(id => {
    const t = open.find(x => x.base_currency === id) || null, old = prev.get(id);
    const list = t ? t.orders || [] : [];
    const waits = list.some(o => o.is_open && o.ft_order_side !== 'stoploss');
    // Koruyucu emrin durumu üç türdür: borsada (true), borsada yok (false), bilinmiyor (null).
    // Freqtrade emri borsaya koymuyorsa ya da başka bir emir bekliyorsa emrin yokluğu sorun değildir.
    const onExch = !t ? false : list.some(o => o.ft_order_side === 'stoploss' && o.is_open) ? true : soe && !waits ? false : null;
    const mine = activeLocks.filter(l => l.pair === id + '/' + stake), own = mine.filter(l => lockKey(l) === 'user'), ruled = mine.filter(l => !['user', 'ft'].includes(lockKey(l)));
    const other = mine.find(l => lockKey(l) === 'ft') || activeLocks.find(l => l.pair === '*');
    const lock = own[0] || ruled[0] || other;
    // Kilitler kaynağına göre ayrı tutulur: siz, bir kural ya da Freqtrade.
    const lockMap = {}; for (const l of mine) (lockMap[lockKey(l)] = lockMap[lockKey(l)] || []).push(l.id);
    const miss = !!t && onExch === false;
    // Önceki okumada dolmamış bir alım emri vardı. Şimdi işlem de yok. Alım gerçekleşmemiştir.
    const po = old && old.pending ? oldOrders.get(old.pending) : null;
    if (!gap && old && old.trade && !t && po && po.side === 'buy' && po.status === 'open') (cancelLog[id] = cancelLog[id] || []).push(snap.at);
    let pending = null;
    for (const o of list) {
      if (!o.is_open || o.ft_order_side === 'stoploss') continue;
      const part = o.amount ? (o.filled || 0) / o.amount : 0;
      orders.push({ id: String(o.order_id), coin: id, side: o.ft_order_side, kind: '', amount: r2(o.cost), filled: r2(o.cost * part), fee: 0, status: part > 0 ? 'partial' : 'open', by: 'IKA', time: clock(o.order_timestamp || snap.at), live: true });
      pending = String(o.order_id);
    }
    // Okunamayan fiyat sıfır sayılmaz. Değer giriş fiyatıyla hesaplanır ve satır bunu söyler.
    const stale = !!t && !num(t.current_rate), rate = t ? (stale ? t.open_rate : t.current_rate) : 0;
    const c = {
      id, name: NAMES[id] || id, value: t && num(rate) && num(t.amount) ? r2(t.amount * rate) : 0, cap: old ? old.cap : capOf(id), out: false,
      lock: !!lock, locks: { ...(own.length ? { user: true } : {}), ...Object.fromEntries(ruled.map(l => [lockKey(l), true])), ...(other ? { ft: true } : {}) }, lockIds: own.map(l => l.id), lockMap,
      trade: t ? { id: t.trade_id, qty: t.amount, entry: t.open_rate, now: rate, stop: num(t.stop_loss_abs) ? t.stop_loss_abs : null, onExch, ...(stale ? { stale: true } : {}),
        // Koruyucu emrin ne zamandır borsada olmadığı. Kural bu süreye bakar.
        ...(miss ? { missSince: (!gap && old && old.trade && old.trade.id === t.trade_id && old.trade.missSince) || snap.at } : {}) } : null,
      why: t ? (onExch ? 'İşlem açık. Koruyucu satış emri borsada duruyor.' : onExch === false ? 'İşlem açık. Koruyucu satış emri borsada görünmüyor.' : soe ? 'İşlem açık. Bir emir borsada bekliyor.' : 'İşlem açık. Zarar sınırını Freqtrade kendisi izliyor.')
        : own.length ? 'Alımı siz dondurdunuz.' : ruled.length ? 'Alımı ' + lockKey(ruled[0]) + ' kuralı dondurdu.' : lock ? 'Alımı Freqtrade dondurdu.' + (lock.reason ? ' Neden: ' + lock.reason + '.' : '') : 'Alım yok. IKA alım sinyalini bekliyor.',
    };
    if (pending) c.pending = pending;
    // İşlemin miktarı en son ne zaman değişti? Cüzdan bu andan sonra okunduysa karşılaştırma yapılır.
    if (t) { const m = oldSince[id]; since[id] = !gap && m && m.id === t.trade_id && m.qty === t.amount ? m : { id: t.trade_id, qty: t.amount, at: snap.at }; }
    return c;
  });
  s.orders = orders;
  s.cancelLog = cancelLog; s.tradeSince = since;
  // Dış göz: borsanın durumu, USDT fiyatı ve listeden çıkarılacak coinler. Bu bilgiyi sunucudaki nöbetçi okur.
  // Bilgi yoksa ya da eskiyse değer boş kalır. Boş değer sorun sayılmaz ve olay doğurmaz.
  const dis = snap.dis && typeof snap.dis === 'object' && num(snap.dis.at) && Math.abs(snap.at - snap.dis.at) < DIS_MAX_MS ? snap.dis : null;
  s.ext = dis ? { exchUp: typeof dis.exchUp === 'boolean' ? dis.exchUp : null, exchDownMin: dis.exchUp === false && num(dis.exchDownMin) ? dis.exchDownMin : 0,
    usdt: num(dis.usdt) && dis.usdt > 0 ? dis.usdt : null, delist: Array.isArray(dis.delist) ? dis.delist.filter(x => typeof x === 'string' && /^[A-Z0-9]{2,15}$/.test(x)) : null } : null;
  if (s.ext && s.ext.usdt != null) s.usdtPrice = s.ext.usdt;
  // Yeni coin adayı. Nöbetçi adayı Binance'in herkese açık verisinden bulur.
  const ad = dis && dis.aday && typeof dis.aday === 'object' ? dis.aday : null;
  if (s.ext) s.ext.aday = ad && typeof ad.coin === 'string' && /^[A-Z0-9]{2,15}$/.test(ad.coin) && num(ad.ageDays) && num(ad.spreadPct) ? { coin: ad.coin, ageDays: ad.ageDays, spreadPct: ad.spreadPct } : null;
  // Anahtarlı bilgiler yalnız gerçek parada kullanılır. Sanal modda Freqtrade'in işlemleri borsada yoktur.
  const real = !!dis && config.dry_run === false;
  const keyOk = real && typeof dis.keyOk === 'boolean' ? dis.keyOk : null;
  const wallet = real && dis.wallet && typeof dis.wallet === 'object' && num(dis.walletAt) ? dis.wallet : null;
  // Bakiye farkı: borsa cüzdanındaki coin, açık işlemin miktarından ne kadar az? Fazla coin fark sayılmaz.
  // Bekleyen emir varken ya da cüzdan işlemden önce okunduysa fark ölçülmez.
  let balDiff = null;
  if (wallet) {
    let need = 0, short = 0, known = true;
    for (const c of s.coins) {
      if (!c.trade) continue;
      const m = since[c.id];
      if (c.pending || c.trade.stale || !num(c.trade.qty) || !m || !(dis.walletAt > m.at + WALLET_LAG_MS)) { known = false; break; }
      const have = num(wallet[c.id]) ? wallet[c.id] : 0;
      need += c.trade.qty * c.trade.now; short += Math.max(0, c.trade.qty - have) * c.trade.now;
    }
    if (known) balDiff = need > 0 ? r2(short / need * 100) : 0;
  }
  // Borsa koruyucu satışı yapar, Freqtrade bunu biraz sonra görür. O arada cüzdan eksik görünür.
  // Bu yüzden eksik ancak bir süre sürerse fark sayılır. O süre dolana kadar fark ölçülmedi kalır.
  const shortNow = balDiff != null && balDiff > s.params.balanceDiff;
  s.balShortSince = shortNow ? ((!gap && s.live && s.balShortSince) || snap.at) : null;
  if (shortNow && snap.at - s.balShortSince < SHORT_WAIT_MS) balDiff = null;
  s.balanceDiff = balDiff == null ? 0 : balDiff;
  // Borsadaki satışlar Freqtrade'in bildiği emirlerle karşılaştırılır. Kapanan işlemler okunamadıysa karşılaştırma yapılmaz.
  const tlAll = snap.trades && Array.isArray(snap.trades.trades) ? snap.trades.trades : null;
  // Yeni satış hemen karşılaştırılmaz. Freqtrade kendi emrini kayda birkaç saniye sonra yazabilir.
  const fills = real && Array.isArray(dis.fills) && tlAll ? dis.fills.filter(f => f && typeof f.id === 'string' && typeof f.orderId === 'string' && typeof f.coin === 'string' && num(f.time) && f.time < snap.at - FILL_WAIT_MS) : null;
  if (fills) {
    const mine = new Set();
    for (const t of [...status, ...tlAll]) for (const o of (t && Array.isArray(t.orders) ? t.orders : [])) if (o && o.order_id != null) mine.add(String(o.order_id));
    s.external = fills.filter(f => !mine.has(f.orderId)).map(f => ({ id: f.id, orderId: f.orderId, coin: f.coin, usdt: num(f.usdt) ? f.usdt : 0 }));
  } else s.external = null;

  const cur = (balance.currencies || []).find(x => x.currency === stake);
  // Botun payı bilinmiyorsa hesabın bütün parası gösterilmez.
  s.cashKnown = !!(cur && num(cur.bot_owned));
  // Nakit bilinmiyorsa panel coin payını hesaplamaz. Yanlış pay yanlış satış demektir.
  s.cash = s.cashKnown ? r2(cur.bot_owned) : 0;

  // Ölçülmeyen satır "na" olur. Panel o satır için "sorun yok" demez.
  const age = num(health.last_process_ts) ? Math.max(0, Math.round(snap.at / 1000 - health.last_process_ts)) : null;
  s.health = {
    // Durmuş Freqtrade'in döngüsü ilerlemez. Bu durumda yaş ölçülmez.
    ft: config.state === 'stopped' ? 'na' : age != null && age <= s.params.ftSilent * 60 ? 'ok' : 'bad', ftLast: age == null ? 0 : age,
    exch: !s.ext || s.ext.exchUp == null ? 'na' : s.ext.exchUp ? 'ok' : 'bad', stops: s.coins.some(c => c.trade && c.trade.onExch === false) ? 'bad' : !soe && s.coins.some(c => c.trade) ? 'na' : 'ok', balance: balDiff == null ? 'na' : balDiff > s.params.balanceDiff ? 'bad' : 'ok', usdt: !s.ext || s.ext.usdt == null ? 'na' : s.ext.usdt < s.params.usdtFloor ? 'bad' : 'ok', key: keyOk == null ? 'na' : keyOk ? 'ok' : 'bad',
  };
  // Verinin yaşı panelin son okumasından sayılır.
  s.quoteAge = 0;
  s.ddPct = r1((num(profit.current_drawdown) ? profit.current_drawdown : 0) * 100);
  const day = (Array.isArray(daily.data) ? daily.data : [])[0];
  s.dayLossPct = day && num(day.rel_profit) && day.rel_profit < 0 ? r1(-day.rel_profit * 100) : 0;
  // Bugün kapanan işlemlerin sonucu. Sunucu sayıyı vermezse değer boş kalır ve panel sıfır yazmaz.
  s.dayGain = day && num(day.abs_profit) ? { abs: r2(day.abs_profit), count: num(day.trade_count) ? day.trade_count : null } : null;
  // Son 28 günün günlük sonuçları. En yeni gün baştadır. Bir günün sayısı eksikse liste boş kalır.
  { const dl = Array.isArray(daily.data) ? daily.data.slice(0, DAYS_MAX) : [];
    s.days = dl.length && dl.every(d => d && num(d.abs_profit)) ? dl.map(d => ({ abs: r2(d.abs_profit), count: num(d.trade_count) ? d.trade_count : null })) : null; }

  // Kara liste ve Freqtrade'in kendi kilitleri. Okunamayan liste boş liste sayılmaz.
  s.blacklist = snap.blacklist && Array.isArray(snap.blacklist.blacklist) ? snap.blacklist.blacklist.filter(x => typeof x === 'string' && x) : null;
  s.ftLocks = activeLocks.filter(l => l && typeof l.pair === 'string' && lockKey(l) === 'ft')
    .map(l => ({ pair: l.pair, reason: typeof l.reason === 'string' ? l.reason : '', until: num(l.lock_end_timestamp) ? whenText(l.lock_end_timestamp) : '' }));
  // Kapanan işlemler ve sonuçlar. Sunucu vermezse değer null kalır. Panel sıfır yazmaz.
  const tl = snap.trades && Array.isArray(snap.trades.trades) ? snap.trades.trades : null;
  s.closed = tl ? tl.filter(t => t && typeof t === 'object' && t.is_open === false && num(t.close_profit_abs) && num(t.close_timestamp) && baseOf(t))
    .sort((a, b) => b.close_timestamp - a.close_timestamp).slice(0, CLOSED_MAX)
    .map(t => ({ id: t.trade_id, coin: baseOf(t), profit: r2(t.close_profit_abs), pct: num(t.close_profit) ? r2(t.close_profit * 100) : null, when: whenText(t.close_timestamp), reason: typeof t.exit_reason === 'string' ? t.exit_reason : '' })) : null;
  // Son 28 günde kapanan bütün işlemler. "Özet" sayfası coin sonuçlarını bu listeden hesaplar.
  { const from = Math.floor(snap.at / 86400000) * 86400000 - (DAYS_MAX - 1) * 86400000;
    const ok = tl ? tl.filter(t => t && typeof t === 'object' && t.is_open === false && num(t.close_profit_abs) && num(t.close_timestamp) && baseOf(t)) : null;
    s.closedAll = ok ? ok.filter(t => t.close_timestamp >= from).map(t => ({ coin: baseOf(t), profit: r2(t.close_profit_abs), at: t.close_timestamp })) : null;
    // Sunucu en çok 500 işlem verir. Liste doluysa ve en eski işlem dönemin içindeyse liste eksik olabilir.
    s.closedFull = ok ? !(tl.length >= TRADES_LIMIT && ok.every(t => t.close_timestamp >= from)) : null; }
  // Koruyucu satışla kapanan işlemler. Oran, gerçek kaybın planlanan kayba bölümüdür. K12 kuralı bu orana bakar.
  s.stopExits = tl ? tl.filter(t => t && t.is_open === false && (t.exit_reason === 'stop_loss' || t.exit_reason === 'stoploss_on_exchange') && num(t.close_profit) && t.close_profit < 0 && baseOf(t))
    .map(t => { const plan = Math.abs(num(t.initial_stop_loss_ratio) ? t.initial_stop_loss_ratio : num(t.stop_loss_ratio) ? t.stop_loss_ratio : 0);
      return { id: t.trade_id, coin: baseOf(t), ratio: plan > 0 ? r2(-t.close_profit / plan) : null, slip: plan > 0 ? r2((-t.close_profit - plan) * 100) : null }; }) : null;
  s.perf = Array.isArray(snap.performance) ? snap.performance.filter(p => p && typeof p.pair === 'string' && num(p.profit_abs))
    .map(p => ({ coin: p.pair.split('/')[0], profit: r2(p.profit_abs), count: num(p.count) ? p.count : null })).sort((a, b) => b.profit - a.profit) : null;
  const cnt = k => (num(profit[k]) ? profit[k] : null);
  s.profitSum = num(profit.profit_closed_coin) ? { closed: r2(profit.profit_closed_coin), count: cnt('closed_trade_count'), win: cnt('winning_trades'), loss: cnt('losing_trades') } : null;

  E.clearStops(s, x => x.src === 'ft');
  if (config.state === 'stopped') E.setBot(s, 'stopped', 'Freqtrade durdurulmuş.', 'ft', 'ft-state');
  else if (config.state && config.state !== 'running') E.setBot(s, 'stopentry', 'Freqtrade yeni alım yapmıyor.', 'ft', 'ft-state');

  s.live = true; s.ftState = config.state || '';
  // Olay kaydının saati gerçek saattir.
  { const d = new Date(snap.at); s.minute = d.getHours() * 60 + d.getMinutes(); s.dayText = d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  // Botun başlangıç parası. Okunamazsa boş kalır ve panel sayı uydurmaz.
  s.startCapital = num(balance.starting_capital) && balance.starting_capital > 0 ? r2(balance.starting_capital) : null;
  s.liveInfo = { exchange: config.exchange || '', dryRun: !!config.dry_run, strategy: config.strategy || '', version: config.version || '', stake, at: snap.at };
  return s;
}

/* Onaydan sonra satılacak tutar büyüdü mü? Küçük fiyat oynaması sayılmaz. */
export const grew = (now, shown) => !(now <= shown * 1.1 + 1);

/* İki okuma arasındaki süre bundan uzunsa panel arada olanı görmemiştir. Örneğin bilgisayar uyumuştur. */
export const STALE_GAP_MS = 20000;
export const staleGap = (s, at) => !!(s.live && s.liveInfo && at - s.liveInfo.at > STALE_GAP_MS);

/* Düğmenin Freqtrade komutu. İşlev yalnız planı kurar ve hiçbir istek göndermez.
   Sonuç üç türdür: "calls" gönderilecek istekleri taşır, "error" işin neden yapılmadığını söyler,
   "pass" işin yalnız pencere açtığını söyler.
   "confirm" taşıyan plan riski artırır. Panel o işi göndermeden önce onay ister. */
export function liveCommand(s, name, arg, now = Date.now()) {
  const stake = (s.liveInfo && s.liveInfo.stake) || 'USDT', stopped = s.ftState === 'stopped', open = s.coins.filter(c => c.trade);
  const call = (label, method, path, body, more) => ({ label, method, path, ...(body ? { body } : {}), ...more });
  // Eski Freqtrade sürümünde "/pause" yoktur. O sürümde aynı işi "/stopentry" yapar.
  const pause = () => call('yeni alımı durdurma', 'POST', '/pause', null, { alt: '/stopentry' });
  // Satış isteği borsayla konuşur ve uzun sürebilir. Bu yüzden süresi daha uzundur.
  const exit = (c, amount) => call(c.id + ' satışı', 'POST', '/forceexit', { tradeid: String(c.trade.id), ...(amount ? { amount } : {}) }, { timeout: 30000 });
  const STOPPED = 'Freqtrade durmuş. Durmuş sunucu satış yapamaz. Önce Freqtrade\'i başlatın.';
  const NOTE = ' Freqtrade yeniden başlarsa yeni alım yeniden açılır.';
  if (name === 'acil-do' && arg === 'all') return { pass: true };
  if (name === 'acil-ok' || name === 'acil-do' || name === 'acil-go') {
    const kind = name === 'acil-go' ? 'all' : arg;
    if (kind === 'entry') {
      if (s.bot !== 'running') return { error: 'Yeni alım zaten kapalı.' };
      return { calls: [pause()], mark: 'stop', done: 'Yeni alım durdu. Açık işlemler sürüyor.' + NOTE, log: 'Yeni alımlar durduruldu.' };
    }
    if (kind === 'all') {
      if (stopped) return { error: STOPPED };
      if (!open.length) return { calls: [pause()], mark: 'stop', done: 'Açık işlem yok. Yeni alım durdu.' + NOTE, log: 'Yeni alımlar durduruldu.' };
      // Her işlem ayrı satılır. Böylece sunucu reddettiği işlemi adıyla söyler.
      return { calls: [pause(), ...open.map(c => ({ ...exit(c), soft: true }))], mark: 'stop', done: 'Satış emirleri gönderildi. Yeni alım durdu.' + NOTE,
        log: 'Bütün coinler için satış emri gönderildi. Yeni alımlar durduruldu.' };
    }
    if (kind === 'engine') {
      if (stopped) return { error: 'Freqtrade zaten durmuş.' };
      if (open.length) return { error: 'Açık işlem var: ' + open.map(c => c.id).join(', ') + '. Önce işlemleri kapatın.' };
      return { precheck: 'idle', calls: [call('Freqtrade\'i durdurma', 'POST', '/stop')], mark: 'stop', done: 'Freqtrade durdu. Alım ve satım yapılmıyor.' + NOTE.replace('yeni alım yeniden açılır', 'yeniden çalışır'), log: 'Freqtrade durduruldu.' };
    }
    return { error: 'Bu seçenek tanınmıyor.' };
  }
  if (name === 'resume') {
    if (s.bot === 'running') return { error: 'Freqtrade zaten çalışıyor. Yeni alım açık.' };
    if (s.ftState === 'reload_config') return { error: 'Freqtrade ayarını yeniden okuyor. Birkaç saniye bekleyin.' };
    return { calls: [call('yeni alımı açma', 'POST', '/start')], mark: 'resume', done: 'Freqtrade çalışıyor. Yeni alım açık.', log: 'Yeni alımı siz açtınız.',
      confirm: { title: 'Yeni alım açılsın mı?', text: 'Freqtrade gerçek parayla yeniden alım yapar. Bu iş riski artırır.', label: stopped ? 'Freqtrade\'i başlat' : 'Yeni alımı aç' } };
  }
  /* Kara liste Freqtrade'in kaydıdır. Freqtrade listedeki coini almaz. Kayıt Freqtrade yeniden başlayınca silinir. */
  if (name === 'kara-al') {
    const pair = String(arg || '') + '/' + stake;
    if (!s.coins.some(x => x.id === arg)) return { error: 'Bu coin listede yok.' };
    if ((s.blacklist || []).includes(pair)) return { error: arg + ' zaten kara listede.' };
    return { calls: [call(arg + ' coinini kara listeye alma', 'POST', '/blacklist', { blacklist: [pair] }, { errors: true })], done: arg + ' kara listeye alındı. Freqtrade bu coini almaz.', log: arg + ' coinini kara listeye siz aldınız.' };
  }
  if (name === 'kara-cikar') {
    const pair = String(arg || '');
    if (!(s.blacklist || []).includes(pair)) return { error: pair + ' kara listede değil.' };
    return { calls: [call(pair + ' çiftini kara listeden çıkarma', 'DELETE', '/blacklist?pairs_to_delete=' + encodeURIComponent(pair), null, { errors: true })], done: pair + ' kara listeden çıkarıldı.', log: pair + ' çiftini kara listeden siz çıkardınız.',
      confirm: { title: pair + ' kara listeden çıkarılsın mı?', text: 'Freqtrade bu coini gerçek parayla yeniden alabilir. Bu iş riski artırır.', label: 'Kara listeden çıkar' } };
  }
  if (name === 'ayar-okut') {
    if (s.coins.some(x => x.pending)) return { error: 'Bekleyen emir var. Emir bitmeden ayar yeniden okutulmaz.' };
    return { calls: [call('Freqtrade ayarını yeniden okutma', 'POST', '/reload_config')], done: 'Freqtrade ayarını yeniden okuyor.', log: 'Freqtrade ayarını siz yeniden okuttunuz.',
      confirm: { title: 'Freqtrade ayarı yeniden okusun mu?', text: 'Freqtrade ayar dosyasını yeniden okur ve yeniden başlar. Yeni alım yeniden açılabilir. Panelden eklenen kara liste kaydı silinir. Ayar dosyası hatalıysa Freqtrade kapanır.', label: 'Ayarı yeniden okut' } };
  }
  const [id, kind, tid, qty, shown] = String(arg || '').split(':'), c = s.coins.find(x => x.id === id);
  if (name === 'sell-go') {
    if (!c || !c.trade) return { error: 'Bu coinde açık işlem yok.' };
    // Onay penceresi bir işlemi gösterir. İşlem sonradan değiştiyse panel eski pencereyle satış göndermez.
    if (tid !== String(c.trade.id) || qty !== String(c.trade.qty)) return { error: 'İşlem değişti. Pencereyi kapatın ve satışı yeniden başlatın.' };
    if (stopped) return { error: STOPPED };
    if (c.pending) return { error: 'Bekleyen emir var. Emir bitmeden satış verilmez.' };
    const half = kind === 'half';
    if (half && !(c.trade.qty > 0)) return { error: 'Coinin miktarı okunamadı. Yarım satış gönderilmedi.' };
    return { calls: [exit(c, half ? c.trade.qty / 2 : 0)],
      done: 'Satış emri gönderildi. Durumu "Geçmiş" bölümündeki "Emirler" listesinde görün.', log: id + (half ? ' yarısı için satış emri gönderildi.' : ' için satış emri gönderildi.') };
  }
  if (!c) return { error: 'Bu coin listede yok.' };
  if (name === 'lower' || name === 'lower-go') {
    // Coin sınırı panelin kendi kaydıdır. Sınır azalınca pay sınırı aşarsa fazla kısım satılır.
    const cap = Math.max(0, c.cap - s.params.raiseStep), value = { coin: id, value: cap };
    const total = s.cash + s.coins.reduce((a, x) => a + x.value, 0);
    const extra = s.cashKnown === false || !c.trade ? 0 : r2(c.value - total * cap / 100);
    const text = id + ' üst sınırı yüzde ' + cap + ' oldu.';
    if (name === 'lower') {
      if (extra > 0.01 && !c.pending) return { pass: true };
      return { calls: [], cap: value, done: text, log: text };
    }
    // Onay penceresi bir sınırı gösterir. Sınır sonradan değiştiyse panel eski pencereyle satış göndermez.
    if (kind !== String(cap)) return { error: 'Sınır değişti. Pencereyi kapatın ve işi yeniden başlatın.' };
    if (!(extra > 0.01)) return { calls: [], cap: value, done: text, log: text };
    // Pencere bir işlemi ve bir tutarı gösterir. İşlem değiştiyse ya da tutar büyüdüyse satış gitmez.
    if (tid !== String(c.trade.id) || qty !== String(c.trade.qty)) return { error: 'İşlem değişti. Pencereyi kapatın ve işi yeniden başlatın.' };
    if (stopped) { const t2 = text + ' Freqtrade durmuş. Satış gönderilmedi.'; return { calls: [], cap: value, done: t2, log: t2 }; }
    if (grew(extra, Number(shown))) return { error: 'Satılacak tutar büyüdü. Pencereyi kapatın ve işi yeniden başlatın.' };
    if (c.pending) return { error: 'Bekleyen emir var. Emir bitmeden satış verilmez.' };
    const all = extra >= c.value - 0.01;
    if (!all && (c.trade.stale || !(c.trade.now > 0))) return { error: 'Güncel fiyat okunamadı. Satış gönderilmedi. Sınır değişmedi.' };
    return { calls: [exit(c, all ? 0 : Math.min(c.trade.qty, extra / c.trade.now))], cap: value,
      done: text + ' Fazla kısım için satış emri gönderildi.', log: text + ' Fazla kısım için satış emri gönderildi.' };
  }
  if (name === 'lock') {
    if ((c.locks || {}).user) return { error: id + ' için alım zaten dondurulmuş.' };
    // Freqtrade kilidi bir bitiş tarihi ister. Panel kilidi bir yıl sonraya koyar. Kilidi siz daha önce açabilirsiniz.
    const until = new Date(now + LOCK_DAYS * 86400000).toISOString();
    return { calls: [call(id + ' alımını dondurma', 'POST', '/locks', [{ pair: id + '/' + stake, until, side: '*', reason: PANEL_LOCK }])], done: id + ' için alım donduruldu.', log: id + ' için alımı siz dondurdunuz.' };
  }
  if (name === 'unlock') {
    // Sizin kilidiniz ve kuralların kilidi açılabilir. Freqtrade'in kendi kilidi açılamaz.
    const ids = Object.entries(c.lockMap || {}).filter(([k]) => k !== 'ft').flatMap(([, v]) => v);
    if (!ids.length) return { error: 'Bu kilidi Freqtrade koydu. Panel bu kilidi açamaz. Kilit süresi dolunca açılır.' };
    return { calls: ids.map(x => call(id + ' kilidini açma', 'DELETE', '/locks/' + encodeURIComponent(x))), done: (c.locks || {}).ft ? id + ' için panelin kilidi açıldı. Freqtrade\'in kilidi sürüyor.' : id + ' için alım yeniden açıldı.', log: id + ' için alım yeniden açıldı.',
      confirm: { title: id + ' için alım yeniden açılsın mı?', text: 'Freqtrade bu coini gerçek parayla yeniden alabilir. Bu iş riski artırır.', label: 'Alımı yeniden aç' } };
  }
  return { error: 'Bu iş tanınmıyor.' };
}

/* Komutların sonucu düz cümleyle anlatılır. Panel emin olmadığı sonucu "bilinmiyor" diye söyler. */
export function commandReport(plan, results) {
  const of = st => results.filter(r => r.state === st).map(r => r.label);
  const refused = results.filter(r => r.state === 'refused'), unknown = of('unknown'), ok = of('ok');
  const skipped = plan.calls.slice(results.length).map(c => c.label);
  if (!refused.length && !unknown.length && !skipped.length) return { ok: true, text: plan.done };
  const parts = [];
  if (ok.length) parts.push('Yapılan iş: ' + ok.join(', ') + '.');
  if (refused.length) parts.push('Sunucu kabul etmedi: ' + refused.map(r => r.label).join(', ') + '.' + (refused[0].detail ? ' Sunucunun cevabı: ' + refused[0].detail : ''));
  if (unknown.length) parts.push('Sonucu bilinmiyor: ' + unknown.join(', ') + '. İstek sunucuya ulaşmış olabilir.');
  if (skipped.length) parts.push('Gönderilmeyen iş: ' + skipped.join(', ') + '.');
  parts.push('Ekrandaki durumu denetleyin.');
  return { ok: false, text: parts.join(' ') };
}
