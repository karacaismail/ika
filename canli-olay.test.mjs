// Gerçek olaylar: panel iki okuma arasındaki farktan olay üretir. Tarayıcı gerekmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive } from './uygulama/src/domain/live.js';
import { liveView, detectEvents } from './uygulama/src/domain/live-events.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine;

const NOW = Date.UTC(2026, 11, 7, 9, 0, 0);
const TRADE = { trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true, amount: 0.0006, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
  orders: [{ order_id: 's1', amount: 0.0006, filled: 0, cost: 54.6, ft_order_side: 'stoploss', is_open: true, order_timestamp: NOW }] };
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [TRADE], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: { current_drawdown: 0.01 }, daily: { data: [{ rel_profit: 0 }] }, ...over,
});
const state = over => applyLive(E, E.initialState(), snap(over));
/* İki okuma arasındaki olaylar. */
const between = (a, b) => { const s = state(a), before = liveView(s); applyLive(E, s, snap(b)); return detectEvents(before, liveView(s), s.params); };
const kinds = evs => evs.map(e => e.kind + (e.coin ? ':' + e.coin : ''));

test('olay: değişiklik yoksa olay yoktur', () => {
  assert.deepEqual(between({}, {}), []);
});

test('olay: yeni işlem açılınca ve işlem kapanınca panel bunu söyler', () => {
  const opened = between({ status: [] }, {});
  assert.deepEqual(kinds(opened), ['trade-open:BTC']);
  assert.match(opened[0].text, /BTC alındı\. Değer 60 USDT\./);
  const closed = between({}, { status: [] });
  assert.deepEqual(kinds(closed), ['trade-close:BTC']);
  assert.match(closed[0].text, /BTC işlemi kapandı\./);
});

test('olay: koruyucu emir kaybolunca panel hemen söyler. Kuralın olayı 60 saniye sonra doğar', () => {
  const gone = { status: [{ ...TRADE, orders: [] }] };
  const evs = between({}, gone);
  assert.deepEqual(kinds(evs), ['stop-missing:BTC']);
  assert.equal(evs[0].ev, null); assert.equal(evs[0].tone, 'bad');
  // Emir 61 saniyedir yok.
  const s = state(gone), before = liveView(s);
  // Panel bu sürede düzenli okur.
  let late = [];
  for (const sec of [15, 30, 45, 61]) { const b = liveView(s); applyLive(E, s, { ...snap(gone), at: NOW + sec * 1000 }); late = detectEvents(b, liveView(s), s.params); }
  assert.deepEqual(kinds(late), ['stop-missing-long:BTC']);
  assert.equal(late[0].ev, 'STOP_MISSING');
  assert.deepEqual(late[0].facts, { coin: 'BTC', positionOpen: true, stopMissingSec: 61 });
  // Olay yalnız bir kez doğar.
  const again = liveView(s); applyLive(E, s, { ...snap(gone), at: NOW + 70000 });
  assert.deepEqual(detectEvents(again, liveView(s), s.params), []);
  assert.deepEqual(kinds(between(gone, {})), ['stop-back:BTC']);
});

test('olay: Freqtrade susunca ve düzelince olay doğar', () => {
  const silent = { health: { last_process_ts: Math.floor(NOW / 1000) - 3600 } };
  const a = between({}, silent);
  assert.deepEqual(kinds(a), ['ft-silent']); assert.equal(a[0].ev, 'FT_SILENT');
  const b = between(silent, {});
  assert.deepEqual(kinds(b), ['ft-back']); assert.equal(b[0].ev, 'RECOVERED');
});

test('olay: Freqtrade durumu değişince olay doğar', () => {
  assert.deepEqual(kinds(between({}, { config: { ...snap().config, state: 'paused' } })), ['ft-paused']);
  assert.deepEqual(kinds(between({}, { config: { ...snap().config, state: 'stopped' } })), ['ft-stopped']);
  assert.deepEqual(kinds(between({ config: { ...snap().config, state: 'paused' } }, {})), ['ft-running']);
});

test('olay: Freqtrade bir coini dondurunca olay "koruma" olayıdır. Panelin kilidi olay sayılmaz', () => {
  const evs = between({}, { locks: { locks: [{ id: 4, active: true, pair: 'ETH/USDT', reason: 'Cooldown' }] } });
  assert.deepEqual(kinds(evs), ['ft-lock:ETH']); assert.equal(evs[0].ev, 'PROTECTION');
  assert.match(evs[0].text, /Freqtrade ETH için alımı dondurdu\. Neden: Cooldown\./);
  assert.deepEqual(kinds(between({ locks: { locks: [{ id: 4, active: true, pair: 'ETH/USDT', reason: 'Cooldown' }] } }, {})), ['ft-unlock:ETH']);
  assert.deepEqual(between({}, { locks: { locks: [{ id: 3, active: true, pair: 'ETH/USDT', reason: 'IKA paneli' }] } }), []);
});

test('olay: günlük kayıp ve düşüş sınırı geçince olay doğar. Sınırın altındaki değişim olay değildir', () => {
  const p = E.initialState().params;
  assert.deepEqual(between({}, { daily: { data: [{ rel_profit: -(p.dayLoss - 0.5) / 100 }] } }), []);
  const loss = between({}, { daily: { data: [{ rel_profit: -(p.dayLoss + 0.1) / 100 }] } });
  assert.deepEqual(kinds(loss), ['day-loss']); assert.equal(loss[0].ev, 'DAY_LOSS');
  const dd = between({}, { profit: { current_drawdown: (p.drawdown + 0.1) / 100 } });
  assert.deepEqual(kinds(dd), ['drawdown']); assert.equal(dd[0].ev, 'DRAWDOWN');
  // Sınırın üstünde kalan değer yeniden olay üretmez.
  assert.deepEqual(between({ profit: { current_drawdown: (p.drawdown + 0.1) / 100 } }, { profit: { current_drawdown: (p.drawdown + 0.2) / 100 } }), []);
});

test('olay: coinin payı üst sınırı geçince olay doğar', () => {
  const big = { status: [{ ...TRADE, amount: 0.006 }] };
  const evs = between({}, big);
  assert.deepEqual(kinds(evs), ['over-cap:BTC']); assert.equal(evs[0].ev, 'OVER_CAP');
  assert.match(evs[0].text, /BTC payı yüzde .* oldu\. Üst sınır yüzde /);
});

test('olay: bekleyen emir görününce ve kısmen gerçekleşince olay doğar', () => {
  const order = filled => ({ status: [{ ...TRADE, orders: [...TRADE.orders, { order_id: 'x9', amount: 0.0006, filled, cost: 60, ft_order_side: 'sell', is_open: true, order_timestamp: NOW }] }] });
  assert.deepEqual(kinds(between({}, order(0))), ['order-open:BTC']);
  const part = between(order(0), order(0.0003));
  assert.deepEqual(kinds(part), ['order-partial:BTC']); assert.equal(part[0].ev, 'PARTIAL_FILL');
});

test('olay: ilk okumada yalnız süren sorunlar olay olur. Açık işlem "yeni alındı" sayılmaz', () => {
  const s = state({ status: [{ ...TRADE, orders: [] }] });
  const evs = detectEvents(null, liveView(s), s.params);
  assert.deepEqual(kinds(evs), ['stop-missing:BTC']);
  const ok = state({});
  assert.deepEqual(detectEvents(null, liveView(ok), ok.params), []);
});

test('olay: her olayın düz cümlesi ve tonu vardır', () => {
  const all = [...between({ status: [] }, {}), ...between({}, { status: [{ ...TRADE, orders: [] }] }), ...between({}, { config: { ...snap().config, state: 'paused' } })];
  for (const e of all) { assert.ok(/\.$/.test(e.text), e.text); assert.ok(['bad', 'warn', 'ok', 'info'].includes(e.tone), e.kind); }
});
