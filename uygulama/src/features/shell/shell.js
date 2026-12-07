/* Uygulamanın iskeleti: üstteki durum işareti ve bölüm menüsü.
   Telefonda menü alttaki beş sekmedir. Geniş ekranda menü soldadır ve "Diğer" bölümünün sayfaları da görünür. */
import { html } from '../../core/html.js';
import { BotPill, icon } from '../../ui/index.js';
import { OTHER_PAGES as SUB } from '../diger/pages.js';

export class Shell {
  constructor(doc = document) { this.pill = doc.querySelector('[data-botpill]'); this.tabs = doc.querySelector('[data-tabs]'); this.meta = doc.querySelector('[data-topmeta]'); this.mode = doc.querySelector('[data-mode]'); }
  render(ctx) {
    const { s, Y, route } = ctx, q = s.queue.length, cur = Y.tabOf(route.view);
    this.pill.innerHTML = String(BotPill({ bot: s.bot }));
    // Geniş ekranda üst çubuk işlem türünü ve sürümleri de yazar.
    // Üst çubuk verinin nereden geldiğini söyler: örnek, canlı ya da ulaşılamayan sunucu.
    const c = ctx.conn ? ctx.conn() : {};
    if (this.mode) this.mode.textContent = c.down ? 'Sunucuya ulaşılamıyor. ' + (s.live ? 'Ekrandaki veri eski olabilir.' : 'Ekrandaki veri örnektir.')
      : s.live ? 'Canlı bağlantı. ' + (s.liveInfo.dryRun ? 'Freqtrade sanal işlem yapıyor.' : 'İşlemler gerçek parayla yapılır.')
        : c.connecting ? 'Sunucuya bağlanılıyor. Ekrandaki veri örnektir.' : 'Örnek veriyle çalışır. Borsaya bağlı değil.';
    if (this.meta) this.meta.textContent = ctx.wide ? (s.live ? '' : 'Bu panel sanal işlem yapar. ') + 'Ayar sürümü ' + s.paramsVersion + '. Kural sürümü ' + s.rulesVersion + '.' : '';
    const badge = k => k === 'kararlar' && q ? html`<span class="t-badge" aria-hidden="true">${q}</span><span class="sr-only">, ${q} karar bekliyor</span>` : '';
    const current = k => k === route.view ? html` aria-current="page"` : k === cur ? html` aria-current="true"` : '';
    const tab = ([k, t]) => html`<li><a class="t-tab" href="#${k}"${current(k)}>${icon(k)}<span>${t}</span>${badge(k)}</a></li>`;
    if (!ctx.wide) { this.tabs.innerHTML = String(html`${Y.TABS.map(tab)}`); return; }
    // Geniş ekran: "Diğer" bir başlıktır. Altındaki sayfalar doğrudan açılır.
    const main = Y.TABS.filter(([k]) => k !== 'diger');
    this.tabs.innerHTML = String(html`${main.map(tab)}<li class="u-nav-group"><a class="t-tab u-nav-head" href="#diger"${route.view === 'diger' ? html` aria-current="page"` : ''}>${icon('diger')}<span>Diğer</span></a><ul class="u-nav-sub">${SUB.map(([k, t]) => html`<li><a class="t-tab" href="#${k}"${k === route.view ? html` aria-current="page"` : ''}>${icon(k)}<span>${t}</span></a></li>`)}</ul></li>`);
  }
}
