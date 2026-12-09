/* Vaka kaydının dışa verilmesi ve geri okunması.
   Okunan her alan denetlenir. Bozuk vaka ve bozuk günlük satırı atılır. Tanınmayan değer yüklenmez.
   Bu dosya diske yazmaz. Yazma işi "nobetci/vaka-db.js" dosyasındadır. */
import { CIDDIYET, ACELE, YON, GUVEN, GERI, SIRA, ASAMA, SONUC, BEKLE, SIKLIK, KAT, KIM, TURLER } from './vaka-katalog.js';
import { yeniDb, _sinir as MAX } from './vaka-motor.js';

const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const str = x => typeof x === 'string', num = x => typeof x === 'number' && Number.isFinite(x);
const zaman = x => x === null || (num(x) && x >= 0), say = x => Number.isInteger(x) && x >= 0 && x < 1e9;
const ID = /^v[1-9]\d{0,8}$/;

/* Vaka tek tek denetlenir. Sonuç temiz bir kopyadır ya da boştur. */
export function vakaOku(v) {
  if (!isObj(v) || !str(v.id) || !ID.test(v.id) || !str(v.tur) || !Object.hasOwn(TURLER, v.tur) || !str(v.anahtar) || !str(v.ad)) return null;
  if (!CIDDIYET.includes(v.ciddiyet) || !ACELE.includes(v.acele) || !YON.includes(v.yon) || !GUVEN.includes(v.guven) || !GERI.includes(v.geri)) return null;
  if (!SIRA.includes(v.sira) || !KAT.includes(v.kat) || !ASAMA.includes(v.asama) || !SIKLIK.includes(v.siklik)) return null;
  if (!num(v.acildi) || !num(v.degisti) || !zaman(v.son) || !zaman(v.kapandi) || !zaman(v.gordu)) return null;
  if (v.sonuc !== null && !SONUC.includes(v.sonuc)) return null;
  if ((v.asama === 'kapandi') !== (v.kapandi !== null)) return null;
  const sus = isObj(v.sus) && num(v.sus.bitis) && KIM.includes(v.sus.kim) ? { bitis: v.sus.bitis, kim: v.sus.kim } : null;
  const bekle = isObj(v.bekle) && num(v.bekle.bitis) && BEKLE.includes(v.bekle.neyi) ? { neyi: v.bekle.neyi, bitis: v.bekle.bitis } : null;
  // Bekleme bilgisi bozuksa vaka atılmaz. Vaka önceki aşamasına döner.
  const asama = v.asama === 'beklemede' && !bekle ? (ASAMA.includes(v.onceki) && v.onceki !== 'beklemede' && v.onceki !== 'kapandi' ? v.onceki : 'goruldu') : v.asama;
  const kontrol = {};
  if (isObj(v.kontrol)) for (const [k, kim] of Object.entries(v.kontrol)) if (/^[a-z]{1,20}$/.test(k) && KIM.includes(kim)) kontrol[k] = kim;
  const kes = (x, n = MAX.metin) => (str(x) ? x.slice(0, n) : '');
  return {
    id: v.id, tur: v.tur, anahtar: kes(v.anahtar, 120), ad: kes(v.ad, 120), metin: kes(v.metin), coin: str(v.coin) && /^[A-Z0-9]{1,15}$/.test(v.coin) ? v.coin : null, olay: str(v.olay) ? kes(v.olay, 60) : null,
    ciddiyet: v.ciddiyet, acele: v.acele, yon: v.yon, guven: v.guven, geri: v.geri, sira: v.sira, kat: v.kat,
    asama, onceki: asama === 'beklemede' && ASAMA.includes(v.onceki) ? v.onceki : null, acildi: v.acildi, degisti: v.degisti, son: v.son, gecikti: v.gecikti === true,
    gordu: v.gordu, sus, bekle, tekrar: say(v.tekrar) && v.tekrar > 0 ? v.tekrar : 1, siklik: v.siklik,
    olcumler: Array.isArray(v.olcumler) ? v.olcumler.filter(o => isObj(o) && num(o.at) && num(o.deger)).slice(-MAX.olcum).map(o => ({ at: o.at, deger: o.deger })) : [],
    kontrol, dogrulayan: KIM.includes(v.dogrulayan) ? v.dogrulayan : null, nasil: kes(v.nasil), sonuc: v.sonuc, ders: kes(v.ders), secim: kes(v.secim),
    kapandi: v.kapandi, yukselt: say(v.yukselt) ? Math.min(v.yukselt, 9) : 0, yukAt: num(v.yukAt) ? v.yukAt : v.acildi,
  };
}

/* Günlük satırının ek bilgisi küçük bir nesnedir. Büyük ya da bozuk bilgi boş nesne olur. */
function veriOku(x) {
  if (!isObj(x)) return {};
  let j = ''; try { j = JSON.stringify(x); } catch (e) { return {}; }
  return j.length <= 4000 ? JSON.parse(j) : {};
}

export const satirOku = g => (isObj(g) && say(g.n) && g.n > 0 && num(g.at) && str(g.vaka) && ID.test(g.vaka) && str(g.eylem) && /^[a-zA-Z-]{1,30}$/.test(g.eylem) && KIM.includes(g.kim)
  ? { n: g.n, at: g.at, vaka: g.vaka, eylem: g.eylem, kim: g.kim, veri: veriOku(g.veri) } : null);

/* Kaydın saklanan kısmı. */
export function exportDb(db) {
  return { v: 1, seq: db.seq, n: db.n, vakalar: db.vakalar, gunluk: db.gunluk.slice(0, MAX.gunluk), kalp: { ...db.kalp } };
}

/* Kayıt denetlenerek yüklenir. Bozuk kayıt boş bir kayıt verir. Yeni vaka eski numarayı almaz. */
export function importDb(data) {
  const db = yeniDb();
  if (!isObj(data) || data.v !== 1) return db;
  const gorulen = new Set();
  for (const ham of Array.isArray(data.vakalar) ? data.vakalar : []) {
    const v = vakaOku(ham);
    if (v && !gorulen.has(v.id)) { gorulen.add(v.id); db.vakalar.push(v); }
  }
  db.gunluk = (Array.isArray(data.gunluk) ? data.gunluk : []).map(satirOku).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, MAX.gunluk);
  if (isObj(data.kalp)) for (const [k, at] of Object.entries(data.kalp)) if (/^[a-z0-9-]{1,30}$/.test(k) && num(at)) db.kalp[k] = at;
  const ust = Math.max(0, ...db.vakalar.map(v => Number(v.id.slice(1))));
  db.seq = Math.max(say(data.seq) ? data.seq : 0, ust);
  db.n = Math.max(say(data.n) ? data.n : 0, ...db.gunluk.map(g => g.n), 0);
  return db;
}
