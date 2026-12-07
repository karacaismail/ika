// Panelin satış yolunu gerçek bir Freqtrade sunucusunda sanal bir işlemle dener.
// Deneme yalnız deneme modundaki sunucuda çalışır. Sunucuda "force_entry_enable" açık olmalıdır.
// Kullanım: IKA_FT_ADRES=... IKA_FT_KULLANICI=... IKA_FT_PAROLA=... node altyapi/freqtrade/dene-islem.mjs
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { FreqtradeClient } from '../../uygulama/src/services/freqtrade.js';
import { applyLive, liveCommand } from '../../uygulama/src/domain/live.js';
const require = createRequire(import.meta.url);
require('../../engine.js'); require('../../taslak/yardim.js');
const E = globalThis.IkaEngine;
const { IKA_FT_ADRES: adres, IKA_FT_KULLANICI: kullanici, IKA_FT_PAROLA: parola, IKA_FT_COIN: coin = 'ETH' } = process.env;
if (!adres || !kullanici || !parola) { console.error('Eksik ayar: IKA_FT_ADRES, IKA_FT_KULLANICI, IKA_FT_PAROLA'); process.exit(2); }
const bekle = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const gecti = t => console.log(++n + '. ' + t);
const c = new FreqtradeClient();
assert.equal((await c.login(adres, kullanici, parola)).ok, true);
const durum = async () => { const snap = await c.snapshot(); const s = E.initialState(); applyLive(E, s, snap); return { snap, s, coin: s.coins.find(x => x.id === coin) }; };
/* Koşul sağlanana kadar durumu yeniden okur. */
const kadar = async (kosul, ad, sn = 120) => { for (let i = 0; i < sn / 3; i++) { const d = await durum(); if (kosul(d)) return d; await bekle(3000); } throw new Error(ad + ' ' + sn + ' saniyede olmadı'); };
/* Panelin kurduğu planı panelin yaptığı gibi gönderir. */
const gonder = async plan => { assert.ok(plan.calls, 'Plan istek taşımıyor: ' + (plan.error || JSON.stringify(plan))); for (const k of plan.calls) await c.request(k.method, k.path, k.body, { timeout: k.timeout || 0 }); };

let d = await durum();
assert.equal(d.snap.config.dry_run, true, 'Sunucu deneme modunda değil. Deneme durduruldu.');
assert.equal(d.snap.config.force_entry_enable, true, 'Sunucuda elle alım kapalı.');
assert.ok(d.coin, coin + ' panel listesinde yok'); assert.ok(!d.coin.trade, coin + ' için zaten açık işlem var');
const once = { kapali: d.s.closed.length, toplam: d.s.profitSum ? d.s.profitSum.count : 0 };
gecti('Sunucu deneme modunda. ' + coin + ' için açık işlem yok.');

await c.post('/forceenter', { pair: coin + '/' + d.s.liveInfo.stake, ordertype: 'market' });
d = await kadar(x => x.coin.trade && x.coin.trade.qty > 0 && !x.coin.pending, 'Sanal alım');
const t = d.coin.trade;
assert.ok(t.entry > 0 && t.now > 0 && d.coin.value > 0);
gecti('Sanal alım açıldı. Miktar ' + t.qty + ', giriş fiyatı ' + t.entry + ', değer ' + d.coin.value + ' ' + d.s.liveInfo.stake + '.');
console.log('   Koruyucu satış fiyatı: ' + t.stop + '. Koruyucu emir borsada mı: ' + t.onExch + '.');

await gonder(liveCommand(d.s, 'sell-go', [coin, 'half', t.id, t.qty].join(':')));
gecti('Panelin yarım satış komutu kabul edildi.');
d = await kadar(x => x.coin.trade && !x.coin.pending && x.coin.trade.qty < t.qty * 0.75, 'Yarım satış', 660);
assert.ok(Math.abs(d.coin.trade.qty - t.qty / 2) < t.qty * 0.02, 'Kalan miktar yarı değil: ' + d.coin.trade.qty);
gecti('Yarım satış gerçekleşti. Kalan miktar ' + d.coin.trade.qty + '.');

const t2 = d.coin.trade;
const eski = liveCommand(d.s, 'sell-go', [coin, 'all', t.id, t.qty].join(':'));
assert.ok(eski.error, 'Eski pencereyle satış reddedilmedi'); gecti('Eski miktarı gösteren pencere reddedildi.');
await gonder(liveCommand(d.s, 'sell-go', [coin, 'all', t2.id, t2.qty].join(':')));
gecti('Panelin tam satış komutu kabul edildi.');
d = await kadar(x => !x.coin || !x.coin.trade, 'Tam satış', 660);
gecti('İşlem kapandı.');

d = await kadar(x => x.s.closed.length > once.kapali, 'Kapanan işlem kaydı', 30);
const k = d.s.closed[0];
console.log('   Kapanan işlem kaydı: ' + JSON.stringify(k));
assert.ok(d.s.profitSum && d.s.profitSum.count === once.toplam + 1, 'Toplam işlem sayısı artmadı');
gecti('Kapanan işlem panelin kâr ve zarar kaydına girdi. Toplam kapanan işlem ' + d.s.profitSum.count + '.');
c.logout(); console.log('Sanal işlem denemesi geçti.');
