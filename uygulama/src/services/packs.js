/* Sonradan yüklenen paketler: editör (ika-editor.js) ve grafik (ika-grafik.js).
   Paket yalnız gerekince yüklenir. Telefonda gerekmeyen kod indirilmez.
   Aynı anahtarla gelen yeni iş eskisinin yerine geçer. */
import { html } from '../core/html.js';

export class PackLoader {
  constructor({ onChange }) {
    this.onChange = onChange;
    this.packs = {
      editor: { src: 'ika-editor.js', global: 'IkaEditor', state: 'idle', what: 'Editör' },
      grafik: { src: 'ika-grafik.js', global: 'IkaGrafik', state: 'idle', what: 'Grafik' },
    };
    this.waiting = { editor: new Map(), grafik: new Map() };
  }
  state(k) { return this.packs[k].state; }
  setState(k, st) { this.packs[k].state = st; }
  /* Yükleme ya da hata notu. Paket hazırsa not yoktur. */
  note(k) {
    const p = this.packs[k];
    if (p.state === 'loading') return html`<p class="small soft" role="status">${p.what} yükleniyor.</p>`;
    if (p.state !== 'missing' && p.state !== 'broken') return '';
    const why = p.state === 'missing' ? '"' + p.src + '" dosyası bulunamadı. Dosya "ika-panel.html" ile aynı klasörde olmalı.' : '"' + p.src + '" dosyası yüklendi ama çalışmadı. Dosya bozuk ya da eski olabilir.';
    return html`<div class="note-box" role="alert"><p><strong>${p.what} açılamadı.</strong></p><p>${why}</p><div class="btn-row"><button type="button" class="btn" data-act="pack-retry" data-arg="${k}">Yeniden dene</button></div></div>`;
  }
  load(k, then, key = 'iş') {
    const p = this.packs[k];
    if (p.state === 'missing' || p.state === 'broken') return;
    if (globalThis[p.global]) { p.state = 'ready'; then(); return; }
    this.waiting[k].set(key, then);
    if (p.state === 'loading') return;
    // Sayfa bu sırada çiziliyor olabilir. Yükleme notu bir sonraki adımda çizilir.
    p.state = 'loading'; queueMicrotask(() => this.onChange());
    const sc = document.createElement('script'); sc.src = p.src;
    sc.onload = () => {
      p.state = globalThis[p.global] ? 'ready' : 'broken';
      const w = [...this.waiting[k].values()]; this.waiting[k].clear(); this.onChange();
      if (p.state === 'ready') w.forEach(f => f());
    };
    sc.onerror = () => { p.state = 'missing'; this.waiting[k].clear(); sc.remove(); this.onChange(); };
    document.head.appendChild(sc);
  }
}
