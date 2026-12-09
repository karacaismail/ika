/* "Özet" sayfası: panel açılınca gelen ilk sayfa. Görünüm modeli tarayıcısız denenir. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
import { OzetViewModel, ozetView } from './uygulama/src/features/ozet/index.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;
const model = () => new IkaModel({ engine: E, helpers: Y, storage: null });
const NOW = 2e12;
/* Canlı bağlantıyı taklit eden küçük durum. */
function canli(more = {}) {
  const m = model(), s = m.s;
  s.live = true; s.liveInfo = { dryRun: true, at: NOW - 4000, stake: 'USDT' }; s.queue = []; s.health = { ...s.health, ft: 'ok' }; s.liveAlert = ''; s.halted = false; s.stops = []; s.bot = 'running'; s.ftState = 'running';
  s.startCapital = 990; s.profitSum = { closed: -3.5, count: 4, win: 1, loss: 3 };
  Object.assign(s, more);
  return m;
}
const NB = { var: true, okuma: 'ok', sonOkuma: NOW - 5000, bekleyen: 0, ayni: true, bildirim: { acik: true, son: 0, hata: false }, kanit: null,
  kayit: [{ at: NOW - 60000, who: 'IKA', text: 'Kural K04 için iş gönderildi: BTC satışı.' }, { at: NOW - 120000, who: 'Olay', text: 'BTC koruyucu satışla kapandı.' }, { at: NOW - 180000, who: 'Nöbetçi', text: 'Freqtrade yeniden okunuyor.' }, { at: NOW - 240000, who: 'Olay', text: 'Dördüncü kayıt.' }] };
const vm = (m, nb = NB, conn = {}) => new OzetViewModel(m, { down: false, connecting: false, nb, ...conn }, NOW);

test('yol: boş adres ve tanınmayan adres "Özet" sayfasını açar, "Durum" sayfası "Diğer" altındadır', () => {
  assert.deepEqual(Y.route(''), { view: 'ozet', id: '' });
  assert.deepEqual(Y.route('#yok'), { view: 'ozet', id: '' });
  assert.deepEqual(Y.route('#durum'), { view: 'durum', id: '' });
  assert.deepEqual(Y.TABS.map(t => t[0]), ['ozet', 'kararlar', 'coinler', 'kurallar', 'diger']);
  assert.equal(Y.tabOf('durum'), 'diger');
});

test('özet: örnek veride mod açıkça "örnek" yazar ve gerçek sonuç göstermez', () => {
  const v = new OzetViewModel(model(), { down: false, connecting: false, nb: null }, NOW);
  assert.equal(v.strip.mode, 'ornek'); assert.match(v.strip.lines[0], /Örnek veri/);
  assert.equal(v.money.startText, '');
  assert.match(v.rule.realText, /Örnek veride gerçek sonuç yoktur/);
  assert.equal(v.rule.testText, 'Örnek veride geçmiş deneme görünmez.');
  assert.match(vm(canli(), { var: false }).rule.testText, /Geçmiş deneme okunamadı/);
  assert.deepEqual(v.parts.slice(0, 3), ['o1', 'o3', 'o2']);
  // Örnek veride bugünün sonucu işaretli sayı olarak gelir.
  assert.match(v.money.today.chip, /^[+−][0-9,]+ USDT$/);
});

test('özet: sanal ve gerçek para ayrı yazar, taze veri ve çalışan nöbetçi tek şeritte durur', () => {
  const s = vm(canli()).strip;
  assert.equal(s.mode, 'sanal'); assert.equal(s.tone, 'ok');
  assert.deepEqual(s.lines, ['Sanal para. Gerçek emir gitmiyor.', 'Veri taze.', 'Nöbetçi çalışıyor.']);
  const g = vm(canli({ liveInfo: { dryRun: false, at: NOW - 4000 } })).strip;
  assert.equal(g.mode, 'gercek'); assert.match(g.lines[0], /Gerçek para/);
});

test('özet: eski veri, ulaşılamayan sunucu ve duran nöbetçi "iyi" görünmez', () => {
  const eski = vm(canli({ liveInfo: { dryRun: true, at: NOW - 5 * 60000 } })).strip;
  assert.equal(eski.tone, 'bad'); assert.match(eski.lines[1], /5 dakikadır yeni veri gelmiyor/);
  assert.equal(vm(canli(), NB, { down: true }).strip.tone, 'bad');
  const okumuyor = vm(canli(), { ...NB, okuma: 'hata' }).strip;
  assert.equal(okumuyor.tone, 'bad'); assert.match(okumuyor.lines[2], /Freqtrade'i okuyamıyor/);
  const yok = vm(canli(), { var: false }).strip;
  assert.equal(yok.tone, 'warn'); assert.match(yok.lines[2], /Kurallar yalnız bu panel açıkken çalışır/);
  // Nöbetçinin kendi okuması eskiyse nöbetçi çalışıyor sayılmaz.
  assert.equal(vm(canli(), { ...NB, sonOkuma: NOW - 10 * 60000 }).strip.tone, 'bad');
});

test('özet: uyarılar yalnız sorun varken görünür', () => {
  assert.deepEqual(vm(canli()).warnings, []);
  const w = vm(canli(), { ...NB, bildirim: { acik: false, son: 0, hata: false }, ayni: false, bekleyen: 2 }).warnings.join(' ');
  assert.match(w, /Telefon bildirimi kapalı/); assert.match(w, /kurallar bu tarayıcıdaki kurallardan farklı/); assert.match(w, /Nöbetçide 2 karar bekliyor/);
  assert.match(vm(canli(), { ...NB, bildirim: { acik: true, son: 0, hata: true } }).warnings.join(' '), /son mesaj gönderilemedi/);
});

test('özet: şimdi yapılacak iş tek cevaptır, karar varsa "Kararlar" sayfasına götürür', () => {
  assert.equal(vm(canli()).next.key, 'yok');
  const m = canli(); E.ask(m.s, 'K05', 'Deneme kararı', 'Metin', [{ label: 'Evet', act: 'noop' }, { label: 'Hayır', act: 'noop' }]);
  const n = vm(m).next;
  assert.equal(n.key, 'karar'); assert.match(n.text, /Deneme kararı/); assert.deepEqual(n.button, { label: 'Kararı aç', href: '#kararlar' });
  // Korumasız işlem karardan önce gelir.
  const k = canli(); k.s.coins[0].trade = { id: 1, entry: 100, now: 99, stop: 92, onExch: false };
  assert.equal(vm(k).next.key, 'koruma');
});

test('özet: para başlangıçla karşılaştırılır, açık işlemin kazancı ve koruması yazar', () => {
  const m = canli(); m.s.coins.forEach(c => { c.trade = null; });
  m.s.coins[0].trade = { id: 1, qty: 0.5, entry: 100, now: 110, stop: 92, onExch: true };
  m.s.coins[1].trade = { id: 2, qty: 2, entry: 50, now: 48, stop: 46, onExch: false };
  m.s.coins[2].trade = { id: 3, qty: 1, entry: 10, now: 10, stop: 9, onExch: null };
  const p = vm(m).money, fark = m.total() - 990;
  assert.equal(p.total, m.total());
  assert.match(p.startText, /Başlangıç parası 990 USDT/); assert.match(p.startText, fark < 0 ? /zarar/ : /kazanç/);
  assert.equal(p.trades.length, 3);
  assert.deepEqual(p.trades[0], { coin: m.s.coins[0].id, open: true, pct: 10, gain: true, text: 'Yüzde 10 kazanç. Yaklaşık 5 USDT.', guard: 'Koruyucu satış emri borsada.', bare: false, period: null });
  assert.equal(p.trades[1].gain, false); assert.match(p.trades[1].text, /Yüzde 4 zarar/); assert.equal(p.trades[1].bare, true); assert.match(p.trades[1].guard, /borsada görünmüyor/);
  assert.equal(p.trades[2].gain, null); assert.match(p.trades[2].guard, /ölçülemedi/);
  const bos = canli(); bos.s.coins.forEach(c => { c.trade = null; });
  assert.deepEqual(vm(bos).money.trades, []); assert.equal(vm(bos).money.tradeText, 'Açık işlem yok.');
  // Başlangıç parası okunamadıysa uydurulmaz.
  assert.equal(vm(canli({ startCapital: null })).money.startText, 'Başlangıç parası okunamadı.');
});

test('özet: "Paranız" bugün kapanan işlemlerin sonucunu yazar, okunamayan sonucu uydurmaz', () => {
  const k = vm(canli({ dayGain: { abs: 2.4, count: 3 } })).money;
  assert.equal(k.dayGain, true); assert.equal(k.dayText, 'Bugün kapanan 3 işlemin sonucu 2,4 USDT kazanç.');
  const z = vm(canli({ dayGain: { abs: -1.5, count: 1 } })).money;
  assert.equal(z.dayGain, false); assert.equal(z.dayText, 'Bugün kapanan 1 işlemin sonucu 1,5 USDT zarar.');
  // Sunucu işlem sayısını vermediyse cümle sayı uydurmaz.
  assert.equal(vm(canli({ dayGain: { abs: 2.4, count: null } })).money.dayText, 'Bugün kapanan işlemlerin sonucu 2,4 USDT kazanç.');
  const y = vm(canli({ dayGain: { abs: 0, count: 0 } })).money;
  assert.equal(y.dayGain, null); assert.equal(y.dayText, 'Bugün kapanan işlem yok.');
  const o = vm(canli({ dayGain: null })).money;
  assert.equal(o.dayGain, null); assert.equal(o.dayText, 'Bugünkü kazanç okunamadı.');
  // Açık işlemler bu sayıya girmez. Gün botun saatine göre başlar. Sayfa ikisini de söyler.
  assert.match(k.dayNote, /^Açık işlemler bu sayıya girmez\. Gün saat \d\d[.:]\d\d olunca yeniden başlar\.$/);
  // Örnek veride dönem örnek işlemlerle çalışır.
  assert.match(vm(model(), null).money.dayText, /^Bugün kapanan 2 işlemin sonucu 1,8 USDT kazanç\.$/);
  globalThis.IkaW3 ??= new Proxy({}, { get: () => () => '' });
  assert.match(String(ozetView({ model: canli({ dayGain: { abs: 2.4, count: 3 } }), conn: () => ({ nb: NB }), now: NOW })), /data-bugun[^>]*>.*Bugün kapanan 3 işlemin sonucu 2,4 USDT kazanç\./s);
});

const GUN = 86400000;
const donemli = () => canli({ days: [{ abs: 2, count: 1 }, { abs: -3.5, count: 2 }, { abs: 0, count: 0 }, { abs: 4, count: 1 }, { abs: 0, count: 0 }, { abs: 0, count: 0 }, { abs: 0, count: 0 }, { abs: 9, count: 1 }],
  closedAll: [{ coin: 'BTC', profit: 2, at: NOW - 1000 }, { coin: 'XRP', profit: -3.5, at: NOW - GUN }, { coin: 'XRP', profit: 4, at: NOW - 3 * GUN }], closedFull: true });
const vmD = (m, opt) => new OzetViewModel(m, { nb: NB }, NOW, opt);

test('özet: dönem seçimi toplamı ve coin satırlarını seçilen döneme göre yazar', () => {
  const m = donemli(); m.s.coins.forEach(c => { c.trade = null; }); m.s.coins[0].trade = { id: 1, qty: 0.5, entry: 100, now: 110, stop: 92, onExch: true };
  const b = vmD(m, { donem: '1' }).money;
  assert.equal(b.period, '1'); assert.equal(b.gorunum, 'liste');
  assert.equal(b.dayText, 'Bugün kapanan 1 işlemin sonucu 2 USDT kazanç.');
  const h = vmD(m, { donem: '7' }).money;
  assert.equal(h.dayText, 'Son 7 günde kapanan 4 işlemin sonucu 2,5 USDT kazanç.'); assert.equal(h.dayGain, true);
  // Açık işlemi olan coin başta durur. Dönemde işlemi kapanan coin de listeye girer.
  assert.equal(h.rows[0].coin, m.s.coins[0].id); assert.equal(h.rows[0].open, true);
  const x = h.rows.find(r => r.coin === 'XRP');
  assert.deepEqual(x, { coin: 'XRP', open: false, pct: null, gain: null, text: 'Açık işlem yok.', guard: '', bare: false, period: { gain: true, text: 'Bu dönemde kapanan 2 işlemin sonucu 0,5 USDT kazanç.' } });
  assert.equal(vmD(m, { donem: '14' }).money.dayText, 'Son 14 günde kapanan 5 işlemin sonucu 11,5 USDT kazanç.');
  // Tanınmayan dönem ve görünüm ilk seçeneğe döner.
  const y = vmD(m, { donem: '99', gorunum: 'yok' }).money; assert.equal(y.period, '1'); assert.equal(y.gorunum, 'liste');
  // Okunamayan dönem uydurulmaz.
  const o = vmD(canli({ days: null, dayGain: null, closedAll: null }), { donem: '7' }).money;
  assert.equal(o.dayText, 'Son 7 günün sonucu okunamadı.'); assert.equal(o.coinNote, 'Coinlerin dönem sonucu okunamadı.');
  assert.match(vmD(canli({ days: [{ abs: 1, count: 1 }], closedAll: [], closedFull: false }), {}).money.coinNote, /son 500 işlemi okur/);
});

test('özet: grafik günlük sonuçları verir, tek günle grafik çizilmez', () => {
  const m = donemli();
  const b = vmD(m, { donem: '1', gorunum: 'grafik' }).money.chart;
  assert.equal(b.points, null); assert.match(b.text, /Bugün tek gündür/);
  const h = vmD(m, { donem: '7', gorunum: 'grafik' }).money.chart;
  assert.equal(h.points.length, 7); assert.deepEqual(h.points[6], { time: new Date(NOW).toISOString().slice(0, 10), value: 2 });
  assert.match(h.text, /^En iyi gün \d+ \S+\. Sonuç 4 USDT kazanç\. En kötü gün \d+ \S+\. Sonuç 3,5 USDT zarar\.$/);
  assert.match(vmD(canli({ days: null, dayGain: null }), { donem: '7', gorunum: 'grafik' }).money.chart.text, /Grafik çizilemiyor/);
  globalThis.IkaW3 ??= new Proxy({}, { get: () => () => '' });
  const g = String(ozetView({ model: m, conn: () => ({ nb: NB }), now: NOW }, { donem: '7', gorunum: 'grafik' }));
  assert.match(g, /data-ozet-grafik=/); assert.doesNotMatch(g, /data-islemler/);
  const k = String(ozetView({ model: m, conn: () => ({ nb: NB }), now: NOW }, { donem: '7', gorunum: 'kutu' }));
  assert.match(k, /class="o-kutular" data-islemler="kutu"/);
  // Dönem ve görünüm düğmeleri seçili olanı bildirir.
  assert.match(k, /role="tab" aria-selected="true" tabindex="0" data-act="ozet-donem" data-arg="7"/); assert.match(k, /role="tab" aria-selected="true" tabindex="0" data-act="ozet-gorunum" data-arg="kutu"/);
  // Kayan gösterge seçili sekmenin sırasını ve sekme sayısını bilir.
  assert.match(k, /role="tablist" aria-label="Dönemi seç" data-tabs="ozet-donem" style="--tab-n:4;--tab-i:1"/); assert.match(k, /data-tabs="ozet-gorunum" style="--tab-n:3;--tab-i:1"/);
  assert.doesNotMatch(k, /data-act="ozet-donem"[^>]*aria-pressed/);
});

test('özet: olay akışı kaydın saatini ve kaydı yapanı ayrı verir', () => {
  const f = vm(canli()).feed;
  assert.deepEqual(f.items.map(x => x.kind), ['ika', 'olay', 'nobetci']);
  assert.equal(f.items[0].who, 'IKA'); assert.match(f.items[0].time, /^\d\d[.:]\d\d$/);
  globalThis.IkaW3 ??= new Proxy({}, { get: () => () => '' });
  const out = String(ozetView({ model: canli(), conn: () => ({ nb: NB }), now: NOW }));
  assert.match(out, /class="t-block u-akis"/); assert.match(out, /<ol class="o-akis" data-akis><li data-kim="ika">/);
  // "En yeni kayıt" yazısı yalnız ilk kayıtta vardır.
  assert.equal(out.split('En yeni kayıt').length, 2);
});

test('özet: "Siz yokken olanlar" nöbetçinin son üç kaydını gösterir, nöbetçi yoksa panelin kaydını gösterir', () => {
  const f = vm(canli()).feed;
  assert.equal(f.source, 'nobetci'); assert.equal(f.items.length, 3); assert.match(f.items[0].text, /BTC satışı/);
  const p = vm(canli(), { var: false }).feed;
  assert.equal(p.source, 'panel'); assert.ok(p.items.length <= 3);
  assert.equal(vm(canli(), { ...NB, kayit: [] }).feed.empty, 'Nöbetçi henüz bir kayıt yazmadı.');
});

test('özet: kuralın sonucu gerçek sonucu ve geçmiş denemeyi ayrı yazar', () => {
  const kanit = { v: 1, at: NOW, from: 1.6e12, to: 1.9e12, pairs: ['BTC/USDT'], trades: 78, wins: 50, losses: 28, avgPct: -0.22, totalUsdt: -3.33, stakeUsdt: 20, startUsdt: 1000, marketPct: 45.54, ddPct: 1.54, stopN: 17, stopUsdt: -27.5 };
  const r = vm(canli(), { ...NB, kanit }).rule;
  assert.match(r.realText, /Kapanan 4 işlemin toplamı 3,5 USDT zarar/); assert.equal(r.realGain, false);
  assert.equal(r.testTone, 'kotu'); assert.equal(r.testText, 'Alım kuralı geçmiş denemede kazandırmadı.');
  const y = vm(canli({ profitSum: null })).rule;
  assert.match(y.realText, /okunamadı/); assert.equal(y.testText, 'Geçmiş deneme henüz yapılmadı.');
  assert.match(vm(canli({ profitSum: { closed: 0, count: 0, win: 0, loss: 0 } })).rule.realText, /Henüz kapanan işlem yok/);
});

test('özet: sayfa yedi parçadır, sistem ayrıntısı ve acil düğme bloğu içermez', () => {
  globalThis.IkaW3 ??= new Proxy({}, { get: () => () => '' });
  const m = canli(), out = String(ozetView({ model: m, wide: false, conn: () => ({ down: false, connecting: false, nb: NB }), now: NOW }));
  assert.deepEqual([...out.matchAll(/<h2 id="(o\d)"/g)].map(x => x[1]), ['o1', 'o3', 'o2', 'o4', 'o7', 'o5', 'o6']);
  assert.ok(!out.includes('Sistemin ayrıntıları')); assert.ok(!out.includes('Hepsini sat ve durdur'));
  assert.ok(out.includes('href="#durum"'));
  assert.ok(out.includes('Bu sayfa yatırım tavsiyesi değildir.'));
});

test('karar: seçeneklerin riski tek cümlede yazar', async () => {
  const { optionsNote } = await import('./uygulama/src/domain/ika-model.js');
  assert.equal(optionsNote([{ label: 'Reddet' }, { label: 'Onayla', risk: true }]), '“Reddet” seçeneği güvenlidir. “Onayla” seçeneği riski artırır.');
  assert.equal(optionsNote([{ label: 'Bekle' }, { label: 'Kapat' }, { label: 'Aç', risk: true }]), '“Bekle” ve “Kapat” seçenekleri güvenlidir. “Aç” seçeneği riski artırır.');
  assert.equal(optionsNote([{ label: 'Bekle' }, { label: 'Kapat' }]), 'Seçeneklerin hepsi güvenlidir.');
  assert.equal(optionsNote([{ label: 'Aç', risk: true }]), '“Aç” seçeneği riski artırır.');
});
