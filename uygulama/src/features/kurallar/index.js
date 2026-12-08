/* Kurallar modülü: kural listesi, kural sayfası ve yeni kural ekranı.
   Kuralı düzenleme işleri "editorler" modülündedir. Bu modül yalnız düğmeyi çizer.
   Geniş ekranda liste tablodur. Üstte düzey kartları ve son değerlendirme durur. Hızlı kural formu "Yeni kural" sayfasındadır.
   Kuralın işleri geniş ekranda satırdadır. Telefonda "İşlemler" penceresindedir. Kural sayfası iki sütundur. */
import { Feature } from '../../core/registry.js';
import { html, esc } from '../../core/html.js';
import { dialogHead } from '../../services/dialog.js';
import { nf1, timeText } from '../../core/format.js';
import { LIVE_TIME_NOTE } from '../../domain/ika-model.js';
import * as ui from '../../ui/index.js';
import { DurumViewModel } from '../durum/durum-viewmodel.js';

export class KurallarViewModel {
  // who: karar sahibine göre süzgeç. level: düzey kartından seçilen düzey. Boşsa bütün düzeyler gösterilir.
  constructor(model, who, level = '') {
    const { E, Y, s } = model, all = E.allRules(s);
    this.who = who; this.level = level; this.version = s.rulesVersion;
    this.levels = E.LEVEL_ORDER.map(k => ({ key: String(k), level: k, name: model.levelName(k), text: E.LEVELS[k].text, count: all.filter(x => E.ruleEnabled(s, x) && E.effLevel(s, x) === k).length }));
    this.rows = Y.filterRules(all, who).filter(x => level === '' || String(E.effLevel(s, x)) === level).map(x => {
      const t = E.ruleTimeout(s, x);
      return {
        id: x.id, name: x.name, level: E.effLevel(s, x), levelText: model.ruleLevelName(x), enabled: E.ruleEnabled(s, x),
        events: x.events.map(e => model.eventName(e)).join(', '), notes: Y.ruleNotes(s, x),
        cond: model.conditionText(x), action: x.action || 'Bu kural iş yapmaz. Yalnız engel olur.',
        state: E.ruleEnabled(s, x) ? 'Kural açık.' : 'Kural kapalı.',
        noAnswer: t != null ? (model.live ? LIVE_TIME_NOTE : 'Yanıt gelmezse ' + timeText(t) + ' sonra güvenli seçenek uygulanır.') : '',
        locked: !!x.locked, canCopy: !!E.copyRuleDraft(s, x.id),
      };
    });
    this.live = !!model.live;
    // Son değerlendirme: en son gelen olayın kısa sonucu.
    const r = s.lastEval;
    this.last = r ? { ev: model.eventName(r.ev), message: r.message || '', count: r.trace.length,
      winText: r.win ? 'IKA "' + (E.ruleById(r.win, s) || { name: r.win }).name + '" kuralını seçti.' : 'Hiçbir kural seçilmedi.' } : null;
  }
}

export class KuralViewModel {
  constructor(model, id) {
    const { E, Y, s } = model, x = E.ruleById(id, s);
    this.found = !!x; if (!x) return;
    const tree = E.ruleUserTree(s, x, x.events[0]), leaves = !tree ? [] : tree.all ? tree.all : tree.any ? tree.any : [tree];
    const links = Y.ruleLinks(s, x), level = E.effLevel(s, x), t = E.ruleTimeout(s, x);
    Object.assign(this, {
      id: x.id, name: x.name, locked: !!x.locked, level, levelText: model.ruleLevelName(x), state: E.ruleEnabled(s, x) ? 'Kural açık.' : 'Kural kapalı.',
      timeout: t != null ? (model.live ? LIVE_TIME_NOTE : 'Karar süresi ' + timeText(t) + '. Süre dolarsa IKA güvenli seçeneği uygular.') : '',
      notes: Y.ruleNotes(s, x), events: x.events.map(e => model.eventName(e)),
      joiner: tree && tree.any ? 'Şu koşullardan biri yeterlidir:' : leaves.length > 1 ? 'Şu koşulların hepsi gerekir:' : 'Şu koşul gerekir:',
      leaves: leaves.map(n => n.field || n.ref ? E.leafText(n, s.params, s) : 'Birden çok koşul. Ayrıntı editördedir.'),
      parts: links.parts, uses: links.uses, usedBy: links.usedBy,
      noAnswer: x.custom && level === 2 && model.live ? LIVE_TIME_NOTE : x.custom && level === 2 ? 'Yanıt gelmezse ' + (x.timeoutAct === 'skip' ? 'iş yapılmaz.' : 'iş yapılır.') : '',
      action: x.action || '', safe: x.safe || '',
      params: Y.paramsOf(tree).map(k => E.PARAM_BY_KEY[k]).filter(Boolean).map(d => ({ key: d.key, text: d.label + ': ' + (d.unit === '%' ? 'yüzde ' + nf1(s.params[d.key]) : nf1(s.params[d.key]) + ' ' + d.unit) + '.' })),
      canCopy: !!E.copyRuleDraft(s, x.id),
    });
  }
}

const ruleLinks = ids => ids.map((id, i) => html`${i ? ', ' : ''}<a href="#kural/${id}">${id}</a>`);

// Kuralın üç işi. Geniş ekranda satırda durur. Telefonda "İşlemler" penceresinde durur.
const LIVE_RULE_NOTE = 'Kural değişikliği gerçek olaylarda geçerli olur. Riski artıran değişiklik son onayınızı ister. Canlı bağlantıda karar süresi işlemez.';
const ruleButtons = r => [
  r.locked ? null : ui.Button({ label: 'Pencerede düzenle', act: 'rule-dialog', arg: r.id, dialog: true }),
  r.locked ? null : ui.Button({ label: 'Editörde düzenle', act: 'edit-visual', arg: r.id, dialog: true }),
  r.canCopy ? ui.Button({ label: 'Kopyasını oluştur', act: 'rule-copy', arg: r.id, dialog: true }) : null];
const ruleOps = r => { const b = ruleButtons(r).filter(Boolean); return b.length ? html`<div class="u-row-acts" role="group" aria-label="${r.id} işleri">${b}</div>` : html`<span class="small soft">Bu kural değiştirilemez.</span>`; };

// Kuralın ayarı bir sınırsa sayfa bugünkü değeri de gösterir. Böylece okur sınıra ne kadar kaldığını görür.
const OLCU = { dayLoss: 'kayip', drawdown: 'dusus', openRisk: 'risk' };
const olcu = (model, key) => { const m = OLCU[key] && new DurumViewModel(model).money.measures.find(x => x.key === OLCU[key]); return m ? html`<div data-kural-olcu>${ui.Measure({ ...m, label: 'Şu anki değer', note: '' })}</div>` : ''; };

// Kilitli ve kopyalanamayan kuralda yapılacak iş yoktur. Geniş ekranda düğme çizilmez. Telefonda pencere kuralın sayfasına götürür.
const ruleMenuBtn = (r, phone) => !phone && !ruleButtons(r).some(Boolean) ? html`<span class="small soft">Bu kural değiştirilemez.</span>`
  : html`<div class="u-row-acts">${ui.Button({ label: 'İşlemler', ariaLabel: 'İşlemler: ' + r.id + ' ' + r.name, act: 'rule-menu', arg: r.id, variant: 'quiet', dialog: true })}</div>`;

function levelCards(vm) {
  return html`<p class="small soft">Düzey, kararı kimin vereceğini söyler. Bir düzeye basın. Liste o düzeyi gösterir.</p>
<ul class="u-level-cards">${vm.levels.map(l => html`<li><button type="button" class="u-level-card" data-act="rule-level" data-arg="${l.key}" aria-pressed="${String(vm.level === l.key)}"><span class="u-level-top"><span class="u-level-ad lv${l.level}">${l.name}</span><span class="u-level-sayi" aria-hidden="true">${l.count}</span></span><span class="small soft">${l.text}</span><span class="sr-only">Bu düzeyde ${l.count} açık kural var.</span>${vm.level === l.key ? html`<span class="small u-level-on">Liste bu düzeyi gösteriyor.</span>` : ''}</button></li>`)}</ul>`;
}
const lastBody = vm => vm.last
  ? html`<p><strong>${vm.last.ev}.</strong></p><p>${vm.last.message}</p><p class="small soft">Bu olayı ${vm.last.count} kural denetledi. ${vm.last.winText}</p>${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Kararın adımlarını gör', href: '#deneme' })] })}`
  : html`<p>Henüz olay yok. IKA her kuralı nasıl denetledi, burada görünür.</p>${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Bir olay dene', href: '#deneme' })] })}`;

function menuHtml(model, id) {
  const vm = new KurallarViewModel(model, 'hepsi'), r = vm.rows.find(x => x.id === id);
  return dialogHead(esc, r.id + ' ' + r.name, 'Ne yapmak istiyorsunuz?') +
    // Pencere tek sütunlu bir listedir. Bütün işler aynı genişlikte ve aynı ağırlıktadır. "Vazgeç" ayrı durur.
    html`<div class="u-menu">${ruleButtons(r)}${ui.LinkButton({ label: 'Kuralın sayfasını aç', href: '#kural/' + encodeURIComponent(r.id), act: 'dlg-close' })}</div><div class="u-menu u-menu-son">${ui.Button({ label: 'Vazgeç', act: 'dlg-close', variant: 'quiet' })}</div>`;
}

function listView(ctx, f) {
  const vm = new KurallarViewModel(ctx.model, f.who, f.level), wide = ctx.wide;
  const table = ui.DataTable({
    caption: 'Kural listesi', rows: vm.rows, rowKey: r => r.id, href: r => '#kural/' + encodeURIComponent(r.id),
    empty: 'Bu süzgeçte kural yok.',
    columns: [
      // Notlar kural adının altında durur. Böylece tablo 1280 pikselde sığar.
      { label: 'Kural', size: 'name', cell: r => html`<span class="u-cell-stack"><span class="t-row-title">${r.id} ${r.name}</span>${r.notes.map(t => html`<span class="small soft">${t}</span>`)}<span class="small soft">${r.state}</span></span>` },
      { label: 'Kim karar verir', size: 'duzey', cell: r => html`<span class="u-cell-stack">${ui.LevelTag({ level: r.level, text: r.levelText })}${r.noAnswer ? html`<span class="small soft">${r.noAnswer}</span>` : ''}</span>` },
      { label: 'Olay ve koşul', size: 'text', cell: r => html`<span class="u-cell-stack"><span>${r.events}</span><span class="small soft">${r.cond}</span></span>` },
      { label: 'IKA ne yapar', size: 'text', cell: r => html`<span class="small">${r.action}</span>` },
      // Satırda tek düğme vardır. Kilitli kuralda düğme yerine kısa bir not durur.
      { label: 'İşlem', cell: r => ruleMenuBtn(r) },
    ],
    // Kart kısadır: kimlik, karar sahibi, durum ve IKA'nın işi. Olay ve koşul kuralın sayfasındadır. Böylece 23 kural telefonda taranabilir.
    card: r => ui.rowCard(html`<span class="d-kimlik">${r.id}</span> ${r.name}`, html`<span class="d-line">${ui.LevelTag({ level: r.level, text: r.levelText })}${r.state === 'Kural açık.' ? '' : html`<span>${r.state}</span>`}</span><span class="d-is">IKA ne yapar: ${r.action}</span>${r.notes.map(t => html`<span>${t}</span>`)}`),
    actions: r => ruleMenuBtn(r, true),
  });
  const filter = ui.Segmented({ act: 'rule-who', label: 'Kuralları karar sahibine göre süz', current: vm.who, items: [['hepsi', 'Hepsi'], ['size', 'Size soranlar'], ['ika', "IKA'nın işleri"]] });
  const count = html`<p class="small soft">${vm.rows.length} kural gösteriliyor. Kural sürümü ${vm.version}.${vm.level !== '' ? html` Yalnız seçili düzey gösteriliyor.` : ''}</p>${vm.level !== '' ? ui.ButtonRow({ items: [ui.Button({ label: 'Bütün düzeyleri göster', act: 'rule-level-clear', variant: 'quiet' })] }) : ''}
<p class="small soft">Kurallarınız bu tarayıcıda saklanır. Sayfayı yenileseniz de kurallar kalır.</p>${vm.live ? html`<p class="small soft">${LIVE_RULE_NOTE}</p>` : ''}`;
  const add = ui.LinkButton({ label: 'Yeni kural', href: '#editor/yeni', variant: 'primary' });
  if (!wide) {
    return html`${ui.PageHeader({ title: 'Kurallar' })}${ui.ButtonRow({ items: [add] })}
${ctx.packs.note('editor')}${ui.Disclosure({ group: 'duzey', title: 'Karar düzeyleri', body: levelCards(vm) })}${ui.Disclosure({ group: 'son', title: 'Son değerlendirme', body: lastBody(vm) })}
${filter}${count}${table}`;
  }
  return html`${ui.PageHeader({ title: 'Kurallar', aside: add, lead: html`<p class="soft">Olay gelir. Kural koşulu denetler. Kural işi IKA'ya ya da size verir.</p>` })}
<section class="u-band" data-group="duzey" aria-labelledby="kl0"><h2 id="kl0" class="sr-only">Karar düzeyleri</h2>${levelCards(vm)}</section>
${ctx.packs.note('editor')}<section class="t-block u-son" data-group="son" aria-labelledby="kl1"><div class="u-son-yazi"><h2 id="kl1" tabindex="-1">Son değerlendirme</h2>${vm.last ? html`<p><strong>${vm.last.ev}.</strong> ${vm.last.message}</p><p class="small soft">Bu olayı ${vm.last.count} kural denetledi. ${vm.last.winText}</p>` : html`<p>Henüz olay yok. IKA her kuralı nasıl denetledi, burada görünür.</p>`}</div>${ui.LinkButton({ label: vm.last ? 'Kararın adımlarını gör' : 'Bir olay dene', href: '#deneme' })}</section>
${ui.Section({ id: 'kl2', title: 'Kural listesi', cls: 'u-flush', body: html`<div class="u-table-tools">${filter}${count}</div>${table}` })}`;
}

function ruleView(ctx, id) {
  const vm = new KuralViewModel(ctx.model, id), back = ['kurallar', 'Kurallar'];
  if (!vm.found) return html`${ui.PageHeader({ title: 'Kural bulunamadı', back })}<p>Bu kural yok.</p>`;
  const who = ui.Section({ id: 'k1', title: 'Kim karar verir?', body: html`<p>${vm.levelText}.</p>${vm.timeout ? html`<p>${vm.timeout}</p>` : ''}${vm.notes.map(t => html`<p class="small soft">${t}</p>`)}${vm.locked ? html`<p class="small soft">Bu kural değiştirilemez.</p>` : ''}` });
  const events = ui.Section({ id: 'k0', title: 'Hangi olayda çalışır?', body: html`<ul>${vm.events.map(e => html`<li>${e}</li>`)}</ul>` });
  const when = vm.leaves.length ? ui.Section({ id: 'k2', title: 'Ne zaman çalışır?', body: html`<p>${vm.joiner}</p><ul>${vm.leaves.map(t => html`<li>${t}</li>`)}</ul>` }) : '';
  // Bu bölüm yalnız söyleyecek bir şey varsa çizilir. Boş bilgi okuru yorar.
  const shape = vm.uses.length || vm.usedBy.length || vm.noAnswer ? ui.Section({ id: 'k5', title: 'Başka kurallarla bağı', body: html`
${vm.uses.length ? html`<p>Bu kural şu kuralların koşulunu kullanıyor: ${ruleLinks(vm.uses)}.</p>` : ''}
${vm.usedBy.length ? html`<p>Şu kurallar bu kuralı kullanıyor: ${ruleLinks(vm.usedBy)}. Bu yüzden bu kural silinemez.</p>` : ''}${vm.noAnswer ? html`<p>${vm.noAnswer}</p>` : ''}` }) : '';
  const does = ui.Section({ id: 'k3', title: 'Ne yapar?', body: html`<p>${vm.action}</p>${vm.safe ? html`<p class="small soft">Güvenli seçenek: ${vm.safe}</p>` : ''}` });
  const params = vm.params.length ? ui.Section({ id: 'k4', title: 'Kullandığı ayar', body: vm.params.map(p => html`<p>${p.text}</p>${olcu(ctx.model, p.key)}${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Bu ayarı değiştir', href: '#ayarlar', act: 'focus-param', arg: p.key })] })}`) }) : '';
  const edit = html`${ctx.model.live && !vm.locked ? html`<p class="small soft">${LIVE_RULE_NOTE}</p>` : ''}${vm.locked ? '' : html`${ui.ButtonRow({ items: [ui.Button({ label: 'Editörde düzenle', act: 'edit-visual', arg: vm.id, variant: 'primary', dialog: true }), ui.Button({ label: 'Pencerede düzenle', act: 'rule-dialog', arg: vm.id, variant: 'quiet', dialog: true })] })}<p class="small soft">Editör kuralı şema olarak gösterir. Pencere kısa bir formdur. İkisi aynı kuralı değiştirir.</p>${ctx.packs.note('editor')}`}
${vm.canCopy ? ui.ButtonRow({ items: [ui.Button({ label: 'Kopyasını oluştur', act: 'rule-copy', arg: vm.id, variant: 'quiet', dialog: true })] }) : ''}`;
  const head = ui.PageHeader({ title: vm.name, back, lead: html`<p class="soft">Kural ${vm.id}. ${vm.state} ${ui.LevelTag({ level: vm.level, text: vm.levelText })}</p>` });
  if (!ctx.wide) return html`${head}${who}${events}${when}${shape}${does}${params}${edit}`;
  return html`${head}${edit}${ui.Grid({ kind: 'half', items: [[who, when, does], [events, shape, params]] })}`;
}

function editorView(ctx, id) {
  // "#editor/K04" gibi eski adresler kural sayfasına gider. Kilitli ya da olmayan kural burada kalır.
  const back = ['kurallar', 'Kurallar'];
  if (id !== 'yeni') return html`${ui.PageHeader({ title: 'Kuralı düzenle', back })}${ui.Section({ body: html`<p>${ctx.model.rule(id) ? 'Bu kural kilitlidir. Bu kural değiştirilemez.' : 'Bu kural bulunamadı.'}</p>` })}`;
  return html`${ui.PageHeader({ title: 'Yeni kural', back })}<div data-ed-slot></div>${ctx.packs.note('editor')}`;
}

export class KurallarFeature extends Feature {
  constructor() { super(); this.who = 'hepsi'; this.level = ''; }
  reset() { this.who = 'hepsi'; this.level = ''; }
  views() { return { kurallar: ctx => listView(ctx, this), kural: ruleView, editor: editorView }; }
  actions() {
    return {
      'rule-who': (a, el, ctx) => { this.who = a; ctx.render(true); },
      // Aynı düzeye ikinci kez basınca süzgeç kalkar.
      'rule-level': (a, el, ctx) => { this.level = this.level === a ? '' : a; ctx.render(true); },
      // Düğme çizimden sonra kalkar. Odak sayfa başlığına gider.
      'rule-level-clear': (a, el, ctx) => { this.level = ''; ctx.render(true); },
      'rule-menu': (a, el, ctx) => ctx.dialog.show(menuHtml(ctx.model, a), el),
    };
  }
}
