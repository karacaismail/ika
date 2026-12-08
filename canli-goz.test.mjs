// Dış göz: borsanın durumu, USDT fiyatı, listeden çıkarılacak coin, gerçekleşmeyen alım ve kötü satış.
// Bu olaylar K03, K09, K10, K12 ve K13 kurallarını çalıştırır. Tarayıcı gerekmez. Hiçbir istek gönderilmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive } from './uygulama/src/domain/live.js';
import { liveView, detectEvents } from './uygulama/src/domain/live-events.js';
import { liveReact, liveResolve } from './uygulama/src/domain/live-rules.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine;

const NOW = Date.UTC(2026, 11, 8, 9, 0, 0);
const TRADE = { trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true, amount: 0.0006, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
  orders: [{ order_id: 's1', amount: 0.0006, filled: 0, cost: 54.6, ft_order_side: 'stoploss', is_open: true, order_timestamp: NOW }] };
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: true, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [TRADE], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: { current_drawdown: 0.01 }, daily: { data: [{ rel_profit: 0 }] }, ...over,
});
const DIS = (over = {}) => ({ at: NOW, exchUp: true, exchDownMin: 0, usdt: 1, delist: [], ...over });
/* Okumalar sırayla uygulanır. Son okumanın olayları döner. */
function steps(...list) {
  const s = E.initialState(); let evs = [], at = NOW;
  // Okumalar 5 saniye arayla gelir. Dış gözün bilgisi her okumada tazedir. "gec" alanı o okumadan önce geçen süreyi verir.
  list.forEach(({ gec, ...over }, i) => { const before = i ? liveView(s) : null; at += gec || 5000; if (over.dis) over.dis = { ...over.dis, at }; applyLive(E, s, { ...snap(over), at }); evs = detectEvents(before, liveView(s), s.params); });
  return { s, evs };
}
const paths = plan => (plan ? plan.calls.map(c => c.method + ' ' + c.path) : []);
const find = (evs, ev) => evs.find(e => e.ev === ev);

test('göz: dış bilgi yoksa satırlar ölçülmedi kalır ve olay doğmaz', () => {
  const { s, evs } = steps({}, {});
  assert.equal(s.health.exch, 'na'); assert.equal(s.health.usdt, 'na');
  assert.deepEqual(evs.filter(e => e.ev), []);
});

test('göz: Binance 2 dakikadır yanıt vermiyorsa K03 yeni alımı durdurur', () => {
  const { s, evs } = steps({ dis: DIS() }, { dis: DIS({ exchUp: false, exchDownMin: 2.5 }) });
  assert.equal(s.health.exch, 'bad');
  const out = liveReact(E, s, find(evs, 'EXCH_DOWN'), NOW);
  assert.equal(out.win, 'K03');
  assert.deepEqual(paths(out.plan), ['POST /pause']);
});

test('göz: kısa kesinti olay değildir, olay da bir kez doğar', () => {
  assert.equal(find(steps({ dis: DIS() }, { dis: DIS({ exchUp: false, exchDownMin: 1 }) }).evs, 'EXCH_DOWN'), undefined);
  const again = steps({ dis: DIS() }, { dis: DIS({ exchUp: false, exchDownMin: 2.5 }) }, { dis: DIS({ exchUp: false, exchDownMin: 3 }) });
  assert.equal(find(again.evs, 'EXCH_DOWN'), undefined);
  const back = steps({ dis: DIS({ exchUp: false, exchDownMin: 3 }) }, { dis: DIS() });
  assert.ok(back.evs.some(e => /Binance yeniden yanıt veriyor/.test(e.text)));
});

test('göz: USDT sınırın altına inince K13 alımı durdurur ve sorar', () => {
  const { s, evs } = steps({ dis: DIS() }, { dis: DIS({ usdt: 0.97 }) });
  assert.equal(s.health.usdt, 'bad'); assert.equal(s.usdtPrice, 0.97);
  const out = liveReact(E, s, find(evs, 'USDT_DEPEG'), NOW);
  assert.equal(out.win, 'K13');
  assert.deepEqual(paths(out.plan), ['POST /pause']);
  assert.equal(s.queue.length, 1); assert.match(s.queue[0].title, /USDT değer kaybediyor/);
});

test('göz: USDT fiyatı okunamazsa olay doğmaz', () => {
  const { s, evs } = steps({ dis: DIS() }, { dis: DIS({ usdt: null }) });
  assert.equal(s.health.usdt, 'na');
  assert.equal(find(evs, 'USDT_DEPEG'), undefined);
});

test('göz: eldeki coin listeden çıkarılacaksa K09 coini dondurur, satar ve kara listeye alır', () => {
  const { s, evs } = steps({ dis: DIS() }, { dis: DIS({ delist: ['BTC', 'XYZ'] }) });
  const cap = s.coins[0].cap, ev = find(evs, 'DELIST');
  assert.equal(ev.coin, 'BTC');
  // Satış sorulmadan gider. Bunu nöbetçi ve nöbetçisiz panel açar.
  const out = liveReact(E, s, ev, NOW, { selfSell: true });
  assert.equal(out.win, 'K09');
  assert.deepEqual(paths(out.plan).sort(), ['POST /blacklist', 'POST /forceexit', 'POST /locks']);
  const exit = out.plan.calls.find(c => c.path === '/forceexit');
  assert.equal(exit.body.tradeid, '7'); assert.equal(exit.body.amount, undefined, 'bütün coin satılır');
  assert.deepEqual(out.plan.calls.find(c => c.path === '/blacklist').body, { blacklist: ['BTC/USDT'] });
  assert.equal(s.coins[0].cap, cap, 'coin sınırı silinmez');
});

test('göz: elde olmayan coin listeden çıkarılacaksa kural çalışmaz, panel yalnız haber verir', () => {
  const { evs } = steps({ dis: DIS() }, { dis: DIS({ delist: ['ETH'] }) });
  assert.equal(find(evs, 'DELIST'), undefined);
  assert.ok(evs.some(e => /ETH coinini listeden çıkaracak/.test(e.text)));
  // Aynı duyuru ikinci okumada yeniden olay olmaz.
  const again = steps({ dis: DIS() }, { dis: DIS({ delist: ['BTC'] }) }, { dis: DIS({ delist: ['BTC'] }) });
  assert.equal(find(again.evs, 'DELIST'), undefined);
});

const BUY = n => ({ trade_id: 20 + n, pair: 'ETH/USDT', base_currency: 'ETH', is_open: true, amount: 0.006, open_rate: 3300, current_rate: 3300, stop_loss_abs: 3000,
  orders: [{ order_id: 'b' + n, amount: 0.006, filled: 0, cost: 19.8, ft_order_side: 'buy', is_open: true, order_timestamp: NOW }] });

test('göz: alım emri üç kez gerçekleşmezse K10 coini 24 saat dondurur', () => {
  const list = []; for (const n of [1, 2, 3]) list.push({ status: [TRADE, BUY(n)] }, { status: [TRADE] });
  const two = steps(...list.slice(0, 4));
  assert.equal(find(two.evs, 'ENTRY_CANCEL'), undefined);
  const { s, evs } = steps(...list), ev = find(evs, 'ENTRY_CANCEL');
  assert.equal(ev.coin, 'ETH'); assert.equal(ev.facts.cancelCount, 3);
  const out = liveReact(E, s, ev, NOW);
  assert.equal(out.win, 'K10');
  assert.deepEqual(paths(out.plan), ['POST /locks']);
  const lock = out.plan.calls[0].body[0];
  assert.equal(lock.pair, 'ETH/USDT'); assert.equal(lock.reason, 'IKA kuralı K10');
  assert.equal(Date.parse(lock.until) - NOW, 24 * 3600000);
});

test('göz: dolan alım emri ve satılan coin iptal sayılmaz', () => {
  const filled = { ...BUY(1), orders: [{ ...BUY(1).orders[0], is_open: false, filled: 0.006 }] };
  const a = steps({ status: [TRADE, BUY(1)] }, { status: [TRADE, filled] }, { status: [TRADE] });
  assert.deepEqual(a.s.cancelLog || {}, {});
});

const CLOSED = (id, profit, more = {}) => ({ trade_id: id, pair: 'ETH/USDT', base_currency: 'ETH', is_open: false, close_profit_abs: profit * 20, close_profit: profit, close_timestamp: NOW,
  exit_reason: 'stoploss_on_exchange', initial_stop_loss_ratio: -0.08, ...more });

test('göz: koruyucu satış plandan çok kötü olursa K12 coini dondurur ve sorar', () => {
  const { s, evs } = steps({ trades: { trades: [] } }, { trades: { trades: [CLOSED(31, -0.14)] } });
  const ev = find(evs, 'BAD_FILL');
  assert.equal(ev.coin, 'ETH'); assert.equal(ev.facts.lossRatio, 1.75);
  const out = liveReact(E, s, ev, NOW);
  assert.equal(out.win, 'K12');
  assert.deepEqual(paths(out.plan), ['POST /locks']);
  assert.equal(s.queue.length, 1);
});

test('göz: plana yakın satış, kârlı satış ve eski satış K12 kuralını çalıştırmaz', () => {
  const near = steps({ trades: { trades: [] } }, { trades: { trades: [CLOSED(31, -0.085)] } });
  assert.equal(liveReact(E, near.s, find(near.evs, 'BAD_FILL'), NOW).win, null);
  const other = steps({ trades: { trades: [] } }, { trades: { trades: [CLOSED(32, -0.2, { exit_reason: 'rsi_yuksek' }), CLOSED(33, 0.05)] } });
  assert.equal(find(other.evs, 'BAD_FILL'), undefined);
  // İlk okumadaki eski satış olay değildir.
  const old = steps({ trades: { trades: [CLOSED(31, -0.14)] } });
  assert.equal(find(old.evs, 'BAD_FILL'), undefined);
  const same = steps({ trades: { trades: [CLOSED(31, -0.14)] } }, { trades: { trades: [CLOSED(31, -0.14)] } });
  assert.equal(find(same.evs, 'BAD_FILL'), undefined);
});

/* Anahtarlı bilgiler: borsa cüzdanı, anahtarın durumu ve borsadaki satışlar. Bunlar yalnız gerçek parada kullanılır. */
const REAL = { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true };
const HESAP = (over = {}) => DIS({ keyOk: true, wallet: { BTC: 0.0006, USDT: 940 }, walletAt: NOW + 3600000, fills: [], ...over });

test('göz: anahtar bilgisi yoksa bakiye ve anahtar satırı ölçülmedi kalır', () => {
  const { s, evs } = steps({ config: REAL, dis: DIS() }, { config: REAL, dis: DIS() });
  assert.equal(s.health.key, 'na'); assert.equal(s.health.balance, 'na');
  assert.deepEqual(evs.filter(e => e.ev), []);
});

test('göz: borsa anahtarı çalışmıyorsa K08 yeni alımı durdurur', () => {
  const { s, evs } = steps({ config: REAL, dis: HESAP() }, { config: REAL, dis: HESAP({ keyOk: false, wallet: null }) });
  assert.equal(s.health.key, 'bad');
  const out = liveReact(E, s, find(evs, 'KEY_ERROR'), NOW);
  assert.equal(out.win, 'K08');
  assert.deepEqual(paths(out.plan), ['POST /pause']);
});

test('göz: borsadaki coin kayıttan azsa K06 alımı durdurur ve sorar', () => {
  const ok = steps({ config: REAL, dis: HESAP() }, { config: REAL, dis: HESAP() });
  assert.equal(ok.s.health.balance, 'ok'); assert.equal(ok.s.balanceDiff, 0);
  const eksik = { config: REAL, dis: HESAP({ wallet: { BTC: 0.0003, USDT: 970 } }) };
  // Eksik yeni görüldü. Borsa koruyucu satışı yapmış olabilir. Panel bekler.
  const yeni = steps({ config: REAL, dis: HESAP() }, eksik);
  assert.equal(find(yeni.evs, 'BALANCE_DIFF'), undefined); assert.equal(yeni.s.health.balance, 'na');
  // Eksik üç dakikadır sürüyor.
  const { s, evs } = steps({ config: REAL, dis: HESAP() }, ...Array.from({ length: 13 }, () => ({ ...eksik, gec: 15000 })));
  assert.equal(s.balanceDiff, 50); assert.equal(s.health.balance, 'bad');
  const out = liveReact(E, s, find(evs, 'BALANCE_DIFF'), NOW);
  assert.equal(out.win, 'K06');
  assert.deepEqual(paths(out.plan), ['POST /pause']);
  assert.equal(s.queue.length, 1);
});

test('göz: fazla coin, küçük fark, bekleyen emir ve eski cüzdan K06 kuralını çalıştırmaz', () => {
  const more = steps({ config: REAL, dis: HESAP() }, { config: REAL, dis: HESAP({ wallet: { BTC: 2, USDT: 940 } }) });
  assert.equal(find(more.evs, 'BALANCE_DIFF'), undefined); assert.equal(more.s.balanceDiff, 0);
  const dust = steps({ config: REAL, dis: HESAP() }, { config: REAL, dis: HESAP({ wallet: { BTC: 0.000599, USDT: 940 } }) });
  assert.equal(find(dust.evs, 'BALANCE_DIFF'), undefined);
  const busy = { ...TRADE, orders: [...TRADE.orders, { order_id: 'x1', amount: 0.0003, filled: 0, cost: 30, ft_order_side: 'sell', is_open: true, order_timestamp: NOW }] };
  const pend = steps({ config: REAL, dis: HESAP() }, { config: REAL, status: [busy], dis: HESAP({ wallet: { BTC: 0.0003, USDT: 940 } }) });
  assert.equal(find(pend.evs, 'BALANCE_DIFF'), undefined); assert.equal(pend.s.health.balance, 'na');
  // Cüzdan işlemin son değişiminden önce okunduysa karşılaştırma yapılmaz.
  const old = steps({ config: REAL, dis: HESAP() }, { config: REAL, dis: HESAP({ wallet: { BTC: 0, USDT: 1000 }, walletAt: NOW - 60000 }) });
  assert.equal(find(old.evs, 'BALANCE_DIFF'), undefined); assert.equal(old.s.health.balance, 'na');
});

test('göz: sanal modda anahtarlı bilgiler kullanılmaz', () => {
  const { s, evs } = steps({ dis: HESAP() }, { dis: HESAP({ keyOk: false, wallet: { BTC: 0, USDT: 1 }, fills: [{ id: 't1', orderId: '999', coin: 'BTC', time: NOW, usdt: 50 }] }) });
  assert.equal(s.health.key, 'na'); assert.equal(s.health.balance, 'na');
  assert.deepEqual(evs.filter(e => e.ev), []);
});

const FILL = (orderId, more = {}) => ({ id: 't' + orderId, orderId: String(orderId), coin: 'BTC', time: NOW - 120000, usdt: 30, ...more });

test('göz: borsada IKA\'nın yapmadığı bir satış varsa K07 alımı durdurur ve sorar', () => {
  const base = { config: REAL, trades: { trades: [] } };
  const { s, evs } = steps({ ...base, dis: HESAP() }, { ...base, dis: HESAP({ fills: [FILL(999)] }) });
  const ev = find(evs, 'EXTERNAL_TRADE');
  assert.match(ev.text, /BTC/);
  const out = liveReact(E, s, ev, NOW);
  assert.equal(out.win, 'K07');
  assert.deepEqual(paths(out.plan), ['POST /pause']);
  assert.match(s.queue[0].title, /siz mi yaptınız/);
  // Bir dakikadan yeni satış henüz karşılaştırılmaz.
  assert.equal(find(steps({ ...base, dis: HESAP() }, { ...base, dis: HESAP({ fills: [FILL(999, { time: NOW })] }) }).evs, 'EXTERNAL_TRADE'), undefined);
  // Aynı satış ikinci okumada yeniden olay olmaz.
  const again = steps({ ...base, dis: HESAP() }, { ...base, dis: HESAP({ fills: [FILL(999)] }) }, { ...base, dis: HESAP({ fills: [FILL(999)] }) });
  assert.equal(find(again.evs, 'EXTERNAL_TRADE'), undefined);
});

test('göz: Freqtrade\'in kendi satışı ve okunamayan işlem listesi K07 kuralını çalıştırmaz', () => {
  // Emir açık işlemin emirlerinde durur.
  const own = { config: REAL, trades: { trades: [] }, status: [{ ...TRADE, orders: [...TRADE.orders, { order_id: '555', amount: 0.0003, filled: 0.0003, cost: 30, ft_order_side: 'sell', is_open: false }] }] };
  assert.equal(find(steps({ ...own, dis: HESAP() }, { ...own, dis: HESAP({ fills: [FILL(555)] }) }).evs, 'EXTERNAL_TRADE'), undefined);
  // Emir kapanan işlemin emirlerinde durur.
  const closed = { config: REAL, trades: { trades: [{ trade_id: 3, pair: 'BTC/USDT', is_open: false, close_profit_abs: 1, close_profit: 0.01, close_timestamp: NOW, orders: [{ order_id: '777' }] }] } };
  assert.equal(find(steps({ ...closed, dis: HESAP() }, { ...closed, dis: HESAP({ fills: [FILL(777)] }) }).evs, 'EXTERNAL_TRADE'), undefined);
  // Kapanan işlemler okunamadıysa panel "dışarıdan" diyemez.
  const blind = { config: REAL, trades: null };
  assert.equal(find(steps({ ...blind, dis: HESAP() }, { ...blind, dis: HESAP({ fills: [FILL(999)] }) }).evs, 'EXTERNAL_TRADE'), undefined);
});

/* K14: nöbetçi yeni bir coin adayı bulur. Kural yalnız sorar. Coini listeye onayınız ekler. */
const ADAY = { coin: 'SOL', ageDays: 1900, spreadPct: 0.02 };
// Canlıda her coin en büyük payla başlar. Yeni coine yer açmak için sınırlar düşük tutulur.
function adayli(over = {}) {
  const r = steps({ dis: DIS() }, {});
  r.s.coins.forEach(c => { c.cap = 10; });
  const before = liveView(r.s);
  applyLive(E, r.s, { ...snap({ dis: { ...DIS({ aday: ADAY, ...over }), at: NOW + 15000 } }), at: NOW + 15000 });
  return { s: r.s, evs: detectEvents(before, liveView(r.s), r.s.params) };
}

test('aday: nöbetçi aday bulunca K14 yalnız sorar, hiçbir iş göndermez', () => {
  const { s, evs } = adayli(), ev = find(evs, 'NEW_COIN');
  assert.equal(ev.coin, 'SOL'); assert.match(ev.text, /SOL/);
  const out = liveReact(E, s, ev, NOW, { selfSell: true });
  assert.equal(out.win, 'K14'); assert.equal(out.plan, null);
  assert.equal(s.queue.length, 1); assert.equal(s.queue[0].coin, 'SOL');
  assert.match(s.queue[0].title, /^SOL portföye eklensin mi\?$/);
  // Aynı aday için ikinci kart açılmaz.
  liveReact(E, s, ev, NOW); assert.equal(s.queue.length, 1);
});

test('aday: "Onayla" coini nöbetçi üzerinden listeye ekler ve coin sınırını yazar', () => {
  const { s, evs } = adayli();
  liveReact(E, s, find(evs, 'NEW_COIN'), NOW);
  const q = s.queue[0], yes = liveResolve(E, s, q.id, q.options.findIndex(o => o.act === 'add_coin'), NOW);
  assert.equal(yes.ok, true);
  assert.deepEqual(yes.plan.calls.map(c => [c.method, c.path, c.body, c.side]), [['PUT', '/ika/coin', { coin: 'SOL', karar: 'onayla' }, true]]);
  assert.equal(s.capMemo.SOL, s.params.newCoinCap);
  assert.equal(s.coins.some(c => c.id === 'SOL'), false, 'coin listeye Freqtrade okuyunca girer');
});

test('aday: "Reddet" adayı nöbetçiye bildirir, coin eklenmez', () => {
  const { s, evs } = adayli();
  liveReact(E, s, find(evs, 'NEW_COIN'), NOW);
  const q = s.queue[0], no = liveResolve(E, s, q.id, q.options.findIndex(o => o.act === 'noop'), NOW);
  assert.deepEqual(no.plan.calls.map(c => [c.path, c.body]), [['/ika/coin', { coin: 'SOL', karar: 'reddet' }]]);
  assert.equal(s.queue.length, 0);
});

test('aday: listedeki coin, genç coin ve geniş farklı coin kuralı çalıştırmaz', () => {
  assert.equal(find(adayli({ aday: { ...ADAY, coin: 'ETH' } }).evs, 'NEW_COIN'), undefined);
  const young = adayli({ aday: { ...ADAY, ageDays: 200 } });
  assert.equal(liveReact(E, young.s, find(young.evs, 'NEW_COIN'), NOW).win, null);
  const wide = adayli({ aday: { ...ADAY, spreadPct: 0.4 } });
  assert.equal(liveReact(E, wide.s, find(wide.evs, 'NEW_COIN'), NOW).win, null);
  assert.equal(find(adayli({ aday: { coin: 'sol!', ageDays: 900, spreadPct: 0.01 } }).evs, 'NEW_COIN'), undefined);
});
