// Nöbetçi: panelin kural motoru sunucuda, tarayıcı olmadan çalışır. Freqtrade burada sahtedir.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { Nobetci, imza } from './nobetci/cekirdek.js';
import { Goz, delistOku, usdtOku, adaySirala } from './nobetci/goz.js';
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
    // Herkese açık okumalar ayrı tutulur. Bu isteklerde anahtar olmamalıdır.
    if (!['/api/v3/account', '/api/v3/myTrades'].includes(u.pathname)) { (st.acik = st.acik || []).push((opt.headers || {})['x-mbx-apikey']); return { ok: false, status: 404, json: async () => ({}) }; }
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
  assert.ok(st.acik.length > 0); assert.ok(st.acik.every(k => k === undefined), 'herkese açık istekte anahtar gitmez');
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

const T24 = (symbol, vol, bid, ask) => ({ symbol, quoteVolume: String(vol), bidPrice: String(bid), askPrice: String(ask) });
const TICK = [T24('USDCUSDT', 9e9, 1, 1.0001), T24('BTCUSDT', 8e9, 100000, 100001), T24('SOLUSDT', 5e8, 200, 200.02), T24('NEWUSDT', 4e8, 1, 1.0001), T24('PEPEUSDT', 3e8, 1, 1.01),
  T24('XRPUSDT', 2e8, 2, 2.0002), T24('ETHBTC', 9e9, 0.03, 0.0301), T24('BTCUPUSDT', 9e8, 5, 5.001), T24('GLMRUSDT', 9e8, 1, 1.0001)];

test('aday: sıralama sabit coini, listedeki coini, çıkarılacak coini ve geniş farklı coini eler', () => {
  const list = adaySirala(TICK, { para: 'USDT', haric: new Set(['BTC', 'GLMR']) });
  assert.deepEqual(list.map(x => x.coin), ['SOL', 'NEW', 'XRP']);
  assert.equal(list[0].spreadPct, 0.01);
  assert.deepEqual(adaySirala(null, { para: 'USDT', haric: new Set() }), []);
});

/* Sahte Binance: fiyat listesi, coinin ilk günü ve işlem durumu. */
function borsa(st) {
  const temel = kaynak(st);
  return async url => {
    const u = new URL(url), json = (j, status = 200) => ({ ok: status < 400, status, json: async () => j });
    if (u.pathname === '/api/v3/ticker/24hr') return json(TICK);
    if (u.pathname === '/api/v3/klines') return json([[st.ilk[u.searchParams.get('symbol')] || GUN]]);
    if (u.pathname === '/api/v3/exchangeInfo') return json({ symbols: [{ symbol: u.searchParams.get('symbol'), status: (st.durum || {})[u.searchParams.get('symbol')] || 'TRADING', isSpotTradingAllowed: true }] });
    return temel(url);
  };
}
const YIL = 365 * 86400000;

test('aday: göz en çok işlem gören, bir yıldan eski ve işleme açık coini seçer', async () => {
  let now = GUN; const st = { usdt: 1, titles: ['Binance Will Delist GLMR on 2026-12-22'], ilk: { SOLUSDT: GUN - 5 * YIL, NEWUSDT: GUN - 30 * 86400000, XRPUSDT: GUN - 6 * YIL }, durum: { SOLUSDT: 'BREAK' } };
  const g = new Goz({ fetchFn: borsa(st), now: () => now });
  g.izle(['BTC/USDT']); await g.tazele();
  // SOL işleme kapalı, NEW bir yıldan genç. Aday XRP olur.
  assert.deepEqual(g.dis().aday, { coin: 'XRP', ageDays: 6 * 365, spreadPct: 0.01 });
  // Atlanan coin yeniden önerilmez.
  g.atla('XRP'); assert.equal(g.dis().aday, null);
  st.durum = {}; now += 7 * 3600000; await g.tazele();
  assert.equal(g.dis().aday.coin, 'SOL');
});

test('aday: göz coin listesini öğrenmeden aday aramaz', async () => {
  let now = GUN; const st = { usdt: 1, titles: [], ilk: { BTCUSDT: GUN - 9 * YIL, XRPUSDT: GUN - 6 * YIL, SOLUSDT: GUN - 5 * YIL } };
  const g = new Goz({ fetchFn: borsa(st), now: () => now });
  await g.tazele();
  assert.equal(g.dis().aday, null, 'liste bilinmeden aday çıkmaz');
  // Liste gelince göz beklemeden arar. Listedeki coin aday olmaz.
  g.izle(['BTC/USDT', 'XRP/USDT']); now += 20000; await g.tazele();
  assert.equal(g.dis().aday.coin, 'SOL');
  // Aday sonradan listeye girerse göz adayı bırakır.
  g.izle(['BTC/USDT', 'XRP/USDT', 'SOL/USDT']);
  assert.equal(g.dis().aday, null);
});

const ADAYLI = () => ({ at: 0, exchUp: true, exchDownMin: 0, usdt: 1, delist: [], aday: { coin: 'SOL', ageDays: 1900, spreadPct: 0.02 } });
function adayKur({ aday, ...more } = {}) {
  const dis = ADAYLI(), dosya = { onay: null, atla: [] };
  if (aday) dis.aday.coin = aday;
  const st = sahte(), n = kur(st, { goz: { izle() {}, atla: c => { dosya.atla.push(c); if (dis.aday && dis.aday.coin === c) dis.aday = null; }, dis: now => ({ ...dis, at: now }) }, yazOnay: p => { dosya.onay = p; }, ...more });
  return { st, n, dis, dosya };
}

test('aday: nöbetçi adayı kendisi eklemez, yalnız kararınızı bekler', async () => {
  const { st, n, dosya } = adayKur();
  await n.tur(); await n.tur();
  assert.deepEqual(st.sent, []); assert.equal(dosya.onay, null);
  assert.equal(n.durum().dis.aday.coin, 'SOL'); assert.deepEqual(n.durum().onayli, []);
});

test('aday: onay coini dosyaya yazar, yalnız önerilen coin onaylanır', async () => {
  const { n, dosya } = adayKur();
  await n.tur();
  assert.equal(n.coinKarar('DOGE', 'onayla').ok, false, 'önerilmeyen coin eklenmez');
  assert.equal(n.coinKarar('SOL', 'baska').ok, false);
  assert.equal(dosya.onay, null);
  const r = n.coinKarar('SOL', 'onayla');
  assert.equal(r.ok, true); assert.deepEqual(dosya.onay, ['SOL/USDT']); assert.deepEqual(n.durum().onayli, ['SOL']);
  assert.deepEqual(dosya.atla, ['SOL']);
  assert.equal(n.coinKarar('SOL', 'onayla').ok, false, 'aynı coin iki kez eklenmez');
  // Çıkarma coini dosyadan siler.
  assert.equal(n.coinKarar('SOL', 'cikar').ok, true); assert.deepEqual(dosya.onay, []);
  assert.equal(n.coinKarar('SOL', 'cikar').ok, false);
});

test('aday: listedeki coin onaylanmaz', async () => {
  const { n, dosya } = adayKur({ aday: 'BTC' });
  await n.tur();
  assert.equal(n.coinKarar('BTC', 'onayla').ok, false);
  assert.equal(dosya.onay, null);
});

test('aday: ret adayı atlar ve kayıt yeniden açılınca da hatırlanır', async () => {
  let disk = null; const { n, dosya } = adayKur({ yaz: j => { disk = j; } });
  await n.tur();
  assert.equal(n.coinKarar('SOL', 'reddet').ok, true);
  assert.equal(dosya.onay, null); assert.deepEqual(dosya.atla, ['SOL']);
  const iki = adayKur({ oku: () => disk });
  assert.deepEqual(iki.dosya.atla, ['SOL']);
});

test('aday: onaylı coinler kayıt yeniden açılınca korunur ve dosya yeniden yazılır', async () => {
  let disk = null; const bir = adayKur({ yaz: j => { disk = j; } });
  await bir.n.tur(); bir.n.coinKarar('SOL', 'onayla');
  const iki = adayKur({ oku: () => disk });
  assert.deepEqual(iki.n.durum().onayli, ['SOL']); assert.deepEqual(iki.dosya.onay, ['SOL/USDT']);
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

test('nöbetçi sunucusu: coin kararını alır, tanımadığı kararı reddeder', async t => {
  const { iste, n } = await sunucu(t);
  const gelen = []; n.coinKarar = (coin, karar) => { gelen.push([coin, karar]); return karar === 'onayla' ? { ok: true } : { ok: false, msg: 'Olmaz.' }; };
  assert.equal((await iste('/coin', { method: 'PUT', body: JSON.stringify({ coin: 'SOL', karar: 'onayla' }) })).status, 200);
  const r = await iste('/ika/coin', { method: 'PUT', body: JSON.stringify({ coin: 'SOL', karar: 'reddet' }) });
  assert.equal(r.status, 400); assert.equal((await r.json()).error, 'Olmaz.');
  assert.equal((await iste('/coin', { method: 'PUT', body: '{bozuk' })).status, 400);
  assert.deepEqual(gelen, [['SOL', 'onayla'], ['SOL', 'reddet']]);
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

test('nöbetçi: geçmiş denemenin özetini panele verir, bozuk özeti vermez', async () => {
  const OZET = { v: 1, at: 2e12, from: 1e12, to: 1.9e12, pairs: ['BTC/USDT'], trades: 10, wins: 6, losses: 4, avgPct: -0.2, totalUsdt: -1, stakeUsdt: 20, startUsdt: 1000, marketPct: 50, ddPct: 1, stopN: 2, stopUsdt: -3 };
  let dosya = JSON.stringify({ ...OZET, gizli: 'x' });
  const n = kur(sahte(), { okuKanit: () => dosya });
  assert.deepEqual(n.durum().kanit, OZET);
  dosya = '{bozuk'; assert.equal(n.durum().kanit, null);
  dosya = null; assert.equal(n.durum().kanit, null);
  assert.equal(kur(sahte(), { okuKanit: () => { throw new Error('yok'); } }).durum().kanit, null);
  assert.equal(kur(sahte()).durum().kanit, null);
});

/* ---------- Vaka kaydı ---------- */

test('nöbetçi: kural çalışınca vaka açılır ve çalışma düzeni değişir', async () => {
  const st = sahte(), n = kur(st);
  await n.tur();
  assert.equal(n.durum().vaka.ozet.acik, 0); assert.equal(n.durum().vaka.ozet.mod, 'olagan');
  st.d.daily = { data: [{ rel_profit: -0.05 }] };
  await n.tur(); await n.tur();
  const v = n.durum().vaka;
  assert.equal(v.ozet.mod, 'kisitli');
  assert.ok(v.kartlar.some(k => k.tur === 'K04'), JSON.stringify(v.kartlar));
  // Aynı sorun sürerken ikinci bir vaka açılmaz.
  await n.tur(); await n.tur();
  assert.equal(n.durum().vaka.kartlar.filter(k => k.tur === 'K04').length, 1);
});

test('nöbetçi: günlük kayıp sınıra yaklaşınca uyarı vakası açılır', async () => {
  const st = sahte({ daily: { data: [{ rel_profit: -0.017 }] } }), n = kur(st);
  await n.tur();
  assert.deepEqual(st.sent, []);
  assert.ok(n.durum().vaka.kartlar.some(k => k.tur === 'Y01'));
});

test('nöbetçi: Freqtrade susunca üç dakika sonra vaka açılır', async () => {
  let ileri = 0; const st = sahte(), n = kur(st, { now: () => Date.now() + ileri });
  await n.tur();
  st.down = true; ileri = 4 * 60000;
  await n.tur();
  const k = n.durum().vaka.kartlar.find(x => x.tur === 'D01');
  assert.ok(k); assert.equal(n.durum().vaka.ozet.mod, 'bilinmiyor');
});

test('nöbetçi: panelden gelen iş vakaya uygulanır, yanlış iş reddedilir', async () => {
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st);
  await n.tur();
  const k = n.durum().vaka.kartlar.find(x => x.tur === 'K04');
  assert.equal(n.vakaEylem(k.id, 'gor', {}).ok, true);
  assert.equal(n.vakaEylem(k.id, 'gor', {}).ok, false);
  assert.equal(n.vakaEylem(k.id, 'kapat', { sonuc: 'basarili', kim: 'ika' }).ok, false);
  assert.equal(n.vakaEylem('v999', 'gor', {}).ok, false);
  assert.equal(n.vakaEylem(k.id, 'ucur', {}).ok, false);
  assert.equal(n.durum().vaka.kartlar.find(x => x.id === k.id).asama, 'goruldu');
});

test('nöbetçi: vaka kaydının hatası nöbeti durdurmaz', async () => {
  const bozuk = { tur: 'dosya', yukle() { throw new Error('okunamadı'); }, kaydet() { throw new Error('yazılamadı'); }, say: () => ({}), kapat() {} };
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st, { vaka: bozuk });
  await n.tur(); await n.tur();
  assert.deepEqual(st.sent, ['POST /pause']);
});

test('nöbetçi: vaka kaydı yeniden açılışta geri gelir', async () => {
  let metin = null; const { vakaDosya } = await import('./nobetci/vaka-db.js');
  const depo = () => vakaDosya({ oku: () => metin, yaz: j => { metin = j; } });
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st, { vaka: depo() });
  await n.tur();
  const n2 = kur(sahte(), { vaka: depo() });
  assert.ok(n2.durum().vaka.kartlar.some(k => k.tur === 'K04'));
});

test('nöbetçi: okunamayan vaka kaydının üstüne yazılmaz', async () => {
  let yazildi = 0;
  const depo = { tur: 'sqlite', yukle() { throw new Error('okunamadı'); }, kaydet() { yazildi++; }, say: () => ({}), kapat() {} };
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st, { vaka: depo });
  await n.tur(); await n.tur();
  assert.equal(yazildi, 0); assert.ok(n.durum().vaka.hata);
  assert.ok(n.durum().vaka.kartlar.some(k => k.tur === 'K04'));
});

test('nöbetçi: Freqtrade dönünce Binance vakası düzeldi sayılmaz', async () => {
  const { olayAc } = await import('./uygulama/src/domain/vaka-motor.js');
  const st = sahte(), n = kur(st);
  await n.tur();
  olayAc(n.vdb, { tur: 'K03', metin: 'Binance yok.' }, Date.now()); olayAc(n.vdb, { tur: 'K02', metin: 'Freqtrade sessiz.' }, Date.now());
  n.vakaOlay({ ev: 'RECOVERED', text: 'Freqtrade yeniden yanıt veriyor.' }, null);
  const asama = t => n.vdb.vakalar.find(v => v.tur === t).asama;
  assert.equal(asama('K02'), 'yapildi'); assert.equal(asama('K03'), 'yeni');
});

test('nöbetçi: günlük kayıp sınırın altına inince vaka "yapıldı" olur', async () => {
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st);
  await n.tur();
  st.d.daily = { data: [{ rel_profit: -0.001 }] };
  await n.tur();
  assert.equal(n.vdb.vakalar.find(v => v.tur === 'K04').asama, 'yapildi');
});

test('nöbetçi: vaka özeti ekranın okuduğu alanları taşır', async () => {
  const st = sahte({ daily: { data: [{ rel_profit: -0.05 }] } }), n = kur(st);
  await n.tur();
  const k = n.durum().vaka.kartlar.find(x => x.tur === 'K04');
  assert.equal(typeof k.metin, 'string'); assert.equal(k.sustu, false); assert.deepEqual(k.kontrol, {});
});

test('aday: kararınız coin vakasını kapatır', async () => {
  const { n } = adayKur();
  await n.tur();
  const v = n.vdb.vakalar.find(x => x.tur === 'K14');
  assert.ok(v, 'aday için vaka açılır'); assert.equal(v.asama, 'karar');
  assert.equal(n.coinKarar('SOL', 'reddet').ok, true);
  assert.equal(v.asama, 'kapandi'); assert.equal(v.secim, 'Coin reddedildi.'); assert.equal(v.sonuc, 'basarili');
});

test('aday: bekletilen coin vakası da kararınızla kapanır', async () => {
  const { n } = adayKur();
  await n.tur();
  const v = n.vdb.vakalar.find(x => x.tur === 'K14');
  assert.equal(n.vakaEylem(v.id, 'beklet', { neyi: 'bilgi', dk: 60 }).ok, true); assert.equal(v.asama, 'beklemede');
  n.coinKarar('SOL', 'reddet');
  assert.equal(v.asama, 'kapandi');
});

test('nöbetçi sunucusu: vaka işini alır, motorun reddini cümlesiyle döndürür', async t => {
  const { iste, n } = await sunucu(t);
  const { olayAc } = await import('./uygulama/src/domain/vaka-motor.js');
  const v = olayAc(n.vdb, { tur: 'K03', metin: 'Binance yok.' }, Date.now()).vaka;
  const put = govde => iste('/ika/vaka', { method: 'PUT', body: typeof govde === 'string' ? govde : JSON.stringify(govde) });
  assert.equal((await put({ id: v.id, eylem: 'gor' })).status, 200); assert.equal(v.asama, 'goruldu');
  const r = await put({ id: v.id, eylem: 'gor', veri: { kim: 'ika' } });
  assert.equal(r.status, 400); assert.equal((await r.json()).error, 'Vaka zaten görüldü.');
  assert.equal((await put({ id: v.id, eylem: '__proto__' })).status, 400);
  assert.equal((await put('{bozuk')).status, 400); assert.equal((await put('null')).status, 400);
});

test('aday: karar bekleyen vakada süre işlemez', async () => {
  const { n } = adayKur();
  await n.tur();
  const v = n.vdb.vakalar.find(x => x.tur === 'K14');
  assert.equal(v.asama, 'karar'); assert.equal(v.son, null);
  const k = n.durum().vaka.kartlar.find(x => x.tur === 'K14');
  assert.ok(!k.satirlar.some(s => /kaldı|süresi doldu/.test(s)), 'kart süre cümlesi yazmaz');
});

test('nöbetçi: eski kayıttaki karar süresi açılışta kalkar', async () => {
  let metin = null; const { vakaDosya } = await import('./nobetci/vaka-db.js');
  const { yeniDb, olayAc } = await import('./uygulama/src/domain/vaka-motor.js');
  const depo = () => vakaDosya({ oku: () => metin, yaz: j => { metin = j; } });
  const db = yeniDb(); olayAc(db, { tur: 'K14', coin: 'SOL', metin: 'Yeni coin adayı: SOL.', sureDk: 60 }, Date.now());
  assert.ok(db.vakalar[0].son); depo().kaydet(db);
  const n = kur(sahte(), { vaka: depo() });
  assert.equal(n.vdb.vakalar[0].son, null); assert.equal(n.vdb.vakalar[0].asama, 'karar');
  n.sakla();
  assert.equal(depo().yukle().vakalar[0].son, null, 'değişiklik kayda yazılır');
});
