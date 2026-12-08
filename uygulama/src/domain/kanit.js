/* Alım kuralının geçmiş denemesi. Sunucudaki betik özeti yazar. Nöbetçi özeti panele verir.
   Bu dosya özeti doğrular ve yalın cümleye çevirir. Özet söz vermez. Geçmiş sonuç geleceği göstermez. */
const sayi = x => typeof x === 'number' && Number.isFinite(x);
const tam = x => Number.isInteger(x) && x >= 0 && x < 1e7;
const CIFT = /^[A-Z0-9]{2,15}\/[A-Z0-9]{2,10}$/;
const ALAN = ['v', 'at', 'from', 'to', 'pairs', 'trades', 'wins', 'losses', 'avgPct', 'totalUsdt', 'stakeUsdt', 'startUsdt', 'marketPct', 'ddPct', 'stopN', 'stopUsdt'];

/* Özeti okur. Bozuk ya da eksik özet boş döner. Tanınmayan alan atılır. */
export function kanitOku(ham) {
  let j = ham;
  if (typeof ham === 'string') { try { j = JSON.parse(ham); } catch (e) { return null; } }
  if (!j || typeof j !== 'object' || j.v !== 1) return null;
  if (![j.at, j.from, j.to, j.avgPct, j.totalUsdt, j.stakeUsdt, j.startUsdt, j.marketPct, j.ddPct, j.stopUsdt].every(sayi)) return null;
  if (![j.trades, j.wins, j.losses, j.stopN].every(tam)) return null;
  if (j.wins + j.losses > j.trades || j.stopN > j.trades || j.to <= j.from || j.from <= 0 || j.stakeUsdt <= 0 || j.startUsdt <= 0) return null;
  if (!Array.isArray(j.pairs) || !j.pairs.length || j.pairs.length > 40 || !j.pairs.every(p => typeof p === 'string' && CIFT.test(p))) return null;
  return Object.fromEntries(ALAN.map(k => [k, k === 'pairs' ? [...j.pairs] : j[k]]));
}

const nf = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(Math.abs(n));
const gun = ms => new Intl.DateTimeFormat('tr-TR', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(ms));
const yon = n => (n < 0 ? 'zarar' : 'kazanç');

/* Özeti başlığa ve cümlelere çevirir. "sonuc" alanı görünümün tonunu seçer. */
export function kanitMetin(k) {
  if (!k) return { sonuc: 'yok', baslik: 'Geçmiş deneme henüz yapılmadı.', satirlar: ['Alım kuralı geçmiş fiyatlarla denenmedi. Kuralın kazandırıp kazandırmadığı bilinmiyor.'] };
  const coinler = k.pairs.map(p => p.split('/')[0]).join(', ');
  const donem = 'Deneme ' + gun(k.from) + ' ile ' + gun(k.to) + ' arasını kapsar.';
  if (!k.trades) return { sonuc: 'yok', baslik: 'Kural bu denemede hiç alım yapmadı.', satirlar: [donem, 'Denenen coinler: ' + coinler + '.', 'Alım olmadığı için kuralın sonucu ölçülemedi.'] };
  const kotu = k.avgPct <= 0 || k.totalUsdt <= 0, geri = !kotu && k.marketPct > 0 && k.totalUsdt / k.startUsdt * 100 < k.marketPct;
  const satirlar = [donem, 'Denenen coinler: ' + coinler + '.',
    'Kural bu sürede ' + k.trades + ' alım yaptı. ' + k.wins + ' alım kazandı, ' + k.losses + ' alım kaybetti.',
    'Her alım ' + nf(k.stakeUsdt) + ' USDT idi. Toplam sonuç ' + nf(k.totalUsdt) + ' USDT ' + yon(k.totalUsdt) + '.',
    'Bir alımın ortalama sonucu yüzde ' + nf(k.avgPct) + ' ' + yon(k.avgPct) + '.',
    k.stopN + ' alım koruyucu satışla kapandı. Bu alımların sonucu ' + nf(k.stopUsdt) + ' USDT ' + yon(k.stopUsdt) + '.',
    'Aynı sürede bu coinleri alıp bekleyen kişinin sonucu yüzde ' + nf(k.marketPct) + ' ' + yon(k.marketPct) + '.',
    'Kural parayı çoğu zaman nakitte tutar. Bekleyen kişi bütün parayı coinde tutar. Bu yüzden iki yol aynı riski taşımaz.',
    'Sonuçlardan komisyon düşüldü. Geçmiş sonuç geleceği göstermez.'];
  if (kotu) return { sonuc: 'kotu', baslik: 'Alım kuralı geçmiş denemede kazandırmadı.', satirlar };
  if (geri) return { sonuc: 'geri', baslik: 'Alım kuralı kazandırdı ama alıp bekleyen kişi daha çok kazandı.', satirlar };
  return { sonuc: 'iyi', baslik: 'Alım kuralı geçmiş denemede kazandırdı.', satirlar };
}
