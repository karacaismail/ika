/* Yeni düzen taslağının yardımcıları. Bu dosya ekrana dokunmaz. Node testleri de bu dosyayı kullanır. */
(function () {
  // Alttaki beş sekme. Sıra, işin sıklığına göredir.
  const TABS = [['ozet', 'Özet'], ['kararlar', 'Kararlar'], ['coinler', 'Coinler'], ['kurallar', 'Kurallar'], ['diger', 'Diğer']];
  // Alt ekranlar bağlı oldukları sekmeyi seçili gösterir.
  const PARENT = { durum: 'diger', vakalar: 'diger', coin: 'coinler', kural: 'kurallar', editor: 'kurallar', fiyat: 'diger', gecmis: 'diger', ayarlar: 'diger', rehber: 'diger', deneme: 'diger', baglanti: 'diger' };
  const VIEWS = new Set([...TABS.map(t => t[0]), ...Object.keys(PARENT)]);
  const NEEDS_ID = { coin: 'coinler', kural: 'kurallar', editor: 'kurallar' };

  function route(hash) {
    const [v, id = ''] = String(hash || '').replace(/^#/, '').split('/');
    if (!VIEWS.has(v)) return { view: 'ozet', id: '' };
    if (NEEDS_ID[v] && !/^[\w-]{1,20}$/.test(id)) return { view: NEEDS_ID[v], id: '' };
    return { view: v, id: NEEDS_ID[v] ? id : '' };
  }
  const tabOf = v => PARENT[v] || v;

  // "1,5" ve "1.5" aynı sayıdır. Boş ya da bozuk yazı sayı değildir.
  function num(t) {
    const x = String(t).trim().replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : NaN;
  }

  // "size": karar sizde ya da size sorulur. "ika": IKA kendisi yapar ya da engeller.
  function filterRules(rules, who) {
    if (who === 'size') return rules.filter(r => r.level === 2 || r.level === 3);
    if (who === 'ika') return rules.filter(r => !(r.level === 2 || r.level === 3));
    return rules.slice();
  }

  // Kuralın koşulunda geçen ayarlar. Her ayar bir kez yazılır.
  function paramsOf(tree, out = []) {
    if (!tree || typeof tree !== 'object') return out;
    if (tree.value && typeof tree.value === 'object' && tree.value.param && !out.includes(tree.value.param)) out.push(tree.value.param);
    (tree.all || tree.any || []).forEach(k => paramsOf(k, out));
    if (tree.not) paramsOf(tree.not, out);
    return out;
  }

  // Ayarlar bir onayla değişebilir. Kullanıcının değiştirmediği alanlar yeni değeri alır. Kullanıcının yazdığı değer korunur.
  function rebaseDraft(base, draft, current) {
    const out = {};
    Object.keys(current).forEach(k => { out[k] = draft[k] !== base[k] ? draft[k] : current[k]; });
    return out;
  }

  // Alana yazılan sayı. Binlik ayırıcı yoktur. Böylece "1.200" yazısı 1,2 diye okunmaz.
  const inputNum = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2, useGrouping: false }).format(n);

  // Stratejinin beş adımı. Sayılar ayarlardan gelir. Metin bugünkü paneldeki "Strateji" bölümüyle aynıdır.
  // Kod toplanınca iki ekran bu tek kaynağı kullanır.
  function strategySteps(p) {
    const n = x => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(x);
    return [
      { title: 'Hangi coin aday olur', ids: ['K14'], intro: "IKA her hafta Binance'teki USDT çiftlerini tarar. Bir coin şu şartların hepsini sağlarsa aday olur:", items: [
        "Coin en az 1 yıldır Binance'te işlem görür.", 'Coin için listeden çıkarma duyurusu yoktur.', "Alış ve satış fiyatı farkı %0,15'i geçmez.",
        'Coinin fiyat verisinde eksik yoktur.', 'IKA size aynı anda tek coin önerir. Siz onaylarsanız coinin payı %' + n(p.newCoinCap) + ' olur.', 'Portföyde en çok ' + n(p.maxCoins) + ' coin bulunur.'] },
      { title: 'IKA ne zaman alır', ids: ['K17'], intro: "IKA'nın alım yapması için bütün şartlar birlikte sağlanmalıdır:", items: [
        'Coinin alım izni açıktır.', 'Günlük kapanış fiyatı son 50 günün ortalamasının üstündedir.', 'Son 50 günün ortalaması son 200 günün ortalamasının üstündedir.',
        'Son 4 saatlik kapanış, önceki 20 dönemin en yüksek fiyatını aşar.', 'Son 4 saatlik işlem hacmi, önceki 20 dönemin ortalamasının en az ' + n(p.volMult) + ' katıdır.',
        'Veri, nakit ve risk denetimleri geçer.'] },
      { title: 'IKA ne kadar alır', ids: ['K17'], intro: 'IKA üç sınırı hesaplar. Sonra bu sınırların en küçüğünü kullanır:', items: [
        'Koruyucu satış çalışırsa kayıp en çok portföyün %' + n(p.tradeRisk) + ' kadarı olur.',
        'Coinin payı kendi üst sınırını geçmez. Yeni coinin sınırı %' + n(p.newCoinCap) + ' olur. Hiçbir coinin sınırı %' + n(p.maxCoin) + ' değerini geçemez.',
        'Alımdan sonra en az %' + n(p.minCash) + ' nakit kalır.',
        'Ayrıca bir engel vardır. Açık işlemlerin toplam olası kaybı %' + n(p.openRisk) + ' sınırını geçecekse IKA hiç almaz. Tutarı küçültmez.'] },
      { title: 'IKA ne zaman satar', ids: [], intro: 'IKA üç durumda satar:', items: [
        'Koruyucu satış: Fiyat, oynaklığın ' + n(p.atrMult) + ' katı kadar düşerse IKA satar. Mesafe %' + n(p.maxStop) + ' sınırını geçerse IKA o alımı hiç yapmaz.',
        'Kârı koruma: Fiyat yükselince satış seviyesi de yükselir. Satış seviyesi aşağı inmez.',
        'Dönem bitişi: 4 saatlik kapanış önceki 10 dönemin en düşük fiyatının altına inerse IKA satar.'] },
      { title: 'Portföyün sigortası', ids: ['K04', 'K05'], intro: 'Bu kurallar bütün coinlerin üstündedir:', items: [
        'Portföy bir günde %' + n(p.dayLoss) + ' kaybederse IKA o gün yeni alım yapmaz.', 'Portföy tepeden %' + n(p.drawdown) + ' düşerse IKA her şeyi satar ve durur.',
        'Fiyat verisi ' + n(p.quoteMax) + ' saniyeden eskiyse IKA yeni alım yapmaz.', 'Binance bir emre cevap vermezse IKA aynı emri tekrar göndermez. Önce emrin durumunu sorar.'] },
    ];
  }

  /* ---------- Bugünkü panelden gelen işler ---------- */
  const En = () => globalThis.IkaEngine;
  const r2 = n => Math.round(n * 100) / 100;

  // Riski artıran kullanıcı işi bu durumlarda yapılmaz. Sorun çözülünce iş yeniden denenir.
  function userRiskBlock(s) {
    const E = En();
    if (s.halted) return 'IKA durdu. Önce yeniden başlatma kararı gerekir.';
    const ap = E.evaluate(structuredClone(s), 'APPROVAL', {}, { dry: true });
    if (ap.outcome === 'block') return (ap.win ? E.ruleById(ap.win, s).name + '. ' : '') + 'Onay bu engeli kaldırmaz.';
    const pr = E.problems(s);
    if (pr.length) return 'Önce şu sorun çözülmeli: ' + pr.map(k => E.HEALTH_NAMES[k]).join(', ') + '.';
    return null;
  }
  // Satıştan önce okur tutarı, komisyonu ve kalanı görür.
  function sellPreview(c, kind) {
    const amount = kind === 'half' ? r2(c.value / 2) : c.value;
    return { amount, fee: r2(amount * En().FEE), left: r2(c.value - amount) };
  }
  // Sağlanmayan koşullar düz cümleyle yazılır.
  function failedLeaves(s, node, facts, out = []) {
    const E = En();
    if (node.all || node.any) (node.all || node.any).forEach(n => failedLeaves(s, n, facts, out));
    else if (node.not) failedLeaves(s, node.not, facts, out);
    else if (E.cond(node, facts, s.params) !== true) out.push(E.leafText(node, s.params) + '. Şu anki değer ' + E.factValue(node.field, facts[node.field]) + '.');
    return out;
  }
  // Üst sınır artışı önce kurallara sorulur. Soru durumun kopyasında yapılır.
  function raiseCheck(s, id) {
    const E = En(), c = s.coins.find(x => x.id === id), newCap = c.cap + s.params.raiseStep;
    const facts = E.capFacts(s, id, newCap), dry = E.evaluate(structuredClone(s), 'CAP_RAISE', facts, { dry: true });
    const ok = dry.win === 'K16', k16 = dry.trace.find(t => t.id === 'K16');
    const why = ok ? '' : dry.win ? E.ruleById(dry.win, s).name + '.' : k16 ? failedLeaves(s, k16.tree, dry.facts).join(' ') : 'Kurallar izin vermiyor.';
    return { newCap, facts, ok, why };
  }
  const WHO = ['Hepsi', 'IKA', 'Siz', 'Olay', 'Süre doldu'];
  const filterEvents = (events, who) => who === 'Hepsi' ? events : events.filter(e => e.who === who);
  // Excel Türkçe ayarda noktalı virgülü ayraç sayar. Baştaki işaret Türkçe harfleri korur.
  function eventsCsv(events) {
    // Hücre "=", "+", "-" ya da "@" ile başlarsa Excel onu formül sayar. Başa konan kesme işareti bunu önler.
    // Tek başına "-" kural kimliği yoktur demektir. Bu hücre formül değildir ve korunur.
    const safe = v => { const t = String(v); return /^[=+\-@\t\r]/.test(t) && t !== '-' ? "'" + t : t; };
    const q = v => '"' + safe(v).replace(/"/g, '""') + '"';
    return '\ufeff' + ['Sıra;Saat;Kural;Olay;Yapan', ...events.slice().reverse().map(e => [e.n, e.time, e.ruleId, e.text, e.who].map(q).join(';'))].join('\r\n');
  }
  // Örnekte borsa yanıtını okur seçer. Gerçek sistemde yanıt borsadan gelir.
  function orderReplies(o) {
    // Canlı emrin yanıtını borsa verir. Örnek yanıt düğmeleri canlı emirde gösterilmez.
    if (o.live) return [];
    if (o.status === 'unknown') return [['query', 'Borsadan sorgula']];
    if (o.status !== 'open' && o.status !== 'partial') return [];
    return [['partial', 'Kısmen gerçekleşti'], ['fill', 'Tamamlandı'], ['cancel', 'İptal oldu'], ['unknown', 'Yanıt gelmedi']];
  }

  // Kilidin nedeni. Her kilit ayrı cümledir.
  function lockReasons(c) {
    return Object.keys(c.locks || {}).map(k => k === 'user' ? 'Alımı siz dondurdunuz.' : k === 'rule' ? 'Alımı sizin kuralınız dondurdu.' : k === 'ft' ? 'Alımı Freqtrade dondurdu.' : 'Alımı ' + k + ' kuralı dondurdu.').join(' ');
  }
  // Kaydı kimin yaptığı. Etiket yerine cümle yazılır.
  const WHO_TEXT = { Siz: 'Bu işi siz yaptınız.', IKA: 'Bu işi IKA yaptı.', Olay: 'Bu kayıt bir olaydır.', 'Süre doldu': 'Bu iş süre dolunca oldu.' };
  const whoSentence = w => WHO_TEXT[w] || 'Bu işi ' + w + ' yaptı.';

  /* ---------- Bugünkü panelden taşınan bilgiler ---------- */
  // Karar seçeneğinin türü. Riski artıran seçenek ana düğme değildir. Göz riskli düğmeye çekilmez. Koruma adımı satış rengindedir.
  function optionKind(o) {
    if (o.protect) return { cls: 'btn-danger-soft', note: 'Bu seçenek korur.' };
    if (o.keepRisk) return { cls: '', note: 'Bu seçenek korumayı atlar.' };
    if (o.risk) return { cls: '', note: 'Bu seçenek riski artırır.' };
    return { cls: '', note: 'Bu seçenek güvenlidir.' };
  }
  const nfx = x => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(x);
  // Coinin durumu. Sıra bugünkü paneldeki gibidir: liste, emir, kilit, işlem, bekleme.
  function coinStatus(c) {
    if (c.out) return 'Coin Binance listesinde değil.';
    if (c.pending) return 'Bu coin için emir bekliyor.';
    if (c.lock) return 'Alım donduruldu.';
    if (c.trade) {
      const ch = (c.trade.now / c.trade.entry - 1) * 100;
      // Canlı bağlantıda koruyucu emir borsada görünmüyorsa satır bunu söyler.
      const stop = c.trade.onExch === false ? ' Koruyucu satış emri borsada görünmüyor.' : '';
      if (c.trade.stale) return 'İşlem açık. Güncel fiyat okunamadı.' + stop;
      return 'İşlem açık. ' + (ch >= 0 ? 'Yüzde ' + nfx(ch) + ' kârda.' : 'Yüzde ' + nfx(-ch) + ' zararda.') + stop;
    }
    return 'IKA alım sinyalini bekliyor.';
  }
  // Sistemin yedi parçası. Her satırın durumu "ok", "warn" ya da "bad" olur.
  const STATE_WORD = { ok: 'Sorun yok', warn: 'Uyarı', bad: 'Sorun var', na: 'Ölçülmüyor' };
  const NA = 'Henüz ölçülmüyor';
  function healthRows(s) {
    const h = s.health, p = s.params, st = k => h[k] === 'ok' ? 'ok' : h[k] === 'warn' ? 'warn' : h[k] === 'na' ? 'na' : 'bad';
    // Canlı bağlantıda bazı satırlar henüz ölçülmez. O satır "sorun yok" demez.
    const na = (k, row) => h[k] === 'na' ? { ...row, value: NA, state: 'na' } : row;
    const age = s.quoteAge, ageBad = age == null || age > p.quoteMax;
    return [
      { label: 'Freqtrade', value: h.ft === 'ok' ? 'Çalışıyor' : 'Yanıt vermiyor', state: st('ft'), glyph: '' },
      na('exch', { label: 'Binance bağlantısı', value: h.exch === 'ok' ? 'Bağlı' : 'Kopuk', state: st('exch'), glyph: 'binance' }),
      { label: 'Fiyat verisi', value: age == null ? 'Veri yok' : s.live ? 'Panel veriyi ' + nfx(age) + ' saniye önce okudu' : nfx(age) + ' saniye önce geldi', state: ageBad ? 'bad' : 'ok', glyph: '' },
      { label: 'Koruyucu satış emirleri', value: h.stops === 'ok' ? 'Borsada' : 'Eksik', state: st('stops'), glyph: '' },
      na('balance', { label: 'Bakiye', value: h.balance === 'ok' ? 'Borsayla uyuşuyor' : h.balance === 'warn' ? 'İnceleniyor' : 'Uyuşmuyor', state: st('balance'), glyph: '' }),
      na('usdt', { label: 'USDT fiyatı', value: new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(s.usdtPrice) + ' dolar', state: s.usdtPrice < p.usdtFloor ? 'bad' : 'ok', glyph: 'USDT' }),
      na('key', { label: 'Borsa anahtarı', value: h.key === 'ok' ? 'Çalışıyor' : 'Çalışmıyor', state: st('key'), glyph: 'binance' }),
    ].map(x => ({ ...x, word: STATE_WORD[x.state] }));
  }
  // Paranın dağılımı: değeri olan coinler ve nakit. Pay yüzde olarak verilir.
  function allocation(s) {
    const held = s.coins.filter(c => c.value > 0), eq = s.cash + s.coins.reduce((a, c) => a + c.value, 0);
    const sh = v => (eq > 0 ? v / eq * 100 : 0);
    return held.map(c => ({ id: c.id, name: c.name, value: c.value, share: sh(c.value), cap: c.cap }))
      .concat([{ id: 'USDT', name: 'Nakit (USDT)', value: s.cash, share: sh(s.cash), cap: null }]);
  }
  // Freqtrade ayarları elle yazılmaz. Değerler IKA ayarlarından çıkar.
  function freqtradeKv(p, s) {
    s = s || {};
    // Canlıda panel Freqtrade'in ayarını değiştirmez. Bu yüzden panel kendi değerlerini Freqtrade ayarı gibi göstermez.
    if (s.live) return [['dry_run', String(!!(s.liveInfo && s.liveInfo.dryRun)), s.liveInfo && s.liveInfo.dryRun ? 'Sanal işlem açık' : 'Sanal işlem kapalı. Emirler gerçek parayla gider'], ['trading_mode', '"spot"', 'Yalnız spot işlem']];
    const dot = (x, d) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d, useGrouping: false }).format(x);
    return [['max_open_trades', String(p.maxCoins), 'Aynı anda en çok işlem'], ['stoploss', '-' + dot(p.maxStop / 100, 3), 'En büyük koruyucu satış mesafesi'],
      ['tradable_balance_ratio', dot(1 - p.minCash / 100, 2), 'İşlemde kullanılabilen para oranı'], ['unfilledtimeout.entry', String(p.entryTimeout), 'Alım emrinin bekleme süresi, saniye'],
      s.live ? ['dry_run', String(!!(s.liveInfo && s.liveInfo.dryRun)), s.liveInfo && s.liveInfo.dryRun ? 'Sanal işlem açık' : 'Sanal işlem kapalı. Emirler gerçek parayla gider'] : ['dry_run', 'true', 'Sanal işlem açık'], ['trading_mode', '"spot"', 'Yalnız spot işlem']];
  }
  const RISK_WORD = { up: 'Değeri artırmak riski artırır.', down: 'Değeri azaltmak riski artırır.', none: 'Bu değer riski değiştirmez.' };
  const riskWord = d => RISK_WORD[d.risk] || RISK_WORD.none;
  // Ayarla değişmeyen kurallar.
  const FIXED_RULES = ['Kaldıraç kullanılmaz.', 'Borsa anahtarında para çekme izni kapalıdır.', 'Yalnız spot işlem yapılır.', 'Bot durumu yalnız sertleşir. Durmuş bot kendiliğinden riske girmez.',
    'İşlem kaydı silinmez.', 'Veri bilinmiyorsa yeni risk açılmaz.', 'K15, K16, K19, K20 ve K22 kuralları kilitlidir.'];
  // Kuralın durumu. Her bilgi ayrı cümledir.
  function ruleNotes(s, r) {
    const E = En(), out = [];
    if (r.custom) out.push('Bu kural sizin kuralınızdır.');
    if (!E.ruleEnabled(s, r)) out.push('Bu kural kapalıdır. IKA bu kuralı denetlemez.');
    if (r.locked) out.push('Bu kural kilitlidir.');
    return out;
  }
  const ruleSentence = id => (id && id !== '-' ? 'Kural ' + id + '.' : '');

  /* Kuralları tarayıcıda saklama. Kurallar her değişiklikte yazılır. Açılışta geri yüklenir ve yeniden denetlenir.
     Bu kayıt yalnız kuralları saklar. Canlı bağlantının kaydı ayrı bir dosyadadır: "live-store.js". Tarayıcı kayda izin vermezse sayfa yine çalışır. */
  // Panel eski panelin anahtarını kullanır. Böylece eski paneldeki kurallar kaybolmaz.
  // Taslak döneminde kaydedilen kurallar da okunur. Önce panelin kaydı gelir. Yeni kayıt yalnız panel anahtarına yazılır.
  const RULE_STORE = 'ika-panel-kurallar-v1', OLD_STORES = ['ika-taslak-kurallar-v1'];
  function ruleStore({ storage, E, toast }) {
    // "stored" kayıt var mı demektir. Kayıt yoksa hazır kurallar yazılmaz.
    let saved = null, hold = null, other = false, stored = false, base = null;
    const tryDo = f => { try { return f(); } catch (e) { return null; } };
    return {
      // Yükleme başarısız olursa "false" döner. O zaman çağıran taze bir durumla başlar.
      load(s) {
        base = JSON.stringify(E.exportRules(E.initialState()));
        let raw = tryDo(() => storage.getItem(RULE_STORE)), old = false;
        for (const k of OLD_STORES) { if (raw) break; raw = tryDo(() => storage.getItem(k)); old = !!raw; }
        if (!raw) return true;
        stored = true;
        let data = null; try { data = JSON.parse(raw); } catch (e) { data = null; }
        let r = null, threw = false; try { r = E.importRules(s, data); } catch (e) { r = null; threw = true; }
        if (!r || !r.ok) { hold = base; toast('Kayıtlı kurallar okunamadı. Hazır kurallar kullanılıyor. Bir kuralı değiştirince eski kayıt silinir.'); return !threw; }
        // Eski anahtardan okunan kayıt ilk kayıtta panel anahtarına geçer.
        saved = old ? null : raw;
        if (r.dropped) { hold = JSON.stringify(E.exportRules(s)); toast('Kayıtlı ' + r.dropped + ' kural denetimden geçmedi. Bu kurallar yüklenmedi. Bir kuralı değiştirince bu kayıtlar silinir.'); }
        return true;
      },
      save(s) {
        if (other) return;
        const j = JSON.stringify(E.exportRules(s));
        if (!stored && j === (base || (base = JSON.stringify(E.exportRules(E.initialState()))))) return;
        if (hold !== null) { if (j === hold) return; hold = null; }
        if (j !== saved && tryDo(() => { storage.setItem(RULE_STORE, j); return true; })) { saved = j; stored = true; }
      },
      reset() { [RULE_STORE, ...OLD_STORES].forEach(k => tryDo(() => storage.removeItem(k))); saved = null; hold = null; stored = false; },
      // Kurallar başka sekmede değiştiyse bu sekmenin kuralları eskidir.
      get stale() { return other; },
      otherTab(e) {
        if (!e || e.key !== RULE_STORE || other) return false;
        other = true; toast('Kurallar başka bir sekmede değişti. Bu sekme artık kural kaydetmez. Sayfayı yenileyin.'); return true;
      },
    };
  }

  /* ---------- Son kararın adımları ----------
     Bugünkü paneldeki "Akış" bölümünün anlatımıdır. Geçmiş olay o anki ayar ve kural kopyasıyla anlatılır. */
  const STATUS = { win: 'seçildi.', blocker: 'engel olarak seçildi.', 'met-lower': 'sağlandı. Önceliği düşük olduğu için seçilmedi.',
    unknown: 'denetlendi. Sonucu bilinmiyor.', unmet: 'sağlanmadı.', conflict: 'başka bir kuralla çelişti.' };
  function whoText(x) {
    if (x.conflict && x.conflict.length) return 'Kurallar çelişiyor. Kimse karar vermez.';
    if (x.who === 'none') return x.outcome === 'block' || x.level === 'E' ? 'Engel. Kimse karar veremez.' : 'Karar gerekmedi.';
    return { ika: 'IKA karar verir.', user: 'Siz karar verirsiniz.', 'ika-then-user': 'IKA yaptı. Sonraki adım sizde.' }[x.who] || 'Bilinmiyor.';
  }
  function decisionSteps(s, res) {
    const E = En(), x = E.replayDecision(s, res).x, p = x.params;
    const fieldsOf = (n, out) => { if (n.all || n.any) (n.all || n.any).forEach(k => fieldsOf(k, out)); else if (n.not) fieldsOf(n.not, out); else if (n.field) out.add(n.field); return out; };
    const fields = new Set(); x.rules.forEach(r => fieldsOf(r.tree, fields));
    const facts = [...fields].filter(k => E.FACTS[k]).map(k => E.FACTS[k][0] + ' o an ' + E.factValue(k, x.facts[k]) + '.');
    const rules = x.rules.map(r => ({ id: r.id, tree: r.tree, text: r.name + ' (' + r.id + ') ' + (STATUS[r.status] || 'denetlendi.'),
      why: (r.failing || []).map(f => E.leafText(f, p, s) + '.' + (f.field ? ' O anki değer ' + E.factValue(f.field, x.facts[f.field]) + '.' : '')) }));
    return [
      { title: 'Olay geldi', lines: [(x.evName || x.ev) + '.'].concat(facts) },
      { title: 'Koşullar denetlendi', lines: ['Bu olayı ' + x.rules.length + ' açık kural dinledi.'], rules },
      { title: 'Kural seçildi', lines: [x.selection && x.selection.reason ? x.selection.reason : 'Hiçbir kural seçilmedi.'] },
      { title: 'Kararı kim verir', lines: [whoText(x)].concat(x.whyLevel || []) },
      { title: 'Sonuç', lines: [x.message].concat(x.action ? ['Kuralın işi şudur: ' + x.action] : [], res.eventId ? ['Olay kimliği ' + res.eventId + '.'] : []).filter(Boolean) },
    ];
  }
  // Durma nedenleri. Her neden kaynağıyla birlikte ayrı cümledir.
  const STOP_SRC = { machine: 'sistem sorunu', loss: 'kayıp sınırı', rule: 'bir kural', decision: 'bir karar', user: 'siz' };
  const stopReasons = s => s.stops.map(x => x.reason + ' Bu durdurmayı ' + (STOP_SRC[x.src] || x.src) + ' yaptı.');
  // Kuralın parça sayısı ve öteki kurallarla bağı.
  function ruleLinks(s, r) {
    const count = n => !n ? 0 : (n.all || n.any) ? 1 + (n.all || n.any).reduce((a, k) => a + count(k), 0) : n.not ? 1 + count(n.not) : 1;
    const refs = (n, out = []) => { if (!n) return out; if (n.ref && !out.includes(n.ref)) out.push(n.ref); (n.all || n.any || []).forEach(k => refs(k, out)); if (n.not) refs(n.not, out); return out; };
    const all = En().RULES.concat(s.customRules || []);
    return { parts: count(r.tree), uses: refs(r.tree), usedBy: all.filter(k => k.id !== r.id && refs(k.tree).includes(r.id)).map(k => k.id) };
  }
  const changeEffect = c => c.dir === 'up' ? 'Riski artırır.' : c.dir === 'down' ? 'Riski azaltır.' : 'Riski değiştirmez.';

  globalThis.IkaTaslakYardim = { TABS, route, tabOf, num, filterRules, paramsOf, rebaseDraft, inputNum, strategySteps,
    userRiskBlock, sellPreview, raiseCheck, WHO, filterEvents, eventsCsv, orderReplies, lockReasons, whoSentence,
    optionKind, coinStatus, healthRows, allocation, freqtradeKv, riskWord, FIXED_RULES, ruleNotes, ruleSentence, RULE_STORE, ruleStore,
    whoText, decisionSteps, stopReasons, ruleLinks, changeEffect };
})();
