/* Gözlenebilir durum kabı.
   İşler modeli kural motorunun kendi işlevleriyle değiştirir. Örnek: E.resolve().
   Sonra iş, commit() ile değişikliği duyurur. Bütün dinleyiciler haber alır ve arayüz yeniden çizilir.
   Böylece hiçbir iş ekranı doğrudan çizmez. */
export class Store {
  constructor(model) { this.model = model; this.listeners = new Set(); }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  commit(change, info = {}) {
    const out = change ? change(this.model) : undefined;
    this.listeners.forEach(f => f(info));
    return out;
  }
}
