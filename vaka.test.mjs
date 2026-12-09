// Vaka motoru: bir olayın durumlarını yönetir. Katalog, motor, kayıt ve veri tabanı burada denenir.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as K from './uygulama/src/domain/vaka-katalog.js';
import { yeniDb, olayAc, eylem, tik, oncelik, sirala, mod, izin, kart, ozet, kalp, yaklas, olc, iyilesti, yonHesapla, isler, liste, satirCumle } from './uygulama/src/domain/vaka-motor.js';
import { exportDb, importDb } from './uygulama/src/domain/vaka-depo.js';
import { vakaDb, vakaDosya } from './nobetci/vaka-db.js';
const require = createRequire(import.meta.url);
require('./engine.js');
const E = globalThis.IkaEngine;

const T0 = Date.UTC(2026, 11, 9, 9, 0, 0), DK = 60000;
const ac = (db, tur, more = {}, now = T0) => olayAc(db, { tur, metin: 'Deneme olayı.', ...more }, now).vaka;
const yap = (db, v, ad, veri = {}, now = T0) => eylem(db, v.id, ad, { kim: 'siz', ...veri }, now);

/* ---------- Katalog ---------- */

test('katalog: her kuralın bir vaka türü vardır', () => {
  for (const r of E.RULES) assert.ok(K.TURLER[r.id], r.id + ' kuralının vaka türü yok');
});

test('katalog: her olay adı bir türe bağlanır ya da bilerek dışarıda kalır', () => {
  for (const ev of Object.keys(E.EVENTS)) assert.ok(K.OLAY_TUR[ev] !== undefined, ev + ' olayının türü yazılmadı');
  for (const t of Object.values(K.OLAY_TUR)) if (t) assert.ok(K.TURLER[t], t);
});

test('katalog: her türün alanları tanımlı değerlerdendir', () => {
  for (const [id, t] of Object.entries(K.TURLER)) {
    assert.ok(typeof t.ad === 'string' && t.ad.length > 3, id + ' adı');
    assert.ok(K.CIDDIYET.includes(t.ciddiyet), id + ' ciddiyet');
    assert.ok(K.ACELE.includes(t.acele), id + ' acele');
    assert.ok(K.GERI.includes(t.geri), id + ' geri');
    assert.ok(K.SIRA.includes(t.sira), id + ' sıra');
    assert.ok(K.KAT.includes(t.kat), id + ' kat');
    assert.ok(K.MOD.includes(t.mod), id + ' mod');
    if (t.vaka !== false) assert.ok(typeof t.dogrula === 'string' && t.dogrula.endsWith('.'), id + ' doğrulama cümlesi');
  }
});

test('katalog: her değerin Türkçe adı vardır', () => {
  for (const [boyut, liste] of Object.entries({ ciddiyet: K.CIDDIYET, acele: K.ACELE, yon: K.YON, guven: K.GUVEN, geri: K.GERI, sira: K.SIRA, asama: K.ASAMA, sonuc: K.SONUC, mod: K.MOD, kat: K.KAT }))
    for (const x of liste) assert.ok(K.AD[boyut][x], boyut + ' ' + x);
});

/* ---------- Açma ve yineleme ---------- */

test('motor: olay bir vaka açar ve türün değerlerini alır', () => {
  const db = yeniDb(), v = ac(db, 'K05');
  assert.equal(v.asama, 'yeni'); assert.equal(v.ciddiyet, 'kriz'); assert.equal(v.sira, 'siz'); assert.equal(v.geri, 'alinmaz');
  assert.equal(db.gunluk[0].eylem, 'ac');
});

test('motor: aynı olay açık vakayı yineler, yeni vaka açmaz', () => {
  const db = yeniDb(), a = ac(db, 'K01', { coin: 'BTC' });
  const r = olayAc(db, { tur: 'K01', coin: 'BTC', metin: 'Yine oldu.' }, T0 + DK);
  assert.equal(r.yeni, false); assert.equal(r.vaka.id, a.id); assert.equal(r.vaka.tekrar, 2);
  assert.equal(olayAc(db, { tur: 'K01', coin: 'ETH', metin: 'Başka coin.' }, T0).yeni, true);
});

test('motor: kaydı tutulmayan tür vaka açmaz', () => {
  const db = yeniDb(), r = olayAc(db, { tur: 'K17', metin: 'Normal alım.' }, T0);
  assert.equal(r.vaka, null); assert.equal(db.vakalar.length, 0);
});

test('motor: bilinmeyen olay güvenli sayılmaz', () => {
  const db = yeniDb(), r = olayAc(db, { tur: 'HIC_YOK', metin: 'Tanımsız.' }, T0);
  assert.equal(r.vaka.tur, 'X00'); assert.equal(r.vaka.olay, 'HIC_YOK');
  assert.equal(r.vaka.guven, 'dogrulanmadi'); assert.equal(mod(db), 'koruma'); assert.equal(izin(db).alim, false);
});

test('motor: aynı tür 30 günde üç kez olursa sıklık "sürekli" olur', () => {
  const db = yeniDb();
  for (let i = 0; i < 3; i++) {
    const v = ac(db, 'K10', {}, T0 + i * 86400000);
    yap(db, v, 'yanlisAlarm', { neden: 'Deneme.' }, T0 + i * 86400000 + DK);
  }
  assert.equal(ac(db, 'K10', {}, T0 + 4 * 86400000).siklik, 'surekli');
});

/* ---------- Geçişler ---------- */

test('motor: olağan yol sırayla yürür', () => {
  const db = yeniDb(), v = ac(db, 'K04');
  for (const [ad, veri, asama] of [['gor', {}, 'goruldu'], ['incele', {}, 'inceleniyor'], ['basla', {}, 'yapiliyor'], ['bitir', {}, 'yapildi'],
    ['dogrula', { nasil: 'Panelde alımın durduğunu gördüm.' }, 'dogrulandi'], ['kapat', { sonuc: 'basarili' }, 'kapandi']]) {
    const r = yap(db, v, ad, veri); assert.ok(r.ok, ad + ': ' + r.msg); assert.equal(v.asama, asama);
  }
  assert.equal(v.dogrulayan, 'siz');
});

test('motor: izin verilmeyen geçiş reddedilir ve durum değişmez', () => {
  const db = yeniDb(), v = ac(db, 'K04'), n = db.gunluk.length;
  const r = yap(db, v, 'kapat', { sonuc: 'basarili' });
  assert.equal(r.ok, false); assert.equal(v.asama, 'yeni'); assert.equal(db.gunluk.length, n);
  assert.equal(yap(db, v, 'ucur').ok, false);
  assert.equal(eylem(db, 'v999', 'gor', { kim: 'siz' }, T0).ok, false);
});

test('motor: doğrulama yöntemi yazılmadan vaka doğrulanmaz', () => {
  const db = yeniDb(), v = ac(db, 'K04'); yap(db, v, 'basla'); yap(db, v, 'bitir');
  assert.equal(yap(db, v, 'dogrula', { nasil: '  ' }).ok, false);
  assert.equal(yap(db, v, 'dogrula', {}).ok, false);
});

test('motor: IKA kritik vakayı kendi doğrulayamaz', () => {
  const db = yeniDb(), v = ac(db, 'K01', { coin: 'BTC' });
  eylem(db, v.id, 'basla', { kim: 'ika' }, T0); eylem(db, v.id, 'bitir', { kim: 'ika' }, T0);
  assert.equal(eylem(db, v.id, 'dogrula', { kim: 'ika', nasil: 'Emir yerinde.' }, T0).ok, false);
  assert.equal(eylem(db, v.id, 'dogrula', { kim: 'siz', nasil: 'Binance\'te emri gördüm.' }, T0).ok, true);
});

test('motor: kritik vaka ders yazılmadan kapanmaz', () => {
  const db = yeniDb(), v = ac(db, 'K06'); yap(db, v, 'basla'); yap(db, v, 'bitir'); yap(db, v, 'dogrula', { nasil: 'Bakiyeyi karşılaştırdım.' });
  assert.equal(yap(db, v, 'kapat', { sonuc: 'basarili' }).ok, false);
  assert.equal(yap(db, v, 'kapat', { sonuc: 'uydurma', ders: 'x' }).ok, false);
  assert.equal(yap(db, v, 'kapat', { sonuc: 'basarili', ders: 'Fark komisyondan geldi.' }).ok, true);
});

test('motor: bilgi düzeyindeki vaka görülünce kapanabilir', () => {
  const db = yeniDb(), v = ac(db, 'K14', { coin: 'SOL' }); yap(db, v, 'gor');
  assert.equal(yap(db, v, 'kapat', { sonuc: 'kabul' }).ok, true);
});

test('motor: yanlış alarm neden ister ve vakayı kapatır', () => {
  const db = yeniDb(), v = ac(db, 'K07');
  assert.equal(yap(db, v, 'yanlisAlarm', {}).ok, false);
  assert.equal(yap(db, v, 'yanlisAlarm', { neden: 'İşlemi ben yaptım.' }).ok, true);
  assert.equal(v.asama, 'kapandi'); assert.equal(v.sonuc, 'yanlis-alarm');
});

test('motor: bekletme nedeni ve bitiş zamanı ister, süre dolunca geri döner', () => {
  const db = yeniDb(), v = ac(db, 'K08'); yap(db, v, 'gor');
  assert.equal(yap(db, v, 'beklet', { neyi: 'bilgi' }).ok, false);
  assert.equal(yap(db, v, 'beklet', { neyi: 'hava', dk: 10 }).ok, false);
  assert.equal(yap(db, v, 'beklet', { neyi: 'bilgi', dk: 10 }).ok, true);
  assert.equal(v.asama, 'beklemede');
  const etki = tik(db, T0 + 11 * DK);
  assert.equal(v.asama, 'goruldu'); assert.ok(etki.some(x => x.vaka === v.id));
});

test('motor: kapanan vaka yeniden açılabilir', () => {
  const db = yeniDb(), v = ac(db, 'K10'); yap(db, v, 'yanlisAlarm', { neden: 'Deneme.' });
  assert.equal(yap(db, v, 'yenidenAc', { neden: 'Sorun geri geldi.' }).ok, true);
  assert.equal(v.asama, 'yeni'); assert.equal(v.sonuc, null);
});

test('motor: vekil yalnız görür, not yazar ve devreder', () => {
  const db = yeniDb(), v = ac(db, 'K05');
  assert.equal(eylem(db, v.id, 'gor', { kim: 'vekil' }, T0).ok, true);
  assert.equal(eylem(db, v.id, 'basla', { kim: 'vekil' }, T0).ok, false);
  assert.equal(eylem(db, v.id, 'gor', { kim: 'biri' }, T0).ok, false);
});

/* ---------- Karar süresi, susturma, yükseltme ---------- */

test('motor: karar süresi dolunca güvenli seçenek kalır ve vaka gecikmiş sayılır', () => {
  const db = yeniDb(), v = ac(db, 'K13', { sureDk: 30 });
  assert.equal(v.asama, 'karar'); assert.equal(v.son, T0 + 30 * DK);
  assert.deepEqual(tik(db, T0 + 29 * DK).filter(x => x.tur === 'sure'), []);
  const etki = tik(db, T0 + 31 * DK);
  assert.equal(v.asama, 'yapildi'); assert.equal(v.gecikti, true); assert.ok(etki.some(x => x.tur === 'sure'));
});

test('motor: karar verilince süre kalkar', () => {
  const db = yeniDb(), v = ac(db, 'K13', { sureDk: 30 });
  assert.equal(yap(db, v, 'kararVer', {}).ok, false);
  assert.equal(yap(db, v, 'kararVer', { secim: 'Yeni alım kapalı kalsın.' }).ok, true);
  assert.equal(v.asama, 'yapiliyor'); assert.equal(v.son, null);
});

test('motor: susturma bitiş ister, kriz susturulmaz, süre dolunca kalkar', () => {
  const db = yeniDb(), kriz = ac(db, 'K05'), v = ac(db, 'K10');
  assert.equal(yap(db, kriz, 'sustur', { dk: 10 }).ok, false);
  assert.equal(yap(db, v, 'sustur', {}).ok, false);
  assert.equal(yap(db, v, 'sustur', { dk: 99999999 }).ok, false);
  assert.equal(yap(db, v, 'sustur', { dk: 60 }).ok, true);
  assert.equal(v.sus.bitis, T0 + 60 * DK);
  const etki = tik(db, T0 + 61 * DK);
  assert.equal(v.sus, null); assert.ok(etki.some(x => x.tur === 'sus-bitti' && x.vaka === v.id));
});

test('motor: görülmeyen kritik vaka adım adım yükselir', () => {
  const db = yeniDb(), v = ac(db, 'K06');
  assert.equal(tik(db, T0 + (K.SURE.gor.kritik - 1) * DK).filter(x => x.tur === 'yukselt').length, 0);
  const bir = tik(db, T0 + (K.SURE.gor.kritik + 1) * DK).find(x => x.tur === 'yukselt');
  assert.equal(bir.hedef, 'siz'); assert.equal(v.yukselt, 1);
  const iki = tik(db, T0 + (2 * K.SURE.gor.kritik + 2) * DK).find(x => x.tur === 'yukselt');
  assert.equal(iki.kanal, 'ikinci');
  const uc = tik(db, T0 + (3 * K.SURE.gor.kritik + 3) * DK).find(x => x.tur === 'yukselt');
  assert.equal(uc.hedef, 'yonetici');
  assert.equal(tik(db, T0 + (9 * K.SURE.gor.kritik) * DK).filter(x => x.tur === 'yukselt').length, 0);
});

test('motor: görülen ya da susturulan vaka yükselmez', () => {
  const db = yeniDb(), a = ac(db, 'K06'), b = ac(db, 'K12'); yap(db, a, 'gor'); yap(db, b, 'sustur', { dk: 600 });
  assert.equal(tik(db, T0 + 300 * DK).filter(x => x.tur === 'yukselt').length, 0);
});

/* ---------- Öncelik, sıra, yön ---------- */

test('motor: öncelik ciddiyet, acele ve yönden çıkar', () => {
  const db = yeniDb();
  assert.equal(oncelik(ac(db, 'K05'), T0), 'P0');
  assert.equal(oncelik(ac(db, 'K06'), T0), 'P0');
  assert.equal(oncelik(ac(db, 'K08'), T0), 'P1');
  assert.equal(oncelik(ac(db, 'K04'), T0), 'P2');
  assert.equal(oncelik(ac(db, 'K10'), T0), 'P3');
  assert.equal(oncelik(ac(db, 'K14', { coin: 'SOL' }), T0), 'P4');
  const y = ac(db, 'Y01'); y.yon = 'kotulesiyor';
  assert.equal(oncelik(y, T0), 'P2');
});

test('motor: geciken vaka bir basamak öne geçer', () => {
  const db = yeniDb(), v = ac(db, 'K12', { sureDk: 10 });
  assert.equal(oncelik(v, T0), 'P2'); tik(db, T0 + 11 * DK); assert.equal(oncelik(v, T0 + 11 * DK), 'P1');
});

test('motor: sıralama öncelik, kat ve sıranın sizde olmasına bakar', () => {
  const db = yeniDb(); ac(db, 'K14', { coin: 'SOL' }); ac(db, 'K04'); ac(db, 'K13'); ac(db, 'K19'); ac(db, 'K05');
  assert.deepEqual(sirala(db, T0).map(v => v.tur), ['K19', 'K05', 'K13', 'K04', 'K14']);
});

test('motor: yön ölçümlerden hesaplanır', () => {
  const at = i => T0 + i * DK;
  assert.equal(yonHesapla([{ at: at(0), deger: 1 }], 'asagi'), 'bilinmiyor');
  assert.equal(yonHesapla([1, 1.2, 1.5, 1.8].map((d, i) => ({ at: at(i), deger: d })), 'asagi'), 'kotulesiyor');
  assert.equal(yonHesapla([1.8, 1.5, 1.2, 1].map((d, i) => ({ at: at(i), deger: d })), 'asagi'), 'iyilesiyor');
  assert.equal(yonHesapla([1, 1, 1, 1].map((d, i) => ({ at: at(i), deger: d })), 'asagi'), 'sabit');
  assert.equal(yonHesapla([1, 2, 1, 2, 1].map((d, i) => ({ at: at(i), deger: d })), 'asagi'), 'dalgali');
});

test('motor: sınıra yaklaşınca uyarı vakası açılır, uzaklaşınca yapıldı olur', () => {
  const db = yeniDb();
  assert.equal(yaklas(db, 'Y01', 1.0, 2, T0), null);
  const v = yaklas(db, 'Y01', 1.6, 2, T0 + DK);
  assert.equal(v.tur, 'Y01'); assert.equal(v.ciddiyet, 'uyari');
  yaklas(db, 'Y01', 1.7, 2, T0 + 2 * DK); yaklas(db, 'Y01', 1.9, 2, T0 + 3 * DK);
  assert.equal(v.yon, 'kotulesiyor'); assert.equal(db.vakalar.length, 1);
  yaklas(db, 'Y01', 0.4, 2, T0 + 4 * DK);
  assert.equal(v.asama, 'yapildi');
  // Sınır aşıldıysa yaklaşma uyarısı açılmaz. O iş kuralın kendi vakasıdır.
  assert.equal(yaklas(yeniDb(), 'Y01', 2.1, 2, T0), null);
});

/* ---------- Çalışma düzeni ---------- */

test('motor: çalışma düzeni en kısıtlı açık vakadan gelir', () => {
  const db = yeniDb();
  assert.equal(mod(db), 'olagan'); assert.equal(izin(db).alim, true);
  const a = ac(db, 'K04'); assert.equal(mod(db), 'kisitli'); assert.equal(izin(db).alim, false); assert.equal(izin(db).koruma, true);
  const b = ac(db, 'K05'); assert.equal(mod(db), 'elle');
  yap(db, b, 'basla'); yap(db, b, 'bitir');
  assert.equal(mod(db), 'elle', 'doğrulanmayan vaka düzeni tutar');
});

test('motor: bir engelin kalkması öbür engeli kaldırmaz', () => {
  const db = yeniDb(), a = ac(db, 'K03'), b = ac(db, 'K04');
  iyilesti(db, ['K03'], T0 + DK);
  assert.equal(a.asama, 'yapildi'); assert.equal(b.asama, 'yeni'); assert.equal(mod(db), 'kisitli');
  yap(db, a, 'dogrula', { nasil: 'Binance yanıt veriyor.' }, T0 + 2 * DK);
  assert.equal(mod(db), 'kisitli');
});

test('motor: yeniden başlatma listesi bitmeden kriz doğrulanmaz', () => {
  const db = yeniDb(), v = ac(db, 'K05'); yap(db, v, 'basla'); yap(db, v, 'bitir');
  assert.equal(yap(db, v, 'dogrula', { nasil: 'Hepsine baktım.' }).ok, false);
  for (const m of K.KONTROL.baslat) assert.equal(yap(db, v, 'kontrol', { madde: m.id }).ok, true);
  assert.equal(yap(db, v, 'kontrol', { madde: 'yok' }).ok, false);
  assert.equal(yap(db, v, 'dogrula', { nasil: 'Hepsine baktım.' }).ok, true);
});

test('motor: aynı anda üç sorun ayrı bir kritik vaka açar', () => {
  const db = yeniDb(); ac(db, 'K04'); ac(db, 'K11', { coin: 'BTC' });
  tik(db, T0); assert.equal(db.vakalar.some(v => v.tur === 'T01'), false);
  const c = ac(db, 'K12'); tik(db, T0 + DK);
  const t = db.vakalar.find(v => v.tur === 'T01'); assert.ok(t); assert.equal(t.ciddiyet, 'kritik');
  yap(db, c, 'yanlisAlarm', { neden: 'Deneme.' }, T0 + 2 * DK); tik(db, T0 + 3 * DK);
  assert.equal(t.asama, 'yapildi');
});

test('motor: kalp atışı kesilince vaka açılır, geri gelince yapıldı olur', () => {
  const db = yeniDb(); kalp(db, 'freqtrade', T0);
  tik(db, T0 + (K.SURE.kalp - 1) * DK); assert.equal(db.vakalar.length, 0);
  tik(db, T0 + (K.SURE.kalp + 1) * DK);
  const v = db.vakalar.find(x => x.tur === 'D01'); assert.ok(v); assert.equal(mod(db), 'bilinmiyor');
  kalp(db, 'freqtrade', T0 + 10 * DK); tik(db, T0 + 10 * DK);
  assert.equal(v.asama, 'yapildi');
});

/* ---------- Kart ve özet ---------- */

test('motor: kart dört bilgiyi tam cümleyle verir', () => {
  const db = yeniDb(), v = ac(db, 'K13', { sureDk: 30, metin: 'USDT 0,978 dolara indi.' });
  const k = kart(v, T0 + 10 * DK);
  assert.equal(k.baslik, 'USDT değer kaybediyor');
  assert.deepEqual(k.satirlar.slice(0, 4), ['Bu durum kritiktir.', 'Bu iş acildir. Karar için 20 dakika kaldı.', 'Yön henüz bilinmiyor.', 'Vaka kararınızı bekliyor. Sıra sizde.']);
  assert.ok(k.satirlar.includes('USDT 0,978 dolara indi.'));
  assert.equal(k.oncelik, 'P0');
});

test('motor: özet açık vakaları ve sizi bekleyenleri sayar', () => {
  const db = yeniDb(); ac(db, 'K04'); ac(db, 'K13', { sureDk: 30 }); const c = ac(db, 'K10'); yap(db, c, 'yanlisAlarm', { neden: 'Deneme.' });
  const o = ozet(db, T0);
  assert.equal(o.acik, 2); assert.equal(o.sizde, 1); assert.equal(o.mod, 'kisitli'); assert.equal(o.enOnemli.tur, 'K13');
});

/* ---------- Kayıt ve veri tabanı ---------- */

test('depo: kayıt dışa verilir ve denetlenerek geri okunur', () => {
  const db = yeniDb(), v = ac(db, 'K13', { sureDk: 30 }); yap(db, v, 'gor'); olc(db, v.id, 0.978, T0); kalp(db, 'freqtrade', T0);
  const geri = importDb(JSON.parse(JSON.stringify(exportDb(db))));
  assert.equal(geri.vakalar.length, 1); assert.equal(geri.vakalar[0].asama, db.vakalar[0].asama);
  assert.equal(geri.seq, db.seq); assert.equal(geri.kalp.freqtrade, T0);
  assert.equal(ac(geri, 'K04').id, 'v' + (db.seq + 1));
});

test('depo: bozuk vaka ve bozuk kayıt atılır', () => {
  const db = yeniDb(); ac(db, 'K04'); ac(db, 'K06');
  const x = JSON.parse(JSON.stringify(exportDb(db)));
  x.vakalar[0].asama = 'ucuyor'; x.vakalar.push({ id: 'v9' }); x.gunluk.push({ n: 'a' });
  const geri = importDb(x);
  assert.equal(geri.vakalar.length, 1); assert.equal(geri.vakalar[0].tur, 'K04');
  assert.equal(importDb(null).vakalar.length, 0); assert.equal(importDb({ v: 7 }).vakalar.length, 0);
});

test('veri tabanı: vaka, günlük ve katalog SQLite dosyasına yazılır ve geri okunur', async () => {
  const dosya = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ika-vaka-')), 'vaka.sqlite');
  const d1 = await vakaDb(dosya); assert.equal(d1.tur, 'sqlite');
  const db = d1.yukle(), v = ac(db, 'K13', { sureDk: 30 }); yap(db, v, 'gor'); olc(db, v.id, 0.978, T0); kalp(db, 'freqtrade', T0);
  d1.kaydet(db); const n1 = d1.say();
  yap(db, v, 'kararVer', { secim: 'Kapalı kalsın.' }); d1.kaydet(db); d1.kaydet(db);
  assert.equal(d1.say().gunluk, n1.gunluk + 1); assert.equal(d1.say().vaka, 1);
  assert.ok(d1.say().tur >= Object.keys(K.TURLER).length);
  d1.kapat();
  const d2 = await vakaDb(dosya), geri = d2.yukle();
  assert.equal(geri.vakalar.length, 1); assert.equal(geri.vakalar[0].asama, 'yapiliyor'); assert.equal(geri.vakalar[0].olcumler.length, 1);
  assert.equal(geri.kalp.freqtrade, T0); assert.equal(ac(geri, 'K04').id, 'v' + (db.seq + 1));
  d2.kapat();
});

test('veri tabanı: günlük satırı değiştirilemez ve silinemez', async () => {
  const d = await vakaDb(':memory:'), db = d.yukle(); ac(db, 'K04'); d.kaydet(db);
  assert.throws(() => d.ham('UPDATE gunluk SET eylem = \'x\''), /değiştirilemez/);
  assert.throws(() => d.ham('DELETE FROM gunluk'), /silinemez/);
  d.kapat();
});

test('veri tabanı: SQLite yoksa dosya kaydına düşer', async () => {
  let metin = null;
  const d = await vakaDb('/yok/olan/yol.sqlite', { sqlite: null, dosya: { oku: () => metin, yaz: j => { metin = j; } } });
  assert.equal(d.tur, 'dosya');
  const db = d.yukle(); ac(db, 'K04'); d.kaydet(db);
  assert.equal(vakaDosya({ oku: () => metin, yaz: () => {} }).yukle().vakalar.length, 1);
});

/* ---------- Bağımsız incelemeden gelen durumlar ---------- */

test('motor: "yapıldı" aşamasındaki vaka olay yinelenince yeniden açılır', () => {
  const db = yeniDb(), v = ac(db, 'K03'); yap(db, v, 'gor'); iyilesti(db, ['K03'], T0 + DK);
  const r = olayAc(db, { tur: 'K03', metin: 'Yine koptu.' }, T0 + 2 * DK);
  assert.equal(r.vaka.id, v.id); assert.equal(v.asama, 'yeni'); assert.equal(v.gordu, null);
  assert.ok(db.gunluk.some(g => g.eylem === 'geri-geldi'));
});

test('motor: susan kaynak ikinci kez susunca vaka yeniden açılır ve haber döner', () => {
  const db = yeniDb(); kalp(db, 'freqtrade', T0); tik(db, T0 + 4 * DK);
  const v = db.vakalar.find(x => x.tur === 'D01');
  kalp(db, 'freqtrade', T0 + 5 * DK); tik(db, T0 + 5 * DK); assert.equal(v.asama, 'yapildi');
  const etki = tik(db, T0 + 10 * DK);
  assert.equal(v.asama, 'yeni'); assert.ok(etki.some(x => x.tur === 'acildi' && x.vaka === v.id));
  assert.equal(db.vakalar.filter(x => x.tur === 'D01').length, 1);
});

test('motor: sorun sayısı yeniden üç olunca birleşik vaka yeniden açılır', () => {
  const db = yeniDb(); ac(db, 'K04'); ac(db, 'K11', { coin: 'BTC' }); const c = ac(db, 'K12'); tik(db, T0);
  const t = db.vakalar.find(v => v.tur === 'T01');
  yap(db, c, 'yanlisAlarm', { neden: 'Deneme.' }); tik(db, T0 + DK); assert.equal(t.asama, 'yapildi');
  ac(db, 'K09', { coin: 'ETH' }, T0 + 2 * DK); tik(db, T0 + 2 * DK);
  assert.equal(t.asama, 'yeni');
});

test('motor: çok büyük süre reddedilir', () => {
  const db = yeniDb(), v = ac(db, 'K08'); yap(db, v, 'gor');
  assert.equal(yap(db, v, 'beklet', { neyi: 'bilgi', dk: 1e305 }).ok, false);
  assert.equal(yap(db, v, 'kararIste', { sureDk: 1e305 }).ok, false);
  assert.equal(olayAc(db, { tur: 'K13', metin: 'x', sureDk: 1e305 }, T0).vaka.son, null);
});

test('depo: bekleme bilgisi bozuk olan vaka atılmaz, önceki aşamasına döner', () => {
  const db = yeniDb(), v = ac(db, 'K05'); yap(db, v, 'gor'); yap(db, v, 'beklet', { neyi: 'bilgi', dk: 10 });
  const x = JSON.parse(JSON.stringify(exportDb(db))); x.vakalar[0].bekle = null;
  const geri = importDb(x);
  assert.equal(geri.vakalar.length, 1); assert.equal(geri.vakalar[0].asama, 'goruldu');
});

test('motor: aynı ölçüm bir dakika geçmeden yeniden yazılmaz', () => {
  const db = yeniDb(), v = yaklas(db, 'Y01', 1.7, 2, T0); db.kirli = [];
  const n = db.gunluk.length;
  yaklas(db, 'Y01', 1.7, 2, T0 + 5000); yaklas(db, 'Y01', 1.75, 2, T0 + 10000);
  assert.equal(v.olcumler.length, 1); assert.deepEqual(db.kirli, []); assert.equal(db.gunluk.length, n);
  yaklas(db, 'Y01', 1.8, 2, T0 + DK); assert.equal(v.olcumler.length, 2);
});

test('motor: sınır aşılınca yaklaşma vakası "düzeldi" sayılmaz', () => {
  const db = yeniDb(), v = yaklas(db, 'Y01', 1.7, 2, T0);
  assert.equal(yaklas(db, 'Y01', 2.4, 2, T0 + DK), null);
  assert.equal(v.asama, 'yeni');
});

test('motor: nesnenin kendi adlarıyla gelen iş ve tür hata vermez', () => {
  const db = yeniDb(), v = ac(db, 'K04');
  for (const ad of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) assert.equal(yap(db, v, ad).ok, false);
  assert.equal(olayAc(db, { tur: 'constructor', metin: 'x' }, T0).vaka.tur, 'X00');
  assert.equal(yaklas(db, 'toString', 1.9, 2, T0), null);
});

test('motor: aynı olayın açık vakası varken kapalı vaka yeniden açılmaz', () => {
  const db = yeniDb(), a = ac(db, 'K10'); yap(db, a, 'yanlisAlarm', { neden: 'Deneme.' }); ac(db, 'K10', {}, T0 + DK);
  assert.equal(yap(db, a, 'yenidenAc', { neden: 'Geri geldi.' }).ok, false);
});

test('motor: kontrol listesi olan vaka yanlış alarmla ya da hafifletilerek atlanamaz', () => {
  const db = yeniDb(), v = ac(db, 'K05');
  assert.equal(yap(db, v, 'yanlisAlarm', { neden: 'Yanlış ölçüm.' }).ok, false);
  assert.equal(yap(db, v, 'ciddiyet', { deger: 'bilgi', neden: 'Deneme.' }).ok, true);
  yap(db, v, 'gor');
  assert.equal(yap(db, v, 'kapat', { sonuc: 'basarili', ders: 'x' }).ok, false);
});

test('veri tabanı: açılıştaki hata dosya kaydına düşürür', async () => {
  const bozuk = { DatabaseSync: class { exec(sql) { if (/DELETE FROM boyut/.test(sql)) throw new Error('disk dolu'); } prepare() { return { run() {}, get: () => ({ x: 0 }), all: () => [] }; } close() {} } };
  const d = await vakaDb('x', { sqlite: bozuk, dosya: { oku: () => null, yaz: () => {} } });
  assert.equal(d.tur, 'dosya');
});

/* ---------- Panelin vaka ekranı için ---------- */

test('işler: her aşamada sıradaki tek iş bellidir', () => {
  const v = (asama, more = {}) => ({ tur: 'K03', ciddiyet: 'sorun', asama, ...more });
  assert.equal(isler(v('yeni')).ana, 'gor'); assert.equal(isler(v('goruldu')).ana, 'basla');
  assert.equal(isler(v('karar')).ana, 'kararVer'); assert.equal(isler(v('yapiliyor')).ana, 'bitir');
  assert.equal(isler(v('beklemede')).ana, 'surdur'); assert.equal(isler(v('yapildi')).ana, 'dogrula');
  assert.equal(isler(v('dogrulandi')).ana, 'kapat'); assert.equal(isler(v('kapandi')).ana, 'yenidenAc');
  assert.equal(isler({ tur: 'yok', asama: 'yeni' }).ana, null);
});

test('işler: bilgi vakası görülünce doğrudan kapanır, öbür işler kurala uyar', () => {
  assert.equal(isler({ tur: 'K14', ciddiyet: 'bilgi', asama: 'goruldu' }).ana, 'kapat');
  assert.deepEqual(isler({ tur: 'K03', ciddiyet: 'sorun', asama: 'goruldu' }).diger, ['beklet', 'sustur', 'yanlisAlarm', 'not']);
  // Kontrol listesi olan vaka yanlış alarmla kapanmaz. Kriz susturulmaz.
  assert.deepEqual(isler({ tur: 'K05', ciddiyet: 'kriz', asama: 'goruldu' }).diger, ['beklet', 'not']);
  assert.deepEqual(isler({ tur: 'K03', ciddiyet: 'sorun', asama: 'beklemede', sustu: true }).diger, ['susKaldir', 'yanlisAlarm', 'not']);
});

test('işler: motor ekranın önerdiği sıradaki işi kabul eder', () => {
  const db = yeniDb(), v = ac(db, 'K03'), veri = { kararVer: { secim: 'x' }, dogrula: { nasil: 'x' }, kapat: { sonuc: 'basarili', ders: 'x' } };
  const yol = [];
  for (let i = 0; i < 8 && v.asama !== 'kapandi'; i++) { const ad = isler(v).ana; yol.push(ad); assert.equal(yap(db, v, ad, veri[ad] || {}).ok, true, ad); }
  assert.deepEqual(yol, ['gor', 'basla', 'bitir', 'dogrula', 'kapat']);
});

test('liste: ekranın okuduğu kartlar olayı, susturmayı ve kontrol listesini taşır', () => {
  const db = yeniDb(), a = ac(db, 'K05', { metin: 'Para tepeden düştü.' }), b = ac(db, 'K03');
  yap(db, a, 'kontrol', { madde: 'neden' }); yap(db, b, 'sustur', { dk: 60 });
  const l = liste(db, T0, 1);
  assert.equal(l.ozet.acik, 2); assert.equal(l.kartlar.length, 1);
  const k = liste(db, T0).kartlar;
  assert.deepEqual(k.map(x => x.tur), ['K05', 'K03']);
  assert.equal(k[0].metin, 'Para tepeden düştü.'); assert.deepEqual(k[0].kontrol, { neden: 'siz' }); assert.equal(k[0].sustu, false); assert.equal(k[1].sustu, true);
  assert.ok(Array.isArray(k[0].satirlar) && k[0].baslik && k[0].asama === 'yeni');
});

test('motor: geri gelen vakada eski kontrol işaretleri silinir', () => {
  const db = yeniDb(), v = ac(db, 'K05'); yap(db, v, 'gor'); yap(db, v, 'basla'); yap(db, v, 'bitir');
  for (const m of K.KONTROL.baslat) yap(db, v, 'kontrol', { madde: m.id });
  olayAc(db, { tur: 'K05', metin: 'Yine düştü.' }, T0 + DK);
  assert.equal(v.asama, 'yeni'); assert.deepEqual(v.kontrol, {});
});

test('özet: doğrulanan ama kapatılmayan vaka sizi bekleyenlerde sayılır', () => {
  const db = yeniDb(), v = ac(db, 'K13'); yap(db, v, 'gor'); yap(db, v, 'basla'); yap(db, v, 'bitir');
  assert.equal(ozet(db, T0).sizde, 0); assert.equal(ozet(db, T0).dogrulanacak, 1);
  yap(db, v, 'dogrula', { nasil: 'Baktım.' });
  assert.equal(v.sira, 'siz'); assert.equal(ozet(db, T0).sizde, 1);
});

/* ---------- Günlük ve kapanan vakalar ---------- */

test('günlük: her işin okunur bir cümlesi vardır', () => {
  const v = { tur: 'K05' };
  const ornek = [
    ['ac', 'ika', {}, 'IKA vakayı açtı.'], ['ac', 'siz', {}, 'Siz vakayı açtınız.'], ['yinele', 'ika', {}, 'Olay yeniden görüldü.'],
    ['gor', 'siz', {}, 'Siz vakayı gördünüz.'], ['gor', 'vekil', {}, 'Vekil vakayı gördü.'], ['basla', 'siz', {}, 'Siz işe başladınız.'], ['bitir', 'ika', {}, 'IKA işi bitirdi.'],
    ['kararVer', 'siz', { secim: 'Coin listeye eklendi.' }, 'Siz şu kararı verdiniz: Coin listeye eklendi.'],
    ['dogrula', 'siz', { nasil: 'Binance sayfasına baktım' }, 'Siz sonucu doğruladınız. Kontrol şöyle yapıldı: Binance sayfasına baktım.'],
    ['kapat', 'siz', { sonuc: 'basarili', ders: '' }, 'Siz vakayı kapattınız. Vaka şu sonuçla bitti: tam başarılı.'],
    ['kapat', 'siz', { sonuc: 'kismen', ders: 'Sınır düşük kaldı.' }, 'Siz vakayı kapattınız. Vaka şu sonuçla bitti: kısmen başarılı. Öğrenilen şudur: Sınır düşük kaldı.'],
    ['yanlisAlarm', 'siz', { neden: 'Borsa çalışıyordu.' }, 'Siz vakayı yanlış alarm diye kapattınız. Nedeni şudur: Borsa çalışıyordu.'],
    ['beklet', 'siz', { neyi: 'zaman', dk: 1440 }, 'Siz vakayı beklemeye aldınız. Vaka zamanı bekliyor. Bekleme süresi 1 gündür.'],
    ['sustur', 'siz', { dk: 60 }, 'Siz vakayı susturdunuz. Susturma süresi 1 saattir.'], ['susKaldir', 'siz', {}, 'Siz susturmayı kaldırdınız.'],
    ['kontrol', 'siz', { madde: K.KONTROL.baslat[0].id }, 'Siz şu maddeye baktınız: ' + K.KONTROL.baslat[0].soru],
    ['not', 'siz', { metin: 'Yarın bakacağım' }, 'Siz şu notu yazdınız: Yarın bakacağım.'],
    ['devret', 'siz', { kime: 'yonetici' }, 'Siz işi devrettiniz. Sıra sunucu yöneticisinde.'],
    ['ciddiyet', 'ika', { deger: 'kritik', neden: 'Kayıp büyüdü.' }, 'IKA ciddiyeti değiştirdi. Yeni ciddiyet şudur: kritik. Nedeni şudur: Kayıp büyüdü.'],
    ['yenidenAc', 'siz', { neden: 'Sorun sürüyor.' }, 'Siz vakayı yeniden açtınız. Nedeni şudur: Sorun sürüyor.'],
    ['geri-geldi', 'ika', {}, 'Sorun geri geldi. Vakaya yeniden bakılmalı.'], ['duzeldi', 'ika', {}, 'Sorun kalktı. Sonuç doğrulanmayı bekliyor.'],
    ['sure-doldu', 'ika', {}, 'Karar süresi doldu. Güvenli seçenek geçerli kaldı.'], ['yon', 'ika', { yon: 'kotulesiyor' }, 'Durum kötüleşiyor.'],
    ['yukselt', 'ika', { basamak: 2 }, 'Vakaya bakan olmadı. IKA 2. kez haber göndermek istedi.'],
  ];
  for (const [e, kim, veri, beklenen] of ornek) assert.equal(satirCumle({ eylem: e, kim, veri }, v), beklenen, e);
  // Motorun yazdığı her işin cümlesi vardır. Tanınmayan işin cümlesi boştur.
  for (const e of ['incele', 'kararIste', 'geriAc', 'surdur', 'guven', 'sus-bitti', 'bekleme-bitti']) assert.match(satirCumle({ eylem: e, kim: 'siz', veri: {} }, v), /[.]$/, e);
  assert.equal(satirCumle({ eylem: 'bilinmeyen', kim: 'siz', veri: {} }, v), '');
  assert.equal(satirCumle(null, v), '');
  // Eksik ya da bozuk ek bilgi cümleyi bozmaz ve hata vermez.
  assert.equal(satirCumle({ eylem: 'sustur', kim: 'siz', veri: {} }, v), 'Siz vakayı susturdunuz.');
  assert.equal(satirCumle({ eylem: 'beklet', kim: 'siz', veri: { neyi: 'uydurma', dk: -1 } }, v), 'Siz vakayı beklemeye aldınız.');
  assert.equal(satirCumle({ eylem: 'kapat', kim: 'siz' }, v), 'Siz vakayı kapattınız.');
  assert.equal(satirCumle({ eylem: 'sustur', kim: 'siz', veri: { dk: 45 } }, v), 'Siz vakayı susturdunuz. Susturma süresi 45 dakikadır.');
  // Söz noktayla ya da üç noktayla bitiyorsa ikinci nokta eklenmez.
  assert.equal(satirCumle({ eylem: 'not', kim: 'siz', veri: { metin: 'Bakacağım…' } }, v), 'Siz şu notu yazdınız: Bakacağım…');
  assert.equal(satirCumle({ eylem: 'not', kim: 'siz', veri: { metin: 'Dedi ki "tamam."' } }, v), 'Siz şu notu yazdınız: Dedi ki "tamam."');
});

test('liste: açık kart son günlük satırlarını taşır, en yeni satır en üsttedir', () => {
  const db = yeniDb(), v = ac(db, 'K03');
  yap(db, v, 'gor', {}, T0 + DK); yap(db, v, 'not', { metin: 'Birinci not.' }, T0 + 2 * DK);
  const k = liste(db, T0 + 3 * DK).kartlar[0];
  assert.deepEqual(k.gunluk, [{ at: T0 + 2 * DK, yazi: 'Siz şu notu yazdınız: Birinci not.' }, { at: T0 + DK, yazi: 'Siz vakayı gördünüz.' }, { at: T0, yazi: 'IKA vakayı açtı.' }]);
  assert.equal(k.eski, 0);
  // Kart en çok 8 satır taşır. Kalan satırın sayısı yazılır.
  for (let i = 0; i < 9; i++) yap(db, v, 'not', { metin: 'Not ' + i }, T0 + (3 + i) * DK);
  const u = liste(db, T0 + 20 * DK).kartlar[0];
  assert.equal(u.gunluk.length, 8); assert.equal(u.eski, 4); assert.equal(u.gunluk[0].yazi, 'Siz şu notu yazdınız: Not 8.');
  // Art arda yinelenen olay günlükte bir kez yazar. Böylece öbür satırlar görünür kalır.
  const d2 = yeniDb(), w = ac(d2, 'K03'); yap(d2, w, 'gor', {}, T0 + DK);
  for (let i = 0; i < 12; i++) olayAc(d2, { tur: 'K03', metin: 'Deneme olayı.' }, T0 + (2 + i) * DK);
  const y = liste(d2, T0 + 30 * DK).kartlar[0];
  assert.deepEqual(y.gunluk.map(x => x.yazi), ['Olay yeniden görüldü.', 'Siz vakayı gördünüz.', 'IKA vakayı açtı.']); assert.equal(y.eski, 0);
  // Uzun söz pakette kısalır.
  yap(d2, w, 'not', { metin: 'a'.repeat(480) }, T0 + 40 * DK);
  assert.equal(liste(d2, T0 + 41 * DK).kartlar[0].gunluk[0].yazi.length, 300);
});

test('liste: kapanan vakalar sonucuyla gelir, en son kapanan en üsttedir', () => {
  const db = yeniDb(), a = ac(db, 'K03'), b = ac(db, 'K10');
  for (const ad of ['gor', 'basla', 'bitir']) yap(db, a, ad);
  yap(db, a, 'dogrula', { nasil: 'Borsa sayfasına baktım.' }); yap(db, a, 'kapat', { sonuc: 'basarili', ders: 'Borsa bakımdaydı.' }, T0 + 5 * DK);
  yap(db, b, 'yanlisAlarm', { neden: 'Emir gerçekleşti.' }, T0 + 9 * DK);
  const l = liste(db, T0 + 10 * DK);
  assert.equal(l.kartlar.length, 0);
  assert.deepEqual(l.kapananlar.map(x => x.tur), ['K10', 'K03']);
  const k = l.kapananlar[1];
  assert.equal(k.baslik, 'Binance bağlantısı yok'); assert.equal(k.sonuc, 'basarili'); assert.equal(k.ders, 'Borsa bakımdaydı.');
  assert.equal(k.acildi, T0); assert.equal(k.kapandi, T0 + 5 * DK); assert.equal(k.ciddiyet, 'sorun');
  assert.equal(k.gunluk[0].yazi, 'Siz vakayı kapattınız. Vaka şu sonuçla bitti: tam başarılı. Öğrenilen şudur: Borsa bakımdaydı.');
  assert.equal(k.gunluk[k.gunluk.length - 1].yazi, 'IKA vakayı açtı.');
  // Liste en çok 20 kapanan vaka taşır. Kalan vakanın sayısı yazılır.
  for (let i = 0; i < 22; i++) { const v = ac(db, 'K10', { coin: 'C' + i }, T0 + 20 * DK); yap(db, v, 'yanlisAlarm', { neden: 'Deneme.' }, T0 + (21 + i) * DK); }
  const u = liste(db, T0 + 60 * DK);
  assert.equal(u.kapananlar.length, 20); assert.equal(u.kapaliEski, 4); assert.equal(u.kapananlar[0].coin, 'C21');
});

test('olay: "karar" doğruysa vaka süresiz karar bekler', () => {
  const db = yeniDb(), v = olayAc(db, { tur: 'K14', coin: 'SOL', metin: 'Yeni coin adayı: SOL.', karar: true }, T0).vaka;
  assert.equal(v.asama, 'karar'); assert.equal(v.son, null);
  tik(db, T0 + 40 * 24 * 60 * 60000);
  assert.equal(v.asama, 'karar', 'süre olmadığı için vaka kendiliğinden ilerlemez');
  assert.ok(!kart(v, T0).satirlar.some(s => /kaldı|süresi doldu/.test(s)));
});
