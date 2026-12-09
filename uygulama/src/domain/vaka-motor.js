/* Vaka motoru. Bir olayın yaşam yolunu yönetir: açma, geçiş, süre, öncelik ve çalışma düzeni.
   Motor iş yapmaz ve istek göndermez. Motor yalnız kaydı değiştirir ve yapılacak haberi söyler.
   Her değişiklik günlüğe bir satır yazar. Günlük satırı sonradan değişmez.
   Reddedilen iş kaydı değiştirmez ve günlüğe yazmaz.
   Kayıt düz bir nesnedir: { v, seq, n, vakalar, gunluk, kalp, kirli }. */
import { CIDDIYET, ACELE, YON, GUVEN, SIRA, ASAMA, SONUC, BEKLE, MOD, KAT, KIM, VEKIL_ISLERI, TURLER, SURE, KONTROL, IZIN, AD, CUMLE } from './vaka-katalog.js';

const DK = 60000, GUN = 86400000;
// Bir süre en çok 30 gün olur. Daha büyük süre reddedilir.
const DK_MAX = 43200;
const sureOk = dk => Number.isFinite(dk) && dk > 0 && dk <= DK_MAX;
const var_mi = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const bitti = v => v.asama === 'yapildi' || v.asama === 'dogrulandi';
const MAX = { acik: 500, kapali: 300, gunluk: 3000, olcum: 20, metin: 500 };
const kisa = (x, n = MAX.metin) => String(x == null ? '' : x).trim().slice(0, n);
const dolu = x => typeof x === 'string' && x.trim().length > 0;
const acik = v => v.asama !== 'kapandi';
const susuyor = (v, now) => !!v.sus && v.sus.bitis > now;
const sev = v => CIDDIYET.indexOf(v.ciddiyet);

export function yeniDb() { return { v: 1, seq: 0, n: 0, vakalar: [], gunluk: [], kalp: {}, kirli: [] }; }

/* Günlüğe bir satır yazar ve vakayı değişmiş diye işaretler. */
function yaz(db, v, eylem, kim, now, veri = {}) {
  db.n += 1;
  db.gunluk.unshift({ n: db.n, at: now, vaka: v.id, eylem, kim, veri });
  if (db.gunluk.length > MAX.gunluk) db.gunluk.length = MAX.gunluk;
  v.degisti = now;
  if (!db.kirli.includes(v.id)) db.kirli.push(v.id);
}

/* Eski kapalı vakalar bellekten çıkar. Veri tabanı hepsini saklar. */
function buda(db) {
  const kapali = db.vakalar.filter(v => !acik(v));
  if (kapali.length <= MAX.kapali) return;
  const at = new Set(kapali.sort((a, b) => a.kapandi - b.kapandi).slice(0, kapali.length - MAX.kapali).map(v => v.id));
  db.vakalar = db.vakalar.filter(v => !at.has(v.id));
}

const bul = (db, id) => db.vakalar.find(v => v.id === id) || null;
const acikBul = (db, anahtar) => db.vakalar.find(v => v.anahtar === anahtar && acik(v)) || null;

/* Sorun geri gelirse "yapıldı" ya da "doğrulandı" aşamasındaki vaka yeniden "yeni" olur. Böylece yeni arıza gizlenmez. */
function geriGel(db, v, now) {
  if (!bitti(v)) return false;
  // Eski kontrol işaretleri de silinir. Yeni arızada listeye yeniden bakılır.
  Object.assign(v, { asama: 'yeni', gordu: null, yukselt: 0, yukAt: now, dogrulayan: null, nasil: '', kontrol: {} });
  yaz(db, v, 'geri-geldi', 'ika', now, {}); return true;
}
/* Sorun kalkınca vaka "yapıldı" olur. Vaka kapanmaz. Sonucu biri doğrular. */
function duzelt(db, v, now) {
  if (bitti(v)) return false;
  Object.assign(v, { asama: 'yapildi', son: null, bekle: null, onceki: null });
  yaz(db, v, 'duzeldi', 'ika', now, {}); return true;
}

/* Yön son ölçümlerden çıkar. "iyi" ölçünün hangi yönde iyi olduğunu söyler: "asagi" ya da "yukari". */
export function yonHesapla(olcumler, iyi = 'asagi') {
  const p = (olcumler || []).slice(-6);
  if (p.length < 3) return 'bilinmiyor';
  const fark = [], ust = Math.max(...p.map(x => Math.abs(x.deger)), 1e-9), esik = ust * 0.01;
  for (let i = 1; i < p.length; i++) { const d = p[i].deger - p[i - 1].deger; fark.push(Math.abs(d) < esik ? 0 : Math.sign(d)); }
  const isaret = fark.filter(x => x !== 0);
  let donus = 0; for (let i = 1; i < isaret.length; i++) if (isaret[i] !== isaret[i - 1]) donus++;
  if (donus >= 2) return 'dalgali';
  const net = p[p.length - 1].deger - p[0].deger;
  if (Math.abs(net) < esik) return 'sabit';
  return (net > 0) === (iyi === 'yukari') ? 'iyilesiyor' : 'kotulesiyor';
}

/* Olay bir vaka açar. Aynı olay açık vakayı yineler ve yeni vaka açmaz.
   Tanınmayan tür "X00" olur. Tanınmayan olay güvenli sayılmaz.
   "sureDk" verilirse vaka karar bekler ve süre işlemeye başlar. "karar" doğruysa vaka süresiz karar bekler. */
export function olayAc(db, girdi, now) {
  const g = girdi || {};
  let id = g.tur, olay = null;
  if (!var_mi(TURLER, id)) { olay = kisa(g.tur || g.olay || 'bilinmiyor', 60); id = 'X00'; }
  const t = TURLER[id];
  if (t.vaka === false) return { vaka: null, yeni: false };
  const coin = typeof g.coin === 'string' && /^[A-Z0-9]{1,15}$/.test(g.coin) ? g.coin : null;
  const anahtar = id + ':' + (g.ek ? kisa(g.ek, 40) : coin || olay || '');
  const var_ = acikBul(db, anahtar);
  if (var_) {
    var_.tekrar += 1; geriGel(db, var_, now);
    if (dolu(g.metin)) var_.metin = kisa(g.metin);
    yaz(db, var_, 'yinele', 'ika', now, { metin: kisa(g.metin) });
    return { vaka: var_, yeni: false };
  }
  if (db.vakalar.filter(acik).length >= MAX.acik) return { vaka: null, yeni: false, dolu: true };
  const once = db.vakalar.filter(v => v.anahtar === anahtar && !acik(v) && now - v.kapandi < SURE.siklikGun * GUN).length;
  const sure = sureOk(g.sureDk) ? g.sureDk : 0;
  db.seq += 1;
  const v = {
    id: 'v' + db.seq, tur: id, anahtar, ad: t.ad, metin: kisa(g.metin), coin, olay,
    ciddiyet: t.ciddiyet, acele: t.acele, yon: 'bilinmiyor', guven: GUVEN.includes(g.guven) ? g.guven : t.guven || 'dogrulandi', geri: t.geri, sira: t.sira, kat: t.kat,
    asama: sure || g.karar === true ? 'karar' : 'yeni', onceki: null, acildi: now, degisti: now, son: sure ? now + sure * DK : null, gecikti: false,
    gordu: null, sus: null, bekle: null, tekrar: 1, siklik: once >= 3 ? 'surekli' : once ? 'ara-sira' : 'ilk',
    olcumler: [], kontrol: {}, dogrulayan: null, nasil: '', sonuc: null, ders: '', secim: '', kapandi: null, yukselt: 0, yukAt: now,
  };
  db.vakalar.unshift(v);
  yaz(db, v, 'ac', KIM.includes(g.kaynak) ? g.kaynak : 'ika', now, { tur: id, metin: v.metin, sureDk: sure || undefined });
  if (Number.isFinite(g.olcum)) olc(db, v.id, g.olcum, now);
  return { vaka: v, yeni: true };
}

/* Ölçüm vakaya eklenir ve yön yeniden hesaplanır. */
export function olc(db, id, deger, now) {
  const v = bul(db, id);
  if (!v || !acik(v) || !Number.isFinite(deger)) return false;
  // Ölçüm dakikada en çok bir kez yazılır. Böylece her turda kayıt yazılmaz ve yön anlam taşır.
  const son = v.olcumler[v.olcumler.length - 1];
  if (son && now - son.at < DK) return false;
  v.olcumler.push({ at: now, deger });
  if (v.olcumler.length > MAX.olcum) v.olcumler.shift();
  const yon = yonHesapla(v.olcumler, TURLER[v.tur].iyi || 'asagi');
  if (yon !== v.yon) { v.yon = yon; yaz(db, v, 'yon', 'ika', now, { yon }); } else if (!db.kirli.includes(v.id)) db.kirli.push(v.id);
  return true;
}

/* Aşama geçişleri. "from" işin başlayabileceği aşamalardır. */
const GECIS = {
  incele: { from: ['yeni', 'goruldu'], to: 'inceleniyor' },
  kararIste: { from: ['yeni', 'goruldu', 'inceleniyor'], to: 'karar' },
  kararVer: { from: ['karar'], to: 'yapiliyor' },
  basla: { from: ['yeni', 'goruldu', 'inceleniyor'], to: 'yapiliyor' },
  bitir: { from: ['yapiliyor'], to: 'yapildi' },
  dogrula: { from: ['yapildi'], to: 'dogrulandi' },
  geriAc: { from: ['yapildi', 'dogrulandi'], to: 'yapiliyor' },
  surdur: { from: ['beklemede'], to: null },
  yenidenAc: { from: ['kapandi'], to: 'yeni' },
};
const KATMAN = ['gor', 'kapat', 'yanlisAlarm', 'beklet', 'sustur', 'susKaldir', 'devret', 'ciddiyet', 'guven', 'kontrol', 'not'];
const bad = msg => ({ ok: false, msg });

/* Bir iş vakaya uygulanır. Sonuç işin kabul edilip edilmediğini söyler.
   "kim" işi yapan kişidir. IKA kritik bir vakayı kendi doğrulayamaz. Vekil yalnız görür, not yazar ve devreder. */
export function eylem(db, id, ad, veri, now) {
  const v = bul(db, id), d = veri || {}, kim = d.kim;
  if (!v) return bad('Bu vaka yok.');
  if (!KIM.includes(kim)) return bad('İşi yapan kişi tanınmıyor.');
  if (!var_mi(GECIS, ad) && !KATMAN.includes(ad)) return bad('Bu iş tanınmıyor.');
  if (kim === 'vekil' && !VEKIL_ISLERI.includes(ad)) return bad('Vekil bu işi yapamaz.');
  if (!acik(v) && ad !== 'yenidenAc') return bad('Vaka kapalı.');
  const g = var_mi(GECIS, ad) ? GECIS[ad] : null;
  const listeli = !!KONTROL[TURLER[v.tur].kontrol];
  if (g && !g.from.includes(v.asama)) return bad('Vaka "' + AD.asama[v.asama] + '" aşamasında. Bu iş şimdi yapılamaz.');
  const kayit = {};

  if (ad === 'gor') {
    if (v.gordu) return bad('Vaka zaten görüldü.');
    v.gordu = now; if (v.asama === 'yeni') v.asama = 'goruldu';
  } else if (ad === 'kararIste') {
    const dk = d.sureDk == null ? 0 : Number(d.sureDk);
    if (dk && !sureOk(dk)) return bad('Karar süresi en çok 30 gün olur.');
    v.asama = 'karar'; v.son = dk ? now + dk * DK : null; kayit.sureDk = dk || undefined;
  } else if (ad === 'kararVer') {
    if (!dolu(d.secim)) return bad('Seçilen kararı yazın.');
    v.secim = kisa(d.secim); v.asama = 'yapiliyor'; v.son = null; v.gordu = v.gordu || now; kayit.secim = v.secim;
  } else if (ad === 'dogrula') {
    if (!dolu(d.nasil)) return bad('Sonucu nasıl kontrol ettiğinizi yazın.');
    if (kim === 'ika' && sev(v) >= CIDDIYET.indexOf('kritik')) return bad('Bu vakayı bir insan doğrulamalıdır.');
    const liste = KONTROL[TURLER[v.tur].kontrol] || [], eksik = liste.filter(m => !v.kontrol[m.id]);
    if (eksik.length) return bad('Kontrol listesi bitmedi. Kalan: ' + eksik[0].soru);
    v.asama = 'dogrulandi'; v.dogrulayan = kim; v.nasil = kisa(d.nasil); kayit.nasil = v.nasil;
  } else if (ad === 'kapat') {
    const hafif = v.ciddiyet === 'bilgi' && !listeli && ['goruldu', 'inceleniyor', 'yapildi'].includes(v.asama);
    if (v.asama !== 'dogrulandi' && !hafif) return bad('Vaka doğrulanmadan kapanmaz.');
    if (!SONUC.includes(d.sonuc) || d.sonuc === 'yanlis-alarm') return bad('Sonucu seçin.');
    if ((sev(v) >= CIDDIYET.indexOf('kritik') || v.siklik === 'surekli') && !dolu(d.ders)) return bad('Bu vakadan ne öğrendiğinizi yazın.');
    v.asama = 'kapandi'; v.sonuc = d.sonuc; v.ders = kisa(d.ders); v.kapandi = now; v.sus = null; v.bekle = null; v.son = null;
    kayit.sonuc = v.sonuc; kayit.ders = v.ders;
  } else if (ad === 'yanlisAlarm') {
    if (listeli) return bad('Bu vaka kontrol listesi bitmeden kapanmaz.');
    if (!dolu(d.neden)) return bad('Bunun neden yanlış alarm olduğunu yazın.');
    v.asama = 'kapandi'; v.sonuc = 'yanlis-alarm'; v.ders = kisa(d.neden); v.kapandi = now; v.sus = null; v.bekle = null; v.son = null; v.dogrulayan = kim;
    kayit.neden = v.ders;
  } else if (ad === 'beklet') {
    const dk = Number(d.dk);
    if (v.asama === 'beklemede') return bad('Vaka zaten beklemede.');
    if (!BEKLE.includes(d.neyi)) return bad('Vakanın neyi beklediğini seçin.');
    if (!sureOk(dk)) return bad('Beklemenin biteceği zamanı yazın. Süre en çok 30 gün olur.');
    v.onceki = v.asama; v.asama = 'beklemede'; v.bekle = { neyi: d.neyi, bitis: now + dk * DK }; kayit.neyi = d.neyi; kayit.dk = dk;
  } else if (ad === 'surdur') {
    v.asama = v.onceki || 'goruldu'; v.onceki = null; v.bekle = null;
  } else if (ad === 'sustur') {
    const dk = Number(d.dk), ust = SURE.susMax[v.ciddiyet];
    if (!ust) return bad('Kriz susturulamaz.');
    if (!Number.isFinite(dk) || dk <= 0) return bad('Susturmanın biteceği zamanı yazın.');
    if (dk > ust) return bad('Bu vaka en çok ' + ust + ' dakika susturulur.');
    v.sus = { bitis: now + dk * DK, kim }; kayit.dk = dk;
  } else if (ad === 'susKaldir') {
    if (!v.sus) return bad('Vaka susturulmamış.');
    v.sus = null;
  } else if (ad === 'devret') {
    if (!SIRA.includes(d.kime) || d.kime === v.sira) return bad('İşin kime geçeceğini seçin.');
    v.sira = d.kime; kayit.kime = d.kime;
  } else if (ad === 'ciddiyet') {
    if (!CIDDIYET.includes(d.deger) || d.deger === v.ciddiyet) return bad('Yeni ciddiyeti seçin.');
    if (!dolu(d.neden)) return bad('Ciddiyeti neden değiştirdiğinizi yazın.');
    // IKA ciddiyeti yalnız yükseltir. Ciddiyeti yalnız bir insan düşürür.
    if (kim === 'ika' && CIDDIYET.indexOf(d.deger) < sev(v)) return bad('IKA ciddiyeti düşüremez.');
    v.ciddiyet = d.deger; if (!SURE.susMax[v.ciddiyet]) v.sus = null; kayit.deger = d.deger; kayit.neden = kisa(d.neden);
  } else if (ad === 'guven') {
    if (!GUVEN.includes(d.deger) || d.deger === v.guven) return bad('Bilginin güvenini seçin.');
    v.guven = d.deger; kayit.deger = d.deger;
  } else if (ad === 'kontrol') {
    const liste = KONTROL[TURLER[v.tur].kontrol] || [];
    if (!liste.some(m => m.id === d.madde)) return bad('Bu madde listede yok.');
    if (kim === 'ika') return bad('Kontrol listesine bir insan bakar.');
    v.kontrol[d.madde] = kim; kayit.madde = d.madde;
  } else if (ad === 'not') {
    if (!dolu(d.metin)) return bad('Notu yazın.');
    kayit.metin = kisa(d.metin);
  } else if (ad === 'yenidenAc') {
    if (!dolu(d.neden)) return bad('Vakayı neden yeniden açtığınızı yazın.');
    if (acikBul(db, v.anahtar)) return bad('Bu olayın açık bir vakası zaten var.');
    Object.assign(v, { asama: 'yeni', sonuc: null, kapandi: null, dogrulayan: null, nasil: '', gordu: null, yukselt: 0, yukAt: now, gecikti: false, kontrol: {} });
    kayit.neden = kisa(d.neden);
  } else if (g) {
    v.asama = g.to; if (ad === 'geriAc') { v.dogrulayan = null; v.nasil = ''; }
  }
  if (v.asama !== 'yeni' && v.asama !== 'karar' && kim !== 'ika' && !v.gordu) v.gordu = now;
  yaz(db, v, ad, kim, now, kayit);
  if (!acik(v)) buda(db);
  return { ok: true, vaka: v };
}

/* Sorun düzelince ilgili vakalar "yapıldı" olur. Vaka kapanmaz. Sonucu biri doğrular. */
export function iyilesti(db, turler, now, coin = null) {
  const out = [];
  for (const v of db.vakalar) {
    if (!acik(v) || !turler.includes(v.tur) || (coin && v.coin !== coin)) continue;
    if (duzelt(db, v, now)) out.push(v);
  }
  return out;
}

/* Ölçü sınıra yaklaşınca uyarı vakası açılır. Ölçü uzaklaşınca vaka "yapıldı" olur.
   Sınır aşıldıysa bu uyarı açılmaz. O iş kuralın kendi vakasıdır. */
export function yaklas(db, tur, deger, sinir, now, coin = null) {
  if (!var_mi(TURLER, tur) || !Number.isFinite(deger) || !Number.isFinite(sinir) || sinir <= 0) return null;
  const oran = deger / sinir, anahtar = tur + ':' + (coin || ''), var_ = acikBul(db, anahtar);
  if (oran >= SURE.yakin && oran < 1) {
    if (var_) {
      geriGel(db, var_, now); olc(db, var_.id, deger, now); return var_;
    }
    const metin = TURLER[tur].ad + '. Ölçü sınırın yüzde ' + Math.round(oran * 100) + ' kadarına ulaştı.';
    return olayAc(db, { tur, coin, metin, olcum: deger }, now).vaka;
  }
  // Sınır aşıldıysa durum düzelmedi, kötüleşti. Vaka açık kalır. Ölçü uzaklaşınca vaka "yapıldı" olur.
  if (var_ && oran >= 1) olc(db, var_.id, deger, now);
  else if (var_) duzelt(db, var_, now);
  return null;
}

/* Bir kaynak "çalışıyorum" der. Kaynak susarsa "tik" bir vaka açar. */
export function kalp(db, kaynak, now) {
  if (typeof kaynak !== 'string' || !/^[a-z0-9-]{1,30}$/.test(kaynak)) return false;
  db.kalp[kaynak] = now; return true;
}

/* Zamana bağlı işler. Sonuç gönderilecek haberlerin listesidir. Motor haberi kendisi göndermez. */
export function tik(db, now) {
  const etki = [];
  for (const v of db.vakalar) {
    if (!acik(v)) continue;
    if (v.sus && v.sus.bitis <= now) { v.sus = null; v.yukAt = now; yaz(db, v, 'sus-bitti', 'ika', now, {}); etki.push({ tur: 'sus-bitti', vaka: v.id, hedef: 'siz', kanal: 'telefon' }); }
    if (v.asama === 'beklemede' && v.bekle && v.bekle.bitis <= now) {
      v.asama = v.onceki || 'goruldu'; v.onceki = null; v.bekle = null;
      yaz(db, v, 'bekleme-bitti', 'ika', now, {}); etki.push({ tur: 'bekleme-bitti', vaka: v.id, hedef: 'siz', kanal: 'telefon' });
    }
    if (v.asama === 'karar' && v.son && v.son <= now) {
      v.asama = 'yapildi'; v.son = null; v.gecikti = true; v.secim = 'Süre doldu. Güvenli seçenek geçerli kaldı.';
      yaz(db, v, 'sure-doldu', 'ika', now, {}); etki.push({ tur: 'sure', vaka: v.id, hedef: 'siz', kanal: 'telefon' });
    }
    const bekler = SURE.gor[v.ciddiyet];
    if (bekler && !v.gordu && (v.asama === 'yeni' || v.asama === 'karar') && !susuyor(v, now) && v.yukselt < SURE.yukseltMax && now - v.yukAt > bekler * DK) {
      v.yukselt += 1; v.yukAt = now;
      const e = { tur: 'yukselt', vaka: v.id, basamak: v.yukselt, hedef: v.yukselt >= 3 ? 'yonetici' : 'siz', kanal: v.yukselt >= 2 ? 'ikinci' : 'telefon' };
      // Günlük istenen hedefi yazar. Haberin gerçekten gittiğini bu satır söylemez.
      yaz(db, v, 'yukselt', 'ika', now, { basamak: e.basamak, istenenHedef: e.hedef, istenenKanal: e.kanal }); etki.push(e);
    }
  }
  // Susan kaynak.
  for (const [kaynak, at] of Object.entries(db.kalp)) {
    const anahtar = 'D01:' + kaynak, var_ = acikBul(db, anahtar), sustu = now - at > SURE.kalp * DK;
    if (sustu && !var_) {
      const r = olayAc(db, { tur: 'D01', ek: kaynak, metin: 'Şu kaynaktan ' + Math.round((now - at) / DK) + ' dakikadır haber yok: ' + kaynak + '.', guven: 'eski' }, now);
      if (r.vaka) etki.push({ tur: 'acildi', vaka: r.vaka.id, hedef: 'siz', kanal: 'telefon' });
    } else if (sustu && var_) { if (geriGel(db, var_, now)) etki.push({ tur: 'acildi', vaka: var_.id, hedef: 'siz', kanal: 'telefon' }); }
    else if (!sustu && var_) duzelt(db, var_, now);
  }
  // Küçük sorunlar birleşince ayrı bir vaka açılır.
  const say = db.vakalar.filter(v => acik(v) && v.tur !== 'T01' && !susuyor(v, now) && sev(v) >= CIDDIYET.indexOf('sorun') && !['yapildi', 'dogrulandi'].includes(v.asama)).length;
  const t = acikBul(db, 'T01:');
  if (say >= SURE.toplam && !t) {
    const r = olayAc(db, { tur: 'T01', metin: 'Aynı anda ' + say + ' sorun açık. Önce en üstteki vakaya bakın.' }, now);
    if (r.vaka) etki.push({ tur: 'acildi', vaka: r.vaka.id, hedef: 'siz', kanal: 'telefon' });
  } else if (say >= SURE.toplam && t) { if (geriGel(db, t, now)) etki.push({ tur: 'acildi', vaka: t.id, hedef: 'siz', kanal: 'telefon' }); }
  else if (say < SURE.toplam && t) duzelt(db, t, now);
  return etki;
}

/* Öncelik ciddiyet, acele ve yönden çıkar. Geciken vaka bir basamak öne geçer. */
export function oncelik(v, now) {
  let p;
  if (v.ciddiyet === 'kriz' || (v.ciddiyet === 'kritik' && v.acele === 'acil')) p = 0;
  else if (v.ciddiyet === 'kritik' || (v.ciddiyet === 'sorun' && v.acele === 'acil')) p = 1;
  else if (v.ciddiyet === 'sorun' || (v.ciddiyet === 'uyari' && v.yon === 'kotulesiyor')) p = 2;
  else if (v.ciddiyet === 'uyari') p = 3;
  else p = 4;
  const gec = v.gecikti || (v.son && now > v.son) || (v.bekle && now > v.bekle.bitis);
  return 'P' + (gec ? Math.max(0, p - 1) : p);
}

/* Açık vakalar bakılacak sırayla gelir. Susturulan vaka sona gider. */
export function sirala(db, now) {
  const k = v => [susuyor(v, now) ? 1 : 0, Number(oncelik(v, now).slice(1)), KAT.indexOf(v.kat), -sev(v), v.sira === 'siz' ? 0 : 1, v.acildi];
  return db.vakalar.filter(acik).sort((a, b) => { const x = k(a), y = k(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
}

/* Çalışma düzeni en kısıtlı açık vakadan gelir.
   Doğrulanmayan vaka düzeni tutar. Bir engelin kalkması öbür engeli kaldırmaz. */
export function mod(db) {
  let i = 0;
  for (const v of db.vakalar) if (acik(v) && v.asama !== 'dogrulandi') i = Math.max(i, MOD.indexOf(TURLER[v.tur].mod));
  return MOD[i];
}
export const izin = db => ({ ...IZIN[mod(db)] });

const kalan = ms => { const dk = Math.max(0, Math.ceil(ms / DK)); return dk >= 120 ? Math.round(dk / 60) + ' saat' : dk + ' dakika'; };

/* Kart vakayı tam cümlelerle anlatır: ciddiyet, acele, yön, aşama ve sıra. */
export function kart(v, now) {
  const s = [CUMLE.ciddiyet[v.ciddiyet]];
  let acele = CUMLE.acele[v.acele];
  if (v.asama === 'karar' && v.son) acele += now < v.son ? ' Karar için ' + kalan(v.son - now) + ' kaldı.' : ' Karar süresi doldu.';
  s.push(acele, CUMLE.yon[v.yon], CUMLE.asama[v.asama] + (acik(v) ? ' ' + CUMLE.sira[v.sira] : ''));
  if (v.metin) s.push(v.metin);
  if (v.guven !== 'dogrulandi') s.push('Bu bilgi henüz güvenilir değil: ' + AD.guven[v.guven].toLocaleLowerCase('tr') + '.');
  if (v.geri === 'alinmaz') s.push('Bu işin sonucu geri alınmaz.');
  if (v.tekrar > 1) s.push('Olay bu vakada ' + v.tekrar + ' kez görüldü.');
  if (v.siklik === 'surekli') s.push('Bu olay son 30 günde sık oldu. Kök nedeni arayın.');
  if (v.asama === 'beklemede' && v.bekle) s.push(AD.bekle[v.bekle.neyi] + '. Bekleme ' + kalan(v.bekle.bitis - now) + ' sonra biter.');
  if (susuyor(v, now)) s.push('Vaka susturuldu. Susturma ' + kalan(v.sus.bitis - now) + ' sonra biter.');
  if (v.asama === 'yapildi') s.push('Sonucu şöyle doğrulayın: ' + TURLER[v.tur].dogrula);
  return { id: v.id, tur: v.tur, baslik: v.ad, oncelik: oncelik(v, now), satirlar: s };
}

/* Özet panelin ve haberin okuduğu kısa bilgidir. */
export function ozet(db, now) {
  const liste = sirala(db, now), ilk = liste[0] || null;
  return { mod: mod(db), acik: liste.length, sizde: liste.filter(v => v.sira === 'siz' && v.asama !== 'yapildi' && !susuyor(v, now)).length,
    dogrulanacak: liste.filter(v => v.asama === 'yapildi').length, enOnemli: ilk ? kart(ilk, now) : null };
}

/* Günlük satırının okunur cümlesi. Özne başta, yüklem sonda durur. Tanınmayan işin cümlesi boştur.
   "v" satırın vakasıdır. Kontrol maddesinin sorusu vakanın türünden bulunur. */
const KISI = { ika: 'IKA', siz: 'Siz', yonetici: 'Sunucu yöneticisi', vekil: 'Vekil' };
const kucuk = x => String(x).toLocaleLowerCase('tr');
// Yazılan söz cümlenin sonuna gelir. Söz nokta ile bitmiyorsa nokta eklenir.
const soz = x => { const t = kisa(x); return !t ? '' : /[.!?…]["”'’)]?$/.test(t) ? t : t + '.'; };
const ek = (on, x) => (dolu(x) ? ' ' + on + ' ' + soz(x) : '');
const sureAd = dk => (!sureOk(dk) ? '' : dk % 1440 === 0 ? dk / 1440 + ' gündür' : dk % 60 === 0 ? dk / 60 + ' saattir' : dk + ' dakikadır');
// Her işin iki yüklemi vardır: başkası için ve "siz" için.
const YUKLEM = {
  ac: ['vakayı açtı', 'vakayı açtınız'], gor: ['vakayı gördü', 'vakayı gördünüz'], incele: ['vakayı incelemeye başladı', 'vakayı incelemeye başladınız'],
  kararIste: ['karar istedi', 'karar istediniz'], basla: ['işe başladı', 'işe başladınız'], bitir: ['işi bitirdi', 'işi bitirdiniz'],
  dogrula: ['sonucu doğruladı', 'sonucu doğruladınız'], geriAc: ['işi yeniden açtı', 'işi yeniden açtınız'], surdur: ['beklemeyi bitirdi', 'beklemeyi bitirdiniz'],
  yenidenAc: ['vakayı yeniden açtı', 'vakayı yeniden açtınız'], kapat: ['vakayı kapattı', 'vakayı kapattınız'], yanlisAlarm: ['vakayı yanlış alarm diye kapattı', 'vakayı yanlış alarm diye kapattınız'],
  beklet: ['vakayı beklemeye aldı', 'vakayı beklemeye aldınız'], sustur: ['vakayı susturdu', 'vakayı susturdunuz'], susKaldir: ['susturmayı kaldırdı', 'susturmayı kaldırdınız'],
  devret: ['işi devretti', 'işi devrettiniz'], ciddiyet: ['ciddiyeti değiştirdi', 'ciddiyeti değiştirdiniz'], guven: ['bilginin güvenini değiştirdi', 'bilginin güvenini değiştirdiniz'],
  kararVer: ['şu kararı verdi:', 'şu kararı verdiniz:'], kontrol: ['şu maddeye baktı:', 'şu maddeye baktınız:'], not: ['şu notu yazdı:', 'şu notu yazdınız:'],
};
const OLAY = {
  yinele: 'Olay yeniden görüldü.', 'geri-geldi': 'Sorun geri geldi. Vakaya yeniden bakılmalı.', duzeldi: 'Sorun kalktı. Sonuç doğrulanmayı bekliyor.',
  'sus-bitti': 'Susturma süresi bitti.', 'bekleme-bitti': 'Bekleme süresi bitti.', 'sure-doldu': 'Karar süresi doldu. Güvenli seçenek geçerli kaldı.',
};
export function satirCumle(g, v) {
  if (!g || typeof g !== 'object' || typeof g.eylem !== 'string') return '';
  const e = g.eylem, d = g.veri && typeof g.veri === 'object' ? g.veri : {};
  if (var_mi(OLAY, e)) return OLAY[e];
  if (e === 'yon') return var_mi(CUMLE.yon, d.yon) ? CUMLE.yon[d.yon] : '';
  if (e === 'yukselt') return 'Vakaya bakan olmadı. IKA ' + (Number.isInteger(d.basamak) && d.basamak > 0 ? d.basamak + '. kez ' : 'yeniden ') + 'haber göndermek istedi.';
  if (!var_mi(YUKLEM, e) || !var_mi(KISI, g.kim)) return '';
  const bas = KISI[g.kim] + ' ' + YUKLEM[e][g.kim === 'siz' ? 1 : 0];
  if (e === 'kararVer') return dolu(d.secim) ? bas + ' ' + soz(d.secim) : '';
  if (e === 'not') return dolu(d.metin) ? bas + ' ' + soz(d.metin) : '';
  if (e === 'kontrol') {
    const m = v && var_mi(TURLER, v.tur) ? (KONTROL[TURLER[v.tur].kontrol] || []).find(x => x.id === d.madde) : null;
    return m ? bas + ' ' + m.soru : '';
  }
  let s = bas + '.';
  if (e === 'dogrula') s += ek('Kontrol şöyle yapıldı:', d.nasil);
  else if (e === 'kapat') s += (var_mi(AD.sonuc, d.sonuc) ? ' Vaka şu sonuçla bitti: ' + kucuk(AD.sonuc[d.sonuc]) + '.' : '') + ek('Öğrenilen şudur:', d.ders);
  else if (e === 'yanlisAlarm' || e === 'yenidenAc') s += ek('Nedeni şudur:', d.neden);
  else if (e === 'beklet') s += (var_mi(AD.bekle, d.neyi) ? ' Vaka ' + kucuk(AD.bekle[d.neyi]) + '.' : '') + (sureAd(d.dk) ? ' Bekleme süresi ' + sureAd(d.dk) + '.' : '');
  else if (e === 'sustur') s += sureAd(d.dk) ? ' Susturma süresi ' + sureAd(d.dk) + '.' : '';
  else if (e === 'devret') s += var_mi(CUMLE.sira, d.kime) ? ' ' + CUMLE.sira[d.kime] : '';
  else if (e === 'ciddiyet') s += (var_mi(AD.ciddiyet, d.deger) ? ' Yeni ciddiyet şudur: ' + kucuk(AD.ciddiyet[d.deger]) + '.' : '') + ek('Nedeni şudur:', d.neden);
  else if (e === 'guven') s += var_mi(AD.guven, d.deger) ? ' Yeni değer şudur: ' + kucuk(AD.guven[d.deger]) + '.' : '';
  return s;
}

/* Ekrana giden sınırlar: bir vakanın son günlük satırları ve son kapanan vakalar. */
const EKRAN = { satir: 8, kapali: 20, yazi: 300 };
/* İstenen vakaların günlüğü tek geçişte toplanır. Günlük en yeni satırdan başlar.
   Sayım yalnız bellekteki satırları görür. Bellekten düşen satır veri tabanında durur. */
function gunlukler(db, vakalar) {
  const m = new Map(vakalar.map(v => [v.id, { v, gunluk: [], eski: 0 }]));
  for (const g of db.gunluk) {
    const k = m.get(g.vaka); if (!k) continue;
    const yazi = satirCumle(g, k.v).slice(0, EKRAN.yazi); if (!yazi) continue;
    // Art arda gelen aynı cümle bir kez yazılır. Böylece yinelenen olay öbür satırları örtmez.
    if (k.son === yazi) continue;
    k.son = yazi;
    if (k.gunluk.length < EKRAN.satir) k.gunluk.push({ at: g.at, yazi }); else k.eski += 1;
  }
  return id => { const k = m.get(id); return { gunluk: k.gunluk, eski: k.eski }; };
}

/* Ekranın okuduğu liste: özet, bakılacak sırayla açık kartlar ve son kapanan vakalar. Nöbetçi ve panel aynı listeyi kullanır.
   Her vaka son günlük satırlarını taşır. "eski" gösterilmeyen satırın sayısıdır. */
export function liste(db, now, max = 50) {
  const aciklar = sirala(db, now).slice(0, max);
  const hepsi = db.vakalar.filter(v => !acik(v)).sort((a, b) => b.kapandi - a.kapandi || b.degisti - a.degisti), kapali = hepsi.slice(0, EKRAN.kapali);
  const g = gunlukler(db, [...aciklar, ...kapali]);
  return {
    ozet: ozet(db, now),
    kartlar: aciklar.map(v => ({ ...kart(v, now), asama: v.asama, ciddiyet: v.ciddiyet, sira: v.sira, coin: v.coin, acildi: v.acildi, son: v.son, metin: v.metin, sustu: susuyor(v, now), kontrol: { ...v.kontrol }, ...g(v.id) })),
    kapananlar: kapali.map(v => ({ id: v.id, tur: v.tur, baslik: v.ad, coin: v.coin, ciddiyet: v.ciddiyet, acildi: v.acildi, kapandi: v.kapandi, sonuc: v.sonuc, ders: v.ders, ...g(v.id) })),
    kapaliEski: hepsi.length - kapali.length,
  };
}

/* Hesap sahibinin bir vakada yapabileceği işler. "ana" sıradaki tek iştir. Öbür işler "diger" listesindedir.
   Bilgi vakası görülünce doğrudan kapanır. Kontrol listesi olan vaka yanlış alarmla kapanmaz. Kriz susturulmaz. */
export function isler(v) {
  if (!v || !var_mi(TURLER, v.tur) || !ASAMA.includes(v.asama)) return { ana: null, diger: [] };
  if (v.asama === 'kapandi') return { ana: 'yenidenAc', diger: [] };
  const listeli = !!KONTROL[TURLER[v.tur].kontrol], hafif = v.ciddiyet === 'bilgi' && !listeli;
  const ANA = { yeni: 'gor', goruldu: hafif ? 'kapat' : 'basla', inceleniyor: hafif ? 'kapat' : 'basla', karar: 'kararVer', yapiliyor: 'bitir', beklemede: 'surdur', yapildi: 'dogrula', dogrulandi: 'kapat' };
  const diger = [];
  if (v.asama !== 'beklemede') diger.push('beklet');
  if (v.sustu === true || (v.sus && typeof v.sus === 'object')) diger.push('susKaldir'); else if (SURE.susMax[v.ciddiyet]) diger.push('sustur');
  if (!listeli) diger.push('yanlisAlarm');
  diger.push('not');
  return { ana: ANA[v.asama], diger };
}

export const _sinir = MAX;
export { ASAMA, YON, ACELE };
