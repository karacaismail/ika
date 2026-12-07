import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
# "Fiyat" bölümü: canlı fiyat grafiği ayrı dosyadadır (ika-grafik.js). Panel o dosyayı yalnız bu bölüm açılınca yükler.
p=H+'ui.js'; t=open(p).read()
def rep(a,b):
    global t
    assert t.count(a)==1, a[:80]; t=t.replace(a,b,1)
rep("""['coinler', 'Coinler'],""", """['coinler', 'Coinler'], ['fiyat', 'Fiyat'],""")
rep("""  akis: '<rect""", """  fiyat: '<path d="M6 3v3M6 13v4M14 3v5M14 15v2"/><rect x="4" y="6" width="4" height="7" rx="1"/><rect x="12" y="8" width="4" height="7" rx="1"/>',
  akis: '<rect""")
rep("""coinler: viewCoinler,""", """coinler: viewCoinler, fiyat: viewFiyat,""")
rep("""/* ---------- Çizim ---------- */""", """/* ---------- Canlı fiyat grafiği ----------
   Grafik ayrı bir dosyadır: ika-grafik.js. Bu dosya ika-panel.html ile aynı klasörde durur.
   Panel dosyayı yalnız bu bölüm ilk kez açılınca yükler. Bölümden çıkınca canlı bağlantı kapanır.
   Grafik Binance'in herkese açık fiyatını gösterir. Panelin motoru bu fiyatı kullanmaz. */
let grafikLoad = 'idle';      // idle, loading, ready, missing, broken
const grafikOpts = () => ({ coins: s.coins.map(c => c.id) });
function viewFiyat() {
  const why = grafikLoad === 'missing'
    ? '<p>"ika-grafik.js" dosyası bulunamadı. Dosya "ika-panel.html" ile aynı klasörde olmalı. Dosyayı aynı klasöre koyun.</p>'
    : '<p>"ika-grafik.js" dosyası yüklendi ama çalışmadı. Dosya bozuk ya da eski olabilir. Dosyayı yeniden kopyalayın.</p>';
  const msg = grafikLoad === 'missing' || grafikLoad === 'broken'
    ? '<div class="note-box" role="alert"><p><strong>Grafik açılamadı.</strong></p>' + why + '<div class="btn-row"><button type="button" class="btn" data-act="grafik-retry">Yeniden dene</button></div></div>'
    : '<p class="soft" role="status">Grafik yükleniyor.</p>';
  return pagehead('fiyat', 'Canlı fiyat', 'Coinin fiyatını mum grafiğinde görün. Her mum bir zaman dilimini gösterir. İçi boş mum, fiyatın o dilimde yükseldiğini gösterir. İçi dolu mum, fiyatın düştüğünü gösterir.') +
    '<div class="card"><div class="gr-mount" data-gr-mount>' + msg + '</div></div>' +
    '<p class="soft small gr-note">Grafik Binance\\'in herkese açık fiyatını gösterir. Panelin kuralları ve coin değerleri hâlâ örnek veriyle çalışır.</p>' +
    '<p class="soft small gr-note">Grafik <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a> ile çizilir. Copyright (c) 2025 TradingView, Inc. Apache 2.0 lisansı.</p>';
}
function ensureGrafik() {
  const el = $('[data-gr-mount]');
  if (!el || el.dataset.mounted) return;
  if (globalThis.IkaGrafik) {
    try { el.innerHTML = ''; el.dataset.mounted = '1'; globalThis.IkaGrafik.mount(el, grafikOpts()); }
    catch (e) { delete el.dataset.mounted; grafikLoad = 'broken'; if (view === 'fiyat') { $('[data-view="fiyat"]').innerHTML = viewFiyat(); } }
    return;
  }
  if (grafikLoad !== 'idle') return;
  grafikLoad = 'loading';
  const sc = document.createElement('script');
  sc.src = 'ika-grafik.js';
  sc.onload = () => { grafikLoad = globalThis.IkaGrafik ? 'ready' : 'broken'; if (view === 'fiyat') render(); };
  sc.onerror = () => { grafikLoad = 'missing'; sc.remove(); if (view === 'fiyat') render(); };
  document.head.appendChild(sc);
}

/* ---------- Çizim ---------- */""")
rep("""    sec.hidden = k !== view;
    if (k !== view) continue;""", """    sec.hidden = k !== view;
    if (k === 'fiyat' && k !== view && globalThis.IkaGrafik && sec.querySelector('[data-gr-mount][data-mounted]')) globalThis.IkaGrafik.pause();
    if (k !== view) continue;""")
rep("""    if (k === 'editor') ensureEditor();""", """    if (k === 'editor') ensureEditor();
    if (k === 'fiyat') ensureGrafik();""")
rep("""    sec.innerHTML = VIEW_FN[k]();""", """    if (k === 'fiyat' && sec.querySelector('[data-gr-mount][data-mounted]')) { globalThis.IkaGrafik.refresh(grafikOpts()); continue; }
    sec.innerHTML = VIEW_FN[k]();""")
rep("""  'editor-retry': () => { editorLoad = 'idle'; render(); },""", """  'editor-retry': () => { editorLoad = 'idle'; render(); },
  'grafik-retry': () => { grafikLoad = 'idle'; render(); },""")
open(p,'w').write(t); print('fiyat ok')
s=H+'shell.html'; h=open(s).read()
a='<section class="view" data-view="emirler"'
if 'data-view="fiyat"' not in h:
    assert h.count(a)==1; h=h.replace(a,'<section class="view" data-view="fiyat" aria-labelledby="h-fiyat" hidden></section>\n      '+a,1); open(s,'w').write(h)
