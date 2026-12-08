// Nöbetçi: panelin kural motoru sunucuda, tarayıcı olmadan çalışır. Freqtrade burada sahtedir.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { Nobetci, imza } from './nobetci/cekirdek.js';
const require = createRequire(import.meta.url);
require('./engine.js');
const E = globalThis.IkaEngine;

const DATA = () => ({
  config: { state: 'running', dry_run: true, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', strategy: 'IkaStrateji', version: '2026.11', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(Date.now() / 1000) - 3 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [{ trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true, amount: 0.0006, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
    orders: [{ order_id: 's1', amount: 0.0006, filled: 0, cost: 54.6, ft_order_side: 'stoploss', is_open: true, order_timestamp: Date.now() }] }],
  whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: { current_drawdown: 0.031 }, daily: { data: [{ rel_profit: -0.012 }] },
  trades: null, performance: null, blacklist: null,
});
/* Sahte Freqtrade. Komutlar sahte sunucunun durumunu değiştirir. */
function sahte(over = {}) {
  const st = { d: { ...DATA(), ...over }, sent: [], body: [], down: false };
  st.client = {
    async snapshot(now = Date.now()) { if (st.down) throw Object.assign(new Error('net'), { kind: 'net' }); return { at: now, ...structuredClone(st.d) }; },
    async request(method, path, body) {
      st.sent.push(method + ' ' + path); st.body.push(body || null);
      if (path === '/pause') st.d.config = { ...st.d.config, state: 'paused' };
      return { status: 'ok' };
    },
  };
  return st;
}
const kur = (st, more = {}) => new Nobetci({ E, client: st.client, ...more });
const paket = (params = {}) => { const x = E.initialState(); return { rules: E.exportRules(x), live: { params: { ...x.params, ...params }, paramsVersion: 2, caps: {} } }; };

test('nöbetçi: sorun yokken hiçbir iş göndermez', async () => {
  const st = sahte(), n = kur(st);
  await n.tur(); await n.tur();
  assert.deepEqual(st.sent, []);
  assert.equal(n.durum().okuma, 'ok');
});

test('nöbetçi: günlük kayıp sınırı aşılınca yeni alımı kendi başına durdurur', async () => {
  const st = sahte(), n = kur(st);
  await n.tur();
  st.d.daily = { data: [{ rel_profit: -0.05 }] };
  await n.tur(); await n.tur();
  assert.deepEqual(st.sent, ['POST /pause']);
  assert.ok(n.durum().kayit.some(x => /iş gönderildi: yeni alımı durdurma/.test(x.text)), JSON.stringify(n.durum().kayit));
});

test('nöbetçi: açılışta süren sorunu da görür ve alımı durdurur', async () => {
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st);
  await n.tur();
  assert.deepEqual(st.sent, ['POST /pause']);
});

test('nöbetçi: pay sınırı aşılınca fazla kısmı kendi başına satar', async () => {
  const st = sahte(), n = kur(st);
  await n.tur();
  st.d.status[0].amount = 0.006;
  await n.tur(); await n.tur(); await n.tur();
  // Satış bir kez gider. Sonraki turlar aynı satışı yeniden göndermez.
  assert.deepEqual(st.sent.filter(x => x.includes('forceexit')), ['POST /forceexit'], st.sent.join());
  const body = st.body[st.sent.indexOf('POST /forceexit')];
  assert.equal(body.tradeid, '7');
  // Kural yalnız fazla kısmı satar. Bütün coin satılmaz.
  assert.ok(body.amount > 0 && body.amount < 0.006, JSON.stringify(body));
  assert.equal(n.durum().bekleyen, 0);
  assert.ok(n.durum().kayit.some(x => /iş gönderildi: BTC kısmi satışı/.test(x.text)), JSON.stringify(n.durum().kayit));
});

test('nöbetçi: bekleyen emri olan coinde satış göndermez', async () => {
  const st = sahte(), n = kur(st);
  await n.tur();
  st.d.status[0].amount = 0.006;
  st.d.status[0].orders.push({ order_id: 'x9', amount: 0.001, filled: 0, cost: 100, ft_order_side: 'sell', is_open: true, order_timestamp: Date.now() });
  await n.tur(); await n.tur();
  assert.ok(!st.sent.some(x => x.includes('forceexit')), st.sent.join());
  assert.ok(n.durum().kayit.some(x => /Bekleyen emir var/.test(x.text)), JSON.stringify(n.durum().kayit));
});

test('nöbetçi: alım açma ve kilit açma isteğini hiçbir planda göndermez', async () => {
  const st = sahte(), n = kur(st);
  await n.tur();
  await n.gonder({ calls: [{ label: 'a', method: 'POST', path: '/start', soft: true }, { label: 'b', method: 'POST', path: '/forceenter', soft: true }, { label: 'c', method: 'DELETE', path: '/locks/1', soft: true }], log: 'x', who: 'IKA' });
  assert.deepEqual(st.sent, []);
});

test('nöbetçi: panelden gelen ayarı kullanır', async () => {
  const st = sahte(), n = kur(st);
  assert.equal(n.kayitAl(paket({ dayLoss: 5 })).ok, true);
  st.d.daily = { data: [{ rel_profit: -0.03 }] };
  await n.tur(); await n.tur();
  assert.deepEqual(st.sent, []);
  assert.equal(n.durum().imza, imza(paket({ dayLoss: 5 })));
});

test('nöbetçi: bozuk kaydı reddeder ve eski kaydı korur', async () => {
  const st = sahte(), n = kur(st);
  assert.equal(n.kayitAl(paket({ dayLoss: 5 })).ok, true);
  const eski = n.durum().imza;
  for (const bozuk of [null, {}, { rules: {}, live: {} }, paket({ dayLoss: 99 }), { ...paket(), rules: { v: 1, customRules: [{ id: 'x' }], ruleEdits: {} } }]) {
    assert.equal(n.kayitAl(bozuk).ok, false, JSON.stringify(bozuk).slice(0, 80));
  }
  assert.equal(n.durum().imza, eski);
});

test('nöbetçi: kaydı diske yazar ve yeniden açılınca geri okur', async () => {
  let dosya = null;
  const st = sahte(), n = kur(st, { yaz: j => { dosya = j; } });
  n.kayitAl(paket({ dayLoss: 5 }));
  await n.tur();
  const n2 = kur(sahte(), { oku: () => dosya });
  assert.equal(n2.durum().imza, imza(paket({ dayLoss: 5 })));
  assert.equal(n2.s.params.dayLoss, 5);
});

test('nöbetçi: Freqtrade yeniden başlarsa ve sınır hâlâ aşılmışsa alımı yeniden durdurur', async () => {
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st);
  await n.tur();
  st.d.config = { ...st.d.config, state: 'running' };
  await n.tur(); await n.tur();
  assert.deepEqual(st.sent, ['POST /pause', 'POST /pause']);
});

test('nöbetçi: sunucuya ulaşamazsa durmaz ve bunu söyler', async () => {
  const st = sahte(), n = kur(st);
  await n.tur(); st.down = true; await n.tur();
  assert.equal(n.durum().okuma, 'net');
  st.down = false; await n.tur();
  assert.equal(n.durum().okuma, 'ok');
});

/* HTTP sunucusu. Panel bu adresle konuşur. */
import { httpSunucu, ftDogrula } from './nobetci/sunucu.js';
const ORIGIN = 'https://panel.test';
async function sunucu(t) {
  const n = kur(sahte());
  const srv = httpSunucu({ nobetci: n, dogrula: async a => a === 'dogru-anahtar', origin: ORIGIN });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const base = 'http://127.0.0.1:' + srv.address().port;
  const iste = (yol, opt = {}) => fetch(base + yol, { ...opt, headers: { Authorization: 'Bearer dogru-anahtar', Origin: ORIGIN, ...(opt.headers || {}) } });
  return { n, base, iste };
}

test('nöbetçi sunucusu: anahtarsız ya da yanlış anahtarlı isteği reddeder', async t => {
  const { base } = await sunucu(t);
  assert.equal((await fetch(base + '/durum')).status, 401);
  assert.equal((await fetch(base + '/durum', { headers: { Authorization: 'Bearer yanlis-anahtar' } })).status, 401);
  assert.equal((await fetch(base + '/kayit', { method: 'PUT', body: '{}' })).status, 401);
});

test('nöbetçi sunucusu: durumu verir ve "/ika" ön ekini de anlar', async t => {
  const { iste } = await sunucu(t);
  for (const yol of ['/durum', '/ika/durum']) {
    const r = await iste(yol);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal((await r.json()).v, 1);
  }
  assert.equal((await iste('/baska')).status, 404);
});

test('nöbetçi sunucusu: kaydı alır, bozuk kaydı reddeder', async t => {
  const { iste, n } = await sunucu(t);
  const iyi = await iste('/kayit', { method: 'PUT', body: JSON.stringify(paket({ dayLoss: 5 })) });
  assert.equal(iyi.status, 200);
  assert.equal((await iyi.json()).imza, imza(paket({ dayLoss: 5 })));
  assert.equal(n.s.params.dayLoss, 5);
  assert.equal((await iste('/kayit', { method: 'PUT', body: '{bozuk' })).status, 400);
  assert.equal((await iste('/kayit', { method: 'PUT', body: JSON.stringify(paket({ dayLoss: 99 })) })).status, 400);
  assert.equal(n.s.params.dayLoss, 5);
});

test('nöbetçi sunucusu: başka sitenin tarayıcı isteğine izin vermez', async t => {
  const { iste } = await sunucu(t);
  const r = await iste('/durum', { method: 'OPTIONS', headers: { Origin: 'https://baska.test' } });
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  const ok = await iste('/durum', { method: 'OPTIONS' });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
});

test('nöbetçi sunucusu: anahtarı Freqtrade\'e sorar ve doğru anahtarı kısa süre hatırlar', async () => {
  let n = 0, t = 0;
  const d = ftDogrula('http://ft', async (url, o) => { n++; return { ok: o.headers.Authorization === 'Bearer iyi-anahtar' }; }, () => t);
  assert.equal(await d('kotu-anahtar'), false);
  assert.equal(await d('iyi-anahtar'), true); assert.equal(await d('iyi-anahtar'), true);
  assert.equal(n, 2);
  t = 31000; assert.equal(await d('iyi-anahtar'), true); assert.equal(n, 3);
});
