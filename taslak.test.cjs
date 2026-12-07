// Yeni düzen taslağı: adres okuma, sayı okuma ve kural süzgeci.
const test = require('node:test'); const assert = require('node:assert');
require('./engine.js'); require('./taslak/yardim.js');
const Y = globalThis.IkaTaslakYardim, E = globalThis.IkaEngine;

test('adres ekranı ve ayrıntıyı verir', () => {
  assert.deepEqual(Y.route('#durum'), { view: 'durum', id: '' });
  assert.deepEqual(Y.route('#coin/BTC'), { view: 'coin', id: 'BTC' });
  assert.deepEqual(Y.route('#kural/K04'), { view: 'kural', id: 'K04' });
  assert.deepEqual(Y.route(''), { view: 'durum', id: '' });
  assert.deepEqual(Y.route('#yok'), { view: 'durum', id: '' });
  assert.deepEqual(Y.route('#coin/<b>'), { view: 'coinler', id: '' });
});
test('her ekran alttaki beş sekmeden birine bağlıdır', () => {
  assert.deepEqual(Y.TABS.map(t => t[0]), ['durum', 'kararlar', 'coinler', 'kurallar', 'diger']);
  assert.equal(Y.tabOf('coin'), 'coinler'); assert.equal(Y.tabOf('kural'), 'kurallar');
  assert.equal(Y.tabOf('ayarlar'), 'diger'); assert.equal(Y.tabOf('rehber'), 'diger'); assert.equal(Y.tabOf('gecmis'), 'diger');
});
test('Türkçe ondalık sayı okunur', () => {
  assert.equal(Y.num('1,5'), 1.5); assert.equal(Y.num(' 2 '), 2); assert.equal(Y.num('1.5'), 1.5);
  assert.ok(Number.isNaN(Y.num(''))); assert.ok(Number.isNaN(Y.num('bir'))); assert.ok(Number.isNaN(Y.num('1,5,2')));
});
test('kurallar karar sahibine göre süzülür', () => {
  const all = E.RULES;
  const ask = Y.filterRules(all, 'size'), ika = Y.filterRules(all, 'ika');
  assert.ok(ask.every(r => r.level === 2 || r.level === 3));
  assert.ok(ika.every(r => r.level === 0 || r.level === 1 || r.level === 'E'));
  assert.equal(ask.length + ika.length, all.length);
  assert.equal(Y.filterRules(all, 'hepsi').length, all.length);
});
test('kuralın kullandığı ayarlar bulunur', () => {
  const r = E.RULES.find(x => x.id === 'K04');
  assert.deepEqual(Y.paramsOf(r.tree), ['dayLoss']);
  assert.deepEqual(Y.paramsOf({ all: [{ field: 'a', op: 'gte', value: { param: 'x' } }, { not: { field: 'b', op: 'eq', value: { param: 'x' } } }] }), ['x']);
});
test('onaylanan ayar değişikliği açık taslağı eskitmez', () => {
  const base = { a: 1, b: 2, c: 3 };
  // Kullanıcı hiçbir şeye dokunmadı. Ayarlar onayla değişti. Taslak yeni değerleri alır.
  assert.deepEqual(Y.rebaseDraft(base, { ...base }, { a: 1, b: 5, c: 3 }), { a: 1, b: 5, c: 3 });
  // Kullanıcı yalnız a ayarını değiştirdi. Onay b ayarını değiştirdi. İkisi de korunur.
  assert.deepEqual(Y.rebaseDraft(base, { a: 9, b: 2, c: 3 }, { a: 1, b: 5, c: 3 }), { a: 9, b: 5, c: 3 });
  // Kullanıcının yeni değeri, onaylanan değerle aynıysa değişiklik sayılmaz.
  assert.deepEqual(Y.rebaseDraft(base, { a: 1, b: 5, c: 3 }, { a: 1, b: 5, c: 3 }), { a: 1, b: 5, c: 3 });
});
test('alan değeri binlik ayırıcı olmadan yazılır', () => {
  assert.equal(Y.inputNum(1440), '1440'); assert.equal(Y.inputNum(1.5), '1,5'); assert.equal(Y.num(Y.inputNum(1200)), 1200);
});
test('taslak betiği hatasız okunur', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, 'taslak/taslak.js'), 'utf8');
  assert.doesNotThrow(() => new (require('node:vm').Script)(src));
});
test('derlenen taslak editörün ve grafiğin stilini ve yuvasını taşır', () => {
  const os = require('node:os'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'taslak-')), 't.html');
  cp.execFileSync('python3', [path.join(__dirname, 'taslak/derle.py'), out]);
  const html = fs.readFileSync(out, 'utf8');
  assert.ok(html.includes('.ed-ws'), 'editör stili yok');
  assert.ok(html.includes('.gr-chart'), 'grafik stili yok');
  assert.ok(html.includes('data-ed-host'), 'editör yuvası yok');
  assert.ok(html.includes('ika-editor.js') && html.includes('ika-grafik.js'), 'paketler yüklenmiyor');
  assert.ok(html.includes('tradingview.com'), 'grafik lisans bağlantısı yok');
});
test('editör paneli ayarlanabilir: liste ve hızlı ekleme gizlenebilir', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, 'editor/src/main.jsx'), 'utf8');
  assert.match(src, /configure\(/);
  assert.match(src, /hostOpts\.table/);
  assert.match(src, /hostOpts\.quickAdd/);
});
test('strateji beş adımdır ve ayarların güncel değerini yazar', () => {
  const p = { ...E.initialState().params, dayLoss: 1.5, maxCoins: 7 };
  const st = Y.strategySteps(p);
  assert.equal(st.length, 5);
  assert.deepEqual(st.map(x => x.title), ['Hangi coin aday olur', 'IKA ne zaman alır', 'IKA ne kadar alır', 'IKA ne zaman satar', 'Portföyün sigortası']);
  assert.ok(st[4].items.some(t => t.includes('%1,5')), 'günlük kayıp sınırı güncel değil');
  assert.ok(st[0].items.some(t => t.includes('en çok 7 coin')), 'coin sayısı güncel değil');
  assert.deepEqual(st[4].ids, ['K04', 'K05']);
});
test('editör penceresi taşınmayan bir kaba çizilebilir', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, 'editor/src/main.jsx'), 'utf8');
  assert.match(src, /createPortal\(/);
  assert.match(src, /hostOpts\.portal/);
  assert.match(src, /hostOpts\.focusFor/);
});
test('taslak pencereli düzenleyiciyi bugünkü panelle aynı dosyadan alır', () => {
  const fs = require('node:fs'), path = require('node:path');
  const out = path.join(require('node:os').tmpdir(), 'ika-taslak-kural.html');
  require('node:child_process').execFileSync('python3', [path.join(__dirname, 'taslak/derle.py'), out]);
  const html = fs.readFileSync(out, 'utf8'), mod = fs.readFileSync(path.join(__dirname, 'kural-penceresi.js'), 'utf8');
  assert.ok(html.includes(mod.trim()), 'ortak dosya taslağa eklenmedi');
  const src = fs.readFileSync(path.join(__dirname, 'taslak/taslak.js'), 'utf8');
  assert.match(src, /IkaKuralPenceresi\.create\(/);
  assert.match(src, /data-act="rule-dialog"/);
  // Taslağın kendi seçenek tuşları düzenleyicinin seçeneklerine karışmaz. Yoksa oklar seçimi iki adım taşır.
  assert.match(src, /closest\('\[data-reditor\]'\)/);
  const ui = fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8');
  assert.ok(ui.includes(mod.trim()), 'bugünkü panel ortak dosyayı kullanmıyor');
  assert.ok(!/\nfunction openRuleEditor/.test(ui), 'bugünkü panelde eski düzenleyici kaldı');
});
test('pencere kapanınca odak yeniden çizilen düğmeye döner', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, 'taslak/taslak.js'), 'utf8');
  // Safari tıklanan düğmeye odak vermez. Bu yüzden pencereyi açan düğme açıkça verilir.
  assert.match(src, /openDialog\(html, ruleOpener\)/);
  // Kayıttan sonra ekran yeniden çizilir. Odak aynı işi yapan yeni düğmeyi bulur.
  assert.match(src, /returnKey = null; RE\.rd = null;/);
});
test('akış taslakta editörün içindedir, bugünkü panelde kapalı başlar', () => {
  const fs = require('node:fs'), path = require('node:path');
  const main = fs.readFileSync(path.join(__dirname, 'editor/src/main.jsx'), 'utf8');
  assert.match(main, /hostOpts = \{ flow: false,/);
  assert.match(main, /sel === 'akis'/);
  assert.match(fs.readFileSync(path.join(__dirname, 'taslak/taslak.js'), 'utf8'), /configure\(\{ flow: true,/);
});

/* ---------- Bugünkü panelde olup taslakta eksik olan işler ---------- */
test('yeni "Deneme" ekranı Diğer sekmesine bağlıdır', () => {
  assert.deepEqual(Y.route('#deneme'), { view: 'deneme', id: '' });
  assert.equal(Y.tabOf('deneme'), 'diger');
});
test('riski artıran kullanıcı işi durdu ya da sorun varken engellenir', () => {
  const s = E.initialState();
  assert.equal(Y.userRiskBlock(s), null);
  const h = E.initialState(); h.halted = true;
  assert.match(Y.userRiskBlock(h), /IKA durdu/);
  const p = E.initialState(); E.SIMS.find(x => x.key === 'ft_silent').run(p);
  assert.match(Y.userRiskBlock(p), /sorun/);
});
test('satış önizlemesi tutarı, komisyonu ve kalanı verir', () => {
  const c = { value: 1000 };
  assert.deepEqual(Y.sellPreview(c, 'half'), { amount: 500, fee: 0.5, left: 500 });
  assert.deepEqual(Y.sellPreview(c, 'full'), { amount: 1000, fee: 1, left: 0 });
});
test('üst sınır artışı kurallara sorulur ve gerçek durum değişmez', () => {
  const s = E.initialState(), snap = JSON.stringify(s), id = s.coins[0].id;
  const r = Y.raiseCheck(s, id);
  assert.equal(r.newCap, s.coins[0].cap + s.params.raiseStep);
  assert.equal(typeof r.ok, 'boolean');
  if (!r.ok) assert.ok(r.why.length > 0, 'izin yoksa nedeni yazılmalı');
  assert.equal(JSON.stringify(s), snap);
});
test('olay kaydı yapana göre süzülür ve CSV olarak yazılır', () => {
  const ev = [{ n: 2, time: '10:01', ruleId: 'K04', text: 'İkinci "olay"', who: 'IKA' }, { n: 1, time: '10:00', ruleId: '-', text: 'Birinci', who: 'Siz' }];
  assert.equal(Y.filterEvents(ev, 'Siz').length, 1);
  assert.equal(Y.filterEvents(ev, 'Hepsi').length, 2);
  const csv = Y.eventsCsv(ev);
  assert.ok(csv.startsWith('﻿Sıra;Saat;Kural;Olay;Yapan\r\n'));
  assert.match(csv, /"1";"10:00";"-";"Birinci";"Siz"\r\n"2"/);
  assert.match(csv, /"İkinci ""olay"""/);
});
test('borsa yanıtı düğmeleri emrin durumuna göre değişir', () => {
  assert.deepEqual(Y.orderReplies({ status: 'open' }).map(x => x[0]), ['partial', 'fill', 'cancel', 'unknown']);
  assert.deepEqual(Y.orderReplies({ status: 'unknown' }).map(x => x[0]), ['query']);
  assert.deepEqual(Y.orderReplies({ status: 'filled' }), []);
});
test('taslak bugünkü panelin işlerini taşır', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, 'taslak/taslak.js'), 'utf8');
  for (const act of ['sell', 'sell-go', 'raise', 'raise-go', 'lower', 'lock', 'unlock', 'timeout', 'reply', 'filter', 'csv', 'sim', 'reset-demo', 'defaults', 'live', 'rule-copy'])
    assert.match(src, new RegExp("\\n\\s+'?" + act + "'?: "), act + ' eylemi taslakta yok');
});
test('CSV hücresi formül olarak çalışmaz', () => {
  const csv = Y.eventsCsv([{ n: 1, time: '10:00', ruleId: 'K30', text: '=HYPERLINK("x")', who: 'Siz' }, { n: 2, time: '10:01', ruleId: '-', text: '+1', who: '@a' }]);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"'\+1";"'@a"/);
  assert.match(csv, /"-"/, 'tek başına tire kural kimliği yoktur demektir, korunur');
});
test('kilidin nedeni düz cümleyle yazılır', () => {
  assert.equal(Y.lockReasons({ locks: { user: true } }), 'Alımı siz dondurdunuz.');
  assert.equal(Y.lockReasons({ locks: { rule: true, K12: true } }), 'Alımı sizin kuralınız dondurdu. Alımı K12 kuralı dondurdu.');
  assert.equal(Y.lockReasons({}), '');
});
test('kaydı yapan düz cümleyle yazılır', () => {
  assert.equal(Y.whoSentence('Siz'), 'Bu işi siz yaptınız.');
  assert.equal(Y.whoSentence('IKA'), 'Bu işi IKA yaptı.');
  assert.equal(Y.whoSentence('Süre doldu'), 'Bu iş süre dolunca oldu.');
});

/* ---------- Bugünkü panelden eksik kalan bilgiler ---------- */
test('karar seçeneğinin türü yazılır ve riski artıran seçenek öne çıkar', () => {
  assert.deepEqual(Y.optionKind({ protect: true }), { cls: 'btn-danger-soft', note: 'Bu seçenek korur.' });
  assert.deepEqual(Y.optionKind({ keepRisk: true }), { cls: '', note: 'Bu seçenek korumayı atlar.' });
  assert.deepEqual(Y.optionKind({ risk: true }), { cls: 'btn-primary', note: 'Bu seçenek riski artırır.' });
  assert.deepEqual(Y.optionKind({}), { cls: '', note: 'Bu seçenek güvenlidir.' });
});
test('coinin durumu tek cümledir ve öncelik sırası paneldekiyle aynıdır', () => {
  assert.equal(Y.coinStatus({ out: true, pending: 'E1', lock: true }), 'Coin Binance listesinde değil.');
  assert.equal(Y.coinStatus({ pending: 'E1', lock: true }), 'Bu coin için emir bekliyor.');
  assert.equal(Y.coinStatus({ lock: true, trade: {} }), 'Alım donduruldu.');
  assert.match(Y.coinStatus({ trade: { entry: 100, now: 110 } }), /^İşlem açık\. Yüzde 10 kârda\.$/);
  assert.match(Y.coinStatus({ trade: { entry: 100, now: 95 } }), /^İşlem açık\. Yüzde 5 zararda\.$/);
  assert.equal(Y.coinStatus({}), 'IKA alım sinyalini bekliyor.');
});
test('sistemin sağlığı yedi satırdır ve fiyat verisinin yaşı dahildir', () => {
  const s = E.initialState(), rows = Y.healthRows(s);
  assert.deepEqual(rows.map(r => r.label), ['Freqtrade', 'Binance bağlantısı', 'Fiyat verisi', 'Koruyucu satış emirleri', 'Bakiye', 'USDT fiyatı', 'Borsa anahtarı']);
  assert.ok(rows.every(r => ['ok', 'warn', 'bad'].includes(r.state)));
  s.quoteAge = s.params.quoteMax + 5;
  assert.equal(Y.healthRows(s).find(r => r.label === 'Fiyat verisi').state, 'bad');
  s.quoteAge = null;
  assert.equal(Y.healthRows(s).find(r => r.label === 'Fiyat verisi').value, 'Veri yok');
  s.health.ft = 'down';
  assert.equal(Y.healthRows(s).find(r => r.label === 'Freqtrade').state, 'bad');
});
test('paranın dağılımı coinleri ve nakdi verir, paylar toplamı 100 eder', () => {
  const s = E.initialState(), d = Y.allocation(s);
  assert.equal(d[d.length - 1].id, 'USDT');
  assert.ok(d.slice(0, -1).every(x => x.value > 0 && typeof x.cap === 'number'));
  assert.ok(Math.abs(d.reduce((a, x) => a + x.share, 0) - 100) < 0.01);
});
test('Freqtrade ayarları ayarlardan çıkar', () => {
  const p = E.initialState().params, kv = Y.freqtradeKv(p);
  assert.deepEqual(kv.map(x => x[0]), ['max_open_trades', 'stoploss', 'tradable_balance_ratio', 'unfilledtimeout.entry', 'dry_run', 'trading_mode']);
  assert.equal(kv[0][1], String(p.maxCoins));
  assert.equal(kv[4][1], 'true');
});
test('ayarın risk yönü cümleyle yazılır', () => {
  assert.equal(Y.riskWord({ risk: 'up' }), 'Değeri artırmak riski artırır.');
  assert.equal(Y.riskWord({ risk: 'down' }), 'Değeri azaltmak riski artırır.');
  assert.equal(Y.riskWord({ risk: 'none' }), 'Bu değer riski değiştirmez.');
  assert.ok(Y.FIXED_RULES.length >= 7 && Y.FIXED_RULES.every(t => /\.$/.test(t)));
});
test('kuralın durumu cümleyle yazılır', () => {
  const s = E.initialState(), locked = E.allRules(s).find(r => r.locked);
  assert.deepEqual(Y.ruleNotes(s, locked), ['Bu kural kilitlidir.']);
  const open = E.allRules(s).find(r => !r.locked);
  assert.deepEqual(Y.ruleNotes(s, open), []);
});
test('kurallar tarayıcıda saklanır, geri yüklenir ve bozuk kayıt eski kaydı silmez', () => {
  const mem = {}; const storage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const msgs = []; const st = Y.ruleStore({ storage, E, toast: m => msgs.push(m) });
  let s = E.initialState();
  const before = JSON.stringify(E.exportRules(s));
  s.rulesVersion += 1; s.ruleEdits.K04 = { enabled: false };
  st.save(s);
  assert.ok(mem[Y.RULE_STORE]);
  const s2 = E.initialState(); Y.ruleStore({ storage, E, toast: m => msgs.push(m) }).load(s2);
  assert.equal(s2.rulesVersion, s.rulesVersion);
  assert.equal(s2.ruleEdits.K04.enabled, false);
  assert.equal(E.ruleEnabled(s2, E.ruleById('K04', s2)), false);
  // Bozuk kayıt: okunamaz. Kayıt, kullanıcı bir kuralı değiştirene kadar silinmez.
  mem[Y.RULE_STORE] = '{bozuk';
  const st3 = Y.ruleStore({ storage, E, toast: m => msgs.push(m) }), s3 = E.initialState();
  st3.load(s3); st3.save(s3);
  assert.equal(mem[Y.RULE_STORE], '{bozuk');
  assert.match(msgs[msgs.length - 1], /okunamadı/);
  assert.equal(JSON.stringify(E.exportRules(s3)), before);
  st3.reset(); assert.equal(mem[Y.RULE_STORE], undefined);
  // Başka sekme yazarsa bu sekme artık yazmaz.
  const st4 = Y.ruleStore({ storage, E, toast: m => msgs.push(m) });
  st4.otherTab({ key: Y.RULE_STORE }); st4.save(s);
  assert.equal(mem[Y.RULE_STORE], undefined);
  // Tarayıcı kayda izin vermezse hata çıkmaz.
  const deny = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  const st5 = Y.ruleStore({ storage: deny, E, toast: () => {} }); st5.load(E.initialState()); st5.save(s); st5.reset();
});
test('olay kaydında kural kimliği cümleyle yazılır', () => {
  assert.equal(Y.ruleSentence('K04'), 'Kural K04.');
  assert.equal(Y.ruleSentence('-'), '');
  assert.equal(Y.ruleSentence(''), '');
});
test('kural kaydı: okuma yarıda kalırsa yükleme başarısız sayılır, boş kayıtta hazır kurallar yazılmaz', () => {
  const mem = {}; const storage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  // Hiç kayıt yoksa ve kurallar hazır kurallarsa tarayıcıya yazılmaz. Böylece öteki sekme boş yere uyarılmaz.
  const st = Y.ruleStore({ storage, E, toast: () => {} }), s = E.initialState();
  assert.equal(st.load(s), true); st.save(s);
  assert.equal(mem[Y.RULE_STORE], undefined);
  // Kural değişince yazılır.
  s.rulesVersion += 1; s.ruleEdits.K04 = { level: 0, enabled: true, tree: E.ruleById('K04', s).tree }; st.save(s);
  assert.ok(mem[Y.RULE_STORE]);
  // Motor okuma sırasında hata verirse yükleme başarısızdır. Çağıran taze durumla başlar.
  const boom = { ...E, importRules() { throw new Error('yarıda'); } }, msgs = [];
  assert.equal(Y.ruleStore({ storage, E: boom, toast: m => msgs.push(m) }).load(E.initialState()), false);
  assert.match(msgs[0], /okunamadı/);
  // Denetimden geçmeyen kural atlanır ve söylenir.
  const drop = { ...E, importRules() { return { ok: true, dropped: 2 }; } }, m2 = [];
  assert.equal(Y.ruleStore({ storage, E: drop, toast: m => m2.push(m) }).load(E.initialState()), true);
  assert.match(m2[0], /2 kural denetimden geçmedi/);
});

/* ---------- Raporda olup taslakta eksik kalanlar ---------- */
test('son kararın beş adımı o anki değerlerle anlatılır', () => {
  const s = E.initialState(); E.SIMS.find(k => k.key === 'day_loss').run(s);
  const st = Y.decisionSteps(s, s.lastEval);
  assert.deepEqual(st.map(x => x.title), ['Olay geldi', 'Koşullar denetlendi', 'Kural seçildi', 'Kararı kim verir', 'Sonuç']);
  assert.ok(st[0].lines.some(l => / o an /.test(l)), st[0].lines.join('|'));
  assert.ok(st[1].rules.some(r => r.id === 'K04' && /seçildi\.$/.test(r.text)));
  assert.match(st[2].lines[0], /K04 seçildi/);
  assert.equal(st[3].lines[0], 'IKA karar verir.');
  assert.ok(st[4].lines.some(l => /Olay kimliği O-\d+\./.test(l)));
  // Ayar sonra değişse de anlatım o anki ayarla kalır.
  const before = JSON.stringify(st); s.params.dayLoss = 4.5; assert.equal(JSON.stringify(Y.decisionSteps(s, s.lastEval)), before);
});
test('kararı kim verir: kısa cümle', () => {
  assert.equal(Y.whoText({ who: 'user' }), 'Siz karar verirsiniz.');
  assert.equal(Y.whoText({ who: 'none', outcome: 'block' }), 'Engel. Kimse karar veremez.');
  assert.equal(Y.whoText({ conflict: ['K30'] }), 'Kurallar çelişiyor. Kimse karar vermez.');
});
test('durma nedenleri ayrı ayrı yazılır', () => {
  const s = E.initialState(); assert.deepEqual(Y.stopReasons(s), []);
  E.SIMS.find(k => k.key === 'day_loss').run(s);
  assert.deepEqual(Y.stopReasons(s), ['Günlük kayıp sınırına ulaşıldı. Bu durdurmayı kayıp sınırı yaptı.']);
});
test('kuralın parça sayısı ve bağlantıları', () => {
  const s = E.initialState(), k04 = E.ruleById('K04', s), l = Y.ruleLinks(s, k04);
  assert.equal(l.parts, 1); assert.deepEqual(l.uses, []); assert.deepEqual(l.usedBy, []);
  const fake = { id: 'K30', tree: { all: [{ ref: 'K04' }, { field: 'dayLossPct', op: 'gte', value: 1 }] } };
  assert.deepEqual(Y.ruleLinks({ ...s, customRules: [fake] }, fake).uses, ['K04']);
  assert.equal(Y.ruleLinks(s, fake).parts, 3);
});
test('ayar değişikliğinin etkisi yazılır', () => {
  assert.equal(Y.changeEffect({ dir: 'up' }), 'Riski artırır.');
  assert.equal(Y.changeEffect({ dir: 'down' }), 'Riski azaltır.');
  assert.equal(Y.changeEffect({ dir: 'none' }), 'Riski değiştirmez.');
});
test('sistem sorununun durdurması da kaynağıyla yazılır', () => {
  const s = E.initialState(); E.SIMS.find(k => k.key === 'exch_down').run(s);
  assert.ok(Y.stopReasons(s).some(t => /Bu durdurmayı sistem sorunu yaptı\.$/.test(t)), Y.stopReasons(s).join('|'));
});

test('panel eski paneldeki ve taslaktaki kayıtlı kuralları okur, yeni kaydı panel anahtarına yazar', () => {
  const mk = () => { const mem = {}; return { mem, storage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } } }; };
  assert.equal(Y.RULE_STORE, 'ika-panel-kurallar-v1');
  const edited = () => { const s = E.initialState(); s.rulesVersion += 1; s.ruleEdits.K04 = { enabled: false }; return JSON.stringify(E.exportRules(s)); };
  for (const old of ['ika-panel-kurallar-v1', 'ika-taslak-kurallar-v1']) {
    const { mem, storage } = mk(); mem[old] = edited();
    const s = E.initialState(), st = Y.ruleStore({ storage, E, toast() {} });
    assert.ok(st.load(s)); assert.equal(s.ruleEdits.K04.enabled, false, old);
    s.rulesVersion += 1; st.save(s);
    assert.ok(mem['ika-panel-kurallar-v1']);
    st.reset(); assert.equal(mem['ika-panel-kurallar-v1'], undefined); assert.equal(mem['ika-taslak-kurallar-v1'], undefined);
  }
  // İkisi de varsa eski panelin kaydı önce gelir.
  const { mem, storage } = mk(); mem['ika-panel-kurallar-v1'] = edited(); mem['ika-taslak-kurallar-v1'] = JSON.stringify(E.exportRules(E.initialState()));
  const s = E.initialState(); Y.ruleStore({ storage, E, toast() {} }).load(s);
  assert.equal(s.ruleEdits.K04.enabled, false);
});
