// Yeni arayüz yapısı: çekirdek, ana bileşenler ve görünüm modelleri. Tarayıcı gerekmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { html, raw, esc } from './uygulama/src/core/html.js';
import { env } from './uygulama/src/core/env.js';
import { Store } from './uygulama/src/core/store.js';
import { Feature, FeatureRegistry } from './uygulama/src/core/registry.js';
import { DataTable, Kpi, Disclosure, Measure } from './uygulama/src/ui/index.js';
import { IkaModel } from './uygulama/src/domain/ika-model.js';
import { DurumViewModel } from './uygulama/src/features/durum/durum-viewmodel.js';
import { KararlarViewModel } from './uygulama/src/features/kararlar/index.js';
import { CoinlerViewModel, CoinViewModel, tradeResult, coinOps } from './uygulama/src/features/coinler/index.js';
import { KurallarViewModel, KuralViewModel } from './uygulama/src/features/kurallar/index.js';
import { GecmisViewModel } from './uygulama/src/features/gecmis/index.js';
import { ParamDraft, savebar } from './uygulama/src/features/ayarlar/index.js';
import { DenemeFeature, DenemeViewModel } from './uygulama/src/features/deneme/index.js';
import { AcilViewModel, AcilFeature } from './uygulama/src/features/acil/index.js';
import { durumView } from './uygulama/src/features/durum/durum-view.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine, Y = globalThis.IkaTaslakYardim;
const model = () => new IkaModel({ engine: E, helpers: Y, storage: null });

test('şablona giren yazı kaçışlanır, güvenli parça kaçışlanmaz', () => {
  const bad = '<img src=x onerror=alert(1)>';
  assert.equal(String(html`<p>${bad}</p>`), '<p>' + esc(bad) + '</p>');
  assert.equal(String(html`<p>${raw('<b>a</b>')}</p>`), '<p><b>a</b></p>');
  assert.equal(String(html`<p>${['a', '<', null, false]}</p>`), '<p>a&lt;</p>');
});

test('aynı ekran ya da iş iki modülde kayıtlı olamaz', () => {
  class A extends Feature { views() { return { x: () => '' }; } actions() { return { go: () => 1 }; } }
  class B extends Feature { views() { return { x: () => '' }; } }
  class C extends Feature { actions() { return { go: () => 2 }; } }
  const r = new FeatureRegistry().register(new A());
  assert.throws(() => r.register(new B()), /Ekran iki kez/);
  assert.throws(() => new FeatureRegistry().register(new A()).register(new C()), /İş iki kez/);
  assert.equal(r.action('go')(), 1);
});

test('durum deposu değişiklikten sonra dinleyiciye haber verir', () => {
  const st = new Store({ n: 0 }), seen = [];
  st.subscribe(info => seen.push(info.keepFocus));
  st.commit(m => { m.n++; }, { keepFocus: true });
  assert.equal(st.model.n, 1); assert.deepEqual(seen, [true]);
});

test('veri tablosu telefonda kart listesi, geniş ekranda tablodur ve iki görünüm aynı anda çizilmez', () => {
  const props = { caption: 'Deneme', rows: [{ id: 'a', v: 1 }, { id: 'b', v: 2 }], columns: [{ label: 'Ad', cell: r => r.id }, { label: 'Değer', align: 'r', cell: r => String(r.v) }], card: r => r.id };
  env.wide = false;
  const narrow = String(DataTable(props));
  assert.match(narrow, /<ul class="t-rows"/); assert.doesNotMatch(narrow, /<table/);
  assert.equal(narrow.match(/data-row=/g).length, 2);
  env.wide = true;
  const wide = String(DataTable(props));
  assert.match(wide, /<table class="data">/); assert.doesNotMatch(wide, /t-rows/);
  assert.match(wide, /<caption class="sr-only">Deneme<\/caption>/);
  assert.match(wide, /<th scope="col" class="r">Değer<\/th>/);
  env.wide = false;
  assert.match(String(DataTable({ ...props, rows: [], empty: 'Boş.' })), /Boş\./);
});

test('açılır grup geniş ekranda açık bölüm olabilir', () => {
  env.wide = false;
  assert.match(String(Disclosure({ group: 'g', title: 'T', body: 'x', wideOpen: true })), /^<details class="t-group" data-group="g">/);
  env.wide = true;
  assert.match(String(Disclosure({ group: 'g', title: 'T', body: 'x', wideOpen: true })), /^<section class="t-block" data-group="g"/);
  assert.match(String(Disclosure({ group: 'g', title: 'T', body: 'x' })), /^<details/);
  env.wide = false;
});

test('ölçü ve gösterge sınır dolunca yazıyla söyler', () => {
  assert.match(String(Measure({ label: 'K', value: 2, limit: 2, unit: '%' })), /Sınır doldu\./);
  assert.doesNotMatch(String(Measure({ label: 'K', value: 1, limit: 2 })), /Sınır doldu/);
  assert.match(String(Kpi({ label: 'K', value: '2', measure: { value: 3, limit: 2 } })), /Sınır doldu\./);
});

test('durum görünüm modeli: sorun, bekleyen karar, üç ölçü ve dağılım', () => {
  const vm = new DurumViewModel(model());
  assert.equal(vm.status.tone, 'bad'); assert.match(vm.status.text, /Freqtrade/);
  assert.equal(vm.pending.count, 1);
  assert.deepEqual(vm.money.measures.map(m => m.key), ['kayip', 'dusus', 'risk']);
  // Günlük kayıp ve açık risk para olarak da yazılır. Tepeden düşüşün parası tepe bilinmeden hesaplanmaz.
  assert.match(vm.money.measures[0].money, /^Yaklaşık [0-9.,]+ USDT\. Sınıra [0-9.,]+ USDT kaldı\.$/);
  assert.equal(vm.money.measures[1].money, undefined);
  assert.match(vm.money.measures[2].money, /USDT kaldı\.$/);
  assert.ok(vm.allocation.some(a => a.id === 'USDT' && /Nakit en az/.test(a.capText)));
  assert.equal(vm.health.length, 7);
});

test('kararlar görünüm modeli: seçenek türü ve güvenli seçenek', () => {
  const vm = new KararlarViewModel(model(), 'bekleyen'), q = vm.pending[0];
  assert.match(q.timeNote, /Süre dolarsa IKA/);
  assert.ok(q.options.every(o => typeof o.note === 'string' && o.note.length));
});

test('coin görünüm modelleri: liste ve coin sayfası', () => {
  const m = model(), list = new CoinlerViewModel(m);
  assert.ok(list.rows.length > 3); assert.ok(list.rows.every(r => r.status));
  const c = new CoinViewModel(m, 'BTC');
  assert.ok(c.found); assert.ok(c.facts.some(f => f && f[0] === 'Koruyucu satış'));
  assert.equal(new CoinViewModel(m, 'YOK').found, false);
});

test('kural görünüm modelleri: süzgeç, olay, süre ve bağlantılar', () => {
  const m = model();
  assert.equal(new KurallarViewModel(m, 'hepsi').rows.length, E.allRules(m.s).length);
  const k = new KuralViewModel(m, 'K12');
  assert.match(k.timeout, /Karar süresi 240 dakika\./); assert.ok(k.events.length);
  assert.equal(new KuralViewModel(m, 'K15').locked, true);
});

test('geçmiş görünüm modeli: süzgeç ve emir yanıtları', () => {
  const m = model();
  const all = new GecmisViewModel(m, 'olay', 'Hepsi'), ika = new GecmisViewModel(m, 'olay', 'IKA');
  assert.ok(ika.events.length <= all.events.length);
  E.userSell(m.s, 'BTC', 'half');
  const o = new GecmisViewModel(m, 'emir', 'Hepsi').orders[0];
  assert.ok(o.replies.length > 0); assert.equal(o.side, 'satış');
});

test('ayar taslağı: bozuk yazı korunur, değişiklik sayılır, temizlenir', () => {
  const d = new ParamDraft(model()), k = E.PARAMS[0].key;
  d.set(k, 'bir'); assert.equal(d.firstBad(), k); assert.equal(d.changes().length, 1);
  d.set(k, '1,5'); assert.equal(d.firstBad(), undefined); assert.equal(d.draft[k], 1.5);
  d.clear(); assert.equal(d.changes().length, 0);
});

test('acil durdur görünüm modeli: motor durdurma engeli yazılır', () => {
  const m = model(), vm = new AcilViewModel(m, 'entry'), engine = vm.items.find(x => x.key === 'engine');
  assert.equal(engine.disabled, !!E.stopEngineBlock(m.s));
  if (engine.disabled) assert.match(engine.text, /^Şu an seçilemez\./);
});

test('model baştan başlayınca örnek durum yeniden kurulur', () => {
  const m = model(); m.s.cash = 1; m.reset();
  assert.notEqual(m.s.cash, 1); assert.equal(m.s.queue.length, 1);
});

// Eski panelden alınan özellikler. Liste: ika-ozellik-listesi.md.
test('coin listesi kâr ya da zararı ve koruyucu satışı yazar', () => {
  const m = model(), rows = new CoinlerViewModel(m).rows;
  const open = rows.find(r => r.trade), idle = rows.find(r => !r.trade);
  assert.ok(open && idle);
  assert.match(open.result, /^(Kâr|Zarar) yüzde [\d,]+\.$/); assert.match(open.stop, /^[\d.,]+ USDT$/);
  assert.equal(idle.result, 'Açık işlem yok.'); assert.equal(idle.stop, 'Yok.');
  const c = new CoinViewModel(m, open.id);
  assert.ok(c.facts.some(f => f && f[0] === 'Sonuç' && f[1].startsWith(open.result)));
});

test('kural listesi koşulu ve IKA\'nın işini yazar', () => {
  const rows = new KurallarViewModel(model(), 'hepsi').rows;
  assert.ok(rows.every(r => typeof r.cond === 'string' && r.cond.length > 3));
  assert.ok(rows.every(r => typeof r.action === 'string'));
  assert.match(rows.find(r => r.id === 'K04').cond, /\S/);
});

test('deneme modu açıkken olay örneği değiştirmez ama sonucu gösterir', () => {
  const m = model(), f = new DenemeFeature(), ctx = { model: m, s: m.s, E: m.E, render() {}, toast() {} };
  const key = E.SIMS[0].key, before = JSON.stringify([m.s.events.length, m.s.queue.length, m.s.lastEval]);
  f.actions()['sim-dry']('', null, ctx);
  assert.equal(f.dry, true);
  f.actions().sim(key, null, ctx);
  assert.equal(JSON.stringify([m.s.events.length, m.s.queue.length, m.s.lastEval]), before);
  const vm = new DenemeViewModel(m, f.dryRun);
  assert.ok(vm.last); assert.equal(vm.last.dry, true);
  f.actions()['sim-dry']('', null, ctx); f.actions().sim(key, null, ctx);
  assert.notEqual(m.s.lastEval, null); assert.equal(new DenemeViewModel(m, f.dryRun).last.dry, false);
});

test('kaydetme çubuğu hatalı alan sayısını yazar', () => {
  const d = new ParamDraft(model()), [a, b] = E.PARAMS;
  d.set(a.key, 'bir'); d.set(b.key, 'iki');
  assert.equal(d.badCount(), 2);
  assert.match(String(savebar(2, 2)), /2 alan hatalı\./);
  assert.doesNotMatch(String(savebar(1, 0)), /hatalı/);
});

test('tablo sütunu okunabilir en az genişlik sınıfı alır', () => {
  env.wide = true;
  const t = String(DataTable({ caption: 'x', rows: [{ id: 'a' }], card: r => r.id, columns: [{ label: 'Ad', cell: r => r.id }, { label: 'Koşul', size: 'text', align: 'r', cell: () => 'k' }] }));
  env.wide = false;
  assert.match(t, /<th scope="col" class="r u-w-text">Koşul<\/th>/); assert.match(t, /<td class="r u-w-text">k<\/td>/);
});

// İnceleme bulguları, 6 Aralık 2026 Pazar günü.
test('deneme modunda aynı olayı yeniden iletmek gerçek örneği değiştirmez', () => {
  const m = model(), f = new DenemeFeature(), ctx = { model: m, s: m.s, E: m.E, render() {}, toast() {} };
  const id = m.s.lastEval && m.s.lastEval.eventId; assert.ok(id, 'örnekte olay kimliği olmalı');
  f.actions()['sim-dry']('', null, ctx);
  const before = JSON.stringify([m.s.events.length, m.s.queue.length, m.s.lastEval]);
  let said = ''; ctx.toast = t => { said = t; };
  f.actions().redeliver(id, null, ctx);
  assert.equal(JSON.stringify([m.s.events.length, m.s.queue.length, m.s.lastEval]), before);
  assert.match(said, /Örnek değişmedi\.$/);
});

test('deneme modunda sonuç vermeyen olay önceki sonucu silmez, kararlar bağlantısı gerçek listeye bakar', () => {
  const m = model(), f = new DenemeFeature(), ctx = { model: m, s: m.s, E: m.E, render() {}, toast() {} };
  f.actions()['sim-dry']('', null, ctx);
  f.actions().sim(E.SIMS[0].key, null, ctx); const kept = f.dryRun; assert.ok(kept && kept.res);
  const quiet = E.SIMS.find(x => { const st = structuredClone(m.s), b = st.lastEval; x.run(st); return st.lastEval === b; });
  if (quiet) { f.actions().sim(quiet.key, null, ctx); assert.equal(f.dryRun, kept); }
  m.s.queue.length = 0;
  assert.equal(new DenemeViewModel(m, f.dryRun).hasQueue, false);
});

test('çok küçük değişim kâr ya da zarar sayılmaz', () => {
  const r = tradeResult({ trade: { now: 100, entry: 100.001, stop: 90 } });
  assert.equal(r.result, 'Değişim yok.'); assert.equal(r.gain, null);
});

test('koşul yazısında boş parça yoktur', () => {
  const m = model();
  for (const r of E.allRules(m.s)) assert.doesNotMatch(m.conditionText(r), /\(\s*(VE|VEYA)|(VE|VEYA)\s*\)|\(\)/);
});

// Eski panelden: acil düğmeler "Durum" sayfasında doğrudan görünür.
const acilCtx = m => { const c = { model: m, s: m.s, E: m.E, Y: m.Y, wide: false, shown: '', said: '', render() {}, toast(t) { c.said = t; },
  dialog: { show(h) { c.shown = String(h); }, close() { c.shown = ''; }, el: null } }; return c; };

test('durum sayfası acil düğmeleri gösterir, IKA durduysa göstermez', () => {
  // Simge dosyası yalnız tarayıcıda yüklenir. Testte simge boş yazıdır.
  globalThis.IkaW3 ??= new Proxy({}, { get: () => () => '' });
  for (const wide of [false, true]) {
    const m = model(), ctx = acilCtx(m); ctx.wide = wide; env.wide = wide;
    const out = String(durumView(ctx));
    assert.match(out, /Acil işlemler/);
    for (const k of ['entry', 'all', 'engine']) assert.match(out, new RegExp('data-act="acil-do" data-arg="' + k + '"'));
    m.s.halted = true;
    assert.doesNotMatch(String(durumView(ctx)), /data-act="acil-do"/);
  }
  env.wide = false;
});

test('acil düğmeler: yeni alım hemen durur, hepsini satmak onay ister, engelli motor durmaz', () => {
  const m = model(), ctx = acilCtx(m), f = new AcilFeature(), A = f.actions();
  A['acil-do']('entry', null, ctx);
  assert.ok(m.s.stops.some(x => x.src === 'user')); assert.match(ctx.said, /Yeni alım durdu/);
  const before = m.s.coins.map(c => c.pending || null);
  A['acil-do']('all', null, ctx);
  assert.match(ctx.shown, /Hepsi satılsın ve IKA dursun mu\?/); assert.deepEqual(m.s.coins.map(c => c.pending || null), before);
  A['acil-go']('all', null, ctx);
  assert.equal(ctx.shown, ''); assert.match(ctx.said, /Satış emirleri gönderildi/);
  const m2 = model(), c2 = acilCtx(m2);
  if (E.stopEngineBlock(m2.s)) { const h = m2.s.halted; A['acil-do']('engine', null, c2); assert.equal(m2.s.halted, h); assert.match(c2.said, /şu an seçilemez/); }
});

test('kural listesi: düzey kartı kural sayısını yazar, düzey süzgeci listeyi daraltır', () => {
  const m = model(), all = new KurallarViewModel(m, 'hepsi');
  assert.equal(all.levels.length, 5);
  assert.ok(all.levels.every(l => typeof l.count === 'number' && l.name && l.text));
  const key = all.levels.find(l => l.count > 0).key, one = new KurallarViewModel(m, 'hepsi', key);
  assert.ok(one.rows.length > 0 && one.rows.length < all.rows.length);
  assert.ok(one.rows.every(r => String(r.level) === key));
});

test('kural listesi: satır kuralın durumunu, kilidini ve yanıt süresini yazar', () => {
  const vm = new KurallarViewModel(model(), 'hepsi');
  assert.ok(vm.rows.every(r => r.state === 'Kural açık.' || r.state === 'Kural kapalı.'));
  assert.ok(vm.rows.some(r => r.locked) && vm.rows.some(r => !r.locked && r.canCopy));
  assert.ok(vm.rows.some(r => /^Yanıt gelmezse .+ sonra güvenli seçenek uygulanır\.$/.test(r.noAnswer)));
  // Örnek bir olayla açılır. Son değerlendirme bu olayı yazar.
  assert.ok(vm.last && vm.last.ev && /kuralını seçti\.|Hiçbir kural seçilmedi\./.test(vm.last.winText));
});

test('coin işleri: liste satırı ve coin sayfası aynı durumu kullanır', () => {
  const m = model(), list = new CoinlerViewModel(m);
  for (const r of list.rows) {
    const page = new CoinViewModel(m, r.id);
    for (const k of ['busy', 'empty', 'out', 'cap', 'up', 'down', 'locked', 'userLock']) assert.equal(r.ops[k], page[k], r.id + ' ' + k);
  }
  const c = m.coin('BTC'); c.pending = { id: 'E-1' };
  assert.equal(coinOps(m, c).busy, true);
});

test('durum: bekleyen karar seçenekleriyle gelir, en çok üç karar gösterilir', () => {
  const m = model(), vm = new DurumViewModel(m);
  assert.equal(vm.pending.count, m.s.queue.length);
  assert.ok(vm.pending.items.length <= 3);
  const q = vm.pending.items[0];
  assert.ok(q.id && q.title && q.options.length >= 2 && q.options.every(o => o.label && o.note));
  const out = String(durumView({ model: m, wide: true }));
  assert.ok(out.includes('data-act="karar"') && out.includes('data-arg="' + q.id + '|0"'));
});

test('emrin beş durumu tek listeden gelir', () => {
  const m = model(), st = m.orderStates();
  assert.equal(st.length, 5);
  assert.deepEqual(new GecmisViewModel(m, 'olay', 'Hepsi').states, st);
});
