/* Durum modülü: ekran ve işler. İşler yeni alımı yeniden açar ya da IKA'yı yeniden başlatmayı sorar.
   Bugünkü paneldeki korumalar aynen uygulanır. */
import { Feature } from '../../core/registry.js';
import { durumView } from './durum-view.js';

export class DurumFeature extends Feature {
  views() { return { durum: durumView }; }
  actions() {
    return {
      // Kart kararı gösterir. Odak sayfadaki ilk karar düğmesine gider.
      'durum-odak': (a) => { const sec = document.querySelector('main section[aria-labelledby="' + a + '"]'), b = sec && (sec.querySelector('[data-act="karar"]') || sec.querySelector('h2')); if (b) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); } },
      resume: (a, el, ctx) => {
        const { s, E, Y } = ctx;
        // IKA durduysa yeniden başlatma sorusu K05 ile sorulur.
        if (s.halted) {
          if (!s.queue.some(q => q.options.some(o => o.act === 'resume_halt')))
            E.ask(s, 'K05', 'IKA yeniden başlatılsın mı?', 'IKA durdu. Yeniden başlatma riski yeniden açar. Bu kararı yalnız siz verirsiniz.', [{ label: 'Yeniden başlat', act: 'resume_halt', risk: true }, { label: 'Durmuş kalsın', act: 'noop' }]);
          ctx.navigate('#kararlar'); return;
        }
        if (s.stops.some(x => x.src === 'loss')) { ctx.toast('Günlük kayıp sınırı dolu. Yeni alım yarın açılır.'); return; }
        if (s.queue.some(q => q.options.some(o => o.act === 'resume_entry'))) { ctx.toast('Önce bekleyen kararı verin. Kararlar bölümüne bakın.'); return; }
        const why = Y.userRiskBlock(s); if (why) { ctx.toast(why); return; }
        E.clearStops(s, x => x.src === 'user'); E.log(s, '-', 'Yeni alımı siz açtınız.', 'Siz'); ctx.render(true); ctx.toast('Yeni alım açıldı.');
      },
    };
  }
}
