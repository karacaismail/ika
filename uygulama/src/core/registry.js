/* Modül kaydı.
   Her modül kendi ekranlarını ve işlerini buraya yazar. Modüller birbirini içe aktarmaz.
   Uygulama ekranı ve işi yalnız bu kayıttan bulur. */
export class Feature {
  /* Alt sınıf şu iki yöntemi yazar. views: ekran adı -> çizim. actions: iş adı -> işlem. */
  views() { return {}; }
  actions() { return {}; }
  /* Örnek baştan başlayınca modül kendi ekran durumunu sıfırlar. */
  reset() {}
}

export class FeatureRegistry {
  constructor() { this.features = []; this.viewMap = new Map(); this.actionMap = new Map(); }
  register(feature) {
    this.features.push(feature);
    for (const [k, v] of Object.entries(feature.views())) {
      if (this.viewMap.has(k)) throw new Error('Ekran iki kez kayıtlı: ' + k);
      this.viewMap.set(k, v);
    }
    for (const [k, v] of Object.entries(feature.actions())) {
      if (this.actionMap.has(k)) throw new Error('İş iki kez kayıtlı: ' + k);
      this.actionMap.set(k, v);
    }
    return this;
  }
  view(name) { return this.viewMap.get(name); }
  action(name) { return this.actionMap.get(name); }
  reset() { this.features.forEach(f => f.reset()); }
}
