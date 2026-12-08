// Gerçek olay kurala bağlanır: olay, koşul ve iş. Tarayıcı gerekmez. Hiçbir istek gönderilmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive, liveCommand } from './uygulama/src/domain/live.js';
import { liveView, detectEvents } from './uygulama/src/domain/live-events.js';
import { liveReact, liveResolve, diffEffects } from './uygulama/src/domain/live-rules.js';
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
/* İki okuma arasındaki olaylar ve o andaki durum. */
function step(a, b, at = NOW) { const s = state(a), before = liveView(s); applyLive(E, s, { ...snap(b), at }); return { s, evs: detectEvents(before, liveView(s), s.params) }; }
const paths = plan => plan.calls.map(c => c.method + ' ' + c.path);
/* Koruyucu emir bir süredir yok. Panel bu sürede düzenli okur. Son okumanın olayları döner. */
function missing(over, secs = [15, 30, 45, 61]) {
  const s = state(over); let evs = [];
  for (const sec of secs) { const before = liveView(s); applyLive(E, s, { ...snap(over), at: NOW + sec * 1000 }); evs = detectEvents(before, liveView(s), s.params); }
  return { s, evs };
}

test('kural: günlük kayıp sınırı geçince IKA yeni alımı kendisi durdurur', () => {
  const p = E.initialState().params, { s, evs } = step({}, { daily: { data: [{ rel_profit: -(p.dayLoss + 0.1) / 100 }] } });
  const out = liveReact(E, s, evs[0], NOW);
  assert.equal(out.win, 'K04');
  assert.deepEqual(paths(out.plan), ['POST /pause']);
  assert.equal(out.plan.who, 'IKA');
  assert.equal(s.bot, 'running', 'gerçek durum komut gitmeden değişmez');
  assert.equal(s.stops.length, 0);
});

test('kural: "selfSell" açıkken satış sorulmadan plana girer', () => {
  const { s, evs } = step({}, { status: [{ ...TRADE, amount: 0.006 }] });
  const out = liveReact(E, s, evs.find(e => e.ev === 'OVER_CAP'), NOW, { selfSell: true });
  assert.deepEqual(paths(out.plan), ['POST /forceexit']); assert.equal(out.plan.who, 'IKA');
  assert.ok(out.plan.calls[0].body.amount > 0 && out.plan.calls[0].body.amount < s.coins[0].trade.qty, 'kısmi satış bütün coini satmaz');
  assert.equal(s.queue.length, 0);
});

test('kural: bağlanırken görülen olayda "selfSell" açık olsa da satış sorulur', () => {
  const { s, evs } = step({}, { status: [{ ...TRADE, amount: 0.006 }] });
  const out = liveReact(E, s, evs.find(e => e.ev === 'OVER_CAP'), NOW, { hold: true, selfSell: true });
  assert.equal(out.plan, null); assert.equal(s.queue.length, 1);
});

test('kural: "leaveSells" açıkken satış ne gider ne sorulur, öbür işler gider', () => {
  const { s, evs } = step({}, { status: [{ ...TRADE, amount: 0.006 }] });
  const out = liveReact(E, s, evs.find(e => e.ev === 'OVER_CAP'), NOW, { leaveSells: true });
  assert.equal(out.plan, null); assert.equal(s.queue.length, 0);
  assert.ok(out.lines.some(l => /nöbetçi gönderir/.test(l)), out.lines.join(' | '));
});

test('kural: pay sınırı aşılınca IKA satışı kendi başına göndermez, önce sorar', () => {
  const { s, evs } = step({}, { status: [{ ...TRADE, amount: 0.006 }] });
  const ev = evs.find(e => e.ev === 'OVER_CAP');
  assert.equal(ev.first, undefined);
  const out = liveReact(E, s, ev, NOW), c = s.coins[0];
  assert.equal(out.win, 'K11'); assert.equal(out.plan, null, 'satış sorulmadan gitmez');
  assert.equal(s.queue.length, 1); assert.match(s.queue[0].body, /size sormadan göndermez/);
  // Aynı olay yeniden gelirse ikinci soru açılmaz.
  liveReact(E, s, ev, NOW); assert.equal(s.queue.length, 1);
  const yes = liveResolve(E, s, s.queue[0].id, 0, NOW);
  assert.deepEqual(paths(yes.plan), ['POST /forceexit']); assert.equal(yes.plan.who, 'Siz');
  const body = yes.plan.calls[0].body;
  assert.equal(body.tradeid, '7');
  assert.ok(body.amount > 0 && body.amount < c.trade.qty, 'kısmi satış bütün coini satmaz');
  assert.match(yes.plan.calls[0].label, /kısmi satışı/);
  // Satıştan sonra pay sınıra iner.
  const total = s.cash + c.value, left = c.value - body.amount * c.trade.now;
  assert.ok(Math.abs(left / total * 100 - c.cap) < 0.5);
  assert.equal(s.orders.length, 0, 'örnek emir gerçek duruma yazılmaz');
});

test('kural: koruyucu emir 60 saniyedir yoksa IKA coini dondurur ve işlemi yeniden okur', () => {
  const gone = { status: [{ ...TRADE, orders: [] }] };
  const { s, evs } = missing(gone);
  const out = liveReact(E, s, evs.find(e => e.ev === 'STOP_MISSING'), NOW);
  assert.equal(out.win, 'K01');
  assert.deepEqual(paths(out.plan), ['POST /locks', 'POST /trades/7/reload']);
  assert.equal(out.plan.calls[0].body[0].reason, 'IKA kuralı K01');
  assert.equal(out.plan.calls[0].body[0].pair, 'BTC/USDT');
});

test('kural: kuralın kilidi panelde kuralın adıyla görünür ve ikinci kez konmaz', () => {
  const gone = { status: [{ ...TRADE, orders: [] }], locks: { locks: [{ id: 5, active: true, pair: 'BTC/USDT', reason: 'IKA kuralı K01' }] } };
  const { s, evs } = missing(gone);
  assert.deepEqual(s.coins[0].locks, { K01: true });
  assert.match(s.coins[0].why, /koruyucu|İşlem açık/i);
  const out = liveReact(E, s, evs.find(e => e.ev === 'STOP_MISSING'), NOW);
  assert.deepEqual(paths(out.plan), ['POST /trades/7/reload']);
});

test('kural: düşüş sınırı geçince IKA alımı kendisi durdurur, satışı ise sorar', () => {
  const p = E.initialState().params, { s, evs } = step({}, { profit: { current_drawdown: (p.drawdown + 0.1) / 100 } });
  const out = liveReact(E, s, evs[0], NOW);
  assert.equal(out.win, 'K05');
  assert.deepEqual(paths(out.plan), ['POST /pause']);
  assert.equal(out.plan.mark, 'stop', 'IKA\'nın durdurması hatırlanır');
  assert.equal(s.queue.length, 1);
  assert.equal(s.halted, false, 'panel kendi kendine "durdum" demez. Durumu sunucu söyler');
  const yes = liveResolve(E, s, s.queue[0].id, 0, NOW);
  assert.deepEqual(paths(yes.plan), ['POST /pause', 'POST /forceexit']);
  assert.deepEqual(yes.plan.calls[1].body, { tradeid: '7' });
});

test('kural: soran kural karar ister ve hiçbir komut göndermez', () => {
  const silent = { health: { last_process_ts: Math.floor(NOW / 1000) - 3600 } };
  const { s, evs } = step({}, silent);
  const out = liveReact(E, s, evs.find(e => e.ev === 'FT_SILENT'), NOW);
  assert.equal(out.win, 'K02'); assert.equal(out.plan, null);
  assert.equal(s.queue.length, 1); assert.equal(s.queue[0].ruleId, 'K02');
  assert.ok(out.lines.some(l => /Kararınız istendi/.test(l)));
  // "Bekle" cevabı işi kapatır ve komut göndermez.
  const wait = s.queue[0].options.findIndex(o => o.act === 'noop');
  const r = liveResolve(E, s, s.queue[0].id, wait, NOW);
  assert.equal(r.ok, true); assert.equal(r.plan, null); assert.equal(s.queue.length, 0); assert.equal(s.done.length, 1);
});

test('kural: koşul sağlanmazsa hiçbir kural seçilmez ve plan yoktur', () => {
  const s = state({});
  const out = liveReact(E, s, { ev: 'OVER_CAP', facts: { coin: 'BTC', overBy: 0.5 } }, NOW);
  assert.equal(out.win, null); assert.equal(out.plan, null);
  assert.equal(liveReact(E, s, { ev: 'DAY_LOSS', text: 'x' }, NOW).win, null);
  assert.deepEqual(liveReact(E, s, { ev: null, text: 'x' }, NOW), { win: null, lines: [], asks: [], plan: null });
});

test('kural: riski artıran iş IKA\'nın planına girmez, sizin kararınızla girer', () => {
  const locked = { locks: { locks: [{ id: 9, active: true, pair: 'ETH/USDT', reason: 'IKA kuralı K12' }] }, config: { ...snap().config, state: 'paused' } };
  const s = state(locked);
  // Kilidi açma kararı sırada bekliyor.
  s.queue.unshift({ id: 'q1', ruleId: 'K12', title: 'ETH yeniden açılsın mı?', body: '', coin: 'ETH', options: [{ label: 'Aç', act: 'unlock' }, { label: 'Kapalı kalsın', act: 'noop' }], pv: s.pv, paramsVersion: s.paramsVersion, rulesVersion: s.rulesVersion });
  const r = liveResolve(E, s, 'q1', 0, NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(paths(r.plan), ['DELETE /locks/9']);
  assert.equal(liveResolve(E, s, 'q1', 0, NOW).ok, false, 'aynı karar ikinci kez uygulanmaz');
});

test('kural: farkı okuyan işlev kilidi, durdurmayı ve satışı ayırır', () => {
  const a = state({}), b = structuredClone(a);
  E.lockCoin(b.coins[1], 'K12'); E.setBot(b, 'stopentry', 'deneme', 'machine', 'K03');
  const fx = diffEffects(a, b);
  assert.deepEqual(fx.locks, [{ coin: 'ETH', key: 'K12' }]); assert.equal(fx.pause, true); assert.equal(fx.haltAll, false); assert.deepEqual(fx.sells, []);
});

test('kural: panel bağlanırken gördüğü sorunda kendi başına iş yapmaz, önce sorar', () => {
  const s = state({ status: [{ ...TRADE, amount: 0.006 }] });
  const evs = detectEvents(null, liveView(s), s.params), ev = evs.find(e => e.ev === 'OVER_CAP');
  assert.equal(ev.first, true);
  const out = liveReact(E, s, ev, NOW, { hold: true });
  assert.equal(out.win, 'K11'); assert.equal(out.plan, null);
  assert.equal(s.queue.length, 1); assert.match(s.queue[0].body, /Panel bağlanırken ya da uzun bir aradan sonra şu olayı gördü/);
  const no = structuredClone(s), rn = liveResolve(E, no, no.queue[0].id, 1, NOW);
  assert.equal(rn.ok, true); assert.equal(rn.plan, null);
  const yes = liveResolve(E, s, s.queue[0].id, 0, NOW);
  assert.equal(yes.ok, true); assert.deepEqual(paths(yes.plan), ['POST /forceexit']); assert.equal(yes.plan.who, 'Siz');
  assert.equal(s.queue.length, 0);
});

test('kural: bağlanırken sorulan iş, koşul kalktıysa yapılmaz', () => {
  const s = state({ status: [{ ...TRADE, amount: 0.006 }] });
  const ev = detectEvents(null, liveView(s), s.params).find(e => e.ev === 'OVER_CAP');
  liveReact(E, s, ev, NOW, { hold: true });
  applyLive(E, s, snap({ status: [] }));
  const yes = liveResolve(E, s, s.queue[0].id, 0, NOW);
  assert.equal(yes.plan, null); assert.match(yes.notes[0], /İş yapılmadı/);
});

test('kural: satılacak fazla kalmadıysa satış gönderilmez', () => {
  const s = state({});
  const out = liveReact(E, s, { ev: 'OVER_CAP', facts: { coin: 'BTC', overBy: 5 }, text: 'eski olay' }, NOW);
  assert.equal(out.plan, null, 'pay sınırın altındayken eksi tutarlı satış gitmez');
});

test('kural: olayın eski bilgisine güvenilmez, koşul güncel durumdan yeniden hesaplanır', () => {
  const s = state({});
  // Olay "pay 30 puan fazla" diyor ama güncel pay sınırın altında.
  const out = liveReact(E, s, { ev: 'OVER_CAP', facts: { coin: 'BTC', overBy: 30 }, text: 'eski olay' }, NOW, { approved: true });
  assert.equal(out.win, null); assert.equal(out.plan, null); assert.equal(out.gone, true);
  // Coin listeden çıktıysa kural hata vermez.
  const gone = liveReact(E, s, { ev: 'STOP_MISSING', facts: { coin: 'YOK', positionOpen: true, stopMissingSec: 90 }, text: 'x' }, NOW);
  assert.equal(gone.plan, null); assert.equal(gone.gone, true);
});

test('kural: koruyucu emir geri geldiyse bekleyen olay coini dondurmaz', () => {
  const gone = { status: [{ ...TRADE, orders: [] }] }, { s, evs } = missing(gone);
  const ev = evs.find(e => e.ev === 'STOP_MISSING');
  applyLive(E, s, { ...snap({}), at: NOW + 66000 });
  assert.equal(liveReact(E, s, ev, NOW).plan, null);
});

test('kural: nakit bilinmiyorsa pay hesaplanmaz ve pay olayı doğmaz', () => {
  const noCash = { balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100 }] } };
  const { s, evs } = step(noCash, { ...noCash, status: [{ ...TRADE, amount: 0.006 }] });
  assert.equal(s.cashKnown, false);
  assert.equal(evs.some(e => e.ev === 'OVER_CAP'), false);
  assert.equal(liveReact(E, s, { ev: 'OVER_CAP', facts: { coin: 'BTC', overBy: 30 }, text: 'x' }, NOW, { approved: true }).plan, null);
});

test('kural: Freqtrade koruyucu emri borsaya koymuyorsa emir "kayıp" sayılmaz', () => {
  const off = { config: { ...snap().config, stoploss_on_exchange: false }, status: [{ ...TRADE, orders: [] }] };
  const { s, evs } = missing(off);
  assert.equal(s.coins[0].trade.onExch, null); assert.equal(s.health.stops, 'na');
  assert.equal(evs.some(e => e.ev === 'STOP_MISSING'), false);
  assert.match(s.coins[0].why, /Freqtrade kendisi izliyor/);
});

test('kural: satış emri beklerken koruyucu emrin yokluğu sorun sayılmaz', () => {
  const sell = { order_id: 'x9', amount: 0.0006, filled: 0, cost: 60, ft_order_side: 'sell', is_open: true, order_timestamp: NOW };
  const { s, evs } = missing({ status: [{ ...TRADE, orders: [sell] }] });
  assert.equal(s.coins[0].trade.onExch, null);
  assert.equal(evs.some(e => e.ev === 'STOP_MISSING'), false);
});

test('kural: uzun aradan sonra eski sayaç sürmez', () => {
  const gone = { status: [{ ...TRADE, orders: [] }] }, s = state(gone);
  const before = liveView(s);
  applyLive(E, s, { ...snap(gone), at: NOW + 3 * 3600000 });
  assert.equal(liveView(s).coins[0].missSec, 0, 'iki okuma arasında saatler varsa süre baştan sayılır');
  assert.equal(detectEvents(before, liveView(s), s.params).some(e => e.ev === 'STOP_MISSING'), false);
});

test('kural: tutarı sıfıra yuvarlanan fazla, bütün coini sattırmaz', () => {
  const s = state({ status: [{ ...TRADE, amount: 0.006 }] }), c = s.coins[0];
  // Pay sınırın çok az üstünde kalsın.
  c.cap = c.value / (s.cash + c.value) * 100 - 0.0001;
  const out = liveReact(E, s, { ev: 'OVER_CAP', facts: { coin: 'BTC' }, text: 'x' }, NOW, { approved: true });
  assert.equal(out.plan, null);
});

test('kural: yeni alım zaten kapalıyken kural bunu söyler', () => {
  const p = E.initialState().params, paused = { config: { ...snap().config, state: 'paused' } };
  const { s, evs } = step(paused, { ...paused, daily: { data: [{ rel_profit: -(p.dayLoss + 0.1) / 100 }] } });
  const out = liveReact(E, s, evs.find(e => e.ev === 'DAY_LOSS'), NOW);
  assert.equal(out.plan, null);
  assert.ok(out.lines.some(l => /zaten kapalı/.test(l)));
  assert.doesNotMatch(s.lastEval.message, /sattı|durdurdu/);
});

test('kural: kuralın kilidini siz açabilirsiniz, panel önce onay ister', () => {
  const s = state({ locks: { locks: [{ id: 5, active: true, pair: 'ETH/USDT', reason: 'IKA kuralı K01' }] } });
  const plan = liveCommand(s, 'unlock', 'ETH', NOW);
  assert.deepEqual(paths(plan), ['DELETE /locks/5']); assert.ok(plan.confirm);
});
