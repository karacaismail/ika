/* IKA'nın örnek durumu ve kural kaydı.
   Bu sınıf kural motorunu (IkaEngine) sarar. Arayüz motoru yalnız bu sınıf üzerinden görür.
   Motor ve yardımcılar dışarıdan verilir. Böylece sınıf tarayıcısız testte de çalışır. */
const ORDER_TEXT = [['open', 'Emir borsaya gitti ve bekliyor.'], ['partial', 'Emrin bir kısmı gerçekleşti. Kalan kısım bekliyor.'], ['filled', 'Emrin hepsi gerçekleşti.'],
  ['cancelled', 'Kalan kısım iptal oldu. Gerçekleşen kısım korunur.'], ['unknown', 'Borsa yanıt vermedi. IKA emri yeniden göndermez. Önce borsaya sorar. Bu sırada yeni risk açılmaz.']];

import { timeText } from '../core/format.js';
import { applyLive } from './live.js';
import { liveKey, exportLive, importLive } from './live-store.js';

/* Seçeneklerin riski tek cümlede yazar. Cümle düğmelerin altında bir kez durur.
   Örnek: “Reddet” seçeneği güvenlidir. “Onayla” seçeneği riski artırır. */
export function optionsNote(options) {
  const ad = l => l.map(o => '“' + o.label + '”').join(' ve ') + (l.length > 1 ? ' seçenekleri ' : ' seçeneği ');
  const g = options.filter(o => !o.risk), r = options.filter(o => o.risk);
  if (!r.length) return options.length > 1 ? 'Seçeneklerin hepsi güvenlidir.' : 'Bu seçenek güvenlidir.';
  return (g.length ? ad(g) + 'güvenlidir. ' : '') + ad(r) + 'riski artırır.';
}
export const LIVE_TIME_NOTE = 'Canlı bağlantıda karar süresi işlemez. Karar sizde bekler.';

export class IkaModel {
  constructor({ engine, helpers, storage = null, notify = () => {} }) {
    this.E = engine; this.Y = helpers; this.storage = storage; this.notify = notify; this.liveBase = ''; this.liveSaved = null; this.saveFailed = false;
    this.rules = helpers.ruleStore({ storage, E: engine, toast: notify });
    this.s = this.fresh(true);
  }
  /* Örnek durum: Freqtrade sessiz kaldı. Böylece bir açık sorun ve bir bekleyen karar vardır.
     Kayıtlı kurallar önce yüklenir. Kayıt yarıda okunduysa durum hazır kurallarla yeniden kurulur. */
  fresh(load) {
    const E = this.E;
    let x = E.initialState();
    if (load && !this.rules.load(x)) x = E.initialState();
    E.SIMS.find(k => k.key === 'ft_silent').run(x);
    return x;
  }
  reset() { this.rules.reset(); this.s = this.fresh(false); }
  /* Örnek baştan başlar ama saklanan kurallar kalır. Kurallar canlı bağlantıda da kullanılır. */
  resetKeep() { this.save(); this.s = this.fresh(true); }
  /* Canlı bağlantı. Durum örnek veriden değil, Freqtrade'den gelir. Kayıtlı kurallar korunur. */
  get live() { return !!this.s.live; }
  goLive(snap, base = '') {
    const E = this.E; let x = E.initialState();
    if (!this.rules.load(x)) x = E.initialState();
    // Panelin bu sunucu için sakladığı kayıt yüklenir: coin sınırları, ayarlar, kararlar ve olay kaydı.
    this.liveBase = base; this.liveSaved = null;
    const raw = this.read();
    if (raw) {
      let d = null; try { d = JSON.parse(raw); } catch (e) { d = null; }
      const res = importLive(E, x, d, base);
      if (res.ok) this.liveSaved = raw;
      // Panel okuyamadığı kaydı sessizce atmaz.
      if (!res.ok) this.notify('Kayıtlı coin sınırları ve ayarlar okunamadı. Panel başlangıç değerleriyle çalışıyor.');
      else if (res.paramsDropped) this.notify('Kayıtlı ayarlar geçerli değil. Panel başlangıç ayarlarıyla çalışıyor.');
    }
    this.s = applyLive(E, x, snap);
  }
  updateLive(snap, base = this.liveBase) { if (this.live) applyLive(this.E, this.s, snap); else this.goLive(snap, base); }
  read() { try { return this.storage && this.liveBase ? this.storage.getItem(liveKey(this.liveBase)) : null; } catch (e) { return null; } }
  /* Canlı kayıt yazılır. Kayıt değişmediyse yazılmaz. Sonuç yazılıp yazılmadığını söyler. */
  saveLive() {
    if (!this.live || !this.storage || !this.liveBase) return false;
    const j = JSON.stringify(exportLive(this.s, this.liveBase));
    if (j === this.liveSaved) return false;
    try { this.storage.setItem(liveKey(this.liveBase), j); }
    catch (e) { if (!this.saveFailed) { this.saveFailed = true; this.notify('Tarayıcı kayda izin vermedi. Coin sınırları ve ayarlar sayfa yenilenince kaybolur.'); } return false; }
    this.saveFailed = false; this.liveSaved = j; return true;
  }
  /* Tarayıcıdaki kayıt bu sekmenin bildiğinden farklıysa bu sekme kaydı alır. */
  pullLive() { return this.otherLive({ key: liveKey(this.liveBase), newValue: this.read() }); }
  /* Başka bir sekme kaydı değiştirdi. Bu sekme yeni kaydı alır. Böylece iki sekme birbirinin kaydını ezmez. */
  otherLive(e) {
    if (!e || !this.live || e.key !== liveKey(this.liveBase) || !e.newValue || e.newValue === this.liveSaved) return false;
    let d = null; try { d = JSON.parse(e.newValue); } catch (x) { d = null; }
    // Başka sekmenin eski kaydı bu sekmenin yeni ayarını geri almaz.
    if (!importLive(this.E, this.s, d, this.liveBase, { newer: true }).ok) return false;
    this.liveSaved = JSON.stringify(exportLive(this.s, this.liveBase)); return true;
  }
  goSample() { this.s = this.fresh(true); }
  save() { this.rules.save(this.s); }
  otherTab(e) { return this.rules.otherTab(e); }
  get rulesStale() { return !!this.rules.stale; }

  /* Sık kullanılan hesaplar. */
  total() { return this.s.cash + this.s.coins.reduce((a, c) => a + c.value, 0); }
  coin(id) { return this.s.coins.find(x => x.id === id) || null; }
  rule(id) { return this.E.ruleById(id, this.s); }
  levelName(lv) { return lv === 'E' ? 'Engel: onay bile yetmez' : this.E.LEVELS[lv].name; }
  ruleLevelName(rule) { return this.levelName(this.E.effLevel(this.s, rule)); }
  eventName(ev) { return this.E.EVENTS[ev] || ev; }
  // Emrin beş durumu ve açıklaması. "Rehber" ve "Geçmiş" sayfaları aynı listeyi gösterir.
  // Kararın süresi ve süre dolunca olacak iş. "Durum" ve "Kararlar" sayfaları aynı cümleyi yazar.
  decisionTimeNote(q) {
    // Canlı bağlantıda süre işlemez. IKA süre dolunca kendi başına iş yapmaz.
    if (this.live && q.timeout != null) return LIVE_TIME_NOTE;
    return q.timeout != null ? 'Karar süresi ' + timeText(q.timeout) + '. Süre dolarsa IKA "' + this.E.safeOption(q).label + '" seçeneğini uygular. Örnekte süre kendiliğinden dolmaz.' : 'Bu kararın süresi yok. Karar sizde bekler.';
  }
  orderStates() { return ORDER_TEXT.map(([k, t]) => ({ name: this.E.ORDER_STATUS[k][0], text: t })); }
  /* Kuralın koşulu tek satır yazı olur. Örneğin "(A VE B)". Kural listesi bu yazıyı gösterir. */
  conditionText(rule) {
    // Eski paneldeki gibi koşulun tamamı yazılır. Kuralın temel koşulları da bu yazıdadır.
    const { E, s } = this, tree = E.ruleTree(s, rule, rule.events[0]);
    const text = n => n.all ? join(n.all, ' VE ') : n.any ? join(n.any, ' VEYA ') : n.not ? 'DEĞİL ' + text(n.not) : E.leafText(n, s.params, s);
    // Boş grup yazı üretmez. Boş yazı birleştirmeye girmez. Böylece "( VE x)" gibi bozuk yazı çıkmaz.
    const join = (kids, w) => { const p = kids.map(text).filter(Boolean); return p.length === 0 ? '' : p.length === 1 ? p[0] : '(' + p.join(w) + ')'; };
    const out = tree ? text(tree) : '';
    return out || 'Koşul yok. Kural olay gelince çalışır.';
  }
}
