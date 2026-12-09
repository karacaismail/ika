/* Kararlar modülü: bekleyen ve verilen kararlar.
   Görünüm modeli her kararı düz veriye çevirir. Görünüm bu veriyi çizer. Denetleyici kararı motora iletir.
   Geniş ekranda bekleyen kararlar iki sütunlu ızgaradır. Verilen kararlar tablodur. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import * as ui from '../../ui/index.js';
import { optionsNote } from '../../domain/ika-model.js';

export class KararlarViewModel {
  constructor(model, tab) {
    const { E, Y, s } = model;
    this.tab = tab;
    this.pending = s.queue.map(q => {
      const rule = E.ruleById(q.ruleId, s);
      return {
        id: q.id, coin: q.coin || '', title: q.title, body: q.body, ruleId: rule ? q.ruleId : '',
        time: 'Saat ' + q.created,
        ruleText: q.ruleId + ': ' + (rule ? rule.name : 'Bu kural silindi.'), level: rule ? model.ruleLevelName(rule) : '',
        optNote: optionsNote(q.options),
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
/* Karar kartı sadedir: soru, açıklama, seçenekler ve tek risk cümlesi.
   Süre gerçekten işliyorsa süre cümlesi kartta görünür. Öbür bilgi "Kararın ayrıntıları" bölümündedir. */
const facts = q => ui.FactList({ items: [
  ['Kural', q.ruleId ? html`<a href="#kural/${q.ruleId}">${q.ruleText}</a>` : q.ruleText],
  ...(q.level ? [['Karar düzeyi', q.level]] : []),
  ['Sorulduğu zaman', q.time],
  // Süre işliyorsa süre cümlesi kartın kendisinde yazar. Aynı cümle burada yinelenmez.
  ...(q.hasTimeout ? [] : [['Süre', q.timeNote]]),
  ...(q.recheck ? [['Onaydan sonra', 'Onay verdiğiniz anda kurallar yeniden denetlenir.']] : []),
] });
// Geniş ekranda yer vardır. Ayrıntılar kartın sağ sütununda açık durur. Telefonda ayrıntılar kapalı bir gruptur.
const askCard = (q, wide) => ui.Section({ id: 'q-' + q.id, title: q.title, cls: 'u-ask', body: html`<div class="u-ask-ic"><div class="u-ask-sol">
${q.coin ? ui.CoinName({ id: q.coin, text: q.coin }) : ''}
<p class="u-ask-yazi">${q.body}</p>
${q.hasTimeout ? html`<p class="small soft">${q.timeNote}</p>` : ''}
<ul class="t-opts">${q.options.map(o => html`<li>${ui.Button({ label: o.label, act: 'karar', arg: q.id + '|' + o.i, variant: VARIANT[o.cls] || '', describedBy: 'on-' + q.id })}</li>`)}</ul>
<p class="small soft" id="on-${q.id}">${q.optNote}</p></div>
${wide ? html`<div class="u-ask-sag"><h3>Kararın ayrıntıları</h3>${facts(q)}</div>` : ui.Disclosure({ group: 'karar-' + q.id, title: 'Kararın ayrıntıları', body: facts(q) })}</div>` });
// Bu düğme yalnız örnek veride vardır. Gerçek karar kartında durmaz. Böylece okur düğmeyi bir seçenek sanmaz.
const denemeBolumu = vm => { const list = vm.pending.filter(q => q.hasTimeout); return !list.length ? '' : ui.Section({ id: 'kr-dene', title: 'Örnek veride deneme', body: html`<p class="small soft">Bu düğmeler yalnız örnek veride görünür. Düğme, kararın süresi dolmuş gibi davranır.</p><ul class="u-dene">${list.map(q => html`<li><span>${q.title}</span>${ui.Button({ label: 'Süre dolmuş gibi dene', ariaLabel: 'Süre dolmuş gibi dene: ' + q.title, act: 'timeout', arg: q.id })}</li>`)}</ul>` }); };

function view(ctx, f) {
  const vm = new KararlarViewModel(ctx.model, f.tab);
  const tabs = ui.Segmented({ act: 'dec-tab', label: 'Kararları süz', current: vm.tab, items: [['bekleyen', 'Bekleyen (' + vm.pending.length + ')'], ['verilen', 'Verilen (' + vm.done.length + ')']] });
  let body;
  if (vm.tab === 'bekleyen') {
    body = vm.pending.length ? html`<div class="u-ask-grid">${vm.pending.map(q => askCard(q, ctx.wide))}</div>${denemeBolumu(vm)}` : ui.Section({ body: html`<p>Şu an sizden beklenen karar yok.</p>` });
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
