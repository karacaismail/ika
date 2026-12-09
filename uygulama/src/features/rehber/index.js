/* Rehber modülü: sistemin nasıl çalıştığını anlatır.
   Her konu ayrı bir gruptur. Okur yalnız merak ettiği konuyu açar.
   Telefonda konular kapalı başlar. Geniş ekranda bütün konular açıktır. Solda strateji, sağda dört kısa konu durur. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import * as ui from '../../ui/index.js';

export class RehberViewModel {
  constructor(model) {
    const { E, Y, s } = model;
    // Hazır kural değiştiyse ya da kapandıysa bu adım artık tam doğru olmayabilir. Ekran bunu söyler.
    const changed = ids => ids.filter(id => { const k = E.ruleById(id, s); return k && (s.ruleEdits[id] || !E.ruleEnabled(s, k)); });
    this.steps = Y.strategySteps(s.params).map(x => ({ ...x, changed: changed(x.ids) }));
    this.levels = E.LEVEL_ORDER.map(k => ({ key: k, name: model.levelName(k), text: E.LEVELS[k].text, count: E.allRules(s).filter(x => E.ruleEnabled(s, x) && E.effLevel(s, x) === k).length }));
    this.orders = model.orderStates();
    this.gates = E.GATES.map(([st, name, text]) => ({ name, text, state: st === 'ok' ? 'Geçti' : st === 'wait' ? 'Sürüyor' : 'Yapılmadı', mark: st === 'ok' ? 'ok' : st === 'wait' ? 'warn' : 'bad' }));
  }
}

function view(ctx, f) {
  const vm = new RehberViewModel(ctx.model), wide = ctx.wide;
  const links = ids => ids.map((id, i) => html`${i ? ', ' : ''}<a href="#kural/${id}">${id}</a>`);
  const strat = html`${ui.NoteBox({ body: html`<p><strong>Bu strateji henüz gerçek veride denenmedi.</strong></p><p>Sayılar başlangıç ayarıdır. Test kötü sonuç verirse sayılar değişir.</p>` })}
${ui.Steps({ items: vm.steps.map(x => ({ title: x.title, body: html`<p>${x.intro}</p><ul>${x.items.map(t => html`<li>${t}</li>`)}</ul>${x.ids.length ? html`<p class="small soft">İlgili kural: ${links(x.ids)}.</p>` : ''}${x.changed.length ? html`<p class="small soft">${x.changed.join(', ')} kuralını değiştirdiniz ya da kapattınız. Bu adım hazır kuralı anlatır. Kuralın bugünkü hâli "Kurallar" bölümündedir.</p>` : ''}` })) })}`;
  const levels = html`<p>Her kuralın bir karar düzeyi vardır. Düzey, kararı kimin vereceğini söyler.</p><ul class="t-facts${wide ? ' u-levels' : ''}">${vm.levels.map(l => html`<li>${wide ? ui.LevelTag({ level: l.key, text: l.name }) : html`<span class="t-row-title">${l.name}</span>`}<span>${l.text}</span><span class="small soft">Bu düzeyde ${l.count} açık kural var.</span></li>`)}</ul>`;
  const orders = html`<p>IKA borsaya emir gönderir. Emrin durumu şunlardan biridir:</p><ul class="t-facts">${vm.orders.map(o => html`<li><span class="t-row-title">${o.name}</span><span>${o.text}</span></li>`)}</ul><p class="small soft">Bakiyeye yalnız gerçekleşen kısım işlenir.</p>`;
  const gates = html`<p>Bütün denemeler geçilmeden gerçek paraya geçilmez. Onayınız bu kuralı kaldırmaz.</p><ul class="t-facts t-health">${vm.gates.map(g => html`<li>${ui.StateMark({ state: g.mark, word: g.state })}<span class="t-row-title">${g.name}</span><span>${g.text}</span></li>`)}</ul><p class="small soft">${vm.gates.length} denemeden ${vm.gates.filter(g => g.mark === 'ok').length} tanesi geçti.</p>${ctx.s.live ? html`<p class="small soft">Panel şu an işlem sunucusuna bağlıdır.</p>` : ui.ButtonRow({ items: [ui.Button({ label: 'Gerçek paraya geçişi iste', act: 'live' })] })}`;
  const sample = ctx.s.live ? html`<p>Panel işlem sunucusuna bağlıdır. Sayılar sunucudan okunur.</p><p>Satış, durdurma ve dondurma düğmeleri sunucuya gerçek komut gönderir.</p><p>Kurallar, coin sınırları ve ayarlar bu tarayıcıda saklanır. Panel kapalıyken kurallar çalışmaz.</p>` : html`<p>Bu panel gerçek borsaya bağlı değildir. Sayılar örnektir. Düğmeler yalnız örneği değiştirir.</p><p>Kurallarınız bu tarayıcıda saklanır. Sayfayı yenileyince portföy, kararlar ve kayıt baştan başlar. Kurallar kalır.</p><p>Coin sayfasındaki canlı fiyat ayrıdır. O fiyat Binance'ten gelir. IKA o fiyatı kullanmaz. IKA örnek veriyle çalışır.</p>`;
  // Başka sayfadan gelen bağlantı bir konuyu açık getirebilir. Örneğin "Ayarlar" sayfası "gecis" konusunu açar.
  const topic = (group, title, body) => ui.Disclosure({ group, title, body, wideOpen: true, open: f.topic === group });
  return html`${ui.PageHeader({ title: 'Rehber', back: wide ? null : ['diger', 'Diğer'], lead: html`<p class="soft">${wide ? 'Bu sayfa sistemin nasıl çalıştığını anlatır.' : 'Bir konuya dokunun. Konu açılır.'}</p>` })}
${wide ? ui.Grid({ kind: 'main', items: [[topic('strateji', 'IKA nasıl alır ve satar?', strat)], [topic('gecis', 'Gerçek paraya geçiş', gates), topic('duzey', 'Kim karar verir?', levels), topic('emir', 'Emrin durumları', orders), topic('ornek', ctx.s.live ? 'Canlı bağlantı ne demek?' : 'Örnek veri ne demek?', sample)]] })
    : html`${topic('strateji', 'IKA nasıl alır ve satar?', strat)}${topic('duzey', 'Kim karar verir?', levels)}${topic('emir', 'Emrin durumları', orders)}${topic('gecis', 'Gerçek paraya geçiş', gates)}${topic('ornek', ctx.s.live ? 'Canlı bağlantı ne demek?' : 'Örnek veri ne demek?', sample)}`}`;
}

export class RehberFeature extends Feature {
  constructor() { super(); this.topic = ''; }
  reset() { this.topic = ''; }
  views() { return { rehber: ctx => view(ctx, this) }; }
  // Konu açık gelir ve konunun başlığı odak alır. Sayfadan çıkınca konu seçimi silinir.
  install(app) {
    app.hook('go', (ctx, r) => {
      if (r.view !== 'rehber') { this.topic = ''; return null; }
      const k = this.topic; if (!k) return null;
      return { then: () => { const g = document.querySelector('[data-group="' + k + '"]'), s = g && (g.querySelector(':scope > summary') || g.querySelector('h2')); if (!s) return false; s.focus({ preventScroll: true }); s.scrollIntoView({ block: 'start' }); return true; } };
    });
  }
  actions() {
    return {
      live: (a, el, ctx) => { const res = ctx.E.evaluate(ctx.s, 'LIVE_REQUEST'); ctx.render(true); ctx.toast(res.message || 'İstek engellendi.'); },
      // Bağlantı sayfayı değiştirir. Bu iş yalnız açılacak konuyu not eder.
      'open-topic': a => { this.topic = a; },
    };
  }
}
