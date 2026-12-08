/* Telefon bildirimi. Nöbetçi önemli kaydı Telegram ile telefonunuza gönderir.
   Bu parça yalnız mesaj gönderir. Telegram'dan komut okumaz. Bu yüzden Telegram'dan bota emir verilemez.
   Bot anahtarını yalnız hesap sahibi "bildirim.sh" betiğiyle yazar. Anahtar hiçbir kayda yazılmaz. */
const ADRES = 'https://api.telegram.org/bot';
const TOKEN = /^\d{5,15}:[A-Za-z0-9_-]{20,80}$/, CHAT = /^-?\d{3,20}$/;
const SAAT_MS = 3600000, AYNI_MS = 600000, SAAT_MAX = 20, UZUN = 500, SURE = 10000, SIRA_MAX = 60;

export class Bildirim {
  constructor({ fetchFn = globalThis.fetch, now = () => Date.now(), token = '', chat = '' } = {}) {
    this.fetchFn = fetchFn; this.now = now;
    this.acik = TOKEN.test(token) && CHAT.test(chat);
    this.token = this.acik ? token : ''; this.chat = this.acik ? chat : '';
    this.sira = []; this.gecen = new Map(); this.giden = []; this.uyardi = 0; this.son = 0; this.hata = false; this.surer = false;
  }
  /* Mesajı sıraya ekler. Aynı mesaj 10 dakika içinde yeniden eklenmez. */
  ekle(text) {
    if (!this.acik || typeof text !== 'string' || !text.trim()) return;
    const now = this.now(), t = text.trim().slice(0, UZUN);
    for (const [k, at] of this.gecen) if (now - at > AYNI_MS) this.gecen.delete(k);
    if (this.gecen.has(t) || this.sira.length >= SIRA_MAX) return;
    this.gecen.set(t, now); this.sira.push(t);
  }
  async yolla(text) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), SURE);
    try {
      const r = await this.fetchFn(ADRES + this.token + '/sendMessage', { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: this.chat, text: 'IKA: ' + text, disable_web_page_preview: true }) });
      this.hata = !r.ok; if (r.ok) this.son = this.now();
    } catch (e) { this.hata = true; } finally { clearTimeout(t); }
  }
  /* Sıradaki mesajları gönderir. Saatte en çok 20 mesaj gider. Sınır dolunca bir uyarı gider. */
  async bosalt() {
    if (!this.acik || this.surer) return;
    this.surer = true;
    try {
      while (this.sira.length) {
        const now = this.now(); this.giden = this.giden.filter(at => now - at < SAAT_MS);
        const text = this.sira.shift();
        if (this.giden.length >= SAAT_MAX) {
          if (now - this.uyardi >= SAAT_MS) { this.uyardi = now; await this.yolla('Bildirim sınırı doldu. Bu saatte başka bildirim gelmez. Paneli açın.'); }
          continue;
        }
        this.giden.push(now); await this.yolla(text);
      }
    } finally { this.surer = false; }
  }
  durum() { return { acik: this.acik, son: this.son, hata: this.hata }; }
}
