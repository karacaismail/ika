/* "Vakalar" sayfası. Görünüm modeli ve işler tarayıcısız denenir. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
import { yeniDb, olayAc, liste } from './uygulama/src/domain/vaka-motor.js';
import { VakalarViewModel, VakalarFeature, vakalarView, vakaZaman } from './uygulama/src/features/vakalar/index.js';
import { OzetViewModel } from './uygulama/src/features/ozet/index.js';
import { OTHER_PAGES } from './uygulama/src/features/diger/pages.js';
import { LIVE_ALLOWED, liveBlocked } from './uygulama/src/domain/live.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
globalThis.IkaW3 ??= new Proxy({}, { get: () => () => '' });
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;
const NOW = Date.UTC(2026, 11, 9, 9, 0, 0);
const model = (live = false) => { const m = new IkaModel({ engine: E, helpers: Y, storage: null }); if (live) { m.s.live = true; m.s.liveInfo = { dryRun: true, at: NOW, stake: 'USDT' }; } return m; };
const sunucu = () => { const db = yeniDb(); olayAc(db, { tur: 'K03', metin: 'Binance yanıt vermiyor.' }, NOW); olayAc(db, { tur: 'K14', coin: 'SOL', metin: 'Yeni coin adayı: SOL.', sureDk: 60 }, NOW); return { ...liste(db, NOW), hata: '', kayit: 'sqlite' }; };
const nb = (vaka = sunucu()) => ({ var: true, okuma: 'ok', sonOkuma: NOW, vaka });
/* Sahte ortam. İşler bu ortamı kullanır. */
function ortam(f, m, conn = {}) {
  const o = { cizim: 0, bildirim: [], pencere: null, durum: '', girdi: {} };
  o.ctx = { model: m, get s() { return m.s; }, wide: false, conn: () => conn, render: () => { o.cizim++; }, toast: x => o.bildirim.push(x), focusHead() {},
    dialog: { show: x => { o.pencere = String(x); }, close: () => { o.pencere = null; }, status: x => { o.durum = x; return true; }, el: { querySelector: q => { const k = /#vk-(\w+)/.exec(q); return k && k[1] in o.girdi ? { value: o.girdi[k[1]] } : null; } } } };
  o.is = (ad, arg) => f.actions()[ad](arg, null, o.ctx);
  o.kartlar = () => new VakalarViewModel(f.veri(o.ctx, NOW), NOW).kartlar;
  return o;
}

test('yol: "Vakalar" sayfası "Diğer" bölümünün altındadır', () => {
  assert.deepEqual(Y.route('#vakalar'), { view: 'vakalar', id: '' });
  assert.equal(Y.tabOf('vakalar'), 'diger');
  assert.ok(OTHER_PAGES.some(p => p[0] === 'vakalar' && p[1] === 'Vakalar'));
});

test('vakalar: örnek veride üç örnek vaka görünür ve bunların örnek olduğu yazar', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  const vm = new VakalarViewModel(f.veri(o.ctx, NOW), NOW);
  assert.equal(vm.kaynak, 'ornek'); assert.equal(vm.kartlar.length, 3);
  assert.match(vm.not, /örnektir/);
  // En önemli vaka en üsttedir.
  assert.equal(vm.kartlar[0].tur, 'K05');
  // Kriz vakasının sonucu doğrulanmadı. Ekran "bekleyen vaka yok" demez.
  assert.equal(vm.cevap.text, '1 vakanın sonucu doğrulanmayı bekliyor.');
  // Olay cümlesi başlığı yinelemez.
  const y = vm.kartlar.find(k => k.tur === 'Y01'); assert.equal(y.olay.startsWith(y.baslik), false); assert.match(y.olay, /^Ölçü sınırın/);
});

test('vakalar: canlı bağlantıda nöbetçi yoksa vaka gösterilmez ve nedeni yazar', () => {
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: { var: false } });
  const vm = new VakalarViewModel(f.veri(o.ctx, NOW), NOW);
  assert.equal(vm.kaynak, 'yok'); assert.equal(vm.kartlar.length, 0); assert.match(vm.cevap.text, /nöbetçi yok/);
  const ara = new VakalarViewModel(new VakalarFeature().veri(ortam(f, model(true), { nb: { var: null } }).ctx, NOW), NOW);
  assert.equal(ara.kaynak, 'ariyor');
});

test('vakalar: canlı bağlantıda kartlar nöbetçiden gelir', () => {
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: nb() });
  const vm = new VakalarViewModel(f.veri(o.ctx, NOW), NOW);
  assert.equal(vm.kaynak, 'nobetci'); assert.deepEqual(vm.kartlar.map(k => k.tur), ['K03', 'K14']);
  assert.equal(vm.cevap.text, '1 vaka sizi bekliyor.');
  // Coin kararı "Kararlar" sayfasında verilir. Kart oraya götürür ve kararı yazıyla geçirmez.
  assert.deepEqual(vm.kartlar[1].ana, { href: '#kararlar', label: 'Kararlar sayfasını aç' });
  const k = vm.kartlar[0];
  assert.equal(k.baslik, 'Binance bağlantısı yok'); assert.equal(k.olay, 'Binance yanıt vermiyor.');
  assert.equal(k.ana.ad, 'gor'); assert.equal(k.ana.label, 'Gördüm'); assert.equal(k.isaret.word, 'Sorun');
  assert.equal(vm.kartlar[1].coin, 'SOL');
});

test('vakalar: eski nöbetçinin eksik alanlı kartı ekranı bozmaz', () => {
  const v = sunucu(); v.kartlar = v.kartlar.map(({ metin, sustu, kontrol, ...k }) => k); v.kartlar.push(null, { id: 'x' });
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: nb(v) });
  const vm = new VakalarViewModel(f.veri(o.ctx, NOW), NOW);
  assert.equal(vm.kartlar.length, 2); assert.equal(vm.kartlar[0].olay, '');
  assert.doesNotThrow(() => String(vakalarView(o.ctx, f, NOW)));
});

test('vakalar: nöbetçi kaydı okuyamadıysa ekran bunu söyler', () => {
  const v = sunucu(); v.hata = 'Vaka kaydı okunamadı.';
  const f = new VakalarFeature(), vm = new VakalarViewModel(f.veri(ortam(f, model(true), { nb: nb(v) }).ctx, NOW), NOW);
  assert.match(vm.uyari, /okunamadı/);
});

test('vakalar: sayfa her kartta tek ana düğme ve tek "Başka bir iş" düğmesi çizer', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  const h = String(vakalarView(o.ctx, f, NOW));
  assert.match(h, /<h1[^>]*>Vakalar<\/h1>/);
  assert.equal((h.match(/data-act="vaka-is"/g) || []).length, 3 + 5, 'üç ana düğme ve beş kontrol maddesi');
  assert.equal((h.match(/data-act="vaka-baska"/g) || []).length, 3);
  assert.match(h, /Bu vakalar örnektir/);
  // Kontrol listesi yalnız listesi olan vakada çizilir. Bakılan madde düğme taşımaz.
  assert.match(h, /Durmanın nedeni yazıldı mı\?/); assert.match(h, /Baktım, evet/);
});

test('vakalar: girdisiz iş hemen uygulanır', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  const k = o.kartlar().find(x => x.tur === 'K03');
  assert.equal(k.ana.ad, 'gor');
  o.is('vaka-is', k.id + '|gor');
  assert.equal(o.kartlar().find(x => x.id === k.id).asama, 'goruldu');
  assert.equal(o.cizim, 1); assert.equal(o.bildirim[0], 'Vakayı gördünüz.');
});

test('vakalar: girdi isteyen iş pencere açar, boş girdide motorun cümlesi pencerede okunur', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  const k = o.kartlar().find(x => x.tur === 'K05');
  assert.equal(k.ana.ad, 'dogrula');
  o.is('vaka-is', k.id + '|dogrula');
  assert.match(o.pencere, /Sonucu nasıl kontrol ettiniz\?/); assert.match(o.pencere, /id="vk-nasil"/);
  o.girdi.nasil = '';
  o.is('vaka-gonder');
  assert.match(o.durum, /nasıl kontrol ettiğinizi yazın/); assert.ok(o.pencere, 'pencere açık kalır');
  // Kontrol listesi bitmeden vaka doğrulanmaz.
  o.girdi.nasil = 'Binance sayfasına baktım.';
  o.is('vaka-gonder');
  assert.match(o.durum, /Kontrol listesi bitmedi/);
  for (const m of k.liste.filter(x => !x.tamam)) o.is('vaka-is', k.id + '|kontrol|' + m.id);
  o.is('vaka-is', k.id + '|dogrula'); o.is('vaka-gonder');
  assert.equal(o.pencere, null); assert.equal(o.kartlar().find(x => x.id === k.id).asama, 'dogrulandi');
});

test('vakalar: "Başka bir iş" penceresi işleri listeler, susturma süre seçtirir', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  const k = o.kartlar().find(x => x.tur === 'K03');
  o.is('vaka-baska', k.id);
  assert.match(o.pencere, /Beklet/); assert.match(o.pencere, /Sustur/); assert.match(o.pencere, /Yanlış alarm/); assert.match(o.pencere, /Not yaz/);
  o.is('vaka-is', k.id + '|sustur');
  assert.match(o.pencere, /role="radiogroup"/); assert.match(o.pencere, /1 saat/); assert.match(o.pencere, /1 gün/); assert.doesNotMatch(o.pencere, /1 hafta/);
  o.is('vaka-sec', 'dk|1440'); o.is('vaka-gonder');
  assert.equal(o.pencere, null);
  const s = o.kartlar().find(x => x.id === k.id);
  assert.equal(s.sustu, true); assert.ok(s.baska.includes('susKaldir'));
});

test('vakalar: kapatma sonucu seçtirir', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  const k = o.kartlar().find(x => x.tur === 'Y01');
  o.is('vaka-is', k.id + '|gor'); o.is('vaka-is', k.id + '|basla'); o.is('vaka-is', k.id + '|bitir');
  o.is('vaka-is', k.id + '|dogrula'); o.girdi.nasil = 'Panelde baktım.'; o.is('vaka-gonder');
  o.is('vaka-is', k.id + '|kapat');
  assert.match(o.pencere, /Tam başarılı/); assert.doesNotMatch(o.pencere, /Yanlış alarm/);
  o.is('vaka-gonder'); assert.match(o.durum, /Sonucu seçin/);
  o.is('vaka-sec', 'sonuc|basarili'); o.is('vaka-gonder');
  assert.equal(o.kartlar().some(x => x.id === k.id), false, 'kapanan vaka listeden çıkar');
});

test('vakalar: canlı bağlantıda iş nöbetçiye gider, nöbetçinin reddi pencerede okunur', async () => {
  const giden = [];
  let cevap = { ok: true };
  const f = new VakalarFeature({ gonder: async (id, ad, veri) => { giden.push([id, ad, veri]); return cevap; } }), o = ortam(f, model(true), { nb: nb() });
  const k = o.kartlar()[0];
  await o.is('vaka-is', k.id + '|gor');
  assert.deepEqual(giden[0], [k.id, 'gor', {}]); assert.equal(o.bildirim[0], 'Vakayı gördünüz.');
  cevap = { ok: false, msg: 'Vaka zaten görüldü.' };
  await o.is('vaka-is', k.id + '|gor');
  assert.equal(o.bildirim[1], 'Vaka zaten görüldü.');
  o.is('vaka-is', k.id + '|not'); o.girdi.metin = 'Deneme notu.';
  await o.is('vaka-gonder');
  assert.equal(o.durum, 'Vaka zaten görüldü.'); assert.deepEqual(giden[2], [k.id, 'not', { metin: 'Deneme notu.' }]);
});

test('vakalar: iş sürerken ikinci istek gönderilmez', async () => {
  let n = 0, birak;
  const f = new VakalarFeature({ gonder: () => { n++; return new Promise(r => { birak = r; }); } }), o = ortam(f, model(true), { nb: nb() });
  const k = o.kartlar()[0], p = o.is('vaka-is', k.id + '|gor');
  o.is('vaka-is', k.id + '|gor');
  birak({ ok: true }); await p;
  assert.equal(n, 1);
});

test('vakalar: bozuk iş adı ve bilinmeyen vaka hata vermez', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  assert.doesNotThrow(() => { o.is('vaka-is', ''); o.is('vaka-is', 'yok|gor'); o.is('vaka-is', 'v1|constructor'); o.is('vaka-baska', 'yok'); o.is('vaka-sec', 'x'); o.is('vaka-gonder'); });
  assert.equal(o.pencere, null);
});

test('özet: sizi bekleyen vaka varsa uyarı yazar', () => {
  const m = model(true); m.s.queue = []; m.s.health = { ...m.s.health, ft: 'ok' };
  const v = sunucu(), vm = new OzetViewModel(m, { nb: { ...nb(v), bildirim: { acik: true, son: 0, hata: false }, bekleyen: 0, ayni: true, kayit: [] } }, NOW);
  assert.ok(vm.warnings.includes('1 vaka sizi bekliyor. "Vakalar" sayfasına bakın.'));
});

/* ---------- Bağımsız incelemeden gelen durumlar ---------- */

test('canlı: vaka işleri canlı bağlantıda açıktır', () => {
  const f = new VakalarFeature(), m = model(true);
  for (const ad of Object.keys(f.actions())) { assert.ok(LIVE_ALLOWED.has(ad), ad); assert.equal(liveBlocked(m, ad), false, ad); }
});

test('vakalar: cevap cümlesi açık vaka varken "vaka yok" demez', () => {
  const vm = ozet => new VakalarViewModel({ kaynak: 'nobetci', ozet, kartlar: [], hata: '' }).cevap;
  assert.deepEqual(vm({ acik: 2, sizde: 0, dogrulanacak: 0, mod: 'olagan' }), { tone: '', text: '2 açık vaka var. Şu an sıra sizde değil.' });
  assert.deepEqual(vm({ acik: 0, sizde: 0, dogrulanacak: 0, mod: 'olagan' }), { tone: 'ok', text: 'Açık vaka yok.' });
  assert.deepEqual(vm(null), { tone: 'warn', text: 'Vaka durumu bilinmiyor.' });
});

test('vakalar: kapalı aşamalı, bozuk kimlikli ve tanınmayan işli kart çizilmez', () => {
  const v = sunucu(); v.kartlar.push({ ...v.kartlar[0], id: 'v9', asama: 'kapandi' }, { ...v.kartlar[0], id: 'v1|gor' }, { ...v.kartlar[0], id: 'a b' });
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: nb(v) });
  assert.deepEqual(o.kartlar().map(k => k.id), v.kartlar.slice(0, 2).map(k => k.id));
  assert.doesNotThrow(() => String(vakalarView(o.ctx, f, NOW)));
});

test('vakalar: geç gelen cevap başka vakanın penceresine dokunmaz', async () => {
  let birak;
  const f = new VakalarFeature({ gonder: () => new Promise(r => { birak = r; }) }), o = ortam(f, model(true), { nb: nb() });
  const [a] = o.kartlar();
  o.is('vaka-is', a.id + '|not'); o.girdi.metin = 'Birinci not.';
  const p = o.is('vaka-gonder');
  // İstek sürerken yeni pencere açılmaz.
  o.pencere = 'eski'; o.is('vaka-is', a.id + '|sustur'); o.is('vaka-baska', a.id);
  assert.equal(o.pencere, 'eski'); assert.equal(f.form.ad, 'not');
  // Pencere bu arada kapanıp başka form açıldıysa cevap o forma dokunmaz.
  const baska = { id: a.id, ad: 'sustur', deger: {}, yazi: '', odak: '' }; f.form = baska; o.pencere = 'baska form';
  birak({ ok: false, msg: 'Ret.' }); await p;
  assert.equal(f.form, baska); assert.equal(o.pencere, 'baska form'); assert.equal(o.durum, ''); assert.deepEqual(o.bildirim, ['Ret.']);
});

test('vakalar: coin kararı yazıyla geçilmez', () => {
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: nb() });
  const k = o.kartlar().find(x => x.tur === 'K14');
  o.is('vaka-is', k.id + '|kararVer');
  assert.equal(o.pencere, null);
});

test('özet: yalnız doğrulanacak vaka varsa uyarı bunu söyler, bekleyen yoksa uyarı yoktur', () => {
  const m = model(true); m.s.queue = []; m.s.health = { ...m.s.health, ft: 'ok' };
  const w = ozet => new OzetViewModel(m, { nb: { var: true, okuma: 'ok', sonOkuma: NOW, bildirim: { acik: true, son: 0, hata: false }, bekleyen: 0, ayni: true, kayit: [], vaka: { ozet, kartlar: [] } } }, NOW).warnings;
  assert.deepEqual(w({ acik: 1, sizde: 0, dogrulanacak: 1 }), ['1 vakanın sonucu doğrulanmayı bekliyor. "Vakalar" sayfasına bakın.']);
  assert.deepEqual(w({ acik: 1, sizde: 0, dogrulanacak: 0 }), []);
});

/* ---------- Günlük ve kapanan vakalar ---------- */

const kapali = (ek = {}) => ({ id: 'v9', tur: 'K03', baslik: 'Binance bağlantısı yok', coin: null, ciddiyet: 'sorun', acildi: NOW - 3600000, kapandi: NOW, sonuc: 'basarili', ders: 'Borsa bakımdaydı.',
  gunluk: [{ at: NOW, yazi: 'Siz vakayı kapattınız.' }, { at: NOW - 3600000, yazi: 'IKA vakayı açtı.' }], eski: 0, ...ek });

test('vakalar: tarih gün, ay adı, yıl ve gün adıyla yazılır', () => {
  // 9 Aralık 2026 Çarşamba günü. Saat tarayıcının saat dilimine göre yazılır.
  assert.match(vakaZaman(NOW), /^9 Aralık 2026 Çarşamba günü, saat \d\d\.\d\d$/);
  assert.equal(vakaZaman(NaN), ''); assert.equal(vakaZaman(1e20), '');
});

test('vakalar: açık kart günlüğünü gösterir, bozuk satır atılır', () => {
  const v = sunucu();
  v.kartlar[0].gunluk = [{ at: NOW, yazi: 'Siz vakayı gördünüz.' }, { at: 'x', yazi: 'Bozuk.' }, { at: NOW, yazi: '' }, null, { at: NOW - 60000, yazi: 'IKA vakayı açtı.' }]; v.kartlar[0].eski = 3;
  delete v.kartlar[1].gunluk; delete v.kartlar[1].eski;
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: nb(v) });
  const [k, c] = new VakalarViewModel(f.veri(o.ctx, NOW), NOW).kartlar;
  assert.deepEqual(k.gunluk.map(g => g.text), ['Siz vakayı gördünüz.', 'IKA vakayı açtı.']);
  assert.match(k.gunluk[0].meta, /^9 Aralık 2026 Çarşamba günü, saat/);
  assert.equal(k.eskiNot, 'Daha eski 3 satır burada gösterilmez.');
  // Günlük göndermeyen kartta günlük bölümü yoktur.
  assert.deepEqual(c.gunluk, []); assert.equal(c.eskiNot, '');
});

test('vakalar: kapanan vakalar nöbetçiden gelir, bozuk kayıt atılır', () => {
  const v = sunucu();
  v.kapananlar = [kapali(), kapali({ id: 'v8', sonuc: 'yanlis-alarm', ders: 'Borsa çalışıyordu.', coin: 'SOL' }), kapali({ id: 'kötü kimlik' }), kapali({ id: 'v7', sonuc: 'uydurma' }), kapali({ id: 'v6', kapandi: null }), kapali({ id: 'v4', kapandi: 1e20 }), kapali({ id: 'v5', tur: 'Z99' }), null];
  v.kapaliEski = 5;
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: nb(v) });
  const vm = new VakalarViewModel(f.veri(o.ctx, NOW), NOW);
  assert.deepEqual(vm.kapananlar.map(k => k.id), ['v9', 'v8']);
  const [a, b] = vm.kapananlar;
  assert.match(a.baslik, /^Binance bağlantısı yok, 9 Aralık 2026 Çarşamba günü, saat \d\d\.\d\d$/); assert.match(b.baslik, /^Binance bağlantısı yok, SOL, 9 Aralık 2026 Çarşamba günü, saat/);
  assert.deepEqual(a.bilgi.map(x => x[0]), ['Sonuç', 'Açıldığı zaman', 'Kapandığı zaman', 'Öğrenilen']);
  assert.equal(a.bilgi[0][1], 'Tam başarılı'); assert.equal(a.bilgi[3][1], 'Borsa bakımdaydı.');
  // Yanlış alarmda yazılan şey nedendir.
  assert.equal(b.bilgi[0][1], 'Yanlış alarm'); assert.equal(b.bilgi[3][0], 'Neden');
  assert.equal(a.gunluk.length, 2);
  assert.equal(vm.kapaliNot, 'Daha eski 5 kapanan vaka burada gösterilmez.');
  // Kapanan vaka açık kartların arasına girmez.
  assert.equal(vm.kartlar.some(k => k.id === 'v9'), false);
});

test('vakalar: eski nöbetçi kapanan vakaları göndermez, sayfa bunu söyler', () => {
  const v = sunucu(); delete v.kapananlar; delete v.kapaliEski;
  const f = new VakalarFeature(), o = ortam(f, model(true), { nb: nb(v) });
  const vm = new VakalarViewModel(f.veri(o.ctx, NOW), NOW);
  assert.deepEqual(vm.kapananlar, []);
  assert.equal(vm.kapaliNot, 'Sunucudaki nöbetçi günlüğü ve kapanan vakaları göndermiyor. Nöbetçi yenilenince ikisi de görünür.');
  // Nöbetçi kaydı okuyamadıysa sayfa "eski nöbetçi" demez. Neden zaten yazar.
  const h = sunucu(); delete h.kapananlar; h.hata = 'Vaka kaydı işlenemedi.';
  assert.equal(new VakalarViewModel(f.veri(ortam(f, model(true), { nb: nb(h) }).ctx, NOW), NOW).kapaliNot, '');
  // Nöbetçi yoksa bölüm hiç çizilmez.
  const yok = new VakalarViewModel(f.veri(ortam(f, model(true), { nb: { var: false } }).ctx, NOW), NOW);
  assert.equal(yok.kapaliGoster, false); assert.equal(vm.kapaliGoster, true);
});

test('vakalar: örnek veride bir kapanan vaka vardır, kapatılan vaka listeye geçer', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  let vm = new VakalarViewModel(f.veri(o.ctx, NOW), NOW);
  assert.equal(vm.kartlar.length, 3); assert.equal(vm.kapananlar.length, 1); assert.equal(vm.kapaliNot, '');
  assert.ok(vm.kartlar.every(k => k.gunluk.length > 0));
  const y = vm.kartlar.find(k => k.tur === 'K03');
  o.is('vaka-is', y.id + '|yanlisAlarm'); o.girdi.neden = 'Borsa çalışıyordu.'; o.is('vaka-gonder');
  vm = new VakalarViewModel(f.veri(o.ctx, Date.now()), Date.now());
  assert.equal(vm.kartlar.length, 2); assert.equal(vm.kapananlar.length, 2); assert.equal(vm.kapananlar[0].id, y.id);
  assert.match(vm.kapananlar[0].gunluk[0].text, /yanlış alarm diye kapattınız/);
});

test('vakalar: sayfa günlüğü ve kapanan vakaları çizer', () => {
  const f = new VakalarFeature(), o = ortam(f, model());
  const h = String(vakalarView(o.ctx, f, NOW));
  assert.match(h, /Vakanın günlüğü/); assert.match(h, /IKA vakayı açtı\./);
  assert.match(h, /<h2[^>]*>Kapanan vakalar<\/h2>/); assert.match(h, /Tam başarılı/);
  // Kapanan vakası olmayan sayfa bunu tam cümleyle söyler.
  const v = sunucu(); v.kapananlar = []; v.kapaliEski = 0;
  const bos = String(vakalarView(ortam(f, model(true), { nb: nb(v) }).ctx, f, NOW));
  assert.match(bos, /Henüz kapanan vaka yok\./);
});
