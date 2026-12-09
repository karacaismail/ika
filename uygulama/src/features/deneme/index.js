/* Deneme modülü: örnek olayları çalıştırır ve son kararın beş adımını gösterir.
   "Deneme modu" açıkken olay örneğin bir kopyasında çalışır. Örnek değişmez. Sonuç yine gösterilir.
   Geniş ekranda solda son karar, sağda olay düğmeleri durur. Geniş ekranda olay düğmeleri ve beş adım açıktır. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import * as ui from '../../ui/index.js';

export class DenemeViewModel {
  // dryRun: deneme modunda çalışan son olay. İçinde örneğin kopyası (st) vardır.
  constructor(model, dryRun = null) {
    const { E, Y } = model, s = dryRun ? dryRun.st : model.s, r = dryRun ? dryRun.res : s.lastEval;
    this.groups = [...new Set(E.SIMS.map(x => x.group))].map(g => ({ name: g, sims: E.SIMS.filter(x => x.group === g).map(x => ({ key: x.key, label: x.label(s) })) }));
    // Bağlantı gerçek kararlar listesine gider. Bu yüzden gerçek liste sayılır, kopya değil.
    this.hasQueue = model.s.queue.length > 0;
    this.last = r ? {
      dry: !!dryRun, state: s,
      ev: model.eventName(r.ev), message: r.message || '', count: r.trace.length, win: r.win || '', eventId: r.eventId || '',
      winText: r.win ? 'IKA "' + (E.ruleById(r.win, s) || { name: r.win }).name + '" kuralını seçti. Kuralın kimliği ' + r.win + '.' : 'Hiçbir kural seçilmedi.',
      steps: Y.decisionSteps(s, r), facts: r.facts, params: r.params || s.params,
    } : null;
  }
}

const stepsHtml = (ctx, l) => ui.Steps({ items: l.steps.map(x => ({ title: x.title, body: html`${x.lines.map(t => html`<p>${t}</p>`)}${x.rules ? html`<ul class="t-facts">${x.rules.map(k => html`<li><span class="t-row-title">${k.text}</span>${k.why.map(w => html`<span class="small soft">${w}</span>`)}<div class="rule-tree">${ui.ConditionTree({ node: k.tree, facts: l.facts, params: l.params, state: l.state, when: 'O an' })}</div></li>`)}</ul>` : ''}` })) });

function view(ctx, f) {
  // Kurallar ya da ayarlar sonradan değiştiyse deneme sonucu eskidir. Eski sonuç gösterilmez.
  if (f.dryRun && f.dryRun.key !== dryKey(ctx.s)) f.dryRun = null;
  const vm = new DenemeViewModel(ctx.model, f.dry ? f.dryRun : null), l = vm.last;
  const last = l ? ui.Section({ id: 'dn2', title: 'Son olay', body: html`${l.dry ? ui.NoteBox({ body: html`<p>Deneme modunda çalıştı. Örnek değişmedi.</p>` }) : ''}<p><strong>${l.ev}.</strong></p><p>${l.message}</p><p class="small soft">Bu olayı ${l.count} kural denetledi. ${l.winText}</p>
${ctx.wide ? html`<div class="t-act" data-group="iz"><h3>Kararın beş adımı</h3>${stepsHtml(ctx, l)}</div>` : ui.Disclosure({ group: 'iz', title: 'Kararın beş adımı', body: stepsHtml(ctx, l) })}
${l.eventId && !ctx.s.live ? html`<div class="t-act"><p class="small soft">Telegram ya da borsa aynı mesajı iki kez gönderebilir. IKA aynı olayı ikinci kez işlemez. Bunu deneyebilirsiniz. Deneme kayda gerçek bir satır ekler.</p></div>` : ''}
${ui.ButtonRow({ items: [vm.hasQueue ? ui.LinkButton({ label: 'Kararları aç', href: '#kararlar', variant: 'primary' }) : null, l.win ? ui.LinkButton({ label: 'Seçilen kuralı aç', href: '#kural/' + l.win }) : null, l.eventId && !ctx.s.live ? ui.Button({ label: 'Aynı olayı yeniden ilet', act: 'redeliver', arg: l.eventId }) : null] })}` })
    : ctx.wide ? ui.Section({ id: 'dn2', title: 'Son olay', body: html`<p>Henüz olay yok. Bir olay düğmesine basın. IKA kararı adım adım burada gösterir.</p>` }) : '';
  // Olay düğmeleri tek sütunlu bir listedir. Hepsi aynı genişliktedir.
  const simButtons = g => html`<div class="u-sim">${ui.ButtonRow({ label: g.name, items: g.sims.map(x => ui.Button({ label: x.label, act: 'sim', arg: x.key })) })}</div>`;
  const sims = vm.groups.map((g, i) => ctx.wide ? html`<div class="t-act" data-group="sim-${i}"><h3>${g.name}</h3>${simButtons(g)}</div>` : ui.Disclosure({ group: 'sim-' + i, title: g.name, body: simButtons(g) }));
  const reset = ui.Section({ id: 'dn3', title: 'Baştan başlat', body: html`<p>Örnek ilk haline döner. Kurallardaki ve ayarlardaki değişiklikler silinir. Tarayıcıda saklanan kurallar da silinir.</p>${ui.ButtonRow({ items: [ui.Button({ label: 'Örneği baştan başlat', act: 'reset-demo', variant: 'danger-soft' })] })}` });
  const mode = html`<div class="t-act">${ui.Switch({ id: 'dn-mod', label: 'Deneme modu', act: 'sim-dry', checked: f.dry, describedBy: 'dn-mod-d' })}<p class="small soft" id="dn-mod-d">${f.dry ? 'Deneme modu açık. Olay örneği değiştirmez. Kararlar listesine soru girmez.' : 'Deneme modu kapalı. Olay örneği değiştirir. Kararlar listesine soru girebilir.'}</p></div>`;
  const note = ui.NoteBox({ body: html`<p>Deneme modu kapalıyken kurallar bu sayfada gerçek gibi çalışır.</p><p>Bir kuralı değiştirmeden denemek için editördeki "Örnekte dene" bölümünü kullanın.</p>` });
  const head = ui.PageHeader({ title: 'Deneme', back: ctx.wide ? null : ['diger', 'Diğer'] });
  // Canlı bağlantıda örnek olay çalıştırılmaz. Sayfa yalnız son gerçek kararı gösterir.
  if (ctx.s.live) return html`${head}${ui.NoteBox({ body: html`<p>Canlı bağlantıda örnek olay çalıştırılmaz.</p><p>Bu sayfa son gerçek olayın kararını adım adım gösterir. Örnek olayı denemek için önce bağlantıyı kesin.</p>` })}${last || ui.Section({ id: 'dn2', title: 'Son olay', body: html`<p>Henüz olay yok.</p>` })}`;
  if (!ctx.wide) return html`${head}${note}${mode}${last}${sims}${reset}`;
  return html`${head}${note}${mode}${ui.Grid({ kind: 'main', items: [[last], [ui.Section({ id: 'dn1', title: 'Olay seçin', body: sims }), reset]] })}`;
}

// Örnek veride yapılan deneme canlı veride gösterilmez.
const dryKey = s => (s.live ? 'canli' : 'ornek') + '|' + s.rulesVersion + '|' + JSON.stringify(s.params);

export class DenemeFeature extends Feature {
  constructor() { super(); this.dry = false; this.dryRun = null; }
  reset() { this.dry = false; this.dryRun = null; }
  views() { return { deneme: ctx => view(ctx, this) }; }
  /* İşi örneğin kopyasında çalıştırır. Gösterilen deneme sonucu varsa kopya ondan alınır.
     İş yeni bir karar üretmezse önceki sonuç ekranda kalır. */
  runDry(ctx, work) {
    const base = this.dryRun ? this.dryRun.st : ctx.s, st = structuredClone(base), before = st.lastEval, out = work(st);
    if (st.lastEval !== before) this.dryRun = { st, res: st.lastEval, key: dryKey(ctx.s) };
    return out;
  }
  actions() {
    return {
      'sim-dry': (a, el, ctx) => { this.dry = !this.dry; this.dryRun = null; ctx.render(true); },
      sim: (a, el, ctx) => {
        const x = ctx.E.SIMS.find(y => y.key === a); if (!x) return;
        if (!this.dry) { const m = x.run(ctx.s); ctx.render(true); ctx.toast(m || 'Olay işlendi.'); return; }
        // Kopya örnekte çalışır. Gerçek örnek, kayıt ve kararlar değişmez.
        const m = this.runDry(ctx, st => x.run(st));
        ctx.render(true); ctx.toast((m || 'Olay işlendi.') + ' Örnek değişmedi.');
      },
      redeliver: (a, el, ctx) => {
        if (!this.dry) { const res = ctx.E.redeliver(ctx.s, a); ctx.render(true); ctx.toast(res.message || 'Olay yeniden iletildi.'); return; }
        const res = this.runDry(ctx, st => ctx.E.redeliver(st, a));
        ctx.render(true); ctx.toast((res.message || 'Olay yeniden iletildi.') + ' Örnek değişmedi.');
      },
    };
  }
}
