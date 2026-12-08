/* Acil durdur modülü. Üst çubuktaki "Durdur" düğmesi bu pencereyi açar.
   Üç seçenek vardır. Seçilemeyen seçeneğin nedeni seçeneğin altında yazar.
   Aynı üç iş "Durum" sayfasında ayrı düğmelerdir. Eski paneldeki gibi "Yeni alımı durdur" ve "Motoru durdur" hemen uygulanır.
   "Hepsini sat ve durdur" önce onay ister. */
import { Feature } from '../../core/registry.js';
import { esc, html } from '../../core/html.js';
import { nf1 } from '../../core/format.js';
import { dialogHead } from '../../services/dialog.js';
import * as ui from '../../ui/index.js';

export class AcilViewModel {
  constructor(model, choice) {
    const { E, s } = model, block = E.stopEngineBlock(s);
    const sellSum = s.coins.filter(c => c.value > 0 && (s.live ? c.trade : !c.pending)).reduce((a, c) => a + c.value, 0);
    this.choice = choice; this.block = block;
    this.items = [
      { key: 'entry', title: 'Yeni alımı durdur', text: 'IKA yeni coin almaz. Açık işlemler sürer. Koruyucu satış emirleri borsada kalır.' },
      { key: 'all', title: 'Hepsini sat ve durdur', text: (s.live ? 'IKA bütün açık işlemleri satar. Yeni alım durur. Freqtrade satışları izlemek için çalışmaya devam eder.' : 'IKA bütün coinleri satar. Sonra tamamen durur.') + ' Satılacak toplam ' + nf1(sellSum) + ' USDT.' + (s.live ? '' : ' Tahmini komisyon ' + nf1(sellSum * E.FEE) + ' USDT.') },
      { key: 'engine', title: 'Motoru durdur', text: block ? 'Şu an seçilemez. ' + block : 'IKA tamamen durur. Açık işlem yoktur.', disabled: !!block },
    ];
  }
}

const markup = vm => dialogHead(esc, 'Acil durdur', 'Ne yapılsın? Birini seçin.') +
  ui.ChoiceGroup({ act: 'acil-pick', items: vm.items, current: vm.choice, labelledBy: 'dlg-title' }) +
  ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close' }), ui.Button({ label: (vm.items.find(x => x.key === vm.choice) || vm.items[0]).title, act: 'acil-ok', variant: vm.choice === 'all' ? 'danger-soft' : 'primary' })] });

// "Durum" sayfasındaki acil düğmeler. IKA durduysa düğme yoktur. Yeniden başlatma düğmesi o zaman durum bölümündedir.
export function emergencyButtons(model) {
  const { E, s } = model, block = E.stopEngineBlock(s);
  if (s.halted || (s.live && s.ftState === 'stopped')) return '';
  const userStop = s.stops.some(x => x.src === 'user') || (s.live && s.bot !== 'running');
  return html`<p class="small soft">Bu düğmeler riski azaltır. IKA hemen uygular. "Hepsini sat ve durdur" önce onayınızı ister.</p>
${ui.ButtonRow({ items: [
    userStop ? null : ui.Button({ label: 'Yeni alımı durdur', act: 'acil-do', arg: 'entry' }),
    ui.Button({ label: 'Hepsini sat ve durdur', act: 'acil-do', arg: 'all', variant: 'danger-soft', dialog: true }),
    ui.Button({ label: 'Motoru durdur', act: 'acil-do', arg: 'engine', disabled: !!block, describedBy: block ? 'acil-motor-neden' : null })] })}
${block ? html`<p class="small soft" id="acil-motor-neden">"Motoru durdur" şu an kapalı. ${block}</p>` : ''}`;
}

const sellAllHtml = (vm, live) => dialogHead(esc, live ? 'Hepsi satılsın ve yeni alım dursun mu?' : 'Hepsi satılsın ve IKA dursun mu?', live ? 'Satış emirleri borsaya gerçek parayla gider. Bu iş geri alınamaz.' : 'Satış emirleri borsaya gider. Sonra IKA tamamen durur.') +
  html`<p>${vm.items.find(x => x.key === 'all').text}</p>` +
  ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close', autofocus: !!live }), ui.Button({ label: 'Hepsini sat ve durdur', act: 'acil-go', arg: 'all', variant: 'danger', autofocus: !live })] });

export class AcilFeature extends Feature {
  constructor() { super(); this.choice = 'entry'; }
  // Seçilen acil işi uygular. Pencere açıksa kapanır.
  apply(choice, ctx) {
    const { s, E } = ctx; let msg;
    if (choice === 'entry') { E.setBot(s, 'stopentry', 'Yeni alımı siz durdurdunuz.', 'user', 'user'); E.log(s, '-', 'Yeni alımlar durduruldu.', 'Siz'); msg = 'Yeni alım durdu. Açık işlemler sürüyor.'; }
    else if (choice === 'all') { E.sellAll(s); msg = 'Satış emirleri gönderildi. IKA durdu.'; }
    else msg = E.stopEngine(s).msg;
    ctx.dialog.close(); ctx.render(false); ctx.toast(msg);
  }
  actions() {
    const sel = ctx => ctx.dialog.el.querySelector('[aria-checked="true"]');
    return {
      acil: (a, el, ctx) => { this.choice = 'entry'; ctx.dialog.show(markup(new AcilViewModel(ctx.model, this.choice)), el); },
      'acil-pick': (a, el, ctx) => {
        if (a === 'engine' && ctx.E.stopEngineBlock(ctx.s)) { ctx.toast('"Motoru durdur" şu an seçilemez. Nedeni seçeneğin altında yazıyor.'); sel(ctx).focus(); return; }
        this.choice = a; ctx.dialog.show(markup(new AcilViewModel(ctx.model, this.choice))); sel(ctx).focus();
      },
      'acil-ok': (a, el, ctx) => this.apply(this.choice, ctx),
      // "Durum" sayfasındaki düğmeler.
      'acil-do': (a, el, ctx) => {
        if (a === 'all') { ctx.dialog.show(sellAllHtml(new AcilViewModel(ctx.model, 'all'), ctx.model.live), el); return; }
        if (a === 'engine' && ctx.E.stopEngineBlock(ctx.s)) { ctx.toast('"Motoru durdur" şu an seçilemez. ' + ctx.E.stopEngineBlock(ctx.s)); return; }
        this.apply(a, ctx);
      },
      'acil-go': (a, el, ctx) => this.apply('all', ctx),
    };
  }
}
