// "Şimdi yapılacak iş" kartı: sayfa tek bir işi öne çıkarır. Tarayıcı gerekmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
import { DurumViewModel } from './uygulama/src/features/durum/durum-viewmodel.js';
import { durumView } from './uygulama/src/features/durum/durum-view.js';
import { LIVE_ALLOWED, LIVE_COMMANDS } from './uygulama/src/domain/live.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
globalThis.IkaW3 ??= new Proxy({}, { get: () => () => '' });
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;

const NOW = Date.UTC(2026, 11, 7, 9, 0, 0);
const TRADE = { trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true, amount: 0.003, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
  orders: [{ order_id: 's1', amount: 0.003, filled: 0, cost: 273, ft_order_side: 'stoploss', is_open: true, order_timestamp: NOW }] };
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [TRADE], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: { current_drawdown: 0.01 }, daily: { data: [{ rel_profit: -0.012 }] }, ...over,
});
const live = over => { const m = new IkaModel({ engine: E, helpers: Y, storage: null }); m.goLive(snap(over)); return m; };
const next = m => new DurumViewModel(m).next;

test('şimdi: canlıda iş yokken kart "yapılacak iş yok" der ve düğme göstermez', () => {
  const n = next(live());
  assert.equal(n.key, 'yok'); assert.equal(n.text, 'Şu an yapılacak iş yok.'); assert.equal(n.button, null);
});

test('şimdi: yeni alım kapalıysa kart bunu söyler ama alımı açmayı önermez', () => {
  const n = next(live({ config: { ...snap().config, state: 'paused' } }));
  assert.equal(n.key, 'yok'); assert.match(n.why, /Yeni alım kapalı/); assert.equal(n.button, null);
});

test('şimdi: bekleyen karar varsa kart ilk kararı gösterir', () => {
  const m = live();
  E.ask(m.s, 'K05', 'Deneme kararı verilsin mi?', 'Gövde.', [{ label: 'Evet', act: 'noop' }, { label: 'Hayır', act: 'noop' }]);
  const n = next(m);
  assert.equal(n.key, 'karar'); assert.match(n.text, /Deneme kararı verilsin mi\?/);
  assert.equal(n.button.act, 'durum-odak');
});

test('şimdi: koruyucu emri borsada olmayan işlem karardan ve alarmdan önce gelir', () => {
  const m = live({ status: [{ ...TRADE, orders: [] }] }); m.s.liveAlert = 'x';
  E.ask(m.s, 'K05', 'Deneme kararı verilsin mi?', 'Gövde.', [{ label: 'Evet', act: 'noop' }]);
  const n = next(m);
  assert.equal(n.key, 'koruma'); assert.match(n.text, /BTC/); assert.equal(n.button.href, '#coin/BTC');
});

test('şimdi: Freqtrade durdurulduğu halde alım yapıyorsa kart tek tıkla durdurmayı sunar', () => {
  const m = live(); m.s.liveAlert = 'Yeni alımı siz durdurmuştunuz ama Freqtrade yeniden alım yapıyor.';
  const n = next(m);
  assert.equal(n.key, 'alarm'); assert.equal(n.button.act, 'acil-do'); assert.equal(n.button.arg, 'entry');
});

test('şimdi: sunucu susarsa kart önce bağlantıyı gösterir', () => {
  const m = live({ status: [{ ...TRADE, orders: [] }] }); m.s.health.ft = 'bad'; m.s.liveAlert = 'x';
  const n = next(m);
  assert.equal(n.key, 'baglanti'); assert.equal(n.button.href, '#baglanti');
});

test('şimdi: örnekte IKA durduysa kart yeniden başlatmayı tek düğmeyle sunar', () => {
  const m = new IkaModel({ engine: E, helpers: Y, storage: null }); m.s.halted = true;
  const n = next(m);
  assert.equal(n.key, 'durdu'); assert.equal(n.button.act, 'resume');
  const out = String(durumView({ model: m, wide: false }));
  assert.equal(out.split('data-act="resume"').length - 1, 1, 'aynı düğme iki kez çizilmez');
});

test('şimdi: karttaki her düğme canlıda çalışan bir iştir', () => {
  const cases = [live(), live({ status: [{ ...TRADE, orders: [] }] })];
  const a = live(); a.s.liveAlert = 'x'; cases.push(a);
  const q = live(); E.ask(q.s, 'K05', 'Soru?', 'Gövde.', [{ label: 'Evet', act: 'noop' }]); cases.push(q);
  for (const m of cases) { const b = next(m).button; if (b && b.act) assert.ok(LIVE_ALLOWED.has(b.act) || LIVE_COMMANDS.has(b.act), b.act); }
});

test('şimdi: kart sayfanın ilk bölümüdür', () => {
  for (const wide of [false, true]) {
    const out = String(durumView({ model: live(), wide }));
    assert.ok(out.indexOf('Şimdi yapılacak iş') > -1 && out.indexOf('Şimdi yapılacak iş') < out.indexOf('Her şey yolunda mı?'));
  }
});

test('şimdi: Freqtrade durmuşsa kart bağlantı sorunu demez', () => {
  const old = { last_process_ts: Math.floor(NOW / 1000) - 99999 };
  const m = live({ config: { ...snap().config, state: 'stopped' }, health: old });
  assert.equal(m.s.health.ft, 'na');
  const n = next(m);
  assert.equal(n.key, 'durmus'); assert.equal(n.tone, 'warn'); assert.equal(n.button, null);
  assert.equal(next(live({ config: { ...snap().config, state: 'stopped' }, health: old, status: [] })).key, 'yok');
});

test('şimdi: açık sorun varken kart "iş yok" demez', () => {
  const m = new IkaModel({ engine: E, helpers: Y, storage: null }); m.s.queue = [];
  assert.ok(E.openProblems(m.s).length > 0);
  const n = next(m); assert.equal(n.key, 'sorun'); assert.equal(n.tone, 'warn');
});

test('şimdi: Freqtrade ayarını okurken panel "Yeni alımı aç" düğmesi göstermez', () => {
  const m = live({ config: { ...snap().config, state: 'reload_config' } });
  assert.equal(new DurumViewModel(m).liveStop, 'reload');
  assert.equal(String(durumView({ model: m, wide: true })).includes('data-act="resume"'), false);
});

test('şimdi: bekleyen karar varken "Durum" sayfası kararı bir kez gösterir', () => {
  for (const wide of [false, true]) {
    const m = live(); E.ask(m.s, 'K05', 'Soru sorulsun mu?', 'Gövde.', [{ label: 'Evet', act: 'noop' }]);
    const out = String(durumView({ model: m, wide }));
    // Karar kartı sayfanın ilk bölümüdür. Aynı kararı gösteren ikinci kart çizilmez.
    assert.ok(!out.includes('Şimdi yapılacak iş'));
    assert.ok(out.indexOf('Sizden beklenen') > -1 && out.indexOf('Sizden beklenen') < out.indexOf('Her şey yolunda mı?'));
    assert.equal(out.split('<h3>Soru sorulsun mu?</h3>').length - 1, 1);
  }
});
