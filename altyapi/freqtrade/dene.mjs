// Panelin bağlantı kodunu gerçek bir Freqtrade sunucusuna karşı dener.
// Bu deneme yalnız deneme modundaki sunucuda çalışır. Gerçek parayla çalışan sunucuda çalışmayı reddeder.
// Kullanım: IKA_FT_ADRES=... IKA_FT_KULLANICI=... IKA_FT_PAROLA=... node altyapi/freqtrade/dene.mjs
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { FreqtradeClient } from '../../uygulama/src/services/freqtrade.js';
import { applyLive } from '../../uygulama/src/domain/live.js';
const require = createRequire(import.meta.url);
require('../../engine.js'); require('../../taslak/yardim.js');
const E = globalThis.IkaEngine;
const { IKA_FT_ADRES: adres, IKA_FT_KULLANICI: kullanici, IKA_FT_PAROLA: parola } = process.env;
if (!adres || !kullanici || !parola) { console.error('Eksik ayar: IKA_FT_ADRES, IKA_FT_KULLANICI, IKA_FT_PAROLA'); process.exit(2); }
const bekle = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const gecti = t => console.log(++n + '. ' + t);

const yanlis = await new FreqtradeClient().login(adres, kullanici, parola + 'x');
assert.equal(yanlis.ok, false); gecti('Yanlış parola reddedildi.');
const c = new FreqtradeClient();
const giris = await c.login(adres, kullanici, parola);
assert.equal(giris.ok, true, giris.msg); gecti('Giriş yapıldı.');

let snap = await c.snapshot();
assert.equal(snap.config.dry_run, true, 'Sunucu deneme modunda değil. Deneme durduruldu.');
gecti('Sunucu deneme modunda. Freqtrade sürümü ' + snap.config.version + ', arayüz sürümü ' + snap.config.api_version + '.');
for (const k of ['config', 'health', 'balance', 'status', 'whitelist', 'locks', 'profit', 'daily']) assert.ok(snap[k], k + ' okunamadı');
for (const k of ['trades', 'performance', 'blacklist']) assert.notEqual(snap[k], null, k + ' okunamadı');
gecti('Panelin okuduğu 11 adresin hepsi cevap verdi.');

const s = E.initialState(); applyLive(E, s, snap);
assert.equal(s.live, true); assert.ok(Array.isArray(s.coins) && s.coins.length > 0);
gecti('Canlı veri panel durumuna çevrildi. Coin sayısı ' + s.coins.length + '.');

await c.renew(); await c.get('/health'); gecti('Erişim anahtarı yenilendi.');

await c.post('/pause'); await bekle(1500);
assert.notEqual((await c.get('/show_config')).state, 'running'); gecti('Yeni alım durduruldu.');
await c.post('/start'); await bekle(1500);
assert.equal((await c.get('/show_config')).state, 'running'); gecti('Bot yeniden başlatıldı.');

const cift = snap.whitelist.whitelist[0];
const until = new Date(Date.now() + 10 * 60000).toISOString();
await c.post('/locks', [{ pair: cift, until, side: '*', reason: 'IKA deneme' }]);
const kilit = (await c.get('/locks')).locks.find(l => l.pair === cift && l.reason === 'IKA deneme');
assert.ok(kilit, 'Kilit listede yok'); gecti(cift + ' için alım donduruldu.');
await c.del('/locks/' + encodeURIComponent(kilit.id));
assert.ok(!(await c.get('/locks')).locks.some(l => l.id === kilit.id && l.active)); gecti('Kilit kaldırıldı.');

const kara = snap.whitelist.whitelist[snap.whitelist.whitelist.length - 1];
await c.post('/blacklist', { blacklist: [kara] });
assert.ok((await c.get('/blacklist')).blacklist.includes(kara)); gecti(kara + ' kara listeye alındı.');
await c.del('/blacklist?pairs_to_delete=' + encodeURIComponent(kara));
assert.ok(!(await c.get('/blacklist')).blacklist.includes(kara)); gecti(kara + ' kara listeden çıkarıldı.');

snap = await c.snapshot(); const s2 = E.initialState(); applyLive(E, s2, snap);
assert.equal(snap.config.state, 'running'); gecti('Sunucu başlangıç durumuna döndü.');
c.logout(); console.log('Gerçek sunucu denemesi geçti.');
