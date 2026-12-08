/* Uygulamanın iskeleti: üstteki durum işareti ve bölüm menüsü.
   Telefonda menü alttaki beş sekmedir. Geniş ekranda menü soldadır ve "Diğer" bölümünün sayfaları da görünür. */
import { html } from '../../core/html.js';
import { BotPill, icon } from '../../ui/index.js';
import { OTHER_PAGES as SUB } from '../diger/pages.js';
import { araSonuc } from '../ara/index.js';

export class Shell {
  constructor(doc = document) { this.pill = doc.querySelector('[data-botpill]'); this.tabs = doc.querySelector('[data-tabs]'); this.meta = doc.querySelector('[data-topmeta]'); this.mode = doc.querySelector('[data-mode]'); this.araKur(doc); }
  /* Üst şeritteki arama. Telefonda arama düğmeyle açılır. Geniş ekranda arama kutusu hep görünür.
     Oklar sonucu seçer. Enter seçili sonucu açar. Escape aramayı kapatır. */
  araKur(doc) {
    const row = doc.querySelector('.t-top-row'); if (!row || !this.pill || !doc.createElement) return;
    const d = doc.createElement('div'); d.className = 't-ara';
    d.innerHTML = String(html`<button type="button" class="btn btn-quiet t-ara-ac" aria-expanded="false" aria-controls="ara-kutu" aria-label="Aramayı aç">${icon('ara')}</button><div class="t-ara-kutu" id="ara-kutu"><label class="sr-only" for="ara">Panelde ara</label><div class="input-wrap">${icon('ara')}<input id="ara" type="search" role="combobox" aria-expanded="false" aria-controls="ara-liste" aria-autocomplete="list" autocomplete="off" placeholder="Sayfa, coin, kural ara"></div><ul id="ara-liste" class="t-ara-liste" role="listbox" aria-label="Arama sonuçları" hidden></ul></div>`);
    row.insertBefore(d, this.pill);
    const ac = d.querySelector('.t-ara-ac'), inp = d.querySelector('input'), list = d.querySelector('ul');
    let res = [], cur = -1;
    const draw = () => {
      const q = inp.value.trim(); res = q && this.ctx ? araSonuc(this.ctx.model, q) : []; if (cur >= res.length) cur = res.length - 1;
      list.hidden = !q; inp.setAttribute('aria-expanded', String(!!q));
      if (cur >= 0) inp.setAttribute('aria-activedescendant', 'ara-o-' + cur); else inp.removeAttribute('aria-activedescendant');
      list.innerHTML = String(res.length ? html`${res.map((r, i) => html`<li role="option" id="ara-o-${i}" data-i="${i}" aria-selected="${String(i === cur)}"><span>${r.title}</span><span class="small">${r.kind}</span></li>`)}`
        : html`<li role="option" aria-disabled="true" aria-selected="false">Sonuç yok.</li>`);
    };
    const kapat = () => { inp.value = ''; cur = -1; draw(); d.classList.remove('is-open'); ac.setAttribute('aria-expanded', 'false'); };
    const git = i => { const r = res[i]; if (!r) return; kapat(); inp.blur(); doc.defaultView.location.hash = r.href; };
    ac.addEventListener('click', () => { const on = !d.classList.contains('is-open'); if (!on) { kapat(); return; } d.classList.add('is-open'); ac.setAttribute('aria-expanded', 'true'); inp.focus(); });
    inp.addEventListener('input', () => { cur = -1; draw(); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!res.length) return; e.preventDefault(); cur = (cur + (e.key === 'ArrowDown' ? 1 : res.length - (cur < 0 ? 0 : 1)) + (cur < 0 && e.key === 'ArrowDown' ? 0 : 0)) % res.length; if (cur < 0) cur = 0; draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); git(cur < 0 ? 0 : cur); }
      else if (e.key === 'Escape') { e.preventDefault(); const acik = d.classList.contains('is-open'); kapat(); if (acik) ac.focus(); }
    });
    inp.addEventListener('blur', () => { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); });
    inp.addEventListener('focus', () => { if (inp.value.trim()) draw(); });
    list.addEventListener('pointerdown', e => { const li = e.target.closest('[data-i]'); e.preventDefault(); if (li) git(Number(li.dataset.i)); });
  }
  render(ctx) {
    this.ctx = ctx;
    const { s, Y, route } = ctx, q = s.queue.length, cur = Y.tabOf(route.view);
    this.pill.innerHTML = String(BotPill({ bot: s.bot }));
    // Geniş ekranda üst çubuk işlem türünü ve sürümleri de yazar.
    // Üst çubuk verinin nereden geldiğini söyler: örnek, canlı ya da ulaşılamayan sunucu.
    const c = ctx.conn ? ctx.conn() : {};
    if (this.mode) this.mode.textContent = c.down ? 'Sunucuya ulaşılamıyor. ' + (s.live ? 'Ekrandaki veri eski olabilir.' : 'Ekrandaki veri örnektir.')
      : s.live ? 'Canlı bağlantı. ' + (s.liveInfo.dryRun ? 'Freqtrade sanal işlem yapıyor.' : 'İşlemler gerçek parayla yapılır.')
        : c.connecting ? 'Sunucuya bağlanılıyor. Ekrandaki veri örnektir.' : 'Örnek veriyle çalışır. Borsaya bağlı değil.';
    if (this.meta) this.meta.textContent = ctx.wide && !s.live ? 'Bu panel sanal işlem yapar.' : '';
    const badge = k => k === 'kararlar' && q ? html`<span class="t-badge" aria-hidden="true">${q}</span><span class="sr-only">, ${q} karar bekliyor</span>` : '';
    const current = k => k === route.view ? html` aria-current="page"` : k === cur ? html` aria-current="true"` : '';
    const tab = ([k, t]) => html`<li><a class="t-tab" href="#${k}"${current(k)}>${icon(k)}<span>${t}</span>${badge(k)}</a></li>`;
    if (!ctx.wide) { this.tabs.innerHTML = String(html`${Y.TABS.map(tab)}`); return; }
    // Geniş ekran: "Diğer" bir başlıktır. Altındaki sayfalar doğrudan açılır.
    const main = Y.TABS.filter(([k]) => k !== 'diger');
    this.tabs.innerHTML = String(html`${main.map(tab)}<li class="u-nav-group"><a class="t-tab u-nav-head" href="#diger"${route.view === 'diger' ? html` aria-current="page"` : ''}>${icon('diger')}<span>Diğer</span></a><ul class="u-nav-sub">${SUB.map(([k, t]) => html`<li><a class="t-tab" href="#${k}"${k === route.view ? html` aria-current="page"` : ''}>${icon(k)}<span>${t}</span></a></li>`)}</ul></li>`);
  }
}
