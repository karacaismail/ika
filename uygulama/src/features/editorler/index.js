/* Kural düzenleme araçları. Kuralı düzenlemenin iki yolu vardır.
   1. Görsel editör: ayrı paket (ika-editor.js). Paket yalnız gerekince yüklenir.
   2. Pencereli düzenleyici: kural-penceresi.js. Bugünkü panel de aynı dosyayı kullanır.
   Editörün kabı sayfa yeniden çizilince kaybolmaz. Kap ayrı bir yerde bekler ve gerekince sayfaya taşınır. */
import { Feature } from '../../core/registry.js';
import { esc } from '../../core/html.js';
import { timeText } from '../../core/format.js';
import { dialogHead } from '../../services/dialog.js';
import { ResultChip } from '../../ui/index.js';

const OP_TEXT = { all: ' VE ', any: ' VEYA ' };

export class EditorlerFeature extends Feature {
  constructor() { super(); this.mounted = false; this.opener = null; }

  install(app) {
    const ctx = app.ctx, doc = document;
    this.ctx = ctx;
    this.host = doc.querySelector('[data-ed-host]'); this.park = this.host.parentNode;
    // Pencereli düzenleyici. Taslak ona kendi penceresini, bildirimini ve çizimini verir.
    const treeText = n => {
      if (n.all || n.any) { const k = n.all || n.any; return k.length === 1 ? treeText(k[0]) : '(' + k.map(treeText).join(OP_TEXT[n.all ? 'all' : 'any']) + ')'; }
      if (n.not) return 'DEĞİL ' + treeText(n.not);
      return ctx.E.leafText(n, ctx.s.params);
    };
    this.RE = globalThis.IkaKuralPenceresi.create({
      state: () => ctx.s, esc, toast: m => ctx.toast(m),
      head: (t, sub) => dialogHead(esc, t, sub),
      openDialog: markup => ctx.dialog.show(markup, this.opener, { wide: true }),
      closeDialog: () => ctx.dialog.close(),
      // Kayıttan sonra pencere kapanır ve ekran yeniden çizilir. Odak yeni "Pencerede düzenle" düğmesine döner.
      render: () => {
        ctx.render(false);
        const f = doc.activeElement;
        if (!f || f === doc.body || !f.isConnected || ctx.dialog.el.contains(f)) { const b = doc.querySelector('[data-act="rule-dialog"]'); if (b) b.focus({ preventScroll: true }); else ctx.focusHead(); }
      },
      afterQueued: () => ctx.navigate('#kararlar'),
      onLinkedRule: id => this.openEditor(id),
      timeText, treeText,
      resChip: v => String(ResultChip({ value: v })),
      parse: t => ctx.Y.num(t),
      get dlg() { return ctx.dialog.el; },
    });
    ctx.dialog.onClose.add(() => { this.RE.rd = null; });
    // Düzenleyicinin tuşları, alanları ve açılır listeleri yalnız düzenleyicinin içinde çalışır.
    doc.addEventListener('keydown', e => { if (e.target.closest && e.target.closest('[data-reditor]')) this.RE.keydown(e); });
    doc.addEventListener('input', e => { if (e.target.closest && e.target.closest('[data-rf]')) this.RE.ruleInput(e.target); });
    doc.addEventListener('pointerdown', e => this.RE.pointerdown(e));
    ctx.dialog.el.addEventListener('cancel', e => this.RE.cancel(e));
    // Editör bu yolla sayfanın durumunu okur ve sayfayı yeniler.
    globalThis.IkaPanel = { get state() { return ctx.s; }, render: () => ctx.render(true), toast: m => ctx.toast(m), showView: k => ctx.navigate('#' + k) };

    app.hook('before', () => { if (this.host.parentNode !== this.park) this.park.appendChild(this.host); });
    app.hook('after', () => {
      const slot = doc.querySelector('[data-ed-slot]'); if (slot) slot.appendChild(this.host);
      if (this.mounted) globalThis.IkaEditor.configure({ quickAdd: !!slot });
      if (slot && ctx.packs.state('editor') === 'idle') ctx.packs.load('editor', () => this.ready(), 'hazırla');
    });
    // "#editor/K04" gibi eski adresler kural sayfasına gider. Editör o sayfanın üstünde açılır.
    app.hook('go', (c, r) => {
      if (r.view !== 'editor' || r.id === 'yeni') return null;
      const x = c.model.rule(r.id); if (!x || x.locked) return null;
      return { replace: '#kural/' + encodeURIComponent(x.id), then: () => { this.openEditor(x.id); return false; } };
    });
  }
  ready() {
    const ctx = this.ctx;
    if (!this.mounted) {
      globalThis.IkaEditor.configure({ flow: true, quickAdd: false, table: false, focusFallback: 'h-ekran', ownMsg: false, portal: true,
        focusFor: id => (id ? document.querySelector('[data-act="edit-visual"][data-arg="' + CSS.escape(id) + '"], main [data-act="rule-menu"][data-arg="' + CSS.escape(id) + '"]') : null) });
      globalThis.IkaEditor.mount(this.host); this.mounted = true;
    }
    globalThis.IkaEditor.configure({ quickAdd: !!document.querySelector('[data-ed-slot]') });
  }
  // Dosya yüklenirken okur başka sayfaya geçebilir. O zaman editör açılmaz.
  openEditor(id) {
    const ctx = this.ctx, at = ctx.route.view + '/' + ctx.route.id, st = ctx.packs.state('editor');
    // Dosya yüklenemediyse düğme sessiz kalmaz. Sayfadaki not "Yeniden dene" düğmesini gösterir.
    if (st === 'missing' || st === 'broken') { ctx.toast('Editör açılamadı. Sayfadaki "Yeniden dene" düğmesine basın.'); return; }
    ctx.packs.load('editor', () => { this.ready(); if (ctx.route.view + '/' + ctx.route.id === at) globalThis.IkaEditor.open(id); }, 'aç');
  }
  reset() { if (this.RE) this.RE.rd = null; try { localStorage.removeItem('ika-editor-taslak-v1'); } catch (e) { /* tarayıcı kayda izin vermiyor */ } }
  retry() { const r = this.ctx.route; if (r.view === 'kural') this.openEditor(r.id); }
  actions() {
    // Pencereli düzenleyicinin kendi işleri kurulumdan sonra eklenir. Bakın: editorActions().
    return {
      // Telefonda bu iş "İşlemler" penceresinden gelir. Pencere önce kapanır.
      'edit-visual': (a, el, ctx) => { ctx.dialog.close(); this.openEditor(a); },
      'rule-dialog': (a, el) => { this.opener = el; this.RE.openRuleEditor(a); this.opener = null; },
      'rule-copy': (a, el) => { this.opener = el; this.RE.openRuleCopy(a); this.opener = null; },
    };
  }
  /* Pencereli düzenleyicinin bütün işleri. Kurulumdan sonra kayda eklenir. */
  editorActions() {
    return Object.fromEntries(Object.keys(this.RE.actions).map(k => [k, (a, el) => this.RE.actions[k](a, el)]));
  }
}
