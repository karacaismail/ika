// Nöbetçi: panelin kural motoru sunucuda, tarayıcı olmadan çalışır. Freqtrade burada sahtedir.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { Nobetci, imza } from './nobetci/cekirdek.js';
import { Goz, delistOku, usdtOku } from './nobetci/goz.js';
import { createHmac } from 'node:crypto';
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

/* Sahte dış kaynaklar. "st" hangi kaynağın ne döndüreceğini söyler. */
const DUYURU = titles => ({ data: { catalogs: [{ catalogName: 'Delisting', articles: titles.map(title => ({ title })) }] } });
function kaynak(st) {
  return async url => {
    st.n = (st.n || 0) + 1;
    const json = (j, status = 200) => ({ ok: status < 400, status, json: async () => j });
    if (url.includes('/ping')) { if (st.ping === 'net') throw new Error('net'); return json({}, st.ping || 200); }
    if (url.includes('kraken')) return st.usdt == null ? json({}, 500) : json({ error: [], result: { USDTZUSD: { a: [String(st.usdt + 0.0001)], b: [String(st.usdt - 0.0001)] } } });
    return st.titles ? json(DUYURU(st.titles)) : json({}, 500);
  };
}
const GUN = Date.UTC(2026, 11, 8, 9, 0, 0);

test('göz: duyurudan yalnız coin çıkarma başlığını okur', () => {
  const j = DUYURU(['Binance Will Delist GLMR, GNS, HEI, MOVR on 2026-12-22', 'Binance Margin And Loans Will Delist PORTO on 2026-12-11', 'Notice of Removal of Spot Trading Pairs - 2026-11-20',
    'Binance Futures Will Delist PTBUSDT and MITOUSDT USDⓈ-M Perpetual Contracts (2026-10-23)', 'Binance Will Delist EPIC, QUICK on 2026-10-28', 'Binance Will Delist USDT/UAH Spot Trading Pair on 2026-12-30']);
  assert.deepEqual(delistOku(j, GUN), ['GLMR', 'GNS', 'HEI', 'MOVR']);
  // Coin duyurudaki gün bitene kadar listede kalır.
  assert.deepEqual(delistOku(DUYURU(['Binance Will Delist EPIC on 2026-12-08']), GUN), ['EPIC']);
  assert.equal(delistOku({ data: {} }, GUN), null);
  assert.equal(delistOku(null, GUN), null);
});

test('göz: USDT fiyatını okur, saçma fiyatı almaz', () => {
  assert.equal(usdtOku({ result: { USDTZUSD: { a: ['0.9701'], b: ['0.9699'] } } }), 0.97);
  assert.equal(usdtOku({ result: { USDTZUSD: { a: ['12'], b: ['11'] } } }), null);
  assert.equal(usdtOku({ error: ['x'] }), null);
});

test('göz: kesintinin süresini sayar, borsa dönünce sıfırlar', async () => {
  let now = GUN; const st = { usdt: 1, titles: [] }, g = new Goz({ fetchFn: kaynak(st), now: () => now });
  await g.tazele();
  { const d = g.dis(); assert.deepEqual({ at: d.at, exchUp: d.exchUp, exchDownMin: d.exchDownMin, usdt: d.usdt, delist: d.delist }, { at: GUN, exchUp: true, exchDownMin: 0, usdt: 1, delist: [] }); }
  st.ping = 'net'; now += 30000; await g.tazele();
  assert.equal(g.dis().exchUp, false); assert.equal(g.dis().exchDownMin, 0);
  now += 150000; await g.tazele();
  assert.equal(g.dis().exchDownMin, 2.5);
  // Borsa hata koduyla da olsa yanıt veriyorsa açıktır. Sunucu hatası kesintidir.
  st.ping = 429; now += 30000; await g.tazele(); assert.equal(g.dis().exchUp, true);
  st.ping = 503; now += 30000; await g.tazele(); assert.equal(g.dis().exchUp, false);
});

test('göz: okunamayan ve eskiyen bilgi boş kalır, kaynakları sık sormaz', async () => {
  let now = GUN; const st = { usdt: null, titles: null }, g = new Goz({ fetchFn: kaynak(st), now: () => now });
  await g.tazele();
  assert.equal(g.dis().usdt, null); assert.equal(g.dis().delist, null);
  const n = st.n; now += 5000; await g.tazele();
  assert.equal(st.n, n, 'beş saniye sonra yeni istek gitmez');
  st.usdt = 0.999; now += 60000; await g.tazele(); assert.equal(g.dis().usdt, 0.999);
  st.usdt = null; now += 400000; await g.tazele(); assert.equal(g.dis().usdt, null, 'beş dakikadan eski fiyat kullanılmaz');
});

test('nöbetçi: USDT sınırın altına inince yeni alımı durdurur ve bilgiyi panele verir', async () => {
  const dis = { at: 0, exchUp: true, exchDownMin: 0, usdt: 1, delist: [] };
  const st = sahte(), n = kur(st, { goz: { dis: now => ({ ...dis, at: now }) } });
  await n.tur();
  dis.usdt = 0.97;
  await n.tur(); await n.tur();
  assert.deepEqual(st.sent, ['POST /pause']);
  assert.equal(n.durum().dis.usdt, 0.97);
  assert.equal(n.durum().bekleyen, 1);
});

test('nöbetçi: eldeki coin listeden çıkarılacaksa coini satar, dondurur ve kara listeye alır', async () => {
  const dis = { at: 0, exchUp: true, exchDownMin: 0, usdt: 1, delist: [] };
  const st = sahte(), n = kur(st, { goz: { dis: now => ({ ...dis, at: now }) } });
  await n.tur();
  dis.delist = ['BTC'];
  await n.tur(); await n.tur();
  assert.deepEqual([...st.sent].sort(), ['POST /blacklist', 'POST /forceexit', 'POST /locks']);
  assert.equal(st.body[st.sent.indexOf('POST /forceexit')].amount, undefined);
});

/* Sahte Binance hesabı. "st.hesap" yanıtı, "st.istek" gelen istekleri tutar. */
function binance(st) {
  const temel = kaynak(st);
  return async (url, opt = {}) => {
    const u = new URL(url);
    if (u.hostname !== 'api.binance.com' || u.pathname === '/api/v3/ping') return temel(url);
    (st.istek = st.istek || []).push({ method: opt.method || 'GET', path: u.pathname, key: (opt.headers || {})['x-mbx-apikey'], query: u.search.slice(1) });
    const json = (j, status = 200) => ({ ok: status < 400, status, json: async () => j });
    if (u.pathname === '/api/v3/account') return st.hesap.code ? json(st.hesap, st.hesap.http || 401) : json(st.hesap);
    if (u.pathname === '/api/v3/myTrades') return json((st.islem || {})[u.searchParams.get('symbol')] || []);
    return json({}, 404);
  };
}
const HESAP = () => ({ canTrade: true, balances: [{ asset: 'BTC', free: '0.0004', locked: '0.0002' }, { asset: 'USDT', free: '940', locked: '0' }, { asset: 'DOGE', free: '0', locked: '0' }] });

test('göz: anahtar yoksa hesabı okumaz ve anahtarlı alanları boş bırakır', async () => {
  const st = { usdt: 1, titles: [], hesap: HESAP() }, g = new Goz({ fetchFn: binance(st), now: () => GUN });
  g.izle(['BTC/USDT']); await g.tazele();
  assert.equal(st.istek, undefined);
  assert.equal(g.dis().keyOk, null); assert.equal(g.dis().wallet, null); assert.equal(g.dis().fills, null);
});

test('göz: anahtarla cüzdanı okur, isteği imzalar ve yalnız okuma isteği gönderir', async () => {
  let now = GUN; const st = { usdt: 1, titles: [], hesap: HESAP(), islem: { BTCUSDT: [] } };
  const g = new Goz({ fetchFn: binance(st), now: () => now, anahtar: 'A'.repeat(64), gizli: 'gizli-deger' });
  g.izle(['BTC/USDT', 'ETH/USDT']); await g.tazele();
  const d = g.dis();
  assert.equal(d.keyOk, true); assert.deepEqual(d.wallet, { BTC: 0.0006, USDT: 940 }); assert.equal(d.walletAt, GUN);
  assert.deepEqual(d.fills, []);
  for (const r of st.istek) {
    assert.equal(r.method, 'GET'); assert.equal(r.key, 'A'.repeat(64));
    assert.ok(['/api/v3/account', '/api/v3/myTrades'].includes(r.path), r.path);
    const i = r.query.lastIndexOf('&signature='), govde = r.query.slice(0, i);
    assert.equal(r.query.slice(i + 11), createHmac('sha256', 'gizli-deger').update(govde).digest('hex'));
    assert.match(govde, /timestamp=\d+/);
  }
  // Gizli değer ve anahtar özet bilgide yer almaz.
  assert.equal(JSON.stringify(d).includes('gizli-deger'), false); assert.equal(JSON.stringify(d).includes('AAAA'), false);
});

test('göz: Binance anahtarı reddederse ya da işlem yetkisi yoksa anahtar çalışmıyor der', async () => {
  let now = GUN; const st = { usdt: 1, titles: [], hesap: { code: -2015, msg: 'Invalid API-key, IP, or permissions for action.' } };
  const g = new Goz({ fetchFn: binance(st), now: () => now, anahtar: 'A'.repeat(64), gizli: 'g' });
  await g.tazele(); assert.equal(g.dis().keyOk, false); assert.equal(g.dis().wallet, null);
  st.hesap = { ...HESAP(), canTrade: false }; now += 60000; await g.tazele(); assert.equal(g.dis().keyOk, false);
  // Saat farkı ve sunucu hatası anahtar hatası değildir. Durum bilinmiyor kalır.
  st.hesap = { code: -1021, msg: 'Timestamp for this request is outside of the recvWindow.', http: 400 }; now += 60000; await g.tazele(); assert.equal(g.dis().keyOk, null);
  st.hesap = HESAP(); now += 60000; await g.tazele(); assert.equal(g.dis().keyOk, true);
});

test('göz: borsadaki satışları okur, alımları ve göz açılmadan önceki satışları saymaz', async () => {
  let now = GUN; const st = { usdt: 1, titles: [], hesap: HESAP(), islem: { BTCUSDT: [
    { id: 1, orderId: 100, qty: '0.001', quoteQty: '100', time: GUN - 5000, isBuyer: false },
    { id: 2, orderId: 101, qty: '0.001', quoteQty: '100', time: GUN + 5000, isBuyer: true },
    { id: 3, orderId: 102, qty: '0.0003', quoteQty: '30', time: GUN + 6000, isBuyer: false }] } };
  const g = new Goz({ fetchFn: binance(st), now: () => now, anahtar: 'A'.repeat(64), gizli: 'g' });
  g.izle(['BTC/USDT']); now += 10000; await g.tazele();
  assert.deepEqual(g.dis().fills, [{ id: 'BTC-3', orderId: '102', coin: 'BTC', time: GUN + 6000, usdt: 30 }]);
});

test('nöbetçi: cüzdandan yalnız izlenen coinleri panele verir', async () => {
  const dis = { at: 0, exchUp: true, exchDownMin: 0, usdt: 1, delist: [], keyOk: true, wallet: { BTC: 0.0006, USDT: 940, PEPE: 5000000 }, walletAt: 0, fills: [] };
  const st = sahte(), n = kur(st, { goz: { izle() {}, dis: now => ({ ...dis, at: now, walletAt: now }) } });
  await n.tur();
  assert.deepEqual(Object.keys(n.durum().dis.wallet).sort(), ['BTC', 'USDT']);
});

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
