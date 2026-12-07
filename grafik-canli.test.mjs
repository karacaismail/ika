// Canlı bağlantı denetimi: aynı anda tek bağlantı açık kalır, "Canlı" yazısı yalnız canlı fiyatla çıkar.
import test from 'node:test'; import assert from 'node:assert';
import { createLive, HttpError } from './grafik/src/canli.js';
import * as V from './grafik/src/veri.js';

const tick = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };
const row = (t, c) => [t * 1000, String(c), String(c + 1), String(c - 1), String(c), '1', 0, '1', 1, '1', '1', '0'];
const info = { symbols: [{ symbol: 'BTCUSDT', status: 'TRADING', filters: [{ filterType: 'PRICE_FILTER', tickSize: '0.01' }] }] };

function rig() {
  const calls = [], sockets = [], timers = [], statuses = [], events = [];
  let now = 1_000_000, online = true;
  class FakeWS {
    constructor(url) { this.url = url; this.open = true; sockets.push(this); }
    close() { this.open = false; }
    send(m) { this.onmessage && this.onmessage({ data: JSON.stringify(m) }); }
    drop() { this.open = false; this.onclose && this.onclose(); }
  }
  const d = {
    WebSocket: FakeWS, now: () => now, isOnline: () => online,
    fetchJson: (url, signal) => new Promise((resolve, reject) => {
      const c = { url, resolve, reject, signal };
      signal.addEventListener('abort', () => reject(Object.assign(new Error('iptal'), { name: 'AbortError' })));
      calls.push(c);
    }),
    setTimeout: (fn, ms) => { const t = { fn, ms, on: true }; timers.push(t); return t; },
    clearTimeout: t => { if (t) t.on = false; },
    setInterval: (fn, ms) => { const t = { fn, ms, on: true, every: true }; timers.push(t); return t; },
    clearInterval: t => { if (t) t.on = false; },
    onReset: () => events.push('reset'), onBars: b => events.push('bars:' + b.length), onBar: (b, op, all) => events.push(op + (all ? ':all' : '')),
    onStatus: k => statuses.push(k),
  };
  const live = createLive(d);
  const pending = re => calls.filter(c => re.test(c.url) && !c.done && !c.signal.aborted);
  const answer = (re, body) => pending(re).forEach(c => { c.done = true; c.resolve(body); });
  const fail = (re, err) => pending(re).forEach(c => { c.done = true; c.reject(err); });
  const hist = (n = 3, from = 600) => Array.from({ length: n }, (_, i) => row(from + 60 * i, 100 + i));
  const openSockets = () => sockets.filter(s => s.open);
  const fire = re => timers.filter(t => t.on && (!re || re(t))).forEach(t => { if (!t.every) t.on = false; t.fn(); });
  const msg = (t, c, s = 'BTCUSDT') => ({ e: 'kline', s, k: { t: t * 1000, i: '1m', o: String(c), h: String(c + 1), l: String(c - 1), c: String(c), x: false } });
  return { live, d, calls, sockets, timers, statuses, events, answer, fail, hist, openSockets, fire, msg,
    setNow: v => { now = v; }, addNow: v => { now += v; }, setOnline: v => { online = v; } };
}
async function started(r) {
  r.live.setTarget('BTC', '1m'); r.live.resume(); await tick();
  r.answer(/exchangeInfo/, info); r.answer(/klines/, r.hist()); await tick();
}

test('yükleme bitince tek canlı bağlantı açılır', async () => {
  const r = rig(); await started(r);
  assert.equal(r.openSockets().length, 1);
  assert.match(r.sockets[0].url, /btcusdt@kline_1m$/);
});
test('"Canlı" yazısı ilk canlı fiyattan önce çıkmaz', async () => {
  const r = rig(); await started(r);
  assert.equal(r.statuses.includes('live'), false);
  r.sockets[0].send(r.msg(720, 103)); assert.equal(r.statuses.at(-1), 'live');
});
test('yeniden bağlanırken internet gelirse yine tek bağlantı kalır', async () => {
  const r = rig(); await started(r);
  r.sockets[0].drop(); r.fire(t => !t.every); await tick();          // yeniden bağlanma başladı, geçmiş bekleniyor
  r.live.online(); await tick();                                       // tam o sırada internet geldi
  r.answer(/exchangeInfo/, info); r.answer(/klines/, r.hist()); await tick();
  assert.equal(r.openSockets().length, 1);
  r.live.pause(); assert.equal(r.openSockets().length, 0);
});
test('bölümden çıkınca yarım kalan yükleme bağlantı açmaz', async () => {
  const r = rig(); r.live.setTarget('BTC', '1m'); r.live.resume(); await tick();
  r.live.pause(); await tick();
  assert.equal(r.openSockets().length, 0);
  assert.equal(r.calls.every(c => c.signal.aborted || c.done), true);
});
test('coin hızlı değişirse yalnız son coin gösterilir', async () => {
  const eth = { symbols: [{ ...info.symbols[0], symbol: 'ETHUSDT' }] };
  const r2 = rig(); r2.live.resume(); r2.live.setTarget('BTC', '1m'); r2.live.setTarget('ETH', '1m'); await tick();
  assert.equal(r2.calls.filter(c => /BTCUSDT/.test(c.url)).every(c => c.signal.aborted), true);
  r2.answer(/exchangeInfo\?symbol=ETHUSDT/, eth); r2.answer(/klines\?symbol=ETHUSDT/, r2.hist()); await tick();
  assert.equal(r2.openSockets().length, 1); assert.match(r2.openSockets()[0].url, /ethusdt/);
});
test('veri eskiyince bekleme süresiyle yeniden bağlanır, hemen değil', async () => {
  const r = rig(); await started(r);
  r.addNow(16000); r.fire(t => t.every); await tick();
  assert.equal(r.statuses.at(-1), 'stale');
  assert.equal(r.openSockets().length, 0);
  assert.equal(r.calls.filter(c => !c.done && !c.signal.aborted).length, 0);   // henüz yeni istek yok
  assert.ok(r.timers.some(t => t.on && !t.every && t.ms === 1000));
});
test('arada mum eksikse bekleme süresiyle yeniden yüklenir', async () => {
  const r = rig(); await started(r);
  r.sockets[0].send(r.msg(1200, 120)); await tick();
  assert.equal(r.statuses.at(-1), 'sync');
  assert.ok(r.timers.some(t => t.on && !t.every && t.ms === 1000));
});
test('yeniden yüklemede geçmiş boş gelirse döngüye girmez', async () => {
  const r = rig(); await started(r);
  r.sockets[0].drop(); r.fire(t => !t.every); await tick();
  r.answer(/exchangeInfo/, info); r.answer(/klines/, []); await tick();
  assert.equal(r.openSockets().length, 0);
  assert.ok(r.timers.some(t => t.on && !t.every && t.ms === 2000));
});
test('olmayan parite için "parite yok" yazar', async () => {
  const r = rig(); r.live.setTarget('ZZZQ', '1m'); r.live.resume(); await tick();
  r.fail(/exchangeInfo|klines/, new TypeError('Failed to fetch')); await tick();
  r.answer(/ping/, {}); await tick();
  assert.equal(r.statuses.at(-1), 'nopair');
});
test('bilinen paritede kısa ağ hatası "parite yok" demez', async () => {
  const r = rig(); await started(r);
  r.live.setTarget('ETH', '1m'); await tick(); r.live.setTarget('BTC', '1m'); await tick();
  r.fail(/klines/, new TypeError('Failed to fetch')); await tick(); r.answer(/ping/, {}); await tick();
  assert.equal(r.statuses.at(-1), 'error');
});
test('Binance açık hata verirse "parite yok" yazar', async () => {
  const r = rig(); r.live.setTarget('ZZZQ', '1m'); r.live.resume(); await tick();
  r.fail(/exchangeInfo/, new HttpError(400, { code: -1121 })); await tick();
  assert.equal(r.statuses.at(-1), 'nopair');
});
test('coin listesi boşsa ayrı bir uyarı çıkar', async () => {
  const r = rig(); r.live.setTarget('', '1m'); r.live.resume(); await tick();
  assert.equal(r.statuses.at(-1), 'nocoin'); assert.equal(r.calls.length, 0);
});
test('internet gidince bağlantı kapanır ve bekleme kurulmaz', async () => {
  const r = rig(); await started(r);
  r.setOnline(false); r.live.offline();
  assert.equal(r.statuses.at(-1), 'offline'); assert.equal(r.openSockets().length, 0);
  assert.equal(r.timers.filter(t => t.on).length, 0);
});
test('mum sınırı dolunca grafik baştan çizilir', async () => {
  const r = rig(); r.live.setTarget('BTC', '1m'); r.live.resume(); await tick();
  r.answer(/exchangeInfo/, info); r.answer(/klines/, r.hist(V.MAX_BARS)); await tick();
  r.sockets[0].send(r.msg(600 + 60 * V.MAX_BARS, 5));
  assert.equal(r.events.at(-1), 'append:all');
});
test('işleme kapalı parite bir süre sonra yeniden denetlenir', async () => {
  const r = rig(); r.live.setTarget('BTC', '1m'); r.live.resume(); await tick();
  r.answer(/exchangeInfo/, { symbols: [{ ...info.symbols[0], status: 'BREAK' }] }); r.answer(/klines/, r.hist()); await tick();
  assert.equal(r.statuses.at(-1), 'closed');
  r.addNow(61000); r.fire(t => t.every); await tick();
  assert.ok(r.calls.some(c => /exchangeInfo/.test(c.url) && !c.done));
});
