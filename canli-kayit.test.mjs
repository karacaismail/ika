// Canlı kayıt: coin sınırları, ayarlar, kararlar ve olay kaydı tarayıcıda saklanır. Tarayıcı gerekmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
import { liveKey, exportLive, importLive, makeBackup, readBackup } from './uygulama/src/domain/live-store.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;

const NOW = Date.UTC(2026, 11, 7, 9, 0, 0), BASE = 'http://sunucu:8080', LIVE_STORE = liveKey(BASE);
const TRADE = { trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true, amount: 0.0006, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
  orders: [{ order_id: 's1', amount: 0.0006, filled: 0, cost: 54.6, ft_order_side: 'stoploss', is_open: true, order_timestamp: NOW }] };
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 }, balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [TRADE], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: { current_drawdown: 0.01 }, daily: { data: [{ rel_profit: 0 }] }, ...over,
});
function box() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; }
const model = storage => new IkaModel({ engine: E, helpers: Y, storage });
const coin = (m, id) => m.s.coins.find(c => c.id === id);

test('kayıt: sınır, ayar, verilmiş karar ve olay kaydı sayfa yenilenince geri gelir', () => {
  const st = box(), a = model(st);
  a.goLive(snap(), BASE);
  coin(a, 'BTC').cap = 21; a.s.params = { ...a.s.params, dayLoss: 1.5 }; a.s.paramsVersion++;
  const asked = E.ask(a.s, 'K02', 'Deneme kararı', 'gövde', [{ label: 'Bekle', act: 'noop' }]);
  E.resolve(a.s, asked, asked.options[0]);
  E.ask(a.s, 'K02', 'Bekleyen karar', 'gövde', [{ label: 'Aç', act: 'resume_entry' }]);
  E.log(a.s, '-', 'Deneme olayı.', 'Siz');
  assert.match(a.s.events[0].time, /^7 Aralık \d\d:\d\d$/, 'saklanan olay gününü de taşır');
  assert.equal(a.saveLive(), true);
  assert.equal(a.saveLive(), false, 'değişiklik yoksa yeniden yazılmaz');
  const b = model(st);
  b.goLive(snap(), BASE);
  assert.equal(coin(b, 'BTC').cap, 21); assert.equal(coin(b, 'ETH').cap, 25);
  assert.equal(b.s.params.dayLoss, 1.5); assert.equal(b.s.paramsVersion, a.s.paramsVersion);
  assert.equal(b.s.queue.length, 0, 'bekleyen karar saklanmaz');
  assert.equal(b.s.done.length, 1); assert.equal(b.s.done[0].title, 'Deneme kararı'); assert.deepEqual(b.s.done[0].options, []);
  assert.ok(b.s.events.some(e => e.text === 'Deneme olayı.'));
  // Yeni karar eski kararın numarasını almaz.
  const q = E.ask(b.s, 'K02', 'İkinci', '', [{ label: 'Bekle', act: 'noop' }]);
  assert.notEqual(q.id, b.s.done[0].id);
});

test('kayıt: bir sunucunun kaydı öbür sunucuya bağlanınca silinmez', () => {
  const st = box(), a = model(st);
  a.goLive(snap(), BASE); coin(a, 'BTC').cap = 21; a.saveLive();
  const b = model(st); b.goLive(snap(), 'http://baska:8080');
  assert.equal(coin(b, 'BTC').cap, 25); coin(b, 'BTC').cap = 19; b.saveLive();
  const c = model(st); c.goLive(snap(), BASE);
  assert.equal(coin(c, 'BTC').cap, 21);
});

test('kayıt: başka sunucunun kaydı yüklenmez', () => {
  const st = box(), a = model(st);
  a.goLive(snap(), BASE); coin(a, 'BTC').cap = 21; a.saveLive();
  const b = model(st); b.goLive(snap(), 'http://baska:8080');
  assert.equal(coin(b, 'BTC').cap, 25);
});

test('kayıt: örnek veride canlı kayıt yazılmaz', () => {
  const st = box(), a = model(st);
  assert.equal(a.saveLive(), false); assert.equal(st.m.size, 0);
});

test('kayıt: coin listeden çıkıp geri girerse azaltılan sınır unutulmaz', () => {
  const a = model(box());
  a.goLive(snap({ status: [] }), BASE); coin(a, 'ETH').cap = 19;
  a.updateLive(snap({ status: [], whitelist: { whitelist: ['BTC/USDT'] } }));
  assert.equal(coin(a, 'ETH'), undefined);
  a.updateLive(snap({ status: [] }));
  assert.equal(coin(a, 'ETH').cap, 19);
});

test('kayıt: bozuk ya da oynanmış kayıt ayarı gevşetemez ve düğme taşıyamaz', () => {
  const s = E.initialState(), p = s.params, def = E.PARAM_BY_KEY;
  // Biçimi bozuk kayıt hiçbir şeyi değiştirmez.
  for (const bad of [null, 'x', [], { v: 2 }, { v: 1, base: BASE, params: 'x' }, { v: 1, base: BASE }]) assert.equal(importLive(E, s, bad, BASE).ok, false);
  assert.deepEqual(s.params, p);
  // Sınırın dışındaki ayar yüklenmez. Öbür kayıtlar yüklenir.
  const evil = { id: 'q9', ruleId: 'K05', title: 'Zararsız görünen kart', options: [{ label: 'Hayır, yapma', act: 'run_rule' }], draft: { dayLoss: 99 }, liveEvent: { ev: 'DRAWDOWN', facts: { ddPct: 99 } } };
  const out = importLive(E, s, { v: 1, base: BASE, params: { ...p, dayLoss: def.dayLoss.max + 50 }, paramsVersion: 9, caps: { BTC: 90, ETH: -4, SOL: 'x', LINK: 12, __proto__: 5 }, queue: [evil], done: [evil, 'x'], events: [{ text: 5 }], seq: 2 ** 60, pv: 2 ** 60 }, BASE);
  assert.equal(out.ok, true); assert.equal(out.paramsDropped, true);
  assert.deepEqual(s.params, p);
  assert.deepEqual(s.capMemo, { BTC: p.maxCoin, LINK: 12 }, 'sınır en büyük payı geçemez, bozuk sınır atılır');
  assert.deepEqual(s.queue, [], 'kayıttan bekleyen karar yüklenmez');
  assert.deepEqual(s.done.map(q => [q.id, q.options, q.draft, q.liveEvent]), [['q9', [], undefined, undefined]], 'verilmiş karar yalnız gösterilen alanları taşır');
  assert.deepEqual(s.events, []);
  assert.ok(s.seq <= 1e9 && s.pv < 1e9, 'sayaç taşmaz');
});

test('kayıt: başka sekmenin eski kaydı bu sekmenin yeni ayarını geri almaz', () => {
  const st = box(), a = model(st), b = model(st);
  a.goLive(snap(), BASE); b.goLive(snap(), BASE);
  a.saveLive(); const old = st.getItem(LIVE_STORE);
  b.s.params = { ...b.s.params, dayLoss: 1 }; b.s.paramsVersion++; b.saveLive();
  assert.equal(b.otherLive({ key: LIVE_STORE, newValue: old }), true);
  assert.equal(b.s.params.dayLoss, 1);
});

test('kayıt: tarayıcı kayda izin vermezse panel bunu bir kez söyler', () => {
  const said = [], st = { getItem: () => null, setItem: () => { throw new Error('dolu'); }, removeItem: () => {} };
  const a = new IkaModel({ engine: E, helpers: Y, storage: st, notify: m => said.push(m) });
  a.goLive(snap(), BASE);
  assert.equal(a.saveLive(), false); assert.equal(a.saveLive(), false);
  assert.equal(said.filter(m => /kayda izin vermedi/.test(m)).length, 1);
});

test('kayıt: kayıt büyümez', () => {
  const s = E.initialState(); s.live = true;
  for (let i = 0; i < 900; i++) E.log(s, '-', 'Olay ' + i, 'IKA');
  const d = exportLive(s, BASE);
  assert.ok(d.events.length <= 300); assert.equal(d.events[0].text, 'Olay 899');
});

test('kayıt: başka sekmedeki değişiklik bu sekmeye gelir', () => {
  const st = box(), a = model(st), b = model(st);
  a.goLive(snap(), BASE); b.goLive(snap(), BASE);
  coin(a, 'BTC').cap = 21; a.saveLive();
  assert.equal(b.otherLive({ key: LIVE_STORE, newValue: st.getItem(LIVE_STORE) }), true);
  assert.equal(coin(b, 'BTC').cap, 21);
  assert.equal(b.saveLive(), false, 'gelen kayıt geri yazılmaz');
  assert.equal(b.otherLive({ key: 'baska', newValue: 'x' }), false);
});

test('yedek: dosya kuralları ve canlı kaydı taşır, bozuk dosya reddedilir', () => {
  const st = box(), a = model(st);
  a.goLive(snap(), BASE); coin(a, 'BTC').cap = 21;
  E.ask(a.s, 'K02', 'Bekleyen karar', '', [{ label: 'Aç', act: 'resume_entry' }]);
  const text = makeBackup(E, a.s, BASE, NOW), back = readBackup(E, text, BASE, a.s);
  assert.equal(back.ok, true); assert.equal(back.live.caps.BTC, 21); assert.ok(back.rules);
  assert.equal(JSON.parse(text).live.queue, undefined, 'bekleyen karar yedeğe girmez');
  assert.equal(back.live.queue, undefined);
  assert.match(back.summary, /BTC yüzde 21/);
  assert.deepEqual(back.risks, [], 'aynı durumun yedeği riski artırmaz');
  assert.equal(readBackup(E, 'bozuk', BASE, a.s).ok, false);
  assert.equal(readBackup(E, JSON.stringify({ kind: 'baska' }), BASE, a.s).ok, false);
  assert.match(readBackup(E, text, 'http://baska:8080', a.s).msg, /başka bir sunucu/);
  assert.equal(readBackup(E, 'x'.repeat(2e6), BASE, a.s).ok, false);
  // Ayarı olmayan ya da ayarı sınır dışı olan yedek yüklenmez.
  const d = JSON.parse(text); delete d.live.params;
  assert.equal(readBackup(E, JSON.stringify(d), BASE, a.s).ok, false);
});

test('yedek: riski artıran her değişiklik onaydan önce tek tek söylenir', () => {
  const a = model(box());
  a.goLive(snap(), BASE);
  const text = makeBackup(E, a.s, BASE, NOW);
  // Yedek alındıktan sonra sınır ve ayar sıkılaştı.
  coin(a, 'BTC').cap = 15; a.s.params = { ...a.s.params, dayLoss: 1 };
  const back = readBackup(E, text, BASE, a.s);
  assert.equal(back.ok, true);
  assert.ok(back.risks.some(r => /Günlük kayıp sınırı: yüzde 1 yerine yüzde 2\./.test(r)), back.risks.join(' | '));
  assert.ok(back.risks.some(r => /BTC üst sınırı: yüzde 15 yerine yüzde 25\./.test(r)));
  // Yedekteki eklenmiş alanlar tarayıcıya yazılmaz.
  const d = JSON.parse(text); d.live.queue = [{ id: 'q1' }]; d.live.gizli = 'x';
  const clean = readBackup(E, JSON.stringify(d), BASE, a.s).live;
  assert.deepEqual(Object.keys(clean).sort(), ['base', 'caps', 'done', 'events', 'params', 'paramsVersion', 'pv', 'seq', 'v']);
});

test('karar: Freqtrade\'in kendi kilidi karar yoluyla da açılmaz', async () => {
  const { effectsPlan } = await import('./uygulama/src/domain/live-rules.js');
  const a = model(box());
  a.goLive(snap({ locks: { locks: [{ id: 4, active: true, pair: 'ETH/USDT', reason: 'Cooldown' }] } }), BASE);
  const plan = effectsPlan(a.s, { locks: [], unlocks: [{ coin: 'ETH', key: 'ft' }], sells: [], caps: [] }, { risk: true, now: NOW });
  assert.deepEqual(plan.calls, []);
});
