/* Vakalar modülü. Vaka, sonucu izlenen bir olaydır.
   Canlı bağlantıda vakaları sunucudaki nöbetçi tutar. Panel kartları nöbetçiden okur ve işi nöbetçiye gönderir.
   Örnek veride panel üç örnek vakayı kendi belleğinde tutar. Böylece ekran bağlantısız da denenir.
   Her kartta tek ana düğme vardır. Öbür işler "Başka bir iş" penceresindedir. Böylece kart kalabalık olmaz.
   Her vakanın günlüğü kapalı bir bölümde durur. Kapanan vakalar sayfanın sonundadır. */
import { Feature } from '../../core/registry.js';
import { esc, html } from '../../core/html.js';
import { dialogHead } from '../../services/dialog.js';
import * as ui from '../../ui/index.js';
import { yeniDb, olayAc, eylem, yaklas, liste, isler } from '../../domain/vaka-motor.js';
import { AD, CUMLE, TURLER, KONTROL, SURE, SONUC, BEKLE } from '../../domain/vaka-katalog.js';

const DK = 60000;
const SURELER = [[60, '1 saat'], [1440, '1 gün'], [10080, '1 hafta']];
const ISARET = { bilgi: 'na', uyari: 'warn', sorun: 'bad', kritik: 'bad', kriz: 'bad' };
const var_mi = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
// Vaka kimliği düğmenin değerinde ve öznitelikte taşınır. Bu yüzden yalnız harf, rakam, tire ve alt çizgi olur.
const KIMLIK = /^[A-Za-z0-9_-]{1,40}$/;
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const iki = n => String(n).padStart(2, '0');
const tarih = ms => { const d = Number.isFinite(ms) ? new Date(ms) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
/* Tarih gün, ay adı ve yılla yazılır. Saat tarayıcının saat dilimine göredir. */
const vakaGun = ms => { const d = tarih(ms); return d ? d.getDate() + ' ' + AYLAR[d.getMonth()] + ' ' + d.getFullYear() : ''; };
export const vakaZaman = ms => { const d = tarih(ms); return d ? vakaGun(ms) + ' ' + GUNLER[d.getDay()] + ' günü, saat ' + iki(d.getHours()) + '.' + iki(d.getMinutes()) : ''; };
// Ekran bir vakanın en çok bu kadar günlük satırını çizer.
const SATIR_MAX = 20;
/* Günlük satırları denetlenir. Bozuk satır atılır. */
const gunlukOku = x => (Array.isArray(x) ? x : []).filter(g => g && typeof g === 'object' && Number.isFinite(g.at) && typeof g.yazi === 'string' && g.yazi.trim()).slice(0, SATIR_MAX).map(g => ({ meta: vakaZaman(g.at), text: g.yazi.trim().slice(0, 700) }));
const fazla = (n, ad) => (Number.isInteger(n) && n > 0 && n < 1e6 ? 'Daha eski ' + n + ' ' + ad + ' burada gösterilmez.' : '');

/* Her işin düğme adı. Girdi isteyen işin penceresi de burada tanımlıdır.
   "yazi" yazılan bir alandır. "secim" ve "sure" seçilen bir alandır. */
const IS = {
  gor: { oldu: 'Vakayı gördünüz.', label: 'Gördüm' },
  basla: { oldu: 'İşe başladınız.', label: 'İşe başladım' },
  bitir: { oldu: 'İşi bitirdiniz.', label: 'İşi bitirdim' },
  surdur: { oldu: 'Bekleme bitti.', label: 'Beklemeyi bitir' },
  susKaldir: { oldu: 'Susturma kalktı.', label: 'Susturmayı kaldır' },
  kararVer: { oldu: 'Kararınız yazıldı.', label: 'Kararımı yaz', baslik: 'Ne karar verdiniz?', yazi: { alan: 'secim', soru: 'Kararınız', ipucu: 'Kararınızı bir cümleyle yazın.' } },
  dogrula: { oldu: 'Sonuç doğrulandı.', label: 'Sonucu doğruladım', baslik: 'Sonucu nasıl kontrol ettiniz?', yazi: { alan: 'nasil', soru: 'Yaptığınız kontrol', ipucu: 'Baktığınız yeri bir cümleyle yazın.' } },
  kapat: { oldu: 'Vaka kapandı.', label: 'Vakayı kapat', baslik: 'Vaka nasıl bitti?', secim: { alan: 'sonuc', soru: 'Sonuç', items: SONUC.filter(x => x !== 'yanlis-alarm').map(x => [x, AD.sonuc[x]]) },
    yazi: { alan: 'ders', soru: 'Bu vakadan ne öğrendiniz?', ipucu: 'Kritik vakada ve sık yinelenen vakada bu alan zorunludur.' } },
  yanlisAlarm: { oldu: 'Vaka yanlış alarm olarak kapandı.', label: 'Yanlış alarm', baslik: 'Bu neden yanlış alarm?', yazi: { alan: 'neden', soru: 'Neden', ipucu: 'Nedeni bir cümleyle yazın. Vaka kapanır.' } },
  beklet: { oldu: 'Vaka beklemeye alındı.', label: 'Beklet', baslik: 'Vaka neyi bekliyor?', secim: { alan: 'neyi', soru: 'Beklenen şey', items: BEKLE.map(x => [x, AD.bekle[x]]) }, sure: { soru: 'Bekleme süresi' } },
  sustur: { oldu: 'Vaka susturuldu.', label: 'Sustur', baslik: 'Vaka ne kadar sussun?', sure: { soru: 'Susturma süresi', ust: true } },
  not: { oldu: 'Notunuz yazıldı.', label: 'Not yaz', baslik: 'Notunuz', yazi: { alan: 'metin', soru: 'Not', ipucu: 'Not vakanın günlüğüne yazılır.' } },
  kontrol: { oldu: 'Madde işaretlendi.', label: 'Kontrol maddesi' },
};

/* Olay cümlesi başlığı yinelemez. Başlık zaten kartın üstünde yazar. */
function olayCumle(k, tur) {
  const m = typeof k.metin === 'string' ? k.metin.trim() : '', ad = (typeof k.baslik === 'string' && k.baslik ? k.baslik : tur.ad) + '.';
  return m.startsWith(ad) ? m.slice(ad.length).trim() : m;
}
/* Sayfanın ve "Özet" sayfasının ortak cevabı. Önce sizi bekleyen vaka, sonra doğrulanacak vaka söylenir. */
export function vakaCevap(ozet) {
  if (!ozet || typeof ozet !== 'object') return { tone: 'warn', text: 'Vaka durumu bilinmiyor.', bekleyen: false };
  const sizde = Number(ozet.sizde) || 0, dog = Number(ozet.dogrulanacak) || 0, acik = Number(ozet.acik) || 0;
  if (sizde > 0) return { tone: 'human', text: sizde + ' vaka sizi bekliyor.', bekleyen: true };
  if (dog > 0) return { tone: 'human', text: dog + ' vakanın sonucu doğrulanmayı bekliyor.', bekleyen: true };
  // Açık vaka varken ekran "vaka yok" demez.
  if (acik > 0) return { tone: '', text: acik + ' açık vaka var. Şu an sıra sizde değil.', bekleyen: false };
  return { tone: 'ok', text: 'Açık vaka yok.', bekleyen: false };
}

/* Görünüm modeli. HTML üretmez. Bu yüzden tarayıcısız testte çalışır. */
export class VakalarViewModel {
  constructor(veri) {
    const { kaynak, ozet, kartlar, hata, kapananlar, kapaliEski } = veri;
    this.kaynak = kaynak;
    this.kartlar = (Array.isArray(kartlar) ? kartlar : []).filter(k => k && typeof k === 'object' && typeof k.id === 'string' && KIMLIK.test(k.id) && var_mi(TURLER, k.tur) && var_mi(AD.asama, k.asama) && k.asama !== 'kapandi' && var_mi(AD.ciddiyet, k.ciddiyet)).map(k => {
      const i = isler(k), tur = TURLER[k.tur], kontrol = k.kontrol && typeof k.kontrol === 'object' ? k.kontrol : {};
      return {
        id: k.id, tur: k.tur, baslik: typeof k.baslik === 'string' && k.baslik ? k.baslik : tur.ad, coin: typeof k.coin === 'string' ? k.coin : '',
        asama: k.asama, ciddiyet: k.ciddiyet, sustu: k.sustu === true, olay: olayCumle(k, tur),
        durum: CUMLE.asama[k.asama] + (var_mi(CUMLE.sira, k.sira) ? ' ' + CUMLE.sira[k.sira] : ''),
        isaret: { state: ISARET[k.ciddiyet], word: AD.ciddiyet[k.ciddiyet] },
        // Coin kararı "Kararlar" sayfasında verilir. Karar orada verilince nöbetçi vakayı kapatır.
        ana: k.tur === 'K14' && k.asama === 'karar' ? { href: '#kararlar', label: 'Kararlar sayfasını aç' } : var_mi(IS, i.ana) ? { ad: i.ana, label: IS[i.ana].label } : null,
        baska: i.diger.filter(ad => var_mi(IS, ad)),
        // Kontrol listesi yalnız iş yapıldıktan sonra görünür. Liste bitmeden vaka doğrulanmaz.
        liste: k.asama === 'yapildi' ? (KONTROL[tur.kontrol] || []).map(m => ({ id: m.id, soru: m.soru, tamam: !!kontrol[m.id] })) : [],
        dogrula: tur.dogrula,
        satirlar: (Array.isArray(k.satirlar) ? k.satirlar : []).filter(x => typeof x === 'string'),
        gunluk: gunlukOku(k.gunluk), eskiNot: fazla(k.eski, 'satır'),
      };
    });
    /* Kapanan vakalar. Eski nöbetçi bu listeyi göndermez. O zaman sayfa bunu söyler. */
    const canli = kaynak === 'ornek' || kaynak === 'nobetci';
    this.kapaliGoster = canli;
    this.kapananlar = (Array.isArray(kapananlar) ? kapananlar : []).filter(k => k && typeof k === 'object' && typeof k.id === 'string' && KIMLIK.test(k.id) && var_mi(TURLER, k.tur) && vakaZaman(k.kapandi) && var_mi(AD.sonuc, k.sonuc)).map(k => {
      const ad = typeof k.baslik === 'string' && k.baslik ? k.baslik.slice(0, 120) : TURLER[k.tur].ad, coin = typeof k.coin === 'string' && /^[A-Z0-9]{1,15}$/.test(k.coin) ? k.coin : '';
      const ders = typeof k.ders === 'string' ? k.ders.trim().slice(0, 700) : '';
      return {
        id: k.id, baslik: ad + (coin ? ', ' + coin : '') + ', ' + vakaZaman(k.kapandi),
        bilgi: [['Sonuç', AD.sonuc[k.sonuc]], vakaZaman(k.acildi) ? ['Açıldığı zaman', vakaZaman(k.acildi)] : null, ['Kapandığı zaman', vakaZaman(k.kapandi)], ders ? [k.sonuc === 'yanlis-alarm' ? 'Neden' : 'Öğrenilen', ders] : null].filter(Boolean),
        gunluk: gunlukOku(k.gunluk), eskiNot: fazla(k.eski, 'satır'),
      };
    });
    // Nöbetçi kaydı okuyamadıysa neden zaten yukarıda yazar. O zaman "eski nöbetçi" denmez.
    this.kapaliNot = !canli ? '' : !Array.isArray(kapananlar) ? (typeof hata === 'string' && hata ? '' : 'Sunucudaki nöbetçi günlüğü ve kapanan vakaları göndermiyor. Nöbetçi yenilenince ikisi de görünür.') : fazla(kapaliEski, 'kapanan vaka');
    const o = ozet && typeof ozet === 'object' ? ozet : null, c = vakaCevap(o);
    this.cevap = kaynak === 'yok' ? { tone: 'warn', text: 'Sunucuda nöbetçi yok. Vakaları nöbetçi tutar.' }
      : kaynak === 'eski' ? { tone: 'warn', text: 'Sunucudaki nöbetçi eski. Bu nöbetçi vaka tutmuyor.' }
        : kaynak === 'ariyor' ? { tone: '', text: 'Panel nöbetçiyi arıyor.' }
          : { tone: c.tone, text: c.text };
    this.sayilar = o ? [['Açık vaka', String(Number(o.acik) || 0)], ['Sonucu doğrulanacak vaka', String(Number(o.dogrulanacak) || 0)], ['Çalışma düzeni', var_mi(AD.mod, o.mod) ? AD.mod[o.mod] : AD.mod.bilinmiyor]] : [];
    this.not = kaynak === 'ornek' ? 'Bu vakalar örnektir. Gerçek vakalar canlı bağlantıda görünür.' : '';
    this.uyari = typeof hata === 'string' ? hata : '';
  }
}

const sayilar = vm => (vm.sayilar.length ? html`<ul class="t-facts t-health u-saglik">${vm.sayilar.map(([k, v]) => html`<li><span class="k">${k}</span><span>${v}</span></li>`)}</ul><p class="small soft">Çalışma düzeni yalnız bilgidir. Düzen botu durdurmaz.</p>` : '');

const kontrolListe = k => (k.liste.length ? html`<h3>Yeniden başlatmadan önce bakın</h3><ul class="u-vaka-liste">${k.liste.map(m => html`<li><span id="vk-m-${k.id}-${m.id}">${m.soru}</span>${m.tamam
  ? html`<span class="u-vaka-tamam">${ui.StateMark({ state: 'ok', word: 'Bakıldı' })}Bakıldı</span>`
  : ui.Button({ label: 'Baktım, evet', act: 'vaka-is', arg: k.id + '|kontrol|' + m.id, describedBy: 'vk-m-' + k.id + '-' + m.id })}</li>`)}</ul>` : '');

/* Günlük: zaman üstte, olan iş altta. En yeni satır en üsttedir. */
const gunlukHtml = k => html`${ui.Feed({ items: k.gunluk })}${k.eskiNot ? html`<p class="small soft">${k.eskiNot}</p>` : ''}`;

/* Ayrıntı satırları. Kartta zaten yazan cümle burada yinelenmez. */
const ayrinti = k => k.satirlar.filter(x => x !== k.olay && x !== k.durum);
const satirHtml = k => html`<ul class="u-vaka-satir">${ayrinti(k).map(x => html`<li>${x}</li>`)}</ul>`;
/* Geniş ekranda vaka tam satırdır. Sol sütun durum ve işler, sağ sütun ayrıntı ve günlüktür.
   Telefonda ayrıntı ve günlük kapalı gruplardır. */
const yanHtml = (k, wide) => wide
  ? html`<div class="u-ask-sag">${ayrinti(k).length ? html`<h3>Vakanın ayrıntıları</h3>${satirHtml(k)}` : ''}${k.gunluk.length ? html`<h3>Vakanın günlüğü</h3>${gunlukHtml(k)}` : ''}</div>`
  : html`${ayrinti(k).length ? ui.Disclosure({ group: 'vaka-' + k.id, title: 'Vakanın ayrıntıları', body: satirHtml(k) }) : ''}
${k.gunluk.length ? ui.Disclosure({ group: 'vaka-g-' + k.id, title: 'Vakanın günlüğü', body: gunlukHtml(k) }) : ''}`;
const kartHtml = (k, wide) => ui.Section({ id: 'vk-' + k.id, title: k.baslik, cls: 'u-vaka', body: html`<div class="u-ask-ic"><div class="u-ask-sol">
<p class="u-vaka-ust">${ui.StateMark(k.isaret)}<span>${k.isaret.word}</span>${k.coin ? ui.CoinName({ id: k.coin, text: k.coin }) : ''}</p>
${k.olay ? html`<p>${k.olay}</p>` : ''}<p class="small soft">${k.durum}</p>
${kontrolListe(k)}
${ui.ButtonRow({ items: [!k.ana ? null : k.ana.href ? ui.LinkButton({ label: k.ana.label, href: k.ana.href, variant: 'primary' }) : ui.Button({ label: k.ana.label, act: 'vaka-is', arg: k.id + '|' + k.ana.ad, variant: 'primary', dialog: !!IS[k.ana.ad].baslik }), k.baska.length ? ui.Button({ label: 'Başka bir iş', act: 'vaka-baska', arg: k.id, dialog: true }) : null] })}</div>
${yanHtml(k, wide)}</div>` });

/* Kapanan vakalar. Her vaka kapalı bir satırdır. Satır açılınca sonuç ve günlük okunur. */
const kapaliHtml = vm => ui.Section({ id: 'vkkapali', title: 'Kapanan vakalar', cls: 'u-vaka-eski', body: html`
${vm.kapananlar.length ? html`<p class="small soft">En son kapanan vaka en üsttedir. Bir vakayı okumak için satırına basın.</p>` : vm.kapaliNot ? '' : html`<p>Henüz kapanan vaka yok.</p>`}
${vm.kapananlar.map(k => ui.Disclosure({ group: 'vaka-k-' + k.id, title: k.baslik, body: html`${ui.FactList({ items: k.bilgi })}${k.gunluk.length ? html`<h3>Vakanın günlüğü</h3>${gunlukHtml(k)}` : html`<p class="small soft">Bu vakanın günlüğü burada gösterilmez.</p>`}` }))}
${vm.kapaliNot ? html`<p class="small soft">${vm.kapaliNot}</p>` : ''}` });

export function vakalarView(ctx, f, now = Date.now()) {
  const vm = new VakalarViewModel(f.veri(ctx, now));
  return html`${ui.PageHeader({ title: 'Vakalar', lead: html`<p>Vaka, sonucu izlenen bir olaydır. Bir vaka siz kapatana kadar açık kalır.</p>` })}
${ui.Section({ id: 'vk0', title: 'Şimdi ne var?', body: html`${ui.Answer(vm.cevap)}${vm.uyari ? html`<p>${vm.uyari}</p>` : ''}${sayilar(vm)}${vm.not ? html`<p class="small soft">${vm.not}</p>` : ''}` })}
${vm.kartlar.length ? html`<div class="u-ask-grid">${vm.kartlar.map(k => kartHtml(k, ctx.wide))}</div>` : ''}
${vm.kapaliGoster ? kapaliHtml(vm) : ''}`;
}

/* "Başka bir iş" penceresi. Her iş ayrı bir düğmedir. */
const baskaHtml = k => dialogHead(esc, 'Başka bir iş', k.baslik) +
  html`<ul class="t-opts">${k.baska.map(ad => html`<li>${ui.Button({ label: IS[ad].label, act: 'vaka-is', arg: k.id + '|' + ad })}</li>`)}</ul>` +
  ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close' })] });

const sureler = k => SURELER.filter(([dk]) => dk <= (SURE.susMax[k.ciddiyet] || 0));
const grup = (alan, soru, items, secili) => html`<div class="u-vaka-grup"><h3 id="vk-l-${alan}">${soru}</h3>${ui.ChoiceGroup({ act: 'vaka-sec', labelledBy: 'vk-l-' + alan, current: alan + '|' + (secili == null ? '' : secili), items: items.map(([key, title]) => ({ key: alan + '|' + key, title, text: '' })) })}</div>`;

/* Girdi isteyen işin penceresi. Yazılan değer pencere yeniden çizilince kaybolmaz. */
function formHtml(k, form) {
  const s = IS[form.ad];
  return dialogHead(esc, s.baslik, k.baslik) + html`
${form.ad === 'dogrula' ? html`<p class="small soft">${k.dogrula}</p>` : ''}
${s.secim ? grup(s.secim.alan, s.secim.soru, s.secim.items, form.deger[s.secim.alan]) : ''}
${s.sure ? grup('dk', s.sure.soru, s.sure.ust ? sureler(k) : SURELER, form.deger.dk) : ''}
${s.yazi ? html`<div class="field"><label for="vk-${s.yazi.alan}">${s.yazi.soru}</label><div class="input-wrap"><input id="vk-${s.yazi.alan}" type="text" autocomplete="off" maxlength="300" value="${form.yazi}" aria-describedby="vk-${s.yazi.alan}-h"${s.secim || s.sure ? '' : html` data-autofocus`}></div><p class="hint" id="vk-${s.yazi.alan}-h">${s.yazi.ipucu}</p></div>` : ''}` +
    ui.ButtonRow({ items: [ui.Button({ label: 'Vazgeç', act: 'dlg-close' }), ui.Button({ label: s.label, act: 'vaka-gonder', variant: 'primary' })] });
}

export class VakalarFeature extends Feature {
  /* "gonder" işi nöbetçiye taşır ve { ok, msg } döndürür. Yalnız canlı bağlantıda kullanılır. */
  constructor({ gonder = null } = {}) { super(); this.gonder = gonder; this.db = null; this.form = null; this.busy = false; }
  reset() { this.db = null; this.form = null; }
  /* Örnek vakalar. Üç açık vaka üç ayrı aşamayı gösterir. Bir vaka da kapanmıştır. */
  ornek(now) {
    if (this.db) return this.db;
    const db = yeniDb(), t = now - 20 * DK, siz = { kim: 'siz' };
    yaklas(db, 'Y01', 1.7, 2, t);
    olayAc(db, { tur: 'K03', metin: 'Binance 6 dakikadır yanıt vermiyor.' }, t);
    const v = olayAc(db, { tur: 'K05', metin: 'Toplam para tepeden yüzde 12 düştü. IKA durdu.' }, t).vaka;
    for (const ad of ['gor', 'basla', 'bitir']) eylem(db, v.id, ad, siz, t);
    eylem(db, v.id, 'kontrol', { ...siz, madde: 'neden' }, t);
    // Kapanan örnek vaka iki gün önce açıldı ve aynı gün kapandı.
    const e = now - 2 * 1440 * DK, k = olayAc(db, { tur: 'K10', coin: 'ETH', metin: 'ETH alım emri üç kez gerçekleşmedi.' }, e).vaka;
    [['gor', {}], ['basla', {}], ['bitir', {}], ['dogrula', { nasil: 'Binance emir listesine baktım.' }], ['kapat', { sonuc: 'basarili', ders: 'Alım fiyatı piyasadan uzaktı.' }]]
      .forEach(([ad, veri], i) => eylem(db, k.id, ad, { ...siz, ...veri }, e + (i + 1) * 10 * DK));
    this.db = db; return db;
  }
  /* Ekranın verisi ve verinin kaynağı: örnek, nöbetçi, eski nöbetçi, nöbetçi yok ya da aranıyor. */
  veri(ctx, now = Date.now()) {
    if (!ctx.model.live) return { kaynak: 'ornek', ...liste(this.ornek(now), now), hata: '' };
    const nb = (ctx.conn ? ctx.conn() : {}).nb || {};
    if (nb.var === true && nb.vaka && typeof nb.vaka === 'object') return { kaynak: 'nobetci', ozet: nb.vaka.ozet, kartlar: nb.vaka.kartlar, hata: nb.vaka.hata, kapananlar: Array.isArray(nb.vaka.kapananlar) ? nb.vaka.kapananlar : null, kapaliEski: nb.vaka.kapaliEski };
    return { kaynak: nb.var === true ? 'eski' : nb.var === false ? 'yok' : 'ariyor', ozet: null, kartlar: [], hata: '' };
  }
  kart(ctx, id) { return new VakalarViewModel(this.veri(ctx)).kartlar.find(k => k.id === id) || null; }
  /* İşi uygular. Örnek veride iş hemen biter. Canlı bağlantıda iş nöbetçiye gider.
     Ret cümlesi pencere açıksa pencerede, değilse bildirimde okunur. */
  uygula(ctx, id, ad, veri, pencerede) {
    if (this.busy) return null;
    // Cevap gelince pencere hâlâ bu işin penceresi mi? Değilse cevap o pencereye dokunmaz.
    const form = this.form, ayni = () => this.form === form;
    const bitir = r => {
      if (!r || !r.ok) { const m = (r && r.msg) || 'İş kaydedilemedi.'; if (!(pencerede && ayni() && ctx.dialog.status(m))) ctx.toast(m); return; }
      if (ayni()) { this.form = null; ctx.dialog.close(); }
      ctx.render(true); ctx.toast(IS[ad].oldu); this.odakla(id);
    };
    if (!ctx.model.live) { const now = Date.now(); bitir(eylem(this.ornek(now), id, ad, { ...veri, kim: 'siz' }, now)); return null; }
    if (!this.gonder) { bitir({ ok: false, msg: 'Nöbetçiye ulaşılamadı. İş kaydedilmedi.' }); return null; }
    this.busy = true;
    let p; try { p = Promise.resolve(this.gonder(id, ad, veri)); } catch (e) { p = Promise.reject(e); }
    return p.catch(() => ({ ok: false, msg: 'Nöbetçiye ulaşılamadı. İş kaydedilmedi.' })).then(r => { this.busy = false; bitir(r); });
  }
  /* İşten sonra odak işin yapıldığı karta gider. Kart kapandıysa odak sayfa başlığında kalır. */
  odakla(id) {
    if (typeof document === 'undefined' || !KIMLIK.test(id)) return;
    const h = document.getElementById('vk-' + id); if (!h) return;
    h.tabIndex = -1; h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'nearest' });
  }
  goster(ctx, k, el) {
    ctx.dialog.show(formHtml(k, this.form), el);
    const d = this.form.odak, kac = x => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(x) : x.replace(/[^A-Za-z0-9_|-]/g, ''));
    const b = d && ctx.dialog.el && ctx.dialog.el.querySelector('[data-arg="' + kac(d) + '"]');
    if (b && b.focus) b.focus();
  }
  views() { return { vakalar: ctx => vakalarView(ctx, this) }; }
  actions() {
    const yazi = (ctx, alan) => { const i = ctx.dialog.el && ctx.dialog.el.querySelector('#vk-' + alan); return i && typeof i.value === 'string' ? i.value.trim() : ''; };
    return {
      'vaka-is': (a, el, ctx) => {
        const [id, ad, ek] = String(a || '').split('|'), k = this.kart(ctx, id);
        if (!k || !var_mi(IS, ad)) return null;
        if (ad === 'kontrol') return k.liste.some(m => m.id === ek && !m.tamam) ? this.uygula(ctx, id, ad, { madde: ek }, false) : null;
        if (!(k.ana && k.ana.ad === ad) && !k.baska.includes(ad)) return null;
        if (!IS[ad].baslik) return this.uygula(ctx, id, ad, {}, false);
        // Bir iş gönderilirken yeni pencere açılmaz.
        if (this.busy) return null;
        this.form = { id, ad, deger: {}, yazi: '', odak: '' }; this.goster(ctx, k, el); return null;
      },
      'vaka-baska': (a, el, ctx) => { const k = this.busy ? null : this.kart(ctx, a); if (k && k.baska.length) { this.form = null; ctx.dialog.show(baskaHtml(k), el); } },
      // Seçim değişince pencere yeniden çizilir. Yazılan değer saklanır ve odak seçilen seçenekte kalır.
      'vaka-sec': (a, el, ctx) => {
        const f = this.form, [alan, deger] = String(a || '').split('|'); if (!f || !deger) return;
        const s = IS[f.ad], k = this.kart(ctx, f.id); if (!k) return;
        const uygun = (alan === 'dk' && s.sure && (s.sure.ust ? sureler(k) : SURELER).some(x => String(x[0]) === deger)) || (s.secim && s.secim.alan === alan && s.secim.items.some(x => x[0] === deger));
        if (!uygun) return;
        if (s.yazi) f.yazi = yazi(ctx, s.yazi.alan);
        f.deger[alan] = deger; f.odak = a; this.goster(ctx, k);
      },
      'vaka-gonder': (a, el, ctx) => {
        const f = this.form; if (!f) return null;
        const s = IS[f.ad], veri = {};
        if (s.secim && f.deger[s.secim.alan]) veri[s.secim.alan] = f.deger[s.secim.alan];
        if (s.sure) { if (!f.deger.dk) { ctx.dialog.status('Süreyi seçin.'); return null; } veri.dk = Number(f.deger.dk); }
        if (s.yazi) { f.yazi = yazi(ctx, s.yazi.alan); if (f.yazi) veri[s.yazi.alan] = f.yazi; }
        return this.uygula(ctx, f.id, f.ad, veri, true);
      },
    };
  }
}
