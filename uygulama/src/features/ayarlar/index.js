/* Ayarlar modülü: sınırlar ve süreler.
   Kullanıcı önce bir taslak yazar. Sonra değişikliği inceler. Riski azaltan değişiklik hemen uygulanır.
   Riski artıran değişiklik son onayı bekler. Geniş ekranda gruplar iki sütunda açık durur. */
import { Feature } from '../../core/registry.js';
import { html, esc } from '../../core/html.js';
import { nf1 } from '../../core/format.js';
import { dialogHead } from '../../services/dialog.js';
import * as ui from '../../ui/index.js';

/* Ayar taslağı: modelden ayrı tutulur. Ayarlar başka yerden değiştiyse taslak yeni değerlere uyar.
   Kullanıcının yazdığı değer korunur. Bozuk yazı "raw" içinde kalır. */
export class ParamDraft {
  constructor(model) { this.model = model; this.clear(); }
  get params() { return this.model.s.params; }
  clear() { this.draft = { ...this.params }; this.base = { ...this.params }; this.raw = {}; }
  sync() {
    const E = this.model.E;
    if (E.PARAMS.every(d => this.base[d.key] === this.params[d.key])) return;
    this.draft = this.model.Y.rebaseDraft(this.base, this.draft, this.params); this.base = { ...this.params };
  }
  changes() { return this.model.E.PARAMS.filter(d => this.draft[d.key] !== this.params[d.key] || this.raw[d.key] !== undefined); }
  set(key, text) {
    const v = this.model.Y.num(text);
    if (Number.isNaN(v)) { this.raw[key] = text; this.draft[key] = this.params[key]; } else { delete this.raw[key]; this.draft[key] = v; }
  }
  defaults() { this.draft = this.model.E.defaultParams(); this.base = { ...this.params }; this.raw = {}; }
  firstBad() { return Object.keys(this.raw)[0]; }
  badCount() { return Object.keys(this.raw).length; }
}

export const savebar = (n, bad = 0) => html`<div class="t-savebar" data-savebar><span role="status"><span data-savecount>${n} ayar değişti.</span> <span class="err" data-savebad>${bad ? bad + ' alan hatalı.' : ''}</span></span>${ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'draft-reset' }), ui.Button({ label: 'Değişikliği incele', act: 'draft-review', variant: 'primary' })] })}</div>`;

function field(f, d) {
  const { Y } = f.model, p = f.params, raw = f.d.raw[d.key];
  const v = raw !== undefined ? raw : Y.inputNum(f.d.draft[d.key]), bad = raw !== undefined && Number.isNaN(Y.num(raw));
  const ch = !bad && f.d.draft[d.key] !== p[d.key];
  return html`<div class="field u-ayar${bad ? ' invalid' : ch ? ' changed' : ''}"><label for="p-${d.key}">${d.label}</label>
<div class="input-wrap"><input id="p-${d.key}" inputmode="decimal" autocomplete="off" data-param="${d.key}" value="${v}" aria-describedby="h-${d.key}"${bad ? html` aria-invalid="true"` : ''}><span class="unit">${d.unit === '%' ? 'yüzde' : d.unit}</span></div>
<span class="hint" id="h-${d.key}">${bad ? html`<span class="err">Bir sayı yazın. Örneğin 1,5.</span> ` : ''}En az ${nf1(d.min)}, en çok ${nf1(d.max)}. Şimdi ${nf1(p[d.key])}. ${Y.riskWord(d)}</span></div>`;
}

function view(ctx, f) {
  f.d.sync();
  const { E, Y, s } = ctx, groups = [...new Set(E.PARAMS.map(d => d.group))], n = f.d.changes().length;
  const pending = s.queue.find(q => q.ruleId === 'K15');
  // Telefonda kapalı grubun başlığı içindeki ayar sayısını ve değişen ayar sayısını yazar.
  const sum = g => { const ds = E.PARAMS.filter(d => d.group === g), c = ds.filter(d => f.d.draft[d.key] !== s.params[d.key]).length; return ds.length + ' ayar' + (c ? ', ' + c + ' değişti' : ''); };
  const groupBox = g => ui.Disclosure({ group: g, title: ctx.wide ? g : html`<span class="u-sum-title">${g}<span class="small soft">${sum(g)}</span></span>`, wideOpen: true, open: f.openGroup === g, body: html`<div class="fields">${E.PARAMS.filter(d => d.group === g).map(d => field(f, d))}</div>` });
  const fixed = ui.Disclosure({ group: 'sabit', title: 'Değişmeyen kurallar', wideOpen: true, body: html`<p>Bu kurallar ayarla değiştirilemez.</p><ul>${Y.FIXED_RULES.map(t => html`<li>${t}</li>`)}</ul>` });
  const gates = E.GATES, passed = gates.filter(g => g[0] === 'ok').length;
  const live = ui.Disclosure({ group: 'gecis', title: 'Gerçek paraya geçiş', wideOpen: true, body: html`<p>Gerçek paraya geçmeden önce bütün kapılar geçilmelidir.</p><p><strong>${gates.length} kapıdan ${passed} tanesi geçildi.</strong></p><p>Geçiş kapıları "Rehber" sayfasındadır.</p>${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Geçiş kapılarını gör', href: '#rehber', act: 'open-topic', arg: 'gecis' })] })}` });
  const ft = ui.Disclosure({ group: 'freqtrade', title: 'Freqtrade ayarları', wideOpen: true, body: html`<p>${s.live ? 'Panel Freqtrade\'in ayarını değiştirmez. Aşağıdaki değerler sunucudan okundu.' : 'Bu değerler yukarıdaki ayarlardan çıkar. Elle yazılmaz.'}</p><ul class="t-facts">${Y.freqtradeKv(s.params, ctx.s).map(([k, v, t]) => html`<li><span class="t-row-title">${t}</span><span>Değer ${v}.</span><code class="small">${k}</code></li>`)}</ul>` });
  // Geniş ekranda gruplar iki sütuna dağılır. Her grup o an kısa olan sütuna girer. Böylece sütunda boşluk kalmaz.
  const cols = [[], []], boy = [0, 0];
  for (const g of groups) { const i = boy[0] <= boy[1] ? 0 : 1; cols[i].push(groupBox(g)); boy[i] += E.PARAMS.filter(d => d.group === g).length + 1; }
  const groupsHtml = ctx.wide ? ui.Grid({ kind: 'half', items: cols }) : groups.map(groupBox);
  return html`${ui.PageHeader({ title: 'Ayarlar', back: ctx.wide ? null : ['diger', 'Diğer'], lead: html`<p class="soft">${ctx.wide ? 'Değeri değiştirin. Sonra "Değişikliği incele" düğmesine basın.' : 'Bir grubu açın. Değeri değiştirin. Sonra "Değişikliği incele" düğmesine basın.'}</p>
<p class="soft">Riski azaltan değişiklik hemen uygulanır. Riski artıran değişiklik son onayınızı bekler.</p>
<p class="small soft" data-surum>Ayar sürümü ${s.paramsVersion}. Kural sürümü ${s.rulesVersion}.</p>` })}
${pending ? ui.NoteBox({ body: html`<p>Bir ayar değişikliği son onayınızı bekliyor.</p>${ui.ButtonRow({ items: [ui.LinkButton({ label: 'Kararı aç', href: '#kararlar' })] })}` }) : ''}
${groupsHtml}${ctx.wide ? ui.Grid({ kind: 'half', items: [[fixed, live], [ft]] }) : html`${fixed}${ft}${live}`}
${ui.Section({ id: 'ay-son', title: 'Başlangıç değerleri', body: html`<p class="small soft">Bu düğme başlangıç değerlerini forma yazar. Değerler siz kaydedene kadar uygulanmaz.</p>${ui.ButtonRow({ items: [ui.Button({ label: 'Başlangıç değerlerini forma yükle', act: 'defaults', variant: 'quiet' })] })}` })}${n ? savebar(n, f.d.badCount()) : ''}`;
}

function reviewHtml(f) {
  const { E, Y, s } = f.model, v = E.validateDraft(s, f.d.draft), ch = f.d.changes(), riskUp = v.changes.some(c => c.dir === 'up');
  const dirOf = k => v.changes.find(c => c.key === k) || { dir: 'none' };
  const unit = d => (d.unit === '%' ? 'yüzde ' : '');
  return dialogHead(esc, 'Değişikliği inceleyin') +
    html`<div class="table-wrap"><table class="t-cmp"><thead><tr><th scope="col">Ayar</th><th scope="col">Şimdi</th><th scope="col">Yeni</th><th scope="col">Etki</th></tr></thead><tbody>${ch.map(d => html`<tr><th scope="row">${d.label}</th><td>${unit(d)}${nf1(s.params[d.key])}</td><td>${unit(d)}${nf1(f.d.draft[d.key])}</td><td>${Y.changeEffect(dirOf(d.key))}</td></tr>`)}</tbody></table></div>
${v.errors.length ? ui.NoteBox({ role: 'alert', body: html`<p><strong>Kaydedilemez.</strong></p>${v.errors.map(e => html`<p>${e}</p>`)}` }) : ''}
${v.warnings.length ? ui.NoteBox({ body: v.warnings.map(e => html`<p>${e}</p>`) }) : ''}
${s.live ? ui.NoteBox({ body: html`<p>Bu ayarlar panelin kendi kaydıdır. Freqtrade'in ayarını değiştirmez.</p><p>IKA kuralın satışını size sormadan gönderir.</p>` }) : ''}
${ui.ButtonRow({ items: [ui.Button({ label: 'Geri dön', act: 'dlg-close' }), v.errors.length ? null : ui.Button({ label: riskUp ? 'Son onaya gönder' : 'Uygula', act: 'draft-save', variant: 'primary', autofocus: true })] })}`;
}

export class AyarlarFeature extends Feature {
  constructor(model) { super(); this.model = model; this.d = new ParamDraft(model); this.openGroup = ''; this.focusParam = ''; }
  get params() { return this.model.s.params; }
  reset() { this.d.clear(); this.openGroup = ''; }
  views() { return { ayarlar: ctx => view(ctx, this) }; }
  install(app) {
    const doc = document;
    app.hook('go', (ctx, r) => {
      if (r.view !== 'ayarlar') { this.openGroup = ''; this.focusParam = ''; return null; }
      const k = this.focusParam; this.focusParam = '';
      return k ? { then: () => { const fp = doc.getElementById('p-' + k); if (!fp) return false; fp.focus({ preventScroll: true }); fp.scrollIntoView({ block: 'center' }); return true; } } : null;
    });
    // Ayar alanı: yazı sayıya çevrilir. Bozuk yazı alanda kalır ve uyarı gösterilir.
    // Sayfanın tamamı yeniden çizilmez. Telefonda kullanıcı o anda başka bir düğmeye dokunuyor olabilir.
    // Ekran değişmeden önce odaktaki alanın yazısı taslağa geçer. Alan sayfadan kalkınca yazı kaybolmaz.
    app.hook('viewport', () => {
      const a = doc.activeElement, k = a && a.dataset && a.dataset.param;
      if (k) { this.d.set(k, a.value); this.openGroup = this.model.E.PARAM_BY_KEY[k].group; }
    });
    doc.addEventListener('change', e => {
      const k = e.target.dataset && e.target.dataset.param; if (!k) return;
      // Chromium, sayfadan kalkan alan için de "change" gönderir. Değer önceden kaydedildi. Bu olay atlanır.
      if (!e.target.isConnected) return;
      const E = this.model.E;
      this.d.set(k, e.target.value); this.openGroup = E.PARAM_BY_KEY[k].group;
      const had = doc.activeElement === e.target, box = e.target.closest('.field');
      if (box) { box.outerHTML = String(field(this, E.PARAM_BY_KEY[k])); if (had) doc.getElementById('p-' + k).focus({ preventScroll: true }); }
      const n = this.d.changes().length, bar = doc.querySelector('[data-savebar]');
      const bad = this.d.badCount();
      if (n && bar) { bar.querySelector('[data-savecount]').textContent = n + ' ayar değişti.'; bar.querySelector('[data-savebad]').textContent = bad ? bad + ' alan hatalı.' : ''; }
      else if (n) doc.querySelector('[data-main]').insertAdjacentHTML('beforeend', String(savebar(n, bad)));
      else if (bar) { const inBar = bar.contains(doc.activeElement); bar.remove(); if (inBar) app.ctx.focusHead(); }
    });
  }
  actions() {
    return {
      'focus-param': a => { this.openGroup = this.model.E.PARAM_BY_KEY[a].group; this.focusParam = a; },
      defaults: (a, el, ctx) => { this.d.defaults(); ctx.render(true); ctx.toast('Başlangıç değerleri forma yüklendi. Henüz kaydedilmedi.'); },
      'draft-reset': (a, el, ctx) => { this.d.clear(); ctx.render(false); ctx.focusHead(); },
      'draft-review': (a, el, ctx) => {
        this.d.sync(); const bad = this.d.firstBad();
        if (bad) { ctx.toast('Önce hatalı alanı düzeltin: ' + ctx.E.PARAM_BY_KEY[bad].label + '.'); document.getElementById('p-' + bad).focus(); return; }
        ctx.dialog.show(reviewHtml(this), el);
      },
      'draft-save': (a, el, ctx) => {
        // Canlı bağlantıda taslak bağlantı modülüne gider. Motor canlı durumu doğrudan değiştirmez.
        const res = ctx.s.live && ctx.liveSubmit ? ctx.liveSubmit(this.d.draft) : ctx.E.submitDraft(ctx.s, this.d.draft); ctx.dialog.close();
        if (res.ok) this.d.clear();
        ctx.render(false); ctx.focusHead(); ctx.toast(res.msg);
        if (res.ok && res.queued) ctx.navigate('#kararlar');
      },
    };
  }
}
