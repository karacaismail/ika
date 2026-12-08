/* Kararlar modülü: bekleyen ve verilen kararlar.
   Görünüm modeli her kararı düz veriye çevirir. Görünüm bu veriyi çizer. Denetleyici kararı motora iletir.
   Geniş ekranda bekleyen kararlar iki sütunlu ızgaradır. Verilen kararlar tablodur. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import * as ui from '../../ui/index.js';

export class KararlarViewModel {
  constructor(model, tab) {
    const { E, Y, s } = model;
    this.tab = tab;
    this.pending = s.queue.map(q => {
      const rule = E.ruleById(q.ruleId, s);
      return {
        id: q.id, coin: q.coin || '', title: q.title, body: q.body, ruleId: rule ? q.ruleId : '',
        meta: 'Saat ' + q.created + '. Kural ' + q.ruleId + ': ' + (rule ? rule.name + '. ' + model.ruleLevelName(rule) + '.' : 'Bu kural silindi.'),
        timeNote: model.decisionTimeNote(q),
        recheck: q.options.some(o => o.risk), hasTimeout: q.timeout != null && !model.live,
        // Güvenli seçenek önce yazılır. Seçeneğin sırası değişse de numarası değişmez.
        options: q.options.map((o, i) => ({ i, risk: !!o.risk, label: o.label, ...Y.optionKind(o) })).sort((a, b) => a.risk - b.risk),
      };
    });
    this.done = s.done.map((q, i) => ({ key: q.id || 'd' + i, title: q.title, result: q.result || '', time: q.created || '', rule: Y.ruleSentence(q.ruleId), by: q.by || '' }));
  }
}

const VARIANT = { 'btn-primary': 'primary', 'btn-danger': 'danger', 'btn-danger-soft': 'danger-soft', 'btn-quiet': 'quiet' };
const askCard = q => ui.Section({ id: 'q-' + q.id, title: q.title, cls: 'u-ask', body: html`
${q.coin ? ui.CoinName({ id: q.coin, text: q.coin }) : ''}<span class="small soft">${q.meta}</span>
<div class="t-ask-body"><p>${q.body}</p><p class="small soft">${q.timeNote}</p>${q.recheck ? html`<p class="small soft">Onay verdiğiniz anda kurallar yeniden denetlenir.</p>` : ''}</div>
<ul class="t-opts">${q.options.map(o => html`<li>${ui.Button({ label: o.label, act: 'karar', arg: q.id + '|' + o.i, variant: VARIANT[o.cls] || '', describedBy: 'on-' + q.id + '-' + o.i })}<span class="small opt-not ${o.risk ? 'is-risk' : 'is-safe'}" id="on-${q.id}-${o.i}">${o.note}</span></li>`)}</ul>
${q.ruleId ? ui.ButtonRow({ items: [ui.LinkButton({ label: 'Kural ' + q.ruleId + ' sayfasını aç', href: '#kural/' + q.ruleId, variant: 'quiet' })] }) : ''}` });
// Bu düğme yalnız örnek veride vardır. Gerçek karar kartında durmaz. Böylece okur düğmeyi bir seçenek sanmaz.
const denemeBolumu = vm => { const list = vm.pending.filter(q => q.hasTimeout); return !list.length ? '' : ui.Section({ id: 'kr-dene', title: 'Örnek veride deneme', body: html`<p class="small soft">Bu düğmeler yalnız örnek veride görünür. Düğme, kararın süresi dolmuş gibi davranır.</p><ul class="t-facts">${list.map(q => html`<li><span class="k">${q.title}</span>${ui.Button({ label: 'Süre dolmuş gibi dene', ariaLabel: 'Süre dolmuş gibi dene: ' + q.title, act: 'timeout', arg: q.id, variant: 'quiet' })}</li>`)}</ul>` }); };

function view(ctx, f) {
  const vm = new KararlarViewModel(ctx.model, f.tab);
  const tabs = ui.Segmented({ act: 'dec-tab', label: 'Kararları süz', current: vm.tab, items: [['bekleyen', 'Bekleyen (' + vm.pending.length + ')'], ['verilen', 'Verilen (' + vm.done.length + ')']] });
  let body;
  if (vm.tab === 'bekleyen') {
    body = vm.pending.length ? html`<div class="u-ask-grid">${vm.pending.map(askCard)}</div>${denemeBolumu(vm)}` : ui.Section({ body: html`<p>Şu an sizden beklenen karar yok.</p>` });
  } else {
    body = vm.done.length ? ui.DataTable({
      caption: 'Verilen kararlar', rows: vm.done, rowKey: d => d.key, rowHeader: 1,
      columns: [
        { label: 'Saat', cell: d => d.time },
        { label: 'Karar', cell: d => html`<span class="t-row-title">${d.title}</span>` },
        { label: 'Sonuç', cell: d => d.result },
        { label: 'Kural', cell: d => d.rule },
        { label: 'Karar veren', cell: d => d.by },
      ],
      card: d => html`<span class="t-row-title">${d.title}</span><span>${d.result}</span><span class="small soft">Saat ${d.time}. ${d.rule} Karar veren: ${d.by}.</span>`,
    }) : ui.Section({ body: html`<p>Henüz verilmiş karar yok.</p>` });
  }
  return html`${ui.PageHeader({ title: 'Kararlar' })}${tabs}${body}`;
}

export class KararlarFeature extends Feature {
  constructor() { super(); this.tab = 'bekleyen'; }
  reset() { this.tab = 'bekleyen'; }
  views() { return { kararlar: ctx => view(ctx, this) }; }
  actions() {
    return {
      'dec-tab': (a, el, ctx) => { this.tab = a; ctx.render(true); },
      karar: (a, el, ctx) => {
        const { s, E } = ctx, [id, i] = a.split('|'), q = s.queue.find(x => x.id === id); if (!q) return;
        const opt = q.options[Number(i)], msg = E.resolve(s, q, opt);
        ctx.render(false); ctx.focusHead(); ctx.toast(typeof msg === 'string' && msg ? msg : 'Kararınız uygulandı: ' + opt.label + '.');
      },
      timeout: (a, el, ctx) => {
        const { s, E } = ctx, q = s.queue.find(x => x.id === a); if (!q) return;
        E.resolve(s, q, E.safeOption(q), true); ctx.render(false); ctx.focusHead(); ctx.toast('Süre doldu. Güvenli seçenek uygulandı.');
      },
    };
  }
}
