// Canlı bağlantı: Freqtrade istemcisi ve canlı verinin panel durumuna çevrilmesi. Tarayıcı gerekmez.
// Cevap biçimleri Freqtrade'in "api_schemas.py" dosyasındaki modellerden alındı (API sürümü 2.51).
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { FreqtradeClient, cleanBase } from './uygulama/src/services/freqtrade.js';
import { applyLive, LIVE_ALLOWED, liveBlocked, liveCommand, LIVE_COMMANDS, commandReport } from './uygulama/src/domain/live.js';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
/* Sahte sunucu. Her isteği kaydeder. */
function server(routes) {
  const calls = [];
  const fetch = async (url, opt = {}) => { calls.push({ url, method: opt.method || 'GET', headers: opt.headers || {}, body: opt.body }); const f = routes[(opt.method || 'GET') + ' ' + url.replace(/^https?:\/\/[^/]+/, '')]; if (!f) return res(404, {}); return f(opt, calls); };
  return { fetch, calls };
}

test('adres temizlenir: sondaki eğik çizgi ve "/api/v1" atılır, http dışı adres reddedilir', () => {
  assert.equal(cleanBase(' http://ika.tail.ts.net:8080/ '), 'http://ika.tail.ts.net:8080');
  assert.equal(cleanBase('http://10.0.0.5:8080/api/v1/'), 'http://10.0.0.5:8080');
  assert.equal(cleanBase('javascript:alert(1)'), '');
  assert.equal(cleanBase('ftp://x'), '');
  assert.equal(cleanBase(''), '');
});

test('giriş: parola yalnız giriş isteğinde gider ve saklanmaz', async () => {
  const st = mem();
  const sv = server({ 'POST /api/v1/token/login': () => res(200, { access_token: 'A1', refresh_token: 'R1' }) });
  const c = new FreqtradeClient({ fetch: sv.fetch, storage: st });
  const out = await c.login('http://sunucu:8080/', 'deneme', 'gizli-deneme');
  assert.equal(out.ok, true);
  assert.equal(sv.calls[0].url, 'http://sunucu:8080/api/v1/token/login');
  assert.equal(sv.calls[0].headers.Authorization, 'Basic ' + Buffer.from('deneme:gizli-deneme').toString('base64'));
  assert.equal(c.connected, true);
  const saved = [...st.m.values()].join(' ');
  assert.ok(!saved.includes('gizli-deneme'), 'parola saklanmaz');
  assert.ok(saved.includes('R1') && saved.includes('http://sunucu:8080'), 'adres ve yenileme anahtarı saklanır');
});

test('giriş hatası düz cümleyle döner', async () => {
  const c1 = new FreqtradeClient({ fetch: server({ 'POST /api/v1/token/login': () => res(401, {}) }).fetch, storage: mem() });
  const a = await c1.login('http://s:8080', 'x', 'y');
  assert.equal(a.ok, false); assert.match(a.msg, /Kullanıcı adı ya da parola yanlış/);
  const c2 = new FreqtradeClient({ fetch: async () => { throw new TypeError('Failed to fetch'); }, storage: mem() });
  const b = await c2.login('http://s:8080', 'x', 'y');
  assert.equal(b.ok, false); assert.match(b.msg, /Sunucuya ulaşılamadı/);
  const d = await c2.login('s:8080', 'x', 'y');
  assert.match(d.msg, /Adres "http:\/\/" ile başlamalı/);
});

test('okuma isteği anahtarı taşır. Anahtar eskiyince bir kez yenilenir', async () => {
  let n = 0;
  const sv = server({
    'POST /api/v1/token/login': () => res(200, { access_token: 'A1', refresh_token: 'R1' }),
    'GET /api/v1/count': opt => (opt.headers.Authorization === 'Bearer A2' ? res(200, { current: 1, max: 3, total_stake: 10 }) : (n++, res(401, {}))),
    'POST /api/v1/token/refresh': opt => (opt.headers.Authorization === 'Bearer R1' ? res(200, { access_token: 'A2' }) : res(401, {})),
  });
  const c = new FreqtradeClient({ fetch: sv.fetch, storage: mem() });
  await c.login('http://s:8080', 'u', 'p');
  assert.deepEqual(await c.get('/count'), { current: 1, max: 3, total_stake: 10 });
  assert.equal(n, 1, 'eski anahtar bir kez denenir');
  assert.equal(sv.calls.filter(x => x.url.endsWith('/token/refresh')).length, 1);
});

test('yenileme de reddedilirse bağlantı kapanır ve hata "auth" olur', async () => {
  const sv = server({ 'POST /api/v1/token/login': () => res(200, { access_token: 'A1', refresh_token: 'R1' }), 'GET /api/v1/count': () => res(401, {}), 'POST /api/v1/token/refresh': () => res(401, {}) });
  const st = mem(), c = new FreqtradeClient({ fetch: sv.fetch, storage: st });
  await c.login('http://s:8080', 'u', 'p');
  await assert.rejects(() => c.get('/count'), e => e.kind === 'auth');
  assert.equal(c.connected, false);
  assert.ok(![...st.m.values()].join(' ').includes('R1'), 'geçersiz anahtar silinir');
});

test('sayfa yenilenince kayıtlı bağlantı geri gelir', async () => {
  const st = mem();
  const sv = server({ 'POST /api/v1/token/login': () => res(200, { access_token: 'A1', refresh_token: 'R1' }), 'POST /api/v1/token/refresh': () => res(200, { access_token: 'A9' }), 'GET /api/v1/ping': () => res(200, { status: 'pong' }) });
  await new FreqtradeClient({ fetch: sv.fetch, storage: st }).login('http://s:8080', 'u', 'p');
  const c = new FreqtradeClient({ fetch: sv.fetch, storage: st });
  assert.equal(c.connected, true); assert.equal(c.base, 'http://s:8080');
  await c.get('/ping');
  assert.equal(sv.calls.at(-1).headers.Authorization, 'Bearer A9');
});

/* Örnek canlı veri. Alan adları Freqtrade modelleriyle aynıdır. */
const NOW = 1_800_000_000_000;
const snap = (over = {}) => ({
  at: NOW,
  config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', max_open_trades: 3, stoploss_on_exchange: true, strategy: 'IkaStrateji', version: '2026.11', bot_name: 'ika' },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', total: 1200, total_bot: 100, currencies: [
    { currency: 'USDT', free: 1100, balance: 1100, used: 0, bot_owned: 40, est_stake: 1100, est_stake_bot: 40, stake: 'USDT' },
    { currency: 'BTC', free: 0.0006, balance: 0.0006, used: 0, bot_owned: 0.0006, est_stake: 60, est_stake_bot: 60, stake: 'USDT' }] },
  status: [{ trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', quote_currency: 'USDT', is_open: true, amount: 0.0006, stake_amount: 57, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000, has_open_orders: false, open_timestamp: NOW - 3_600_000,
    orders: [{ pair: 'BTC/USDT', order_id: 'b1', status: 'closed', amount: 0.0006, filled: 0.0006, safe_price: 95000, cost: 57, ft_order_side: 'buy', order_type: 'limit', is_open: false, order_timestamp: NOW - 3_600_000 },
      { pair: 'BTC/USDT', order_id: 's1', status: 'open', amount: 0.0006, filled: 0, safe_price: 91000, cost: 54.6, ft_order_side: 'stoploss', order_type: 'stop_loss_limit', is_open: true, order_timestamp: NOW - 3_500_000 }] }],
  whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] },
  locks: { lock_count: 1, locks: [{ id: 3, active: true, pair: 'ETH/USDT', side: '*', reason: 'Elle kilit', lock_end_timestamp: NOW + 60_000 }] },
  profit: { current_drawdown: 0.031, max_drawdown: 0.05, profit_all_coin: 3 },
  daily: { data: [{ date: '2026-12-07', abs_profit: -1.5, rel_profit: -0.012, starting_balance: 100, trade_count: 1 }] },
  ...over,
});
const live = over => { const s = E.initialState(); applyLive(E, s, snap(over)); return s; };

test('canlı veri: nakit ve coinler yalnız IKA\'nın payını gösterir', () => {
  const s = live();
  assert.equal(s.cash, 40, 'nakit botun payıdır, hesabın tamamı değildir');
  assert.deepEqual(s.coins.map(c => c.id), ['BTC', 'ETH']);
  const btc = s.coins[0];
  assert.equal(btc.value, 60);
  assert.deepEqual(btc.trade, { id: 7, qty: 0.0006, entry: 95000, now: 100000, stop: 91000, onExch: true });
  assert.equal(btc.name, 'Bitcoin');
  assert.equal(s.coins[1].value, 0); assert.equal(s.coins[1].trade, null);
  assert.equal(s.live, true);
});

test('canlı veri: Freqtrade kilidi coinde alımı dondurulmuş gösterir', () => {
  const s = live();
  assert.equal(s.coins[1].lock, true);
  assert.equal(s.coins[0].lock, false);
  assert.match(Y.coinStatus(s.coins[1]), /Alım donduruldu/);
});

test('canlı veri: koruyucu emir borsada yoksa sağlık satırı sorun gösterir', () => {
  const st = snap(); st.status[0].orders = st.status[0].orders.filter(o => o.ft_order_side !== 'stoploss');
  const s = E.initialState(); applyLive(E, s, st);
  assert.equal(s.coins[0].trade.onExch, false);
  assert.equal(s.health.stops, 'bad');
  assert.equal(live().health.stops, 'ok');
});

test('canlı veri: Freqtrade sessizse ve durmuşsa panel bunu gösterir', () => {
  const quiet = live({ health: { last_process_ts: Math.floor(NOW / 1000) - 900 } });
  assert.equal(quiet.health.ft, 'bad');
  assert.equal(live().health.ft, 'ok');
  assert.equal(live().bot, 'running');
  assert.equal(live({ config: { ...snap().config, state: 'stopped' } }).bot, 'stopped');
  assert.equal(live({ config: { ...snap().config, state: 'paused' } }).bot, 'stopentry');
});

test('canlı veri: ölçülmeyen satır "sorun yok" demez', () => {
  const rows = Y.healthRows(live());
  const by = l => rows.find(r => r.label === l);
  assert.equal(by('Bakiye').state, 'na'); assert.equal(by('Bakiye').value, 'Henüz ölçülmüyor');
  assert.equal(by('Borsa anahtarı').state, 'na');
  assert.equal(by('Freqtrade').state, 'ok');
  assert.equal(E.problems(live()).length, 0, 'ölçülmeyen satır sorun sayılmaz');
});

test('canlı veri: kayıp ve düşüş yüzdeleri Freqtrade\'den gelir', () => {
  const s = live();
  assert.equal(s.ddPct, 3.1);
  assert.equal(s.dayLossPct, 1.2);
  assert.equal(live({ daily: { data: [{ rel_profit: 0.02 }] } }).dayLossPct, 0, 'kârlı gün kayıp sayılmaz');
});

test('canlı veri: bugün kapanan işlemlerin sonucu Freqtrade\'den gelir, okunamazsa boş kalır', () => {
  assert.deepEqual(live().dayGain, { abs: -1.5, count: 1 });
  assert.deepEqual(live({ daily: { data: [{ abs_profit: 2.345, trade_count: 3 }] } }).dayGain, { abs: 2.35, count: 3 });
  assert.deepEqual(live({ daily: { data: [{ abs_profit: 0 }] } }).dayGain, { abs: 0, count: null });
  // Sunucu sayıyı vermezse panel sıfır yazmaz.
  assert.equal(live({ daily: { data: [{ rel_profit: 0.02 }] } }).dayGain, null);
  assert.equal(live({ daily: null }).dayGain, null);
  assert.equal(live({ daily: { data: [] } }).dayGain, null);
});

test('canlı veri: son 28 günün günlük sonuçları ve kapanan işlemleri okunur', () => {
  const gun = (abs, n) => ({ abs_profit: abs, trade_count: n });
  const s = live({ daily: { data: [gun(2, 1), gun(-1.5, 2), ...Array.from({ length: 40 }, () => gun(0, 0))] },
    trades: { trades: [{ trade_id: 1, pair: 'BTC/USDT', is_open: false, close_profit_abs: 2.004, close_timestamp: NOW - 3600000 }, { trade_id: 2, pair: 'ETH/USDT', is_open: false, close_profit_abs: -1, close_timestamp: NOW - 40 * 86400000 }, { trade_id: 3, pair: 'SOL/USDT', is_open: true }] } });
  assert.equal(s.days.length, 28); assert.deepEqual(s.days.slice(0, 2), [{ abs: 2, count: 1 }, { abs: -1.5, count: 2 }]);
  // 40 gün önce kapanan işlem ve açık işlem listeye girmez.
  assert.deepEqual(s.closedAll, [{ coin: 'BTC', profit: 2, at: NOW - 3600000 }]);
  assert.equal(s.closedFull, true);
  // Bir günün sayısı eksikse panel günleri uydurmaz.
  assert.equal(live({ daily: { data: [gun(2, 1), { rel_profit: 0.1 }] } }).days, null);
  const y = live({ daily: null, trades: null });
  assert.equal(y.days, null); assert.equal(y.closedAll, null); assert.equal(y.closedFull, null);
});

test('canlı veri: açık emirler emir listesine gelir', () => {
  const st = snap(); st.status[0].orders.push({ pair: 'BTC/USDT', order_id: 'x9', status: 'open', amount: 0.0003, filled: 0.0001, safe_price: 101000, cost: 30.3, ft_order_side: 'sell', order_type: 'limit', is_open: true, order_timestamp: NOW - 60_000 });
  const s = E.initialState(); applyLive(E, s, st);
  const o = s.orders.find(x => x.id === 'x9');
  assert.equal(o.coin, 'BTC'); assert.equal(o.side, 'sell'); assert.equal(o.status, 'partial'); assert.equal(o.amount, 30.3);
  assert.ok(!s.orders.some(x => x.id === 's1'), 'koruyucu emir ayrı gösterilir, emir listesine girmez');
  assert.equal(s.coins[0].pending, 'x9');
});

test('canlı veri ikinci kez gelince panelin kendi kayıtları korunur', () => {
  const s = live();
  s.coins[0].cap = 11; E.log(s, '-', 'Deneme kaydı.', 'Siz');
  applyLive(E, s, snap());
  assert.equal(s.coins[0].cap, 11);
  assert.equal(s.events[0].text, 'Deneme kaydı.');
});

test('canlı bağlantıda yalnız okuma işleri açıktır. Listede olmayan her iş kapalıdır', () => {
  for (const a of ['raise-go', 'lower', 'lower-go', 'karar', 'timeout', 'reply', 'sim', 'redeliver', 'live', 'reset-demo',
    'yarin-eklenecek-is']) assert.equal(liveBlocked({ live: true }, a), true, a);
  for (const a of ['filter', 'hist-tab', 'rule-who', 'fiyat-coin', 'coin-menu', 'csv', 'dlg-close', 'baglanti-kes']) { assert.ok(LIVE_ALLOWED.has(a), a); assert.equal(liveBlocked({ live: true }, a), false, a); }
  assert.equal(liveBlocked({ live: false }, 'sell'), false);
});

test('canlı bağlantıda motor kuralı ve ayarı değiştirmez', () => {
  const s = live(), rules = JSON.stringify(s.rules), params = JSON.stringify(s.params), q = s.queue.length, o = s.orders.length;
  const a = E.submitDraft(s, { ...s.params, maxCoin: 5 });
  assert.equal(a.ok, false); assert.match(a.msg, /Canlı bağlantıda/);
  const r = E.submitRule(s, { custom: true, id: 'K99', remove: true });
  assert.equal(r.ok, false); assert.match(r.msg, /Canlı bağlantıda/);
  assert.equal(JSON.stringify(s.rules), rules); assert.equal(JSON.stringify(s.params), params);
  assert.equal(s.queue.length, q); assert.equal(s.orders.length, o);
});

test('canlı veri: koruyucu emri borsada olmayan işlem korunuyor diye anlatılmaz', () => {
  const s = live({ status: [{ ...snap().status[0], orders: [] }] });
  assert.equal(s.coins[0].trade.onExch, false);
  assert.match(Y.coinStatus(s.coins[0]), /Koruyucu satış emri borsada görünmüyor/);
});

test('canlı veri: okunamayan fiyat sıfır sayılmaz', () => {
  const s = live({ status: [{ ...snap().status[0], current_rate: null }] });
  const c = s.coins[0];
  assert.equal(c.trade.stale, true);
  assert.equal(c.value, 57, 'değer giriş fiyatıyla hesaplanır');
  assert.match(Y.coinStatus(c), /Güncel fiyat okunamadı/);
});

test('canlı veri: boş ya da eksik cevap paneli bozmaz', () => {
  const s = E.initialState();
  applyLive(E, s, { at: NOW, config: null, health: null, balance: null, status: null, whitelist: null, locks: null, profit: null, daily: null });
  assert.equal(s.live, true); assert.equal(s.cash, 0); assert.deepEqual(s.coins, []);
  assert.equal(E.openRiskPct(s), 0, 'sıfır para sayıyı bozmaz');
  assert.ok(Y.healthRows(s).length > 0);
});

test('canlı veri: botun payı bilinmiyorsa hesabın bütün parası gösterilmez', () => {
  const s = live({ balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100 }] } });
  assert.equal(s.cash, 0);
});

test('canlı veri: "Fiyat verisi" satırı panelin son okumasını anlatır', () => {
  const s = live();
  assert.match(Y.healthRows(s).find(h => h.label === 'Fiyat verisi').value, /Panel veriyi .* önce okudu/);
});

test('şifresiz adres yalnız yerel ağda ve Tailscale ağında kabul edilir', () => {
  for (const a of ['http://localhost:8080', 'http://127.0.0.1:8080', 'http://sunucu:8080', 'http://ika.tail1234.ts.net:8080', 'http://100.101.102.103:8080', 'http://192.168.1.5:8080', 'http://10.0.0.5:8080', 'https://ornek.com']) assert.ok(cleanBase(a), a);
  for (const a of ['http://ornek.com:8080', 'http://8.8.8.8:8080', 'http://100.200.1.1:8080']) assert.equal(cleanBase(a), '', a);
});

test('cevap vermeyen sunucu isteği sonsuza kadar bekletmez', async () => {
  const c = new FreqtradeClient({ fetch: (url, opt) => new Promise((ok, no) => opt.signal.addEventListener('abort', () => no(new Error('abort')))), storage: mem(), timeout: 30 });
  const out = await c.login('http://s:8080', 'x', 'y');
  assert.equal(out.ok, false); assert.match(out.msg, /Sunucuya ulaşılamadı/);
});

test('anahtar eskiyince aynı andaki istekler anahtarı bir kez yeniler', async () => {
  let n = 0;
  const sv = server({
    'POST /api/v1/token/refresh': async () => { n++; await new Promise(r => setTimeout(r, 10)); return res(200, { access_token: 'A2' }); },
    'GET /api/v1/count': () => res(200, {}), 'GET /api/v1/health': () => res(200, {}),
  });
  const st = mem(); st.setItem('ika-canli-baglanti-v1', JSON.stringify({ base: 'http://s:8080', refresh: 'R1' }));
  const c = new FreqtradeClient({ fetch: sv.fetch, storage: st });
  await Promise.all([c.get('/count'), c.get('/health'), c.get('/count')]);
  assert.equal(n, 1);
});

test('model canlıya geçer ve örneğe döner', () => {
  const m = new IkaModel({ engine: E, helpers: Y, storage: null });
  assert.equal(m.live, false);
  m.goLive(snap());
  assert.equal(m.live, true); assert.equal(m.s.cash, 40); assert.equal(m.s.queue.length, 0, 'örnekteki bekleyen karar canlıya taşınmaz');
  m.goSample();
  assert.equal(m.live, false); assert.equal(m.s.cash, 4100);
});

test('canlı veri: ölçülmeyen parça varken panel "Her şey yolunda." demez', async () => {
  const { DurumViewModel } = await import('./uygulama/src/features/durum/durum-viewmodel.js');
  const m = new IkaModel({ engine: E, helpers: Y, storage: null });
  m.goLive(snap());
  const vm = new DurumViewModel(m);
  assert.equal(vm.status.tone, 'warn');
  assert.equal(vm.status.text, 'Ölçülen parçalarda sorun yok. 4 parça henüz ölçülmüyor.');
  m.goSample(); m.s.health.ft = 'ok'; m.s.queue = [];
});

/* ---------- Gerçek komutlar ---------- */
const LOCK = { id: 3, active: true, pair: 'ETH/USDT', reason: 'IKA paneli', side: '*' };
const calls = p => p.calls.map(c => c.method + ' ' + c.path);

test('komut: gerçek iş yapan düğmelerin hepsi komut listesindedir ve sahte işe düşmez', () => {
  for (const a of ['sell-go', 'acil-ok', 'acil-do', 'acil-go', 'lock', 'unlock', 'resume']) { assert.ok(LIVE_COMMANDS.has(a), a); assert.ok(!LIVE_ALLOWED.has(a), a + ' örnek işe düşmemeli'); }
});

test('komut: "Yeni alımı durdur" yalnız alımı durdurur', () => {
  const p = liveCommand(live(), 'acil-do', 'entry', NOW);
  assert.deepEqual(calls(p), ['POST /pause']);
  assert.match(p.done, /Yeni alım durdu/);
  assert.match(liveCommand(live({ config: { ...snap().config, state: 'paused' } }), 'acil-ok', 'entry', NOW).error, /zaten kapalı/);
});

test('komut: "Hepsini sat ve durdur" önce alımı durdurur, sonra bütün işlemleri satar', () => {
  assert.equal(liveCommand(live(), 'acil-do', 'all', NOW).pass, true, 'önce onay penceresi açılır');
  const p = liveCommand(live(), 'acil-go', 'all', NOW);
  assert.deepEqual(calls(p), ['POST /pause', 'POST /forceexit']);
  assert.deepEqual(p.calls[1].body, { tradeid: '7' }, 'her işlem kendi kimliğiyle satılır');
  assert.equal(p.calls[1].soft, true); assert.equal(p.calls[0].alt, '/stopentry');
  const none = liveCommand(live({ status: [] }), 'acil-ok', 'all', NOW);
  assert.deepEqual(calls(none), ['POST /pause']);
  assert.match(none.done, /Açık işlem yok/);
  assert.match(liveCommand(live({ config: { ...snap().config, state: 'stopped' } }), 'acil-go', 'all', NOW).error, /Freqtrade durmuş/);
});

test('komut: açık işlem varken motor durmaz', () => {
  assert.match(liveCommand(live(), 'acil-do', 'engine', NOW).error, /Açık işlem var/);
  assert.deepEqual(calls(liveCommand(live({ status: [] }), 'acil-ok', 'engine', NOW)), ['POST /stop']);
});

test('komut: satış yalnız o işlemi satar. Yarım satış miktarın yarısını gönderir', () => {
  const full = liveCommand(live(), 'sell-go', 'BTC:full:7:0.0006', NOW);
  assert.deepEqual(full.calls.map(c => [c.method, c.path, c.body]), [['POST', '/forceexit', { tradeid: '7' }]]);
  assert.ok(full.calls[0].timeout >= 30000, 'satış isteği daha uzun bekler');
  const half = liveCommand(live(), 'sell-go', 'BTC:half:7:0.0006', NOW);
  assert.deepEqual(half.calls[0].body, { tradeid: '7', amount: 0.0003 });
  assert.match(liveCommand(live(), 'sell-go', 'ETH:full', NOW).error, /açık işlem yok/);
  assert.match(liveCommand(live(), 'sell-go', 'YOK:full', NOW).error, /açık işlem yok/);
  assert.match(liveCommand(live({ config: { ...snap().config, state: 'stopped' } }), 'sell-go', 'BTC:full:7:0.0006', NOW).error, /Freqtrade durmuş/);
  // Pencere açıkken işlem değiştiyse satış gitmez. Örnek veriyle açılan pencerenin düğmesi kimlik taşımaz.
  for (const a of ['BTC:full', 'BTC:full:9:0.0006', 'BTC:half:7:0.0012']) assert.match(liveCommand(live(), 'sell-go', a, NOW).error, /İşlem değişti/, a);
});

test('komut: dondurma kilit koyar, açma yalnız panelin kilidini siler', () => {
  const p = liveCommand(live(), 'lock', 'ETH', NOW);
  assert.equal(calls(p)[0], 'POST /locks');
  assert.equal(p.calls[0].body[0].pair, 'ETH/USDT'); assert.equal(p.calls[0].body[0].reason, 'IKA paneli');
  assert.ok(Date.parse(p.calls[0].body[0].until) > NOW + 300 * 86400000);
  const s = live({ locks: { locks: [LOCK, { id: 4, active: true, pair: 'ETH/USDT', reason: 'Cooldown' }] } });
  const eth = s.coins.find(c => c.id === 'ETH');
  assert.deepEqual(eth.locks, { user: true, ft: true }); assert.deepEqual(eth.lockIds, [3]);
  assert.match(Y.lockReasons(eth), /Alımı siz dondurdunuz\..*Freqtrade/);
  assert.deepEqual(calls(liveCommand(s, 'unlock', 'ETH', NOW)), ['DELETE /locks/3']);
  const other = live({ locks: { locks: [{ id: 4, active: true, pair: 'ETH/USDT', reason: 'Cooldown' }] } });
  assert.match(liveCommand(other, 'unlock', 'ETH', NOW).error, /Panel bu kilidi açamaz/);
});

test('komut: yeniden başlatma Freqtrade\'i başlatır', () => {
  assert.deepEqual(calls(liveCommand(live({ config: { ...snap().config, state: 'paused' } }), 'resume', '', NOW)), ['POST /start']);
  assert.match(liveCommand(live(), 'resume', '', NOW).error, /zaten çalışıyor/);
});

test('istemci: silme isteği gider ve sunucunun hata cümlesi taşınır', async () => {
  const sv = server({
    'POST /api/v1/token/refresh': () => res(200, { access_token: 'A2' }),
    'DELETE /api/v1/locks/3': () => res(200, {}),
    'POST /api/v1/forceexit': () => res(502, { error: 'Error querying /api/v1/forceexit: invalid argument' }),
  });
  const st = mem(); st.setItem('ika-canli-baglanti-v1', JSON.stringify({ base: 'http://s:8080', refresh: 'R1' }));
  const c = new FreqtradeClient({ fetch: sv.fetch, storage: st });
  await c.del('/locks/3');
  assert.equal(sv.calls.at(-1).method, 'DELETE');
  await assert.rejects(c.post('/forceexit', { tradeid: '7' }), e => e.kind === 'http' && e.status === 502 && /invalid argument/.test(e.detail));
});

test('komut: riski artıran iş önce onay ister', () => {
  assert.ok(liveCommand(live({ config: { ...snap().config, state: 'paused' } }), 'resume', '', NOW).confirm);
  const s = live({ locks: { locks: [LOCK] } });
  assert.ok(liveCommand(s, 'unlock', 'ETH', NOW).confirm);
  assert.equal(liveCommand(live(), 'lock', 'ETH', NOW).confirm, undefined, 'riski azaltan iş onay istemez');
  assert.equal(liveCommand(live(), 'acil-do', 'engine', NOW).error !== undefined, true);
  assert.equal(liveCommand(live({ status: [] }), 'acil-do', 'engine', NOW).precheck, 'idle');
});

test('komut raporu: panel emin olmadığı sonucu "bilinmiyor" diye söyler', () => {
  const plan = { done: 'Bitti.', calls: [{ label: 'a' }, { label: 'b' }, { label: 'c' }] };
  assert.deepEqual(commandReport(plan, [{ label: 'a', state: 'ok' }, { label: 'b', state: 'ok' }, { label: 'c', state: 'ok' }]), { ok: true, text: 'Bitti.' });
  const r = commandReport(plan, [{ label: 'a', state: 'ok' }, { label: 'b', state: 'unknown' }]);
  assert.equal(r.ok, false);
  assert.match(r.text, /Yapılan iş: a\./); assert.match(r.text, /Sonucu bilinmiyor: b\. İstek sunucuya ulaşmış olabilir\./); assert.match(r.text, /Gönderilmeyen iş: c\./);
  assert.ok(!/Bitti/.test(r.text));
  assert.match(commandReport(plan, [{ label: 'a', state: 'refused', detail: 'too small' }]).text, /Sunucu kabul etmedi: a\. Sunucunun cevabı: too small/);
});

test('canlı veri: olay kaydının saati gerçek saattir', () => {
  const s = live(); E.log(s, '-', 'Deneme.', 'Siz');
  const d = new Date(NOW);
  // Canlı kayıt günlerce saklanır. Bu yüzden saatin yanında gün de yazılır.
  const ay = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][d.getMonth()];
  assert.equal(s.events[0].time, d.getDate() + ' ' + ay + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));
});

test('istemci: komutun boş cevabı hata sayılmaz', async () => {
  const sv = server({ 'POST /api/v1/token/refresh': () => res(200, { access_token: 'A2' }), 'POST /api/v1/pause': () => ({ ok: true, status: 200, json: async () => { throw new Error('boş'); } }) });
  const st = mem(); st.setItem('ika-canli-baglanti-v1', JSON.stringify({ base: 'http://s:8080', refresh: 'R1' }));
  assert.equal(await new FreqtradeClient({ fetch: sv.fetch, storage: st }).post('/pause'), null);
});
