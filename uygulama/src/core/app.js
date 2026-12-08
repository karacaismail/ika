/* Uygulamanın denetleyicisi (MVC'deki C).
   Adresi okur, doğru ekranı çizer ve tıklanan işi doğru modüle gönderir.
   Modüller birbirini bilmez. Ortak araçlar "ctx" nesnesiyle verilir. */
import { focusHead, focusIn } from '../services/focus.js';
import { liveBlocked } from '../domain/live.js';

const ARROWS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];

export class App {
  constructor({ doc = document, model, store, registry, viewport, dialog, toast, packs, shell, routes }) {
    Object.assign(this, { doc, model, store, registry, viewport, dialog, toast, packs, shell, routes });
    this.main = doc.querySelector('[data-main]');
    this.r = routes.parse(location.hash);
    this.first = true;
    this.hooks = { before: [], after: [], go: [], viewport: [] };
    // Modüllere verilen ortak araçlar. Modül yalnız bunları kullanır.
    const app = this;
    this.ctx = {
      model, get s() { return model.s; }, E: model.E, Y: model.Y,
      get route() { return app.r; }, get wide() { return viewport.wide; },
      render: keepFocus => store.commit(null, { keepFocus }),
      navigate: hash => { location.hash = hash; },
      toast: m => toast.show(m), dialog, packs, focusHead, focusIn,
    };
    // Pencere hangi veriyle açıldı ve ne zaman açıldı. Veri kaynağı değişirse eski pencere iş yapmaz.
    const show = dialog.show.bind(dialog);
    dialog.show = (...a) => { this.dlgLive = model.live; this.dlgAt = performance.now(); show(...a); };
    store.subscribe(info => this.render(!!info.keepFocus));
    addEventListener('resize', () => this.scrollRegions());
    // Ekran genişliği değişince modüller önce yazılan değeri kaydeder. Böylece yeniden çizim girdiyi silmez.
    viewport.onChange(() => { this.hooks.viewport.forEach(f => f(this.ctx)); this.render(true); });
  }
  /* Modül çizimden önce ve sonra iş yapabilir. Örnek: editörün kabı sayfadan çıkar ve geri konur. */
  hook(kind, fn) { this.hooks[kind].push(fn); }
  /* Veri dışarıdan değişince ekran yenilenir. Modüller önce yazılan değeri kaydeder. Odak yerinde kalır. */
  refresh() { this.hooks.viewport.forEach(f => f(this.ctx)); this.render(true); }

  render(keepFocus) {
    this.model.save();
    const a = this.doc.activeElement, key = a && a.dataset ? [a.dataset.act || '', a.dataset.arg || '', a.dataset.param || ''] : null;
    // Bağlantının işi yoktur. Bağlantı adresiyle ve satırıyla yeniden bulunur.
    const link = a && a.tagName === 'A' ? { href: a.getAttribute('href'), row: (a.closest('[data-row]') || { dataset: {} }).dataset.row, nav: !!a.closest('.t-tabs') } : null;
    const opened = [...this.doc.querySelectorAll('details[data-group][open]')].map(d => d.dataset.group);
    this.shell.render(this.ctx);
    this.hooks.before.forEach(f => f(this.ctx));
    const view = this.registry.view(this.r.view);
    this.main.innerHTML = String(view(this.ctx, this.r.id));
    this.hooks.after.forEach(f => f(this.ctx));
    this.scrollRegions();
    const h = this.doc.getElementById('h-ekran');
    this.doc.title = (h ? h.textContent + '. ' : '') + 'IKA paneli';
    opened.forEach(g => { const d = this.doc.querySelector('details[data-group="' + CSS.escape(g) + '"]'); if (d) d.open = true; });
    if (keepFocus && a && a !== this.doc.body && a.isConnected && this.doc.activeElement !== a) a.focus({ preventScroll: true });
    else if (keepFocus && key && !this.doc.contains(a)) {
      // Değeri olmayan düğme de bulunur. Örneğin "Deneme modu" anahtarının data-arg değeri yoktur.
      const act = '[data-act="' + CSS.escape(key[0]) + '"]';
      const sel = key[2] ? '[data-param="' + CSS.escape(key[2]) + '"]' : key[1] ? act + '[data-arg="' + CSS.escape(key[1]) + '"]' : act + ':not([data-arg]), ' + act + '[data-arg=""]';
      let again = key[0] || key[2] ? this.doc.querySelector(sel) : null;
      if (!again && link) {
        const scope = this.doc.querySelector(link.nav ? '.t-tabs' : '[data-main]');
        again = (link.row && scope.querySelector('[data-row="' + CSS.escape(link.row) + '"] a')) || (link.href && scope.querySelector('a[href="' + CSS.escape(link.href) + '"]'));
      }
      // İşten sonra düğme kapanmış olabilir. Kapalı düğme odak almaz. O zaman odak başlığa gider.
      (again && !again.disabled ? again : this.doc.getElementById('h-ekran')).focus({ preventScroll: true });
    }
  }

  /* Tablo kabına taşınca dokunulmadan da klavyeyle kaydırılabilir. Taşmayan tablo fazladan Tab durağı olmaz. */
  scrollRegions() {
    this.doc.querySelectorAll('[data-scroll-region]').forEach(el => {
      const over = el.scrollWidth > el.clientWidth + 1, cap = el.querySelector('caption');
      if (over) { el.tabIndex = 0; el.setAttribute('role', 'region'); if (cap) el.setAttribute('aria-label', cap.textContent); }
      else { el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label'); }
    });
  }

  go() {
    this.r = this.routes.parse(location.hash);
    // Modül adresi değiştirebilir. Örnek: "#editor/K04" kural sayfasına gider ve editör açılır.
    const after = [];
    for (const f of this.hooks.go) { const x = f(this.ctx, this.r); if (x && x.replace) { history.replaceState(null, '', x.replace); this.r = this.routes.parse(location.hash); } if (x && x.then) after.push(x.then); }
    this.render(false);
    const focused = after.some(f => f() === true);
    if (!focused && !this.first) { window.scrollTo({ top: 0 }); focusHead(); }
    this.first = false;
  }

  run(name, arg = '', el) {
    const fn = this.registry.action(name);
    // Canlı bağlantıda henüz Freqtrade'e bağlanmayan iş çalışmaz. Böylece gerçek veri örnek işle bozulmaz.
    if (fn && name !== 'dlg-close' && this.dialog.open && this.dlgLive !== undefined && this.dlgLive !== this.model.live) {
      this.dialog.close(); this.toast.show('Veri kaynağı değişti. Pencere kapandı. İşi yeniden başlatın.'); return true;
    }
    // Canlı bağlantıda gerçek iş yapan düğme Freqtrade'e komut gönderir. Örnek iş çalışmaz.
    if (fn && this.model.live && this.liveRun && this.liveRun(name, arg, el)) return true;
    if (fn && liveBlocked(this.model, name)) { this.toast.show('Bu iş canlı bağlantıda henüz çalışmıyor.'); return true; }
    if (fn) fn(arg, el, this.ctx);
    return !!fn;
  }

  start() {
    const doc = this.doc;
    addEventListener('hashchange', () => this.go());
    doc.addEventListener('click', e => {
      const el = e.target.closest('[data-act]'); if (!el || !this.registry.action(el.dataset.act)) return;
      if (el.tagName !== 'A') e.preventDefault();
      // Safari tıklanan düğmeye odak vermez. Düğme burada odak alır. Böylece iş bitince odak doğru yere döner.
      if (el.tagName === 'BUTTON' && doc.activeElement !== el) el.focus({ preventScroll: true });
      this.run(el.dataset.act, el.dataset.arg || '', el);
    });
    // Seçenek grubu: oklar seçimi taşır. Kural düzenleyicinin kendi tuşları vardır.
    doc.addEventListener('keydown', e => {
      if (!e.target.closest || e.target.closest('[data-reditor]')) return;
      const g = e.target.closest('[role="radiogroup"], [role="tablist"]'); if (!g || !ARROWS.includes(e.key)) return;
      const tabs = g.getAttribute('role') === 'tablist';
      // Sekmede yukarı ve aşağı ok sayfayı kaydırır. Seçimi yalnız sol ok, sağ ok, Home ve End taşır.
      if (tabs && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
      const items = [...g.querySelectorAll(tabs ? '[role="tab"]' : '[role="radio"]:not([aria-disabled="true"])')];
      let i = items.indexOf(e.target); if (i < 0) i = items.findIndex(x => x.getAttribute(tabs ? 'aria-selected' : 'aria-checked') === 'true'); if (i < 0) return;
      e.preventDefault();
      const next = e.key === 'Home' ? items[0] : e.key === 'End' ? items[items.length - 1] : items[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
      // Sekmede odak yeni sekmeye geçer. Sayfa yeniden çizilince odak bu sekmede kalır.
      if (tabs) next.focus({ preventScroll: true });
      this.run(next.dataset.act, next.dataset.arg);
    });
    this.go();
  }
}
