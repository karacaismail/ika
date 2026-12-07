/* Kısa bildirim. Pencere açıksa bildirim pencerenin içinde gösterilir. */
export class ToastService {
  constructor(el, dialog) { this.el = el; this.dialog = dialog; this.t = 0; }
  show(m) {
    if (this.dialog && this.dialog.status(m)) return;
    this.el.textContent = m; this.el.classList.add('show');
    clearTimeout(this.t); this.t = setTimeout(() => this.el.classList.remove('show'), 5000);
  }
}
