/* Nöbetçinin giriş dosyası. Sunucuda bir kapta çalışır.
   Ayarlar ortam değişkenlerinden gelir. Parola hiçbir yere yazılmaz. */
import fs from 'node:fs';
import '../engine.js';
import { FreqtradeClient } from '../uygulama/src/services/freqtrade.js';
import { Nobetci } from './cekirdek.js';
import { httpSunucu, ftDogrula } from './sunucu.js';
import { Goz } from './goz.js';
import { Bildirim } from './bildirim.js';
import { vakaDb } from './vaka-db.js';

const env = process.env;
const BASE = env.IKA_FT_ADRES || 'http://freqtrade:8080';
const KULLANICI = env.FREQTRADE__API_SERVER__USERNAME || '', PAROLA = env.FREQTRADE__API_SERVER__PASSWORD || '';
const DOSYA = env.IKA_KAYIT || '/veri/nobetci.json';
// Freqtrade onaylı coinleri bu dosyadan okur. Nöbetçi dosyaya yalnız sizin kararınızla yazar.
const ONAY = env.IKA_ONAY || '/onay/coinler.json';
// Geçmiş denemenin özeti. Özeti "gecmis-dene.sh" betiği yazar. Nöbetçi özeti yalnız okur.
const KANIT = env.IKA_KANIT || '/onay/kanit.json';
const ARALIK = Math.max(2000, Number(env.IKA_ARALIK_MS) || 5000);
const ORIGIN = env.IKA_ORIGIN || '';
if (!KULLANICI || !PAROLA) { console.error('Freqtrade kullanıcı adı ve parolası ortamda yok.'); process.exit(1); }

const client = new FreqtradeClient();
/* Oturum kapanırsa nöbetçi yeniden giriş yapar. */
const giris = async () => { if (client.connected) return true; const r = await client.login(BASE, KULLANICI, PAROLA); if (!r.ok) console.error('Giriş olmadı:', r.msg); return r.ok; };
/* Dış göz borsayı kendi aralığıyla okur. Gözün hatası nöbeti durdurmaz. */
// Borsa anahtarı varsa göz hesabı da okur. Anahtar yalnız gerçek paraya geçişte yazılır.
const goz = new Goz({ anahtar: env.FREQTRADE__EXCHANGE__KEY || '', gizli: env.FREQTRADE__EXCHANGE__SECRET || '' });
const bak = async () => { try { await goz.tazele(); } catch (e) { console.error('Göz hatası:', e && e.message); } setTimeout(bak, 15000); };
bak();
/* Telefon bildirimi. Anahtar yoksa bildirim kapalıdır. Bildirimin hatası nöbeti durdurmaz. */
const bildir = new Bildirim({ token: env.IKA_TELEGRAM_TOKEN || '', chat: env.IKA_TELEGRAM_CHAT || '' });
// Vaka veri tabanı. SQLite açılamazsa kayıt düz dosyaya yazılır.
const VAKA = env.IKA_VAKA || '/veri/vaka.sqlite';
let vaka = null;
try { vaka = await vakaDb(VAKA, { dosya: { oku: () => { try { return fs.readFileSync(VAKA + '.json', 'utf8'); } catch (e) { return null; } }, yaz: j => { fs.writeFileSync(VAKA + '.json.yeni', j, { mode: 0o600 }); fs.renameSync(VAKA + '.json.yeni', VAKA + '.json'); } } }); } catch (e) { console.error('Vaka kaydı açılamadı:', e && e.message); }
console.log('Vaka kaydı:', vaka ? vaka.tur : 'yok');
const nobetci = new Nobetci({
  vaka,
  E: globalThis.IkaEngine, goz, bildir,
  client: { snapshot: async now => { if (!await giris()) throw Object.assign(new Error('auth'), { kind: 'auth' }); return client.snapshot(now); }, request: (...a) => client.request(...a) },
  oku: () => { try { return fs.readFileSync(DOSYA, 'utf8'); } catch (e) { return null; } },
  yaz: j => { fs.writeFileSync(DOSYA + '.yeni', j, { mode: 0o600 }); fs.renameSync(DOSYA + '.yeni', DOSYA); },
  okuKanit: () => { try { return fs.readFileSync(KANIT, 'utf8'); } catch (e) { return null; } },
  yazOnay: pairs => { fs.writeFileSync(ONAY + '.yeni', JSON.stringify({ pairs, refresh_period: 60 }), { mode: 0o644 }); fs.renameSync(ONAY + '.yeni', ONAY); },
});
httpSunucu({ nobetci, dogrula: ftDogrula(BASE), origin: ORIGIN }).listen(Number(env.IKA_PORT) || 8081, '0.0.0.0');
const dongu = async () => { try { await nobetci.tur(); } catch (e) { console.error('Tur hatası:', e && e.message); } try { await bildir.bosalt(); } catch (e) { /* bildirim gitmedi, nöbet sürer */ } setTimeout(dongu, ARALIK); };
dongu();
bildir.ekle('Nöbetçi başladı. Telefon bildirimi açık.');
console.log('Nöbetçi çalışıyor. Freqtrade adresi:', BASE);
