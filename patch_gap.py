import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
p=H+'ui.js'; t=open(p).read()
def rep(a,b):
    global t
    assert t.count(a)==1, a[:80]; t=t.replace(a,b,1)
# Strateji ekranı: menüde Akış'tan sonra
rep("""['akis', 'Akış'], ['ayarlar', 'Ayarlar'],""", """['akis', 'Akış'], ['strateji', 'Strateji'], ['ayarlar', 'Ayarlar'],""")
rep("""  ayarlar: '<path d="M4 6h7""", """  strateji: '<path d="M3 16l4.5-5 3.5 3 6-8"/><path d="M13 6h4v4"/>',
  ayarlar: '<path d="M4 6h7""")
rep("""akis: viewAkis, ayarlar: viewAyarlar };""", """akis: viewAkis, strateji: viewStrateji, ayarlar: viewAyarlar };""")
# Geçiş kapıları Strateji ekranına taşındı. Ayarlar bu ekrana yönlendirir.
rep("""      '<div class="card"><div class="card-head"><h2>Gerçek paraya geçiş</h2><p class="small soft">Bütün kapılar geçilmeden gerçek paraya geçilmez. Onay bu kuralı kaldırmaz.</p></div><ul class="kv">' + gates + '</ul>' +
        '<button type="button" class="btn btn-primary" data-act="live">Gerçek paraya geçişi iste</button></div>' +""",
"""      '<div class="card"><div class="card-head"><h2>Gerçek paraya geçiş</h2><p class="small soft">Geçiş kapıları "Strateji" bölümündedir. Hiçbir test henüz çalıştırılmadı.</p></div>' +
        '<div class="btn-row"><button type="button" class="btn" data-act="nav" data-arg="strateji">Geçiş kapılarını gör</button></div></div>' +""")
i=t.index("  const gates = E.GATES.map(", t.index("function viewAyarlar() {")); j=t.index("\n", t.index("</li>').join('');", i))
t=t[:i]+t[j+1:]
rep("""function viewAyarlar() {""", """/* Strateji: IKA'nın nasıl karar vereceğini anlatır. Sayılar bugünkü ayarlardan gelir.
   Strateji gerçek veride denenmedi. Ekran bunu en başta söyler. */
function viewStrateji() {
  const p = s.params;
  const gates = E.GATES.map(([st, name, text]) => '<li><span><strong>' + esc(name) + '</strong><br><span class="small soft">' + esc(text) + '</span></span><strong>' +
    (st === 'ok' ? '<span class="tag tag-ok">Geçti</span>' : st === 'wait' ? '<span class="tag tag-wait">Sürüyor</span>' : '<span class="tag tag-bad">Çalıştırılmadı</span>') + '</strong></li>').join('');
  // Hazır kural değiştirildiyse ya da kapatıldıysa bu adım artık tam doğru olmayabilir. Ekran bunu söyler.
  const changed = ids => ids.filter(id => { const r = E.ruleById(id, s); return r && (s.ruleEdits[id] || !E.ruleEnabled(s, r)); });
  const editNote = ids => { const c = changed(ids); return c.length ? '<p class="small soft">' + c.join(', ') + ' kuralını değiştirdiniz ya da kapattınız. Bu adım hazır kuralı anlatır. Kuralın bugünkü hâli "Kurallar" bölümündedir.</p>' : ''; };
  const step = (n, title, intro, items, ids = []) => '<li class="flow-step strategy-step"><span class="flow-num" aria-hidden="true">' + n + '</span><section class="flow-body" aria-labelledby="st' + n + '"><h2 id="st' + n + '">' + n + '. ' + esc(title) + '</h2>' +
    (intro ? '<p>' + esc(intro) + '</p>' : '') + '<ul class="strategy-list">' + items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' + editNote(ids) + '</section></li>';
  return pagehead('strateji', 'Strateji', 'IKA hangi coini, ne zaman ve ne kadar alır? Ne zaman satar? Bu bölüm bunu anlatır.') +
    '<div class="note-box strategy-warn"><p><strong>Bu strateji henüz gerçek veride denenmedi.</strong> <span class="tag tag-bad">Gerçek test yok</span></p>' +
      '<p>Paneldeki örnekler test sonucu değildir. Sayılar başlangıç ayarıdır. Test kötü sonuç verirse sayılar değişir.</p></div>' +
    '<ol class="flow strategy" role="list">' +
      step(1, 'Hangi coin aday olur', 'IKA her hafta Binance\\'teki USDT çiftlerini tarar. Bir coin şu şartların hepsini sağlarsa aday olur:', [
        'Coin en az 1 yıldır Binance\\'te işlem görür.', 'Coin için listeden çıkarma duyurusu yoktur.', 'Alış ve satış fiyatı farkı %0,15\\'i geçmez.',
        'Coinin fiyat verisinde eksik yoktur.', 'IKA size aynı anda tek coin önerir. Siz onaylarsanız coinin payı %' + nf(p.newCoinCap) + ' olur.', 'Portföyde en çok ' + nf(p.maxCoins) + ' coin bulunur.'], ['K14']) +
      step(2, 'IKA ne zaman alır', 'IKA\\'nın alım yapması için bütün şartlar birlikte sağlanmalıdır:', [
        'Coinin alım izni açıktır.', 'Günlük kapanış fiyatı son 50 günün ortalamasının üstündedir.', 'Son 50 günün ortalaması son 200 günün ortalamasının üstündedir.',
        'Son 4 saatlik kapanış, önceki 20 dönemin en yüksek fiyatını aşar.', 'Son 4 saatlik işlem hacmi, önceki 20 dönemin ortalamasının en az ' + nf(p.volMult) + ' katıdır.',
        'Veri, nakit ve risk denetimleri geçer.'], ['K17']) +
      step(3, 'IKA ne kadar alır', 'IKA üç sınırı hesaplar. Sonra bu sınırların en küçüğünü kullanır:', [
        'Koruyucu satış çalışırsa kayıp en çok portföyün %' + nf(p.tradeRisk) + ' kadarı olur.',
        'Coinin payı kendi üst sınırını geçmez. Yeni coinin sınırı %' + nf(p.newCoinCap) + ' olur. Hiçbir coinin sınırı %' + nf(p.maxCoin) + ' değerini geçemez.',
        'Alımdan sonra en az %' + nf(p.minCash) + ' nakit kalır.',
        'Ayrıca bir engel vardır. Açık işlemlerin toplam olası kaybı %' + nf(p.openRisk) + ' sınırını geçecekse IKA hiç almaz. Tutarı küçültmez.'], ['K17']) +
      step(4, 'IKA ne zaman satar', 'IKA üç durumda satar:', [
        'Koruyucu satış: Fiyat, oynaklığın ' + nf(p.atrMult) + ' katı kadar düşerse IKA satar. Mesafe %' + nf(p.maxStop) + ' sınırını geçerse IKA o alımı hiç yapmaz.',
        'Kârı koruma: Fiyat yükselince satış seviyesi de yükselir. Satış seviyesi aşağı inmez.',
        'Dönem bitişi: 4 saatlik kapanış önceki 10 dönemin en düşük fiyatının altına inerse IKA satar.']) +
      step(5, 'Portföyün sigortası', 'Bu kurallar bütün coinlerin üstündedir:', [
        'Portföy bir günde %' + nf(p.dayLoss) + ' kaybederse IKA o gün yeni alım yapmaz.', 'Portföy tepeden %' + nf(p.drawdown) + ' düşerse IKA her şeyi satar ve durur.',
        'Fiyat verisi ' + nf(p.quoteMax) + ' saniyeden eskiyse IKA yeni alım yapmaz.', 'Binance bir emre cevap vermezse IKA aynı emri tekrar göndermez. Önce emrin durumunu sorar.'], ['K04', 'K05']) +
    '</ol>' +
    '<div class="card"><div class="card-head"><h2>Gerçek paraya geçiş kapıları</h2><p class="small soft">Bütün kapılar geçilmeden gerçek paraya geçilmez. Onay bu kuralı kaldırmaz.</p></div><ul class="kv">' + gates + '</ul>' +
      '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="live">Gerçek paraya geçişi iste</button></div></div>';
}
function viewAyarlar() {""")
# Motoru durdur: açık işlem ya da bekleyen emir varken kapalı
rep("""      '<button type="button" class="btn btn-danger" data-act="sell-all">Hepsini sat ve durdur</button>';""",
"""      '<button type="button" class="btn btn-danger" data-act="sell-all">Hepsini sat ve durdur</button>' +
      '<button type="button" class="btn" data-act="stop-engine"' + (E.stopEngineBlock(s) ? ' disabled aria-describedby="stop-engine-why"' : '') + '>Motoru durdur</button>' +
      (E.stopEngineBlock(s) ? '<p class="small soft" id="stop-engine-why">"Motoru durdur" şu an kapalı. ' + esc(E.stopEngineBlock(s)) + '</p>' : '');""")
rep("""  'sell-all': () => sellAllDialog(),""", """  'sell-all': () => sellAllDialog(),
  'stop-engine': () => { const r = E.stopEngine(s); toast(r.msg); render(); },""")
# Kural listesinde kopyalama
rep("""  const editBtn = r => r.locked ? '' : '<button type="button" class="btn" data-act="rule-edit" data-arg="' + r.id + '">Düzenle</button>';""",
"""  const copyBtn = r => E.copyRuleDraft(s, r.id) ? '<button type="button" class="btn btn-quiet" data-act="rule-copy" data-arg="' + r.id + '">Kopyala<span class="sr-only"> ' + r.id + '</span></button>' : '';
  const editBtn = r => r.locked ? '' : '<span class="btn-row"><button type="button" class="btn" data-act="rule-edit" data-arg="' + r.id + '">Düzenle<span class="sr-only"> ' + r.id + '</span></button>' + copyBtn(r) + '</span>';""")
open(p,'w').write(t); print('gap ok')
