// Dış göz: borsanın durumu, USDT fiyatı, listeden çıkarılacak coin, gerçekleşmeyen alım ve kötü satış.
// Bu olaylar K03, K09, K10, K12 ve K13 kurallarını çalıştırır. Tarayıcı gerekmez. Hiçbir istek gönderilmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive } from './uygulama/src/domain/live.js';
import { liveView, detectEvents } from './uygulama/src/domain/live-events.js';
import { liveReact } from './uygulama/src/domain/live-rules.js';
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
  list.forEach((over, i) => { const before = i ? liveView(s) : null; at += 5000; applyLive(E, s, { ...snap(over), at }); evs = detectEvents(before, liveView(s), s.params); });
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
