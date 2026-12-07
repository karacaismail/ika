/* Pencere servisi. Sayfada tek bir <dialog> vardır.
   Pencere kapanınca odak, pencereyi açan düğmeye döner. Ekran yeniden çizildiyse aynı işi yapan yeni düğme bulunur.
   Safari tıklanan düğmeye odak vermez. Bu yüzden açan düğme açıkça verilir. */
export class DialogService {
  constructor(el, { focusHead }) {
    this.el = el; this.body = el.querySelector('[data-dlgbody]'); this.focusHead = focusHead;
    this.returnFocus = null; this.returnKey = null; this.onClose = new Set();
    el.addEventListener('close', () => {
      const b = this.returnFocus, k = this.returnKey; this.returnFocus = null; this.returnKey = null;
      el.classList.remove('wide');
      this.onClose.forEach(f => f());
      const again = b && b.isConnected ? b : k ? document.querySelector('[data-act="' + k[0] + '"][data-arg="' + CSS.escape(k[1]) + '"]') : null;
      // İşten sonra düğme kapanmış olabilir. Örneğin satıştan sonra satış düğmesi kapanır. O zaman odak başlığa gider.
      if (again && !again.disabled) again.focus(); else this.focusHead();
    });
    // Yalnız pencerenin dışına dokunmak pencereyi kapatır.
    el.addEventListener('click', e => {
      if (e.target !== el) return;
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.close();
    });
  }
  get open() { return this.el.open; }
  show(markup, opener, { wide = false } = {}) {
    if (!this.el.open) {
      this.returnFocus = opener || document.activeElement;
      const d = this.returnFocus && this.returnFocus.dataset;
      this.returnKey = d && d.act ? [d.act, d.arg || ''] : null;
    }
    this.el.classList.toggle('wide', wide);
    this.body.innerHTML = String(markup);
    if (!this.el.open) this.el.showModal();
    const f = this.el.querySelector('[data-autofocus]') || this.el.querySelector('h2');
    if (f) f.focus();
  }
  close() { if (this.el.open) this.el.close(); }
  /* Pencere açıkken bildirim pencerenin içinde okunur. */
  status(m) { const st = this.el.open && this.el.querySelector('[data-dlgstatus]'); if (!st) return false; st.className = 'note-box'; st.textContent = m; return true; }
}

/* Pencerenin başlığı ve duyuru alanı. Duyuru alanı baştan boş durur. Ekran okuyucu sonra gelen yazıyı okur. */
export const dialogHead = (esc, title, sub) => '<div class="dialog-head"><h2 id="dlg-title" tabindex="-1">' + esc(title) + '</h2>' + (sub ? '<p class="soft">' + esc(sub) + '</p>' : '') + '<p role="status" data-dlgstatus></p></div>';
