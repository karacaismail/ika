/* Uygulamanın giriş noktası. Parçalar yalnız burada birleşir.
   Sıra şöyledir:
   1. Model kurulur. Model kural motorunu sarar.
   2. Servisler kurulur: pencere, bildirim, paket yükleyici, ekran genişliği.
   3. Modüller kayda yazılır. Her modül kendi ekranını ve işini getirir.
   4. Denetleyici başlar ve ilk ekranı çizer. */
import { Store } from './core/store.js';
import { Viewport } from './core/viewport.js';
import { Feature, FeatureRegistry } from './core/registry.js';
import { App } from './core/app.js';
import { IkaModel } from './domain/ika-model.js';
import { LIVE_STORE } from './domain/live-store.js';
import { esc } from './core/html.js';
import { dialogHead } from './services/dialog.js';
import * as ui from './ui/index.js';
import { DialogService } from './services/dialog.js';
import { ToastService } from './services/toast.js';
import { PackLoader } from './services/packs.js';
import { FreqtradeClient } from './services/freqtrade.js';
import { OzetFeature } from './features/ozet/index.js';
import { BaglantiFeature } from './features/baglanti/index.js';
import { installFocusMode, focusHead } from './services/focus.js';
import { installPullRefresh } from './services/cek-yenile.js';
import { installTabs } from './services/sekme.js';
import { Shell } from './features/shell/shell.js';
import { DurumFeature } from './features/durum/index.js';
import { KararlarFeature } from './features/kararlar/index.js';
import { CoinlerFeature } from './features/coinler/index.js';
import { KurallarFeature } from './features/kurallar/index.js';
import { EditorlerFeature } from './features/editorler/index.js';
import { DigerFeature } from './features/diger/index.js';
import { GecmisFeature } from './features/gecmis/index.js';
import { AyarlarFeature } from './features/ayarlar/index.js';
import { DenemeFeature } from './features/deneme/index.js';
import { RehberFeature } from './features/rehber/index.js';
import { AcilFeature } from './features/acil/index.js';
import { VakalarFeature } from './features/vakalar/index.js';

const doc = document, $ = q => doc.querySelector(q);
const storage = (() => { try { return localStorage; } catch (e) { return null; } })();
// Bu tarayıcı daha önce bir işlem sunucusuna bağlandıysa canlı kayıt vardır.
const hasLiveRecord = () => { try { for (let i = 0; i < storage.length; i++) if (String(storage.key(i)).startsWith(LIVE_STORE + ':')) return true; } catch (e) { /* kayıt okunamıyor */ } return false; };

// Sayfa açılırken bildirim alanı henüz hazır değildir. Bu yüzden kayıt bildirimi bir adım sonra gösterilir.
let toast = null;
const model = new IkaModel({ engine: globalThis.IkaEngine, helpers: globalThis.IkaTaslakYardim, storage, notify: m => setTimeout(() => toast && toast.show(m)) });
// Bir iş gönderilirken başka sekmenin kaydı alınmaz. Kayıt iş bitince okunur.
// Canlıda eski kuralla iş yapılmaz. Kurallar başka sekmede değiştiyse sayfa yenilenir ve yeni kuralları okur.
addEventListener('storage', e => { if (model.otherTab(e) && model.live && !baglanti.working) { location.reload(); return; } if (!baglanti.working && model.otherLive(e)) app.refresh(); });

const store = new Store(model);
const viewport = new Viewport();
const dialog = new DialogService($('#dlg'), { focusHead });
toast = new ToastService($('[data-toast]'), dialog);
const packs = new PackLoader({ onChange: () => store.commit(null, { keepFocus: true }) });

const baglanti = new BaglantiFeature(new FreqtradeClient({ storage }));
const ozet = new OzetFeature();
const coinler = new CoinlerFeature(), editorler = new EditorlerFeature(), ayarlar = new AyarlarFeature(model), rehber = new RehberFeature();
const registry = new FeatureRegistry();
[new DurumFeature(), new KararlarFeature(), coinler, new KurallarFeature(), editorler, new DigerFeature(),
  new GecmisFeature(), ayarlar, new DenemeFeature(), rehber, new AcilFeature(), new VakalarFeature({ gonder: (id, ad, veri) => baglanti.vaka(id, ad, veri) }), baglanti, ozet].forEach(f => registry.register(f));

const app = new App({ model, store, registry, viewport, dialog, toast, packs, shell: new Shell(doc), routes: { parse: h => model.Y.route(h) } });
app.ctx.conn = () => baglanti.state();
coinler.install(app); editorler.install(app); ayarlar.install(app); rehber.install(app); baglanti.install(app); ozet.install(app); installTabs(app);

/* Birden çok modülü ilgilendiren işler. */
class OrtakFeature extends Feature {
  actions() {
    return {
      ...editorler.editorActions(),
      'dlg-close': () => dialog.close(),
      'pack-retry': (a, el, ctx) => {
        packs.setState(a, 'idle');
        if (a === 'grafik') coinler.retry();
        if (a === 'editor' && ctx.route.view === 'kural') editorler.retry(); else ctx.render(true);
        focusHead();
      },
      'reset-demo': (a, el, ctx) => {
        // Kurallar canlı bağlantıda da kullanılır. Canlı kayıt varsa panel kuralları sormadan silmez.
        if (!a && hasLiveRecord()) {
          ctx.dialog.show(dialogHead(esc, 'Kurallar da silinsin mi?', 'Bu tarayıcıda canlı bağlantı kaydı var. Kurallarınız canlı bağlantıda da kullanılır.') +
            ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close', autofocus: true }), ui.Button({ label: 'Kuralları koru, örneği baştan başlat', act: 'reset-demo', arg: 'koru', variant: 'primary' }), ui.Button({ label: 'Kuralları da sil', act: 'reset-demo', arg: 'sil', variant: 'danger' })] }), el);
          return;
        }
        ctx.dialog.close();
        if (a === 'koru') model.resetKeep(); else model.reset();
        registry.reset();
        ctx.render(false); focusHead(); ctx.toast(a === 'koru' ? 'Örnek baştan başladı. Kurallarınız duruyor.' : 'Örnek baştan başladı.');
      },
    };
  }
}
registry.register(new OrtakFeature());

/* Örnek saat. Fiyat verisinin yaşı her saniye ilerler. Yalnız o yazı değişir. Sayfa yeniden çizilmez. */
setInterval(() => {
  const s = model.s;
  if (s.quoteAge == null) return;
  // Canlı bağlantıda yaş son okumadan sayılır. Okuma gecikirse satır sorun gösterir.
  if (s.live) { s.quoteAge++; if (s.quoteAge === s.params.quoteMax + 1) { app.refresh(); return; } }
  else { if (s.quoteAge > s.params.quoteMax) return; s.quoteAge = s.quoteAge >= 4 ? 1 : s.quoteAge + 1; }
  const el = $('[data-age]'); if (el) el.textContent = model.Y.healthRows(s).find(h => h.label === 'Fiyat verisi').value;
}, 1000);

/* Üst ve alt çubuğun gerçek yüksekliği ölçülür. Yazı büyüyünce de odaktaki alan çubukların altında kalmaz. */
const root = doc.documentElement;
const measureBars = () => { root.style.setProperty('--t-top-h', $('.t-top').offsetHeight + 'px'); root.style.setProperty('--t-tabs-h', (getComputedStyle($('.t-tabs')).position === 'fixed' ? $('.t-tabs').offsetHeight : 0) + 'px'); };
if ('ResizeObserver' in window) { new ResizeObserver(measureBars).observe($('.t-tabs')); new ResizeObserver(measureBars).observe($('.t-top')); }
addEventListener('resize', measureBars); measureBars();

installFocusMode(doc);
installPullRefresh(doc);
app.start();
