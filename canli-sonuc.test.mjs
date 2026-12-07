// Canlı bağlantıda kapanan işlemler, toplam kâr ve zarar, coin başına sonuç. Tarayıcı gerekmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive } from './uygulama/src/domain/live.js';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
import { SonucViewModel } from './uygulama/src/features/gecmis/sonuc.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;

const NOW = new Date(2026, 11, 7, 9, 0, 0).getTime();
const closed = (id, pair, abs, ratio, min, reason = 'roi') => ({ trade_id: id, pair, base_currency: pair.split('/')[0], is_open: false, close_profit_abs: abs, close_profit: ratio, close_timestamp: NOW - min * 60000, exit_reason: reason, stake_amount: 100 });
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] },
  profit: { current_drawdown: 0.01, profit_closed_coin: 7.5, closed_trade_count: 3, winning_trades: 2, losing_trades: 1 }, daily: { data: [{ rel_profit: 0 }] },
  trades: { trades: [closed(1, 'BTC/USDT', 10, 0.1, 300), closed(3, 'ETH/USDT', -4.5, -0.045, 20, 'stop_loss'), closed(2, 'BTC/USDT', 2, 0.02, 100), { trade_id: 9, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true }] },
  performance: [{ pair: 'BTC/USDT', profit_abs: 12, count: 2 }, { pair: 'ETH/USDT', profit_abs: -4.5, count: 1 }], ...over,
});
const state = over => applyLive(E, E.initialState(), snap(over));

test('sonuç: kapanan işlemler en yeniden eskiye sıralanır ve açık işlem listeye girmez', () => {
  const s = state();
  assert.deepEqual(s.closed.map(t => t.id), [3, 2, 1]);
  assert.deepEqual(s.closed[0], { id: 3, coin: 'ETH', profit: -4.5, pct: -4.5, when: '7 Aralık 08:40', reason: 'stop_loss' });
});

test('sonuç: toplam kâr ve zarar sunucunun sayısıdır', () => {
  assert.deepEqual(state().profitSum, { closed: 7.5, count: 3, win: 2, loss: 1 });
});

test('sonuç: sunucu sayı vermezse panel sıfır yazmaz, "bilinmiyor" der', () => {
  const s = state({ profit: { current_drawdown: 0.01 }, trades: null, performance: null });
  assert.equal(s.profitSum, null); assert.equal(s.closed, null); assert.equal(s.perf, null);
  const m = new IkaModel({ engine: E, helpers: Y, storage: null }); m.goLive(snap({ profit: {}, trades: null, performance: null }));
  const vm = new SonucViewModel(m);
  assert.equal(vm.live, true); assert.equal(vm.sum, null); assert.equal(vm.closed, null);
  assert.equal(vm.sumText, 'Toplam kâr ve zarar okunamadı.');
});

test('sonuç: coin başına sonuç büyük kârdan büyük zarara sıralanır', () => {
  assert.deepEqual(state().perf, [{ coin: 'BTC', profit: 12, count: 2 }, { coin: 'ETH', profit: -4.5, count: 1 }]);
});

test('sonuç: bozuk satır atlanır ve hata fırlatmaz', () => {
  const s = state({ trades: { trades: [null, 5, { is_open: false }, closed(4, 'SOL/USDT', 1, 0.01, 5)] }, performance: [null, { pair: 7 }, { pair: 'SOL/USDT', profit_abs: 1, count: 1 }] });
  assert.deepEqual(s.closed.map(t => t.id), [4]); assert.deepEqual(s.perf.map(p => p.coin), ['SOL']);
});

test('sonuç: görünüm modeli kârı ve zararı sözle yazar', () => {
  const m = new IkaModel({ engine: E, helpers: Y, storage: null }); m.goLive(snap());
  const vm = new SonucViewModel(m);
  assert.equal(vm.sumText, 'Kapanan işlemlerin toplamı 7,5 USDT kâr.');
  assert.equal(vm.countText, '3 işlem kapandı. 2 işlem kârla, 1 işlem zararla kapandı.');
  assert.equal(vm.closed[0].result, '4,5 USDT zarar. Yüzde 4,5.'); assert.equal(vm.closed[0].gain, false);
  assert.equal(vm.closed[0].reason, 'Koruyucu satış çalıştı.');
  assert.equal(vm.closed[1].result, '2 USDT kâr. Yüzde 2.'); assert.equal(vm.closed[1].gain, true);
  assert.equal(vm.perf[0].text, '2 işlem kapandı. Toplam 12 USDT kâr.');
});

test('sonuç: örnek veride kapanan işlem bölümü yoktur', () => {
  const vm = new SonucViewModel(new IkaModel({ engine: E, helpers: Y, storage: null }));
  assert.equal(vm.live, false);
});

test('sonuç: yeniden okumada eski liste yenisiyle değişir', () => {
  const s = state(); applyLive(E, s, snap({ at: NOW + 5000, trades: { trades: [closed(5, 'BTC/USDT', 1, 0.01, 1)] } }));
  assert.deepEqual(s.closed.map(t => t.id), [5]);
});
