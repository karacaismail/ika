/* Bağlantı modülü: panel Freqtrade sunucusuna bağlanır ve gerçek veriyi okur.
   Bağlantı yokken panel örnek veriyle çalışır. Parola yalnız giriş isteğinde kullanılır ve saklanmaz.
   Veri düzenli okunur. Ekran yalnız veri değişince yeniden çizilir. */
import { Feature } from '../../core/registry.js';
import { kanitOku, kanitMetin } from '../../domain/kanit.js';
import { esc, html } from '../../core/html.js';
import { dialogHead } from '../../services/dialog.js';
import * as ui from '../../ui/index.js';
import { liveView, detectEvents, settingEvents } from '../../domain/live-events.js';
import { liveRule, liveReact, liveResolve, liveDraft } from '../../domain/live-rules.js';
import { liveKey, makeBackup, readBackup } from '../../domain/live-store.js';
import { nobetPaketi, imza } from '../../domain/nobet.js';
import { LIVE_COMMANDS, liveCommand, commandReport, staleGap } from '../../domain/live.js';

const POLL_MS = 5000;
// Panel nöbetçinin durumunu bu aralıkla okur.
const NOBET_MS = 30000;
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const iki = n => String(n).padStart(2, '0');
const zaman = ms => { const d = new Date(ms); return d.getDate() + ' ' + AYLAR[d.getMonth()] + ' ' + iki(d.getHours()) + ':' + iki(d.getMinutes()); };

/* Nöbetçinin dış gözü borsayı dinler. Satırlar gözün son gördüğünü söyler. Okunamayan bilgi "okunamadı" diye yazılır. */
const nf3 = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 }).format(n);
function gozRows(g) {
  if (!g || typeof g !== 'object') return [];
  return [['Binance', g.exchUp == null ? 'Nöbetçi henüz ölçmedi.' : g.exchUp ? 'Binance yanıt veriyor.' : 'Binance ' + nf3(g.exchDownMin || 0) + ' dakikadır yanıt vermiyor.'],
    ['USDT fiyatı', typeof g.usdt === 'number' ? nf3(g.usdt) + ' dolar' : 'Nöbetçi fiyatı okuyamadı.'],
    ['Binance\'in çıkaracağı coinler', !Array.isArray(g.delist) ? 'Nöbetçi duyuruyu okuyamadı.' : g.delist.length ? g.delist.join(', ') : 'Duyuru yok.'],
    // Anahtar yalnız gerçek parada vardır. Nöbetçi anahtarla yalnız okuma yapar.
    ['Borsa anahtarı', g.keyOk == null ? 'Nöbetçi anahtarı ölçmedi. Sanal modda anahtar yoktur.' : g.keyOk ? 'Anahtar çalışıyor.' : 'Anahtar çalışmıyor.'],
    ['Borsa cüzdanı', g.wallet && typeof g.wallet === 'object' ? 'Nöbetçi cüzdanı okudu.' : 'Nöbetçi cüzdanı okumadı.'],
    ['Yeni coin adayı', g.aday && typeof g.aday.coin === 'string' ? g.aday.coin + '. Kararınız "Kararlar" bölümünde bekler.' : 'Şu an aday yok.']];
}
/* Alım kuralının geçmiş denemesi. Özeti nöbetçi verir. Bölüm kuralın geçmişte kazandırıp kazandırmadığını söyler. */
function kanitView(f) {
  const nb = f.nb;
  if (nb.var !== true || !nb.d) return '';
  const k = kanitOku(nb.d.kanit), m = kanitMetin(k);
  return ui.Section({ id: 'bg6', title: 'Alım kuralının geçmiş denemesi', body: html`<p><strong data-kanit="${m.sonuc}">${m.baslik}</strong></p><ul class="t-list">${m.satirlar.map(x => html`<li>${x}</li>`)}</ul>
${k ? html`<p class="small soft">Denemenin yapıldığı gün: ${zaman(k.at)}.</p>` : html`<p class="small soft">Denemeyi sunucudaki "gecmis-dene.sh" betiği yapar.</p>`}<p class="small soft">Bu bölüm yatırım tavsiyesi değildir.</p>` });
}
/* Telefon bildiriminin durumu. Bildirimi sunucudaki betik açar. */
function bildirimSatir(b) {
  if (!b || b.acik !== true) return 'Kapalı. Bildirimi sunucudaki "bildirim.sh" betiği açar.';
  if (b.hata) return 'Açık ama son mesaj gönderilemedi.';
  return b.son ? 'Açık. Son mesaj: ' + zaman(b.son) + '.' : 'Açık. Nöbetçi henüz mesaj göndermedi.';
}
/* Nöbetçi bölümü. Nöbetçi sunucuda 7/24 çalışır. Bölüm nöbetçinin durumunu ve son işlerini gösterir. */
function nobetView(f) {
  const nb = f.nb, d = nb.d;
  if (nb.var !== true || !d) return ui.Section({ id: 'bg5', title: '7/24 nöbetçi', body: html`<p>${nb.var === null ? 'Panel nöbetçiyi arıyor.' : 'Panel sunucuda nöbetçi bulamadı. Kurallar yalnız bu panel açıkken çalışır.'}</p>` });
  const ayni = d.imza === nb.imza, rows = Array.isArray(d.kayit) ? d.kayit.slice(0, 8) : [];
  const onayli = Array.isArray(d.onayli) ? d.onayli.filter(c => typeof c === 'string' && /^[A-Z0-9]{2,15}$/.test(c)) : [];
  return ui.Section({ id: 'bg5', title: '7/24 nöbetçi', body: html`<p>Nöbetçi sunucuda çalışır. Nöbetçi kuralları panel kapalıyken de çalıştırır.</p><p>Nöbetçi kuralın satışını size sormadan gönderir. Nöbetçi alım açmaz.</p>
${ui.FactList({ items: [['Durum', d.okuma === 'ok' ? 'Nöbetçi çalışıyor ve Freqtrade\'i okuyor.' : 'Nöbetçi çalışıyor ama Freqtrade\'i okuyamıyor.'], ['Son okuma', d.sonOkuma ? zaman(d.sonOkuma) : 'Henüz okuma yok'],
    ['Kurallar', ayni ? 'Nöbetçideki kurallar bu tarayıcıdaki kurallarla aynı.' : 'Nöbetçideki kurallar bu tarayıcıdaki kurallardan farklı.'], ['Bekleyen karar', String(d.bekleyen || 0)], ['Telefon bildirimi', bildirimSatir(d.bildirim)], ...gozRows(d.dis)] })}
${ayni ? '' : html`<p class="small soft">Başka bir cihazdan kural göndermiş olabilirsiniz. Düğmeye basarsanız nöbetçi bu tarayıcıdaki kuralları kullanır.</p>${ui.ButtonRow({ items: [ui.Button({ label: 'Bu tarayıcıdaki kuralları nöbetçiye gönder', act: 'nobet-gonder' })] })}`}
${onayli.length ? html`<h3>Onayınızla eklenen coinler</h3><p class="small soft">Bu coinleri siz onayladınız. Düğme coini Freqtrade'in listesinden çıkarır. Açık işlem varsa Freqtrade o işlemi izlemeye devam eder.</p>${ui.ButtonRow({ items: onayli.map(c => ui.Button({ label: c + ' coinini listeden çıkar', act: 'nobet-coin-cikar', arg: c })) })}` : ''}
${rows.length ? html`<h3>Nöbetçinin son kayıtları</h3><ul class="t-list">${rows.map(x => html`<li>${zaman(x.at)}. ${x.who}: ${x.text}</li>`)}</ul>` : html`<p class="small soft">Nöbetçi henüz bir kayıt yazmadı.</p>`}` });
}
// Ekranı değiştiren alanlar. "ftLast" her okumada değişir, bu yüzden sayılmaz.
const sig = s => JSON.stringify([s.live, s.liveAlert, s.ftState, s.cash, s.coins, s.orders, { ...s.health, ftLast: 0 }, s.bot, s.ddPct, s.dayLossPct, s.dayGain, s.days, s.closedAll && s.closedAll.length, s.profitSum, s.perf, s.closed && s.closed[0], s.blacklist, s.ftLocks]);
const CONFIRM_WAIT_MS = 500, STOP_KEY = 'ika-canli-durdurma-v1';
// Birden çok sekme açıksa IKA'nın kendi işini aynı anda yalnız bir sekme yapar.
const AUTO_LOCK = 'ika-canli-otomatik';
const REPAUSE = { calls: [{ label: 'yeni alımı durdurma', method: 'POST', path: '/pause', alt: '/stopentry' }], who: 'IKA', mark: 'stop',
  done: 'Freqtrade yeniden başlamış. Sınır hâlâ aşılmış durumda. IKA yeni alımı yeniden durdurdu.', log: 'Freqtrade yeniden başlamış. IKA yeni alımı yeniden durdurdu.' };
const confirmHtml = (c, name, arg) => dialogHead(esc, c.title, c.text) + ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close', autofocus: true }), ui.Button({ label: c.label, act: 'canli-onay', arg: name + '|' + arg, variant: 'primary' })] });
const spot = snap => { const m = snap && snap.config && snap.config.trading_mode; return !m || m === 'spot'; };
const field = (id, label, attrs, hint) => html`<div class="field"><label for="${id}">${label}</label><div class="input-wrap"><input id="${id}" ${attrs} aria-describedby="${id}-h"></div><p class="hint" id="${id}-h">${hint}</p></div>`;

function view(ctx, f) {
  const s = ctx.s, back = ctx.wide ? null : ['diger', 'Diğer'];
  const note = f.note ? html`<p role="status">${f.note}</p>` : '';
  if (s.live) {
    const i = s.liveInfo;
    return html`${ui.PageHeader({ title: 'Bağlantı', back, lead: html`<p class="soft">Panel işlem sunucusuna bağlı. Panel veriyi birkaç saniyede bir okur.</p>` })}${note}
${ui.Section({ id: 'bg1', title: 'Bağlı sunucu', body: html`${ui.FactList({ items: [['Sunucu adresi', f.client.base], ['Borsa', i.exchange || 'Bilinmiyor'], ['İşlem türü', i.dryRun ? 'Sanal işlem. Freqtrade gerçek emir göndermiyor.' : 'Gerçek para. Freqtrade gerçek emir gönderir.'], ['Strateji', i.strategy || 'Bilinmiyor'], ['Freqtrade sürümü', i.version || 'Bilinmiyor']] })}
${f.down ? html`<div class="note-box" role="alert"><p><strong>Sunucuya ulaşılamıyor.</strong></p><p>Ekrandaki veri eski olabilir. Panel yeniden deniyor.</p></div>` : ''}
${ui.ButtonRow({ items: [ui.Button({ label: 'Bağlantıyı kes', act: 'baglanti-kes' })] })}` })}
${nobetView(f)}
${kanitView(f)}
${ui.Section({ id: 'bg4', title: 'Freqtrade ayarı', body: html`<p>Panel Freqtrade'in ayar dosyasını değiştirmez. Dosyayı siz değiştirdiyseniz Freqtrade'e yeniden okutabilirsiniz.</p><p class="small soft">Freqtrade yeniden başlar. Yeni alım yeniden açılabilir. Panel önce onayınızı ister.</p>
${f.down ? '' : ui.ButtonRow({ items: [ui.Button({ label: 'Ayarı yeniden okut', act: 'ayar-okut', dialog: true })] })}` })}
${ui.Section({ id: 'bg3', title: 'Kayıt ve yedek', body: html`<p>Panel coin sınırlarını, ayarları, verdiğiniz kararları ve son 300 olayı bu tarayıcıda saklar. Sayfayı yenilerseniz kayıt geri gelir.</p><p>Panel bekleyen kararları saklamaz. Sorun sürüyorsa panel yeniden bağlanınca kararı yeniden sorar.</p><p>Her sunucunun kaydı ayrıdır. Kayıt başka tarayıcıda ya da başka cihazda görünmez. Kaydı taşımak için yedek dosyasını kullanın.</p><p>Yedek dosyasında sunucu adresi ve olay kaydı vardır. Parola ve oturum anahtarı yoktur.</p>
${ui.ButtonRow({ items: [ui.Button({ label: 'Yedek dosyasını indir', act: 'yedek-al' }), ui.Button({ label: 'Yedek dosyasından geri yükle', act: 'yedek-yukle' })] })}` })}
${ui.Section({ id: 'bg2', title: 'Bu sürümün sınırı', body: html`<p>Satış, dondurma, durdurma ve yeniden başlatma düğmeleri gerçek iş yapar. Panel komutu Freqtrade'e gönderir.</p><p>Kurallar gerçek olaylarla çalışır. IKA yeni alımı kendi başına durdurabilir ve bir coinin alımını dondurabilir.</p>${f.nb.var === true ? html`<p>Kurallar panel kapalıyken de çalışır. Kuralları sunucudaki nöbetçi çalıştırır.</p><p>Nöbetçi kuralın satışını size sormadan gönderir. Panel açıkken de satışı nöbetçi gönderir.</p>` : html`<p>Panel kuralın satışını size sormadan gönderir.</p>`}<p>IKA alım açmaz ve kilit açmaz. Bu işleri yalnız siz yaparsınız.</p><p>Panel bağlanırken ya da uzun bir aradan sonra gördüğü sorunda önce size sorar.</p>${f.nb.var === true ? '' : html`<p>Kurallar yalnız bu panel açıkken çalışır.</p>`}<p>Coin sınırları ve ayarlar panelin kendi kaydıdır. Bu kayıtlar Freqtrade'in ayarını değiştirmez.</p><p>Kuralları canlı bağlantıda da düzenlersiniz. Riski artıran kural değişikliği son onayınızı ister.</p>` })}`;
  }
  const d = f.draft;
  return html`${ui.PageHeader({ title: 'Bağlantı', back, lead: html`<p class="soft">Panel şu an örnek veriyle çalışıyor. Gerçek veriyi görmek için işlem sunucusuna bağlanın.</p>` })}${note}
${ui.Section({ id: 'bg2', title: 'Bağlanmadan önce', body: html`<ul class="t-list"><li>Sunucu yalnız Tailscale ağından açılmalı.</li><li>Freqtrade ayarında bu panelin adresine izin verilmeli. Ayarın adı "CORS_origins" ayarıdır.</li><li>Bağlanınca satış ve durdurma düğmeleri gerçek emir gönderir.</li><li>Bağlanınca kurallar çalışır. IKA yeni alımı kendi başına durdurabilir. IKA kuralın satışını da size sormadan gönderebilir.</li></ul>` })}
${ui.Section({ id: 'bg1', title: 'Sunucuya bağlan', body: html`${f.err ? html`<div class="note-box" role="alert" tabindex="-1" data-bg-err><p><strong>Bağlantı kurulamadı.</strong></p><p>${f.err}</p></div>` : ''}
<form class="u-form" data-form="baglan" novalidate>
${field('bg-adres', 'Sunucu adresi', html`type="url" inputmode="url" autocomplete="url" autocapitalize="off" spellcheck="false" value="${d.base}"`, 'Freqtrade sunucusunun adresini yazın. Örneğin "http://sunucu:8080".')}
${field('bg-kullanici', 'Kullanıcı adı', html`type="text" autocomplete="username" autocapitalize="off" spellcheck="false" value="${d.user}"`, 'Freqtrade ayarındaki kullanıcı adını yazın.')}
${field('bg-parola', 'Parola', html`type="password" autocomplete="current-password"`, 'Panel parolayı saklamaz. Parola yalnız giriş için kullanılır.')}
<div class="btn-row"><button type="button" class="btn btn-quiet" data-act="parola-goster" aria-pressed="false" aria-controls="bg-parola">Parolayı göster</button></div>
<p class="small soft" id="bg-sonuc">Bağlanınca düğmeler gerçek emir gönderir. Kurallar da çalışmaya başlar.</p>
<div class="btn-row"><button type="submit" class="btn btn-primary" data-act="baglan" aria-describedby="bg-sonuc"${f.busy ? html` disabled` : ''}>${f.busy ? 'Bağlanılıyor' : 'Bağlan'}</button></div>
</form>` })}`;
}

export class BaglantiFeature extends Feature {
  constructor(client) { super(); this.client = client; this.err = ''; this.note = ''; this.busy = false; this.down = false; this.connecting = false; this.timer = 0; this.run = 0; this.stale = false; this.sending = false; this.epoch = 0; this.backlog = []; this.draining = false; this.draft = { base: client.base, user: '' }; this.nb = { var: null, d: null, at: 0, imza: '', esas: null, busy: false }; }
  views() { return { baglanti: ctx => view(ctx, this) }; }
  /* Üst çubuk bağlantının durumunu buradan okur. */
  /* Bağlantının ve nöbetçinin özeti. "Özet" sayfası bu özeti okur. */
  state() {
    const nb = this.nb, d = nb.d;
    return { down: this.down, connecting: this.connecting, nb: { var: nb.var, ...(nb.var === true && d ? { okuma: d.okuma, sonOkuma: d.sonOkuma, bekleyen: d.bekleyen || 0, ayni: d.imza === nb.imza, bildirim: d.bildirim || null, kanit: d.kanit || null, kayit: Array.isArray(d.kayit) ? d.kayit : [], vaka: d.vaka || null } : {}) } };
  }
  get working() { return this.sending || this.draining; }
  install(app) {
    this.app = app; const doc = document;
    app.liveRun = (name, arg, el) => { if (!LIVE_COMMANDS.has(name)) return false; this.command(name, arg, el); return true; };
    // Ayar sayfası canlı bağlantıda taslağı buraya verir.
    app.ctx.liveSubmit = draft => this.submit(draft);
    // Editörler kuralı motora verir. Motor canlı durumda kaydı bu yola yollar.
    app.ctx.E.liveRule = (s, d) => this.ruleSubmit(s, d);
    doc.addEventListener('submit', e => { if (e.target.closest && e.target.closest('[data-form="baglan"]')) e.preventDefault(); });
    // Yazılan adres ve kullanıcı adı yeniden çizimde kaybolmaz. Parola bellekte tutulmaz.
    doc.addEventListener('input', e => { const id = e.target.id; if (id === 'bg-adres') this.draft.base = e.target.value; else if (id === 'bg-kullanici') this.draft.user = e.target.value; });
    app.hook('go', () => { this.note = ''; return null; });
    // Kayıtlı bağlantı varsa panel açılışta yeniden bağlanır.
    if (this.client.connected) { this.connecting = true; this.start(); }
  }
  get interval() { return Number(globalThis.IKA_POLL_MS) || POLL_MS; }
  /* Okuma döngüsü. Bir okumadaki hata döngüyü durdurmaz. */
  start() { this.stop(); const id = ++this.run; const loop = async () => { try { await this.tick(id); } catch (e) { console.error(e); } if (id === this.run) this.timer = setTimeout(loop, this.interval); }; loop(); }
  /* Okur bir alana yazarken ekran yeniden çizilmez. Çizim yazma bitince yapılır. Böylece yazılan değer silinmez. */
  paint() { const a = document.activeElement, typing = !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); this.stale = typing; if (!typing) this.app.refresh(); }
  stop() { this.run++; clearTimeout(this.timer); this.backlog = []; }
  async tick(id) {
    const { model } = this.app, ctx = this.app.ctx;
    let snap; const ep = this.epoch;
    // Nöbetçinin dış gözü borsayı dinler. Panel bu bilgiyi okumaya ekler. Böylece panel de aynı olayı görür.
    try { snap = await this.client.snapshot(); if (this.nb.var === true && this.nb.d && this.nb.d.dis) snap.dis = this.nb.d.dis; }
    catch (e) {
      if (id !== this.run) return;
      if (e.kind === 'auth') {
        this.stop(); this.down = false; this.connecting = false; ctx.dialog.close();
        if (model.live) model.goSample();
        this.err = 'Oturum kapandı. Yeniden bağlanın.'; this.app.refresh(); ctx.toast('Sunucu oturumu kapandı. Panel örnek veriye döndü.');
        return;
      }
      if (!this.down) { this.down = true; this.connecting = false; if (model.live) model.s.health.ft = 'bad'; this.paint(); }
      else if (this.stale) this.paint();
      return;
    }
    // Bir komut gönderildiyse eski okuma ekrana yazılmaz.
    if (id !== this.run || ep !== this.epoch) return;
    // Panel yalnız spot işlemi anlar. Başka türde sayılar yanlış çıkar.
    if (!spot(snap)) { this.drop('Bu sunucu spot işlem yapmıyor. Panel yalnız spot işlemi gösterir.'); return; }
    const before = sig(model.s), was = this.down || this.connecting;
    // Örnek veriyle açılan pencere canlı veride iş yapmaz.
    if (!model.live) ctx.dialog.close();
    // Başka sekme kaydı değiştirdiyse bu sekme önce o kaydı alır.
    if (model.live && !this.working) model.pullLive();
    const seen = model.live ? liveView(model.s) : null;
    // Uzun bir aradan sonra panel arada olanı bilmez. O okumanın olaylarında IKA kendi başına iş yapmaz, önce sorar.
    const gap = model.live && staleGap(model.s, snap.at);
    model.updateLive(snap, this.client.base); this.down = false; this.connecting = false;
    const evs = detectEvents(seen, liveView(model.s), model.s.params);
    if (gap) evs.forEach(e => { e.first = true; });
    const news = this.emit(evs);
    const by = this.markedBy, s = model.s, running = s.ftState === 'running';
    s.liveAlert = by && running ? 'Yeni alımı ' + (by === 'IKA' ? 'IKA durdurmuştu' : 'siz durdurmuştunuz') + ' ama Freqtrade yeniden alım yapıyor. Sunucu yeniden başlamış olabilir.' : '';
    // IKA'nın durdurması Freqtrade yeniden başlayınca silinir. Sınır hâlâ aşılmışsa IKA alımı yeniden durdurur.
    if (!running) this.repaused = false;
    else if (by === 'IKA' && !this.repaused && (s.ddPct >= s.params.drawdown || s.dayLossPct >= s.params.dayLoss)) { this.repaused = true; this.backlog.push({ plan: REPAUSE, text: 'yeni alımı yeniden durdurma' }); }
    if (was || news || this.stale || sig(model.s) !== before) this.paint();
    model.saveLive();
    this.nobet();
    // Bağlantı yokken bekleyen olay şimdi kurala gider.
    this.drain();
  }
  /* Olaylar kayda yazılır. Sorun bildiren olay ayrıca ekranda duyurulur. Sonuç olay sayısıdır. */
  emit(evs) {
    const { model } = this.app, ctx = this.app.ctx;
    if (!evs.length) return 0;
    // Kayıt yeni olayı en üste koyar. Bu yüzden olaylar sondan başa yazılır.
    for (const e of evs) ctx.E.log(model.s, '-', e.text, 'Olay');
    const alerts = evs.filter(e => e.tone === 'bad' || e.tone === 'warn');
    if (alerts.length) ctx.toast(alerts.length === 1 ? alerts[0].text : alerts.length + ' yeni olay var. İlki şudur: ' + alerts[0].text);
    // Olay kurala gider. Kural ekran çizildikten sonra çalışır.
    setTimeout(() => this.react(evs));
    return evs.length;
  }
  /* Bağlantı kapanır ve panel örnek veriye döner. */
  drop(msg, toast = 'Bağlantı kapandı. Panel örnek veriye döndü.') {
    const { model } = this.app;
    this.stop(); this.client.logout(); this.down = false; this.connecting = false; this.app.ctx.dialog.close();
    if (model.live) model.goSample();
    this.err = msg; this.app.refresh(); this.app.ctx.toast(toast);
  }

  /* Düğmenin gerçek işi. Panel komutu gönderir, sonra durumu sunucudan yeniden okur.
     Panel sonucu tahmin etmez. Ekran yalnız sunucunun söylediğini gösterir. */
  async command(name, arg, el, confirmed = false) {
    const { model, registry } = this.app, ctx = this.app.ctx;
    if (name === 'canli-onay') { const i = String(arg).indexOf('|'); return this.command(arg.slice(0, i), arg.slice(i + 1), el, true); }
    if (this.sending) { ctx.toast('Önceki iş sürüyor. Bitmesini bekleyin.'); return; }
    if (this.down) { ctx.toast('Sunucuya ulaşılamıyor. İş gönderilmedi.'); return; }
    // Pencere yeni açıldıysa onay sayılmaz. Böylece basılı tutulan tuş ya da çift tıklama iş göndermez.
    if (ctx.dialog.open && performance.now() - this.app.dlgAt < CONFIRM_WAIT_MS) return;
    if (name === 'acil-ok') { const pick = ctx.dialog.el.querySelector('[aria-checked="true"]'); arg = pick ? pick.dataset.arg : ''; }
    // Gönderim bayrağını yalnız "execute" tutar. Böylece bir iş sürerken ikinci iş başlamaz.
    if (name === 'karar') { try { await this.decide(arg); } catch (e) { console.error(e); this.app.refresh(); ctx.toast('Karar uygulanamadı. Ekrandaki durumu denetleyin.'); } this.drain(); return; }
    if (name === 'raise-go') { this.raise(arg); return; }
    const plan = liveCommand(model.s, name, arg, Date.now());
    if (plan.pass) { registry.action(name)(arg, el, ctx); return; }
    if (plan.error) { ctx.toast(plan.error); return; }
    if (plan.confirm && !confirmed) { ctx.dialog.show(confirmHtml(plan.confirm, name, arg), el); return; }
    await this.execute(plan);
  }
  /* Planı gönderir. Sonra durumu sunucudan yeniden okur ve sonucu söyler.
     Plan sizin düğmenizden ya da bir kuraldan gelir. Kuralın planında işi "IKA" yapmış sayılır. */
  async execute(plan) {
    const { model } = this.app, ctx = this.app.ctx, who = plan.who || 'Siz';
    const run = this.run, state = model.s, results = [];
    const gone = () => run !== this.run || model.s !== state;
    this.sending = true; this.epoch++;
    try {
      // Motor durmadan önce açık işlem bir kez daha sunucudan okunur.
      if (plan.precheck === 'idle') {
        let st = null; try { st = await this.client.get('/status'); } catch (e) { /* aşağıda söylenir */ }
        if (gone()) return;
        if (!Array.isArray(st) || st.length) { ctx.dialog.close(); ctx.toast(st ? 'Açık işlem var. Freqtrade durdurulmadı.' : 'Açık işlemler okunamadı. Freqtrade durdurulmadı.'); return; }
      }
      // Coin sınırı panelin kendi kaydıdır. Sınır komuttan önce değişir.
      const before = plan.cap ? liveView(model.s) : null;
      if (plan.cap) { const coin = model.coin(plan.cap.coin); if (coin) { coin.cap = plan.cap.value; model.s.pv++; } model.saveLive(); }
      for (const c of plan.calls) {
        let err = null;
        try {
          const res = await this.send(c);
          // Kara liste isteği hatayı 200 cevabının içinde söyler.
          if (c.errors && res && res.errors && Object.keys(res.errors).length) err = Object.assign(new Error('http'), { kind: 'http', status: 400, detail: Object.keys(res.errors).join(', ') });
        } catch (e) { err = e; }
        if (err && err.kind === 'auth') {
          if (gone()) return;
          ctx.dialog.close(); this.drop('Oturum kapandı. Yeniden bağlanın.', results.length ? 'Oturum kapandı. İşin bir kısmı gönderildi. Yeniden bağlanın ve durumu denetleyin.' : 'Oturum kapandı. İş gönderilmedi.'); return;
        }
        // Yalnız sunucunun açık reddi "kabul edilmedi" sayılır. Ötesi bilinmeyen sonuçtur.
        const refused = err && err.kind === 'http' && ((err.status >= 400 && err.status < 500) || (err.status === 502 && err.detail));
        results.push({ label: c.label, state: !err ? 'ok' : refused ? 'refused' : 'unknown', detail: err ? err.detail : '' });
        if (err && !c.soft) break;
      }
      // Bağlantı iş sürerken kesildiyse panel örnek veriye dokunmaz.
      if (gone()) { ctx.toast('Bağlantı iş sürerken kesildi. Gönderilen işin sonucu bu ekranda görünmez.'); return; }
      const report = commandReport(plan, results);
      // Sınır komuttan önce değişti. Satış tamamlanmadıysa panel bunu açıkça söyler.
      if (plan.cap && !report.ok) report.text = plan.cap.coin + ' üst sınırı yüzde ' + plan.cap.value + ' oldu. Satış tamamlanmadı. ' + report.text;
      ctx.E.log(model.s, '-', report.ok ? plan.log : 'İş tamamlanmadı. ' + report.text, who);
      if (report.ok && plan.mark) this.mark(plan.mark === 'stop', who);
      // IKA'nın kendi işi sizin açık pencerenizi kapatmaz.
      if (who !== 'IKA') ctx.dialog.close();
      this.epoch++;
      try { await this.tick(this.run); } catch (e) { console.error(e); }
      if (gone()) return;
      // Sınır azaldı ama satış gitmediyse pay sınırın üstünde kalır. Bu durum olay olur ve IKA kararınızı sorar.
      if (before && (!plan.calls.length || !report.ok)) this.emit(settingEvents(before, model.s.params, model.s));
      if (who === 'IKA') this.paint(); else this.app.refresh();
      ctx.toast(report.text);
    } finally { this.sending = false; this.drain(); }
  }
  /* Olay kurala verilir. Kural koşula bakar ve işi seçer. IKA yalnız riski azaltan işi kendi başına gönderir.
     Olaylar sırayla işlenir. Bir iş sürerken yeni olay sırada bekler. */
  react(evs) { for (const e of evs) if (e.ev) this.backlog.push(e); this.drain(); }
  async drain() {
    const { model } = this.app, ctx = this.app.ctx, run = this.run;
    const can = () => this.backlog.length && model.live && !this.sending && !this.down && run === this.run;
    if (this.draining || !can()) return;
    this.draining = true;
    try {
      while (can()) {
        const e = this.backlog.shift();
        // Bir olaydaki hata öbür olayları durdurmaz. Hata kayda yazılır.
        try { await this.alone(() => this.handle(e, run)); }
        catch (err) { console.error(err); ctx.E.log(model.s, '-', 'Olay işlenemedi: ' + (e.text || e.ev) + ' Hiçbir iş gönderilmedi.', 'IKA'); this.paint(); }
      }
    } finally { this.draining = false; }
  }
  alone(fn) { const locks = globalThis.navigator && navigator.locks; return locks ? locks.request(AUTO_LOCK, fn) : fn(); }
  async handle(e, run) {
    const { model } = this.app, ctx = this.app.ctx;
    // Kural çalışmadan önce durum sunucudan yeniden okunur. Başka bir sekme işi yapmış olabilir.
    await this.tick(run);
    if (this.down || !model.live || run !== this.run || this.sending) { if (run === this.run && model.live) this.backlog.unshift(e); return; }
    if (e.plan) { if (model.s.ftState === 'running') await this.execute(e.plan); return; }
    // Panel kuralın satışını kendisi gönderir. Nöbetçi çalışıyorsa satışı nöbetçi gönderir ve panel göndermez.
    // Panel nöbetçiyi henüz ararken satışı sorar. Böylece aynı satış iki kez gitmez.
    const nb = this.nb, nobetci = nb.var === true && !!nb.d && nb.d.okuma === 'ok';
    const out = liveReact(ctx.E, model.s, e, Date.now(), { hold: !!e.first, selfSell: nb.var === false, leaveSells: nobetci });
    model.saveLive();
    // Panel kuralın seçimini kayda yazar. Karar gerekiyorsa bunu ekranda da söyler.
    [...out.lines].reverse().forEach(l => ctx.E.log(model.s, out.win || '-', l, 'IKA'));
    if (out.lines.length) this.paint();
    if (out.asks.length) ctx.toast('Kararınız gerekiyor: ' + out.asks[0].title);
    if (out.plan) await this.execute(out.plan);
  }
  /* Kararınız uygulanır. Kararı siz verdiğiniz için riski artıran iş de gönderilir. */
  async decide(arg) {
    const { model } = this.app, ctx = this.app.ctx, i = String(arg).lastIndexOf('|');
    const out = liveResolve(ctx.E, model.s, arg.slice(0, i), arg.slice(i + 1), Date.now());
    if (!out.ok) { this.app.refresh(); ctx.toast(out.msg); return; }
    ctx.E.log(model.s, '-', out.label, 'Siz');
    out.notes.forEach(n => ctx.E.log(model.s, '-', n, 'IKA'));
    if (out.events && out.events.length) this.emit(out.events);
    // Onaylanan kural değişikliği hemen saklanır.
    model.save(); model.saveLive();
    if (out.plan) { await this.execute(out.plan); return; }
    ctx.render(false); ctx.focusHead(); ctx.toast(out.notes.length ? out.label + ' ' + out.notes[0] : 'Kararınız uygulandı: ' + out.label.replace(/^Kararınız: /, ''));
  }
  /* Pay artırma isteği kurala gider. Kural izin verirse son onayınız "Kararlar" bölümünde bekler. */
  raise(id) {
    const { model } = this.app, ctx = this.app.ctx, s = model.s, c = model.coin(id);
    if (!c) return;
    const out = liveReact(ctx.E, s, { ev: 'CAP_RAISE', facts: ctx.E.capFacts(s, id, c.cap + s.params.raiseStep), text: id + ' üst sınırı için artış istendi.' });
    [...out.lines].reverse().forEach(l => ctx.E.log(s, out.win || '-', l, 'IKA'));
    ctx.dialog.close(); ctx.render(false);
    model.saveLive();
    if (out.asks.length) { ctx.toast('Son onayınız bekleniyor.'); ctx.navigate('#kararlar'); }
    else ctx.toast(out.message || 'Kurallar bu artışa izin vermiyor.');
  }
  /* Ayar taslağı kaydedilir. Yeni ayar bir sınırı aştırıyorsa bu durum olay olur. */
  submit(draft) {
    const { model } = this.app, ctx = this.app.ctx, s = model.s;
    if (this.sending) return { ok: false, msg: 'Önceki iş sürüyor. Bitmesini bekleyin.' };
    const before = liveView(s), old = s.params, res = liveDraft(ctx.E, s, draft);
    if (res.ok && !res.queued) this.emit(settingEvents(before, old, s));
    model.saveLive();
    return res;
  }
  /* Kural taslağı kaydedilir. Kural panelin kendi kaydıdır. Sunucuya istek gitmez. */
  ruleSubmit(s, d) {
    const { model } = this.app, ctx = this.app.ctx;
    if (s !== model.s || !model.live) return { ok: false, msg: 'Veri kaynağı değişti. Kuralı yeniden kaydedin.' };
    if (this.sending) return { ok: false, msg: 'Önceki iş sürüyor. Bitmesini bekleyin.' };
    if (model.rulesStale) return { ok: false, msg: 'Kurallar başka bir sekmede değişti. Önce sayfayı yenileyin.' };
    const res = liveRule(ctx.E, s, d);
    if (res.ok) { model.save(); model.saveLive(); }
    return res;
  }
  /* Yedek dosyası indirilir. Dosya kuralları ve canlı kaydı taşır. */
  backup() {
    const { model } = this.app, doc = document;
    const url = URL.createObjectURL(new Blob([makeBackup(this.app.ctx.E, model.s, this.client.base)], { type: 'application/json' }));
    const link = doc.createElement('a'); link.href = url; link.download = 'ika-yedek-' + new Date().toISOString().slice(0, 10) + '.json'; doc.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.app.ctx.toast('Yedek dosyası indirildi.');
  }
  /* Yedek dosyası seçilir ve denetlenir. Panel yedeği yüklemeden önce onay ister. */
  pick(el) {
    const ctx = this.app.ctx, inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      let text = ''; try { text = f.size > 1000000 ? '' : await f.text(); } catch (e) { text = ''; }
      if (!this.app.model.live) return;
      const res = readBackup(ctx.E, text || null, this.client.base, this.app.model.s);
      if (!res.ok) { ctx.toast(res.msg); return; }
      this.pending = res;
      ctx.dialog.show(dialogHead(esc, 'Yedek geri yüklensin mi?', 'Yedekteki coin sınırları, ayarlar, kurallar, verilmiş kararlar ve olay kaydı şimdikilerin yerine geçer. Bekleyen kararlar yüklenmez.') +
        html`<p>${res.summary}</p>${res.risks.length ? html`<div class="note-box" role="alert"><p><strong>Bu yedek riski artırır.</strong></p><ul>${res.risks.map(r => html`<li>${r}</li>`)}</ul></div>` : html`<p>Bu yedek şimdiki duruma göre riski artırmıyor.</p>`}<p>Panel yedeği yükledikten sonra sayfayı yeniler.</p>` +
        ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close', autofocus: true }), ui.Button({ label: 'Yedeği geri yükle', act: 'yedek-onay', variant: 'primary' })] }), el);
    });
    inp.click();
  }
  /* Onaylanan yedek tarayıcı kaydına yazılır. Sonra sayfa yenilenir ve panel kaydı olağan denetimle okur. */
  restore() {
    const ctx = this.app.ctx, res = this.pending, st = this.client.storage;
    if (!res || !st || this.working || !this.app.model.live || res.live.base !== this.client.base) return;
    if (performance.now() - this.app.dlgAt < CONFIRM_WAIT_MS) return;
    this.pending = null; this.stop(); ctx.dialog.close();
    // Önce eski kayıtlar alınır. Yazma yarıda kalırsa eski kayıtlar geri konur.
    const k = liveKey(this.client.base), old = [st.getItem(k), st.getItem(ctx.Y.RULE_STORE)];
    try { st.setItem(ctx.Y.RULE_STORE, JSON.stringify(res.rules)); st.setItem(k, JSON.stringify(res.live)); }
    catch (e) {
      try { [k, ctx.Y.RULE_STORE].forEach((key, i) => (old[i] == null ? st.removeItem(key) : st.setItem(key, old[i]))); } catch (x) { /* tarayıcı kayda izin vermiyor */ }
      ctx.toast('Tarayıcı kayda izin vermedi. Yedek yüklenmedi.'); this.start(); return;
    }
    location.reload();
  }
  /* Panel nöbetçinin durumunu okur. Kurallar bu tarayıcıda değiştiyse panel yeni kaydı nöbetçiye gönderir.
     Nöbetçide hiç kayıt yoksa panel kaydı ilk kez gönderir. "force" düğmeden gelen istektir.
     Nöbetçinin hatası Freqtrade bağlantısını etkilemez. */
  async nobet(force = false) {
    const nb = this.nb, { model } = this.app, ctx = this.app.ctx;
    if (nb.busy || !model.live) return;
    const paket = nobetPaketi(ctx.E, model.s, this.client.base), im = imza(paket), now = Date.now();
    if (nb.esas === null) nb.esas = im;
    const changed = im !== nb.esas, gor = () => JSON.stringify([nb.var, nb.imza, nb.d && [nb.d.imza, nb.d.okuma, Math.floor((nb.d.sonOkuma || 0) / 60000), nb.d.bekleyen, nb.d.kayit && nb.d.kayit[0], nb.d.onayli, nb.d.kanit && nb.d.kanit.at, nb.d.bildirim && [nb.d.bildirim.acik, nb.d.bildirim.hata], nb.d.dis && [nb.d.dis.exchUp, nb.d.dis.usdt, nb.d.dis.delist, nb.d.dis.keyOk, nb.d.dis.aday], nb.d.vaka && [nb.d.vaka.hata, nb.d.vaka.ozet, Array.isArray(nb.d.vaka.kartlar) && nb.d.vaka.kartlar.map(k => k && [k.id, k.asama, k.ciddiyet, k.sira, k.sustu, k.kontrol, Array.isArray(k.gunluk) && k.gunluk.length && k.gunluk[0].at, k.eski]), Array.isArray(nb.d.vaka.kapananlar) && nb.d.vaka.kapananlar.map(k => k && [k.id, k.kapandi]), nb.d.vaka.kapaliEski]]]), eski = gor();
    if (!force && !changed && now - nb.at < NOBET_MS) { nb.imza = im; return; }
    nb.busy = true; nb.at = now;
    try {
      let d = await this.client.side('GET', '/ika/durum');
      if (!d || d.v !== 1) throw Object.assign(new Error('http'), { kind: 'http', status: 404 });
      if (!d.imza || changed || force) { await this.client.side('PUT', '/ika/kayit', paket); nb.esas = im; d = await this.client.side('GET', '/ika/durum'); }
      nb.var = true; nb.d = d;
      if (force) ctx.toast('Kurallar nöbetçiye gönderildi.');
    } catch (e) {
      // Nöbetçi kurulu değilse adres yoktur. Geçici hatada son bilinen durum ekranda kalır.
      if (nb.var !== true || (e && e.kind === 'http' && e.status === 404)) { nb.var = false; nb.d = null; }
      if (force) ctx.toast(e && e.kind === 'http' && e.status === 400 ? 'Nöbetçi bu kuralları kabul etmedi.' + (e.detail ? ' Neden: ' + e.detail : '') : 'Nöbetçiye ulaşılamadı. Kurallar gönderilmedi.');
    } finally { nb.imza = im; nb.busy = false; }
    if (gor() !== eski) this.paint();
  }
  /* Bir vaka için yaptığınız iş nöbetçiye gider. Nöbetçi işi kabul etmezse nedenini yazar. */
  async vaka(id, ad, veri) {
    if (!this.app.model.live) return { ok: false, msg: 'Bu iş yalnız canlı bağlantıda gönderilir.' };
    try { await this.client.side('PUT', '/ika/vaka', { id, eylem: ad, veri }); }
    catch (e) {
      const http = e && e.kind === 'http';
      return { ok: false, msg: http && e.status === 400 && e.detail ? e.detail : http && e.status === 404 ? 'Sunucudaki nöbetçi bu işi tanımıyor.' : 'Nöbetçiye ulaşılamadı. İş kaydedilmedi.' };
    }
    // Süren bir okuma varsa önce o biter. Sonra panel yeni durumu okur. Böylece kart bayat kalmaz.
    for (let i = 0; i < 50 && this.nb.busy; i++) await new Promise(r => setTimeout(r, 100));
    this.nb.at = 0; await this.nobet();
    return { ok: true };
  }
  async send(c) {
    // "side" isteği nöbetçiye gider. Öbür istekler Freqtrade'e gider.
    if (c.side) return this.client.side(c.method, c.path, c.body);
    try { return await this.client.request(c.method, c.path, c.body, { timeout: c.timeout }); }
    catch (e) { if (c.alt && e.kind === 'http' && (e.status === 404 || e.status === 405)) return this.client.request(c.method, c.alt, c.body, { timeout: c.timeout }); throw e; }
  }
  /* Panel sizin durdurmanızı hatırlar. Freqtrade yeniden başlarsa alım yeniden açılır. Panel bunu o zaman söyler. */
  mark(on, who = 'Siz') { try { const st = this.client.storage; if (!st) return; if (on) st.setItem(STOP_KEY, who + ':' + Date.now()); else st.removeItem(STOP_KEY); } catch (e) { /* tarayıcı kayda izin vermiyor */ } }
  /* Alımı kimin durdurduğu: "Siz", "IKA" ya da boş. */
  get markedBy() { try { const v = this.client.storage && this.client.storage.getItem(STOP_KEY); return !v ? '' : v.startsWith('IKA:') ? 'IKA' : 'Siz'; } catch (e) { return ''; } }
  async connect() {
    const { model } = this.app, ctx = this.app.ctx, doc = document, val = id => (doc.getElementById(id) || {}).value || '';
    if (this.busy) return;
    const base = val('bg-adres'), user = val('bg-kullanici'), pass = val('bg-parola');
    this.draft = { base, user }; this.busy = true; this.err = ''; this.note = ''; ctx.render(false);
    let res = await this.client.login(base, user, pass);
    if (res.ok) {
      try {
        const snap = await this.client.snapshot();
        if (spot(snap)) { ctx.dialog.close(); this.mark(false); model.goLive(snap, this.client.base); this.emit(detectEvents(null, liveView(model.s), model.s.params)); }
        else { this.client.logout(); res = { ok: false, msg: 'Bu sunucu spot işlem yapmıyor. Panel yalnız spot işlemi gösterir.' }; }
      } catch (e) { this.client.logout(); res = { ok: false, msg: 'Giriş yapıldı ama veri okunamadı. Sunucunun Freqtrade olduğunu ve çalıştığını denetleyin.' }; }
    }
    this.busy = false;
    if (!res.ok) { this.err = res.msg; ctx.render(false); const box = doc.querySelector('[data-bg-err]'); if (box) box.focus(); return; }
    this.down = false; this.note = 'Bağlantı kuruldu. Panel artık gerçek veriyi gösteriyor.';
    ctx.render(false); ctx.focusHead(); this.start();
  }
  actions() {
    return {
      baglan: () => { this.connect(); },
      // Parola yazılırken görülebilir. Böylece okur yanlış yazdığını gönderimden önce fark eder.
      'parola-goster': (a, el) => { const i = document.getElementById('bg-parola'); if (!i) return; const on = i.type === 'password'; i.type = on ? 'text' : 'password'; el.textContent = on ? 'Parolayı gizle' : 'Parolayı göster'; el.setAttribute('aria-pressed', String(on)); },
      'yedek-al': () => { if (this.app.model.live) this.backup(); },
      'yedek-yukle': (a, el) => { if (this.app.model.live) this.pick(el); },
      'yedek-onay': () => { this.restore(); },
      'nobet-gonder': () => { if (this.app.model.live) this.nobet(true); },
      // Onayınızla eklenen coin listeden çıkar. Çıkarma riski azaltır. İstek nöbetçiye gider.
      'nobet-coin-cikar': async a => {
        if (!this.app.model.live || !/^[A-Z0-9]{2,15}$/.test(a || '')) return;
        try { await this.client.side('PUT', '/ika/coin', { coin: a, karar: 'cikar' }); this.app.ctx.toast(a + ' listeden çıkarıldı. Freqtrade bunu bir dakika içinde okur.'); }
        catch (e) { this.app.ctx.toast(a + ' listeden çıkarılamadı.' + (e && e.detail ? ' Neden: ' + e.detail : '')); }
        this.nb.at = 0; this.nobet();
      },
      // Onay düğmesi yalnız canlı bağlantıda iş yapar. İşi "command" yürütür.
      'canli-onay': (a, el, ctx) => { ctx.dialog.close(); },
      // Bu üç iş yalnız canlı bağlantıda vardır. Komutu "command" gönderir.
      'kara-al': () => {}, 'kara-cikar': () => {}, 'ayar-okut': () => {},
      'baglanti-kes': (a, el, ctx) => {
        if (this.sending) { ctx.toast('Bir iş gönderiliyor. İş bitince bağlantıyı kesin.'); return; }
        this.stop(); this.client.logout(); this.mark(false); this.down = false; this.err = ''; this.draft = { base: this.draft.base, user: this.draft.user };
        ctx.model.goSample(); this.note = 'Bağlantı kesildi. Panel örnek veriyle çalışıyor.';
        ctx.render(false); ctx.focusHead();
      },
    };
  }
}
