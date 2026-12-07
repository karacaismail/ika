// Canlı bağlantıda sınır ve ayar: bu kayıtlar panelin kendisindedir. Tarayıcı gerekmez. Hiçbir istek gönderilmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive, liveCommand, LIVE_ALLOWED, LIVE_COMMANDS } from './uygulama/src/domain/live.js';
import { liveView, settingEvents } from './uygulama/src/domain/live-events.js';
import { liveReact, liveResolve, liveDraft } from './uygulama/src/domain/live-rules.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine;

const NOW = Date.UTC(2026, 11, 7, 9, 0, 0);
const TRADE = { trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true, amount: 0.003, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
  orders: [{ order_id: 's1', amount: 0.003, filled: 0, cost: 273, ft_order_side: 'stoploss', is_open: true, order_timestamp: NOW }] };
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [TRADE], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: { current_drawdown: 0.01 }, daily: { data: [{ rel_profit: -0.012 }] }, ...over,
});
const state = over => applyLive(E, E.initialState(), snap(over));
const paths = plan => plan.calls.map(c => c.method + ' ' + c.path);
/* Ayar kaydı ve ardından doğan olaylar. */
function save(s, change) { const before = liveView(s), old = s.params, res = liveDraft(E, s, { ...s.params, ...change }); return { res, evs: res.ok && !res.queued ? settingEvents(before, old, s) : [] }; }

test('ayar: motor canlı durumda doğrudan ayar kaydetmez', () => {
  const s = state({}), r = E.submitDraft(s, { ...s.params, maxCoin: 5 });
  assert.equal(r.ok, false); assert.match(r.msg, /Canlı bağlantıda/);
});

test('ayar: riski azaltan değişiklik hemen geçerli olur ve hiçbir sahte iş üretmez', () => {
  const s = state({}), v = s.paramsVersion;
  const { res, evs } = save(s, { ftSilent: s.params.ftSilent - 1 });
  assert.equal(res.ok, true); assert.equal(res.queued, false);
  assert.equal(s.paramsVersion, v + 1); assert.equal(s.live, true);
  assert.deepEqual(evs, []); assert.equal(s.orders.length, 0); assert.equal(s.stops.length, 0);
  assert.ok(s.events.some(e => /Ayar sürümü/.test(e.text)), 'kayıt gerçek duruma yazılır');
});

test('ayar: günlük kayıp sınırı bugünkü kaybın altına inerse olay doğar ve IKA alımı durdurur', () => {
  const s = state({});
  const { res, evs } = save(s, { dayLoss: 1 });
  assert.equal(res.ok, true); assert.equal(s.params.dayLoss, 1);
  assert.equal(s.stops.length, 0, 'panel kendi kendine "durdum" demez');
  assert.deepEqual(evs.map(e => e.ev), ['DAY_LOSS']);
  assert.deepEqual(paths(liveReact(E, s, evs[0], NOW).plan), ['POST /pause']);
});

test('ayar: en büyük pay azalınca coin sınırı iner, satış ise sorulur', () => {
  const s = state({});
  const { res, evs } = save(s, { maxCoin: 15 });
  assert.equal(res.ok, true); assert.equal(s.coins[0].cap, 15);
  assert.equal(s.orders.length, 0, 'sahte satış emri yazılmaz');
  assert.deepEqual(evs.map(e => e.ev), ['OVER_CAP']);
  const out = liveReact(E, s, evs[0], NOW);
  assert.equal(out.plan, null); assert.equal(s.queue.length, 1);
});

test('ayar: riski artıran değişiklik son onayı bekler, onaydan sonra geçerli olur', () => {
  const s = state({ daily: { data: [{ rel_profit: 0 }] } }), v = s.paramsVersion;
  const { res } = save(s, { dayLoss: s.params.dayLoss + 1 });
  assert.equal(res.ok, true); assert.equal(res.queued, true);
  assert.equal(s.paramsVersion, v, 'onaydan önce ayar değişmez');
  assert.equal(s.queue.length, 1); assert.equal(s.queue[0].ruleId, 'K15');
  const yes = s.queue[0].options.findIndex(o => o.act === 'apply_params');
  const r = liveResolve(E, s, s.queue[0].id, yes, NOW);
  assert.equal(r.ok, true); assert.equal(r.plan, null);
  assert.equal(s.paramsVersion, v + 1); assert.equal(s.params.dayLoss, E.initialState().params.dayLoss + 1);
});

test('ayar: onaylanan ayar satış doğuruyorsa satış doğrudan gitmez, olay olur', () => {
  const s = state({ daily: { data: [{ rel_profit: 0 }] } });
  // Aynı taslak hem riski artırır hem en büyük payı azaltır.
  save(s, { dayLoss: s.params.dayLoss + 1, maxCoin: 15 });
  const yes = s.queue[0].options.findIndex(o => o.act === 'apply_params');
  const r = liveResolve(E, s, s.queue[0].id, yes, NOW);
  assert.equal(r.ok, true); assert.equal(r.plan, null, 'karar satış göndermez');
  assert.equal(s.coins[0].cap, 15);
  assert.deepEqual(r.events.map(e => e.ev), ['OVER_CAP']);
});

test('sınır: azaltma satış doğurmuyorsa yalnız panelin kaydı değişir', () => {
  const s = state({ status: [{ ...TRADE, amount: 0.0006 }] });
  const plan = liveCommand(s, 'lower', 'BTC', NOW);
  assert.deepEqual(plan.calls, []); assert.deepEqual(plan.cap, { coin: 'BTC', value: 23 });
  assert.equal(s.coins[0].cap, 25, 'plan durumu değiştirmez');
});

test('sınır: azaltma satış doğuruyorsa önce pencere açılır, onay yalnız fazlayı satar', () => {
  const s = state({});
  assert.deepEqual(liveCommand(s, 'lower', 'BTC', NOW), { pass: true });
  const tail = ':7:' + s.coins[0].trade.qty + ':999';
  const plan = liveCommand(s, 'lower-go', 'BTC:23' + tail, NOW);
  assert.deepEqual(paths(plan), ['POST /forceexit']); assert.deepEqual(plan.cap, { coin: 'BTC', value: 23 });
  const b = plan.calls[0].body; assert.equal(b.tradeid, '7');
  assert.ok(b.amount > 0 && b.amount < 0.003);
  // Pencere eski sınırı gösteriyorsa satış gitmez.
  assert.match(liveCommand(s, 'lower-go', 'BTC:21' + tail, NOW).error, /Sınır değişti/);
  // Bekleyen emir varken satış gitmez.
  s.coins[0].pending = 'x1';
  assert.match(liveCommand(s, 'lower-go', 'BTC:23' + tail, NOW).error, /Bekleyen emir/);
});

test('sınır: nakit bilinmiyorsa azaltma satış hesaplamaz', () => {
  const s = state({ balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100 }] } });
  const plan = liveCommand(s, 'lower', 'BTC', NOW);
  assert.deepEqual(plan.calls, []); assert.equal(plan.cap.value, 23);
});

test('sınır: artırma kararınızı ister, onaydan sonra yalnız panelin kaydı değişir', () => {
  const s = state({ status: [] }), eth = s.coins.find(c => c.id === 'ETH');
  // Canlıda her coin en büyük payla başlar. Sınırın üstüne artış istenirse kural izin vermez.
  assert.equal(liveReact(E, s, { ev: 'CAP_RAISE', facts: E.capFacts(s, 'ETH', 27), text: 'x' }, NOW).win, null);
  assert.equal(s.queue.length, 0);
  eth.cap = 23;
  const out = liveReact(E, s, { ev: 'CAP_RAISE', facts: E.capFacts(s, 'ETH', 25), text: 'ETH üst sınırı için artış istendi.' }, NOW);
  assert.equal(out.win, 'K16'); assert.equal(out.plan, null); assert.equal(s.queue.length, 1);
  assert.equal(eth.cap, 23);
  const yes = s.queue[0].options.findIndex(o => o.act === 'raise');
  const r = liveResolve(E, s, s.queue[0].id, yes, NOW);
  assert.equal(r.ok, true); assert.equal(r.plan, null);
  assert.equal(s.coins.find(c => c.id === 'ETH').cap, 25);
});

test('sınır ve ayar düğmeleri canlıda açıktır, kural düzenleme komut değildir', () => {
  for (const a of ['raise', 'draft-review', 'draft-save', 'defaults', 'draft-reset', 'focus-param']) assert.ok(LIVE_ALLOWED.has(a), a);
  for (const a of ['lower', 'lower-go', 'raise-go']) assert.ok(LIVE_COMMANDS.has(a), a);
  // "rule-level" yalnız listeyi süzer. Kuralı değiştirmez.
  assert.equal(LIVE_ALLOWED.has('rule-level'), true);
  // Kural düzenleme düğmeleri pencere açar. Bu düğmeler sunucuya komut göndermez.
  for (const a of ['rule-dialog', 'edit-visual', 'rule-copy']) { assert.equal(LIVE_ALLOWED.has(a), true, a); assert.equal(LIVE_COMMANDS.has(a), false, a); }
});

test('karar: kart açıldıktan sonra sınır düşerse kart gösterdiğinden büyük satış göndermez', () => {
  // Pay yüzde 28 civarı, sınır 25. Kart küçük bir satış gösterir.
  const s = state({ status: [{ ...TRADE, amount: 0.00366 }] });
  const ev = { ev: 'OVER_CAP', facts: { coin: 'BTC' }, text: 'BTC payı sınırı aştı.' };
  liveReact(E, s, ev, NOW);
  assert.equal(s.queue.length, 1);
  const shown = s.queue[0].liveEvent.usdt; assert.ok(shown > 0 && shown < 60);
  s.coins[0].cap = 15;
  const r = liveResolve(E, s, s.queue[0].id, 0, NOW);
  assert.equal(r.plan, null, 'eski kart büyük satışı göndermez');
  assert.match(r.notes[0], /tutar büyüdü/i);
  assert.equal(s.queue.length, 1, 'IKA yeni tutarla yeniden sorar');
  assert.ok(s.queue[0].liveEvent.usdt > shown * 2);
  // Yeni kart kendi tutarını gönderir.
  const again = liveResolve(E, s, s.queue[0].id, 0, NOW);
  assert.deepEqual(paths(again.plan), ['POST /forceexit']);
});

test('sınır: onay penceresinden sonra işlem ya da tutar değiştiyse satış gitmez', () => {
  const s = state({}), c = s.coins[0];
  const extra = Math.round((c.value - (s.cash + c.value) * 23 / 100) * 100) / 100;
  const arg = (tid, qty, x) => 'BTC:23:' + tid + ':' + qty + ':' + x;
  assert.deepEqual(paths(liveCommand(s, 'lower-go', arg(7, c.trade.qty, extra), NOW)), ['POST /forceexit']);
  assert.match(liveCommand(s, 'lower-go', arg(8, c.trade.qty, extra), NOW).error, /İşlem değişti/);
  assert.match(liveCommand(s, 'lower-go', arg(7, 0.001, extra), NOW).error, /İşlem değişti/);
  // Pencere 5 USDT gösterdi ama şimdi satılacak tutar çok daha büyük.
  assert.match(liveCommand(s, 'lower-go', arg(7, c.trade.qty, 5), NOW).error, /tutar büyüdü/i);
});

test('sınır: Freqtrade durmuşken sınır azalır, satış gönderilmez', () => {
  const s = state({ config: { ...snap().config, state: 'stopped' } }), c = s.coins[0];
  const plan = liveCommand(s, 'lower-go', 'BTC:23:7:' + c.trade.qty + ':999', NOW);
  assert.deepEqual(plan.calls, []); assert.equal(plan.cap.value, 23); assert.match(plan.done, /Freqtrade durmuş/);
});

test('ayar: listede çok parite varken de ayar kaydedilir ve sınır geri artırılabilir', () => {
  const many = ['BTC', 'ETH', 'SOL', 'LINK', 'LTC', 'AVAX', 'BNB', 'XRP', 'ADA', 'DOGE', 'DOT', 'TRX', 'UNI', 'ATOM'].map(x => x + '/USDT');
  const s = state({ whitelist: { whitelist: many }, status: [{ ...TRADE, amount: 0.0006 }] });
  assert.equal(s.coins.length, 14);
  const { res } = save(s, { ftSilent: s.params.ftSilent - 1 });
  assert.equal(res.ok, true, res.msg);
  // BTC sınırı azaldı. Sonra geri artırma istenir.
  s.coins[0].cap = 23;
  const out = liveReact(E, s, { ev: 'CAP_RAISE', facts: E.capFacts(s, 'BTC', 25), text: 'x' }, NOW);
  assert.equal(out.win, 'K16');
});

test('ayar: kayıttan sonra "son değerlendirme" sahte bir cümle göstermez', () => {
  const s = state({});
  save(s, { dayLoss: 1 });
  assert.ok(!s.lastEval || !/sattı|yapmayacak/.test(s.lastEval.message || ''));
});

test('ayar: canlıda Freqtrade ayar listesi panelin değerlerini Freqtrade ayarı gibi göstermez', () => {
  const s = state({}), rows = globalThis.IkaTaslakYardim.freqtradeKv(s.params, s);
  assert.deepEqual(rows.map(r => r[0]), ['dry_run', 'trading_mode']);
});
