/* Vaka kataloğu. Vaka, yaşam yolu izlenen bir olaydır.
   Bu dosya yalnız tanım taşır: boyutlar, değerler, olay türleri, süreler ve kontrol listeleri.
   Motor bu tanımları okur. Veri tabanı aynı tanımları tablo olarak saklar.
   Türlerin ciddiyeti, acelesi ve süreler geliştiricinin önerisidir. Hesap sahibi bu değerleri değiştirebilir.
   Bu dosya iş yapmaz ve istek göndermez. */

/* Boyutlar. Sıra hafiften ağıra doğrudur. */
export const CIDDIYET = ['bilgi', 'uyari', 'sorun', 'kritik', 'kriz'];
export const ACELE = ['bekler', 'bugun', 'acil'];
export const YON = ['iyilesiyor', 'sabit', 'kotulesiyor', 'dalgali', 'bilinmiyor'];
export const GUVEN = ['dogrulandi', 'dogrulanmadi', 'celiskili', 'eski'];
export const GERI = ['alinir', 'kismen', 'alinmaz'];
export const SIRA = ['ika', 'siz', 'yonetici', 'borsa'];
export const ASAMA = ['yeni', 'goruldu', 'inceleniyor', 'karar', 'yapiliyor', 'beklemede', 'yapildi', 'dogrulandi', 'kapandi'];
export const SONUC = ['basarili', 'kismen', 'basarisiz', 'yanlis-alarm', 'ramak-kala', 'kabul'];
export const BEKLE = ['beni', 'baskasi', 'bilgi', 'zaman', 'kaynak'];
export const SIKLIK = ['ilk', 'ara-sira', 'surekli'];
/* Çalışma düzeni. Sıra serbestten kısıtlıya doğrudur. */
export const MOD = ['olagan', 'kisitli', 'koruma', 'elle', 'bilinmiyor'];
/* Kat, aynı önceliği taşıyan iki vakadan hangisine önce bakılacağını söyler. */
export const KAT = ['veri', 'hesap', 'sermaye', 'baglanti', 'olagan'];
/* İşi yapan kişi. Vekil, hesap sahibine ulaşılamadığında bakan kişidir. */
export const KIM = ['ika', 'siz', 'yonetici', 'vekil'];
export const VEKIL_ISLERI = ['gor', 'not', 'devret'];

export const AD = {
  ciddiyet: { bilgi: 'Bilgi', uyari: 'Uyarı', sorun: 'Sorun', kritik: 'Kritik', kriz: 'Kriz' },
  acele: { bekler: 'Bekleyebilir', bugun: 'Bugün', acil: 'Acil' },
  yon: { iyilesiyor: 'İyileşiyor', sabit: 'Sabit', kotulesiyor: 'Kötüleşiyor', dalgali: 'Dalgalı', bilinmiyor: 'Bilinmiyor' },
  guven: { dogrulandi: 'Doğrulandı', dogrulanmadi: 'Doğrulanmadı', celiskili: 'Kaynaklar çelişiyor', eski: 'Bilgi eski' },
  geri: { alinir: 'Geri alınır', kismen: 'Kısmen geri alınır', alinmaz: 'Geri alınmaz' },
  sira: { ika: 'IKA', siz: 'Siz', yonetici: 'Sunucu yöneticisi', borsa: 'Binance' },
  asama: { yeni: 'Yeni', goruldu: 'Görüldü', inceleniyor: 'İnceleniyor', karar: 'Karar bekliyor', yapiliyor: 'Yapılıyor', beklemede: 'Beklemede', yapildi: 'Yapıldı', dogrulandi: 'Doğrulandı', kapandi: 'Kapandı' },
  sonuc: { basarili: 'Tam başarılı', kismen: 'Kısmen başarılı', basarisiz: 'Başarısız', 'yanlis-alarm': 'Yanlış alarm', 'ramak-kala': 'Ramak kala', kabul: 'Risk kabul edildi' },
  mod: { olagan: 'Olağan çalışma', kisitli: 'Yeni alım kapalı', koruma: 'Yalnız koruma', elle: 'Yalnız siz', bilinmiyor: 'Durum bilinmiyor' },
  kat: { veri: 'Veri ve saat', hesap: 'Hesap güvenliği', sermaye: 'Para koruma', baglanti: 'Bağlantı', olagan: 'Olağan iş' },
  bekle: { beni: 'Sizi bekliyor', baskasi: 'Başkasını bekliyor', bilgi: 'Bilgi bekliyor', zaman: 'Zamanı bekliyor', kaynak: 'Para ya da malzeme bekliyor' },
  siklik: { ilk: 'İlk kez oldu', 'ara-sira': 'Ara sıra oluyor', surekli: 'Sürekli oluyor' },
};

/* Kartta okunan tam cümleler. */
export const CUMLE = {
  ciddiyet: { bilgi: 'Bu bir bilgidir.', uyari: 'Bu bir uyarıdır.', sorun: 'Bu bir sorundur.', kritik: 'Bu durum kritiktir.', kriz: 'Bu bir krizdir.' },
  acele: { bekler: 'Bu iş bekleyebilir.', bugun: 'Bu iş bugün bitmelidir.', acil: 'Bu iş acildir.' },
  yon: { iyilesiyor: 'Durum iyileşiyor.', sabit: 'Durum değişmiyor.', kotulesiyor: 'Durum kötüleşiyor.', dalgali: 'Durum bir iyi, bir kötü.', bilinmiyor: 'Yön henüz bilinmiyor.' },
  asama: { yeni: 'Vakaya henüz kimse bakmadı.', goruldu: 'Vaka görüldü.', inceleniyor: 'Vaka inceleniyor.', karar: 'Vaka kararınızı bekliyor.', yapiliyor: 'İş yapılıyor.',
    beklemede: 'Vaka beklemede.', yapildi: 'İş yapıldı. Sonuç henüz doğrulanmadı.', dogrulandi: 'Sonuç doğrulandı.', kapandi: 'Vaka kapandı.' },
  sira: { ika: 'Sıra IKA\'da.', siz: 'Sıra sizde.', yonetici: 'Sıra sunucu yöneticisinde.', borsa: 'Sıra Binance\'te.' },
};

/* Her çalışma düzeninde açık olan işler. Koruyucu satış emri her düzende çalışır. */
export const IZIN = {
  olagan: { alim: true, riskArtir: true, satis: true, koruma: true },
  kisitli: { alim: false, riskArtir: false, satis: true, koruma: true },
  koruma: { alim: false, riskArtir: false, satis: false, koruma: true },
  elle: { alim: false, riskArtir: false, satis: false, koruma: true },
  bilinmiyor: { alim: false, riskArtir: false, satis: false, koruma: true },
};

/* Süreler dakikadır.
   "gor": vaka bu süre görülmezse haber bir basamak yükselir.
   "susMax": bir vaka en çok bu kadar susturulur. Kriz susturulmaz.
   "kalp": bir kaynak bu süre haber vermezse vaka açılır. Panel de üç dakikadan eski bilgiyi kullanmaz.
   "yakin": ölçü sınırın bu oranına gelince uyarı açılır. Panel de sınırın yüzde 80'inde "Sınıra yakın." yazar. */
export const SURE = {
  gor: { bilgi: 0, uyari: 1440, sorun: 60, kritik: 15, kriz: 5 },
  susMax: { bilgi: 43200, uyari: 10080, sorun: 1440, kritik: 60, kriz: 0 },
  kalp: 3, yakin: 0.8, yukseltMax: 3, siklikGun: 30, toplam: 3,
};

/* Bot durduktan sonra yeniden başlatmadan önce bakılan liste. */
export const KONTROL = {
  baslat: [
    { id: 'neden', soru: 'Durmanın nedeni yazıldı mı?' },
    { id: 'bakiye', soru: 'Binance bakiyesi panelle aynı mı?' },
    { id: 'emir', soru: 'Binance\'teki açık emirleri bot biliyor mu?' },
    { id: 'veri', soru: 'Fiyat verisi güncel mi?' },
    { id: 'ayar', soru: 'Ayarlar durmadan önceki ayarlarla aynı mı?' },
    { id: 'haber', soru: 'Deneme haberi telefonunuza ulaştı mı?' },
  ],
};

const tur = (ad, ciddiyet, acele, sira, kat, mod, dogrula, more = {}) => ({ ad, ciddiyet, acele, sira, kat, mod, dogrula, geri: 'alinir', ...more });

/* Olay türleri.
   K ile başlayan tür panelin bir kuralıdır. Y sınıra yaklaşma uyarısıdır. D yazılımın dışındaki olaydır.
   T birleşik durumdur. X bilinmeyen olaydır. I iyi olaydır.
   "vaka: false" olan tür kayda geçer ama vaka açmaz. "iyi" alanı ölçünün hangi yönde iyi olduğunu söyler. */
export const TURLER = {
  K01: tur('Koruyucu satış emri kayboldu', 'kritik', 'acil', 'ika', 'sermaye', 'kisitli', 'Binance\'te koruyucu satış emrini görün.', { geri: 'kismen' }),
  K02: tur('Freqtrade yanıt vermiyor', 'kritik', 'acil', 'siz', 'baglanti', 'bilinmiyor', 'Panelde Freqtrade\'in son okuma saatine bakın.'),
  K03: tur('Binance bağlantısı yok', 'sorun', 'bugun', 'borsa', 'baglanti', 'kisitli', 'Binance bağlantısının geldiğini ve bakiyenin tuttuğunu görün.'),
  K04: tur('Günlük kayıp sınırı', 'sorun', 'bugun', 'ika', 'sermaye', 'kisitli', 'Panelde yeni alımın durduğunu görün.', { iyi: 'asagi' }),
  K05: tur('Tepeden düşüş sınırı', 'kriz', 'acil', 'siz', 'sermaye', 'elle', 'Binance\'te açık işlem kalmadığını görün.', { geri: 'alinmaz', kontrol: 'baslat', iyi: 'asagi' }),
  K06: tur('Bakiye uyuşmuyor', 'kritik', 'acil', 'siz', 'hesap', 'kisitli', 'Binance bakiyesini panelle kendiniz karşılaştırın.'),
  K07: tur('Dışarıdan yapılan işlem', 'kritik', 'acil', 'siz', 'hesap', 'kisitli', 'Binance işlem geçmişinde bu işlemi bulun.'),
  K08: tur('Borsa anahtarı yetkisini kaybetti', 'kritik', 'bugun', 'siz', 'hesap', 'kisitli', 'Yeni anahtarla panelin bakiyeyi okuduğunu görün.'),
  K09: tur('Coin listeden çıkarılacak', 'sorun', 'bugun', 'ika', 'olagan', 'olagan', 'Binance\'te bu coinden elinizde kalmadığını görün.', { geri: 'alinmaz' }),
  K10: tur('Alım emri tekrar tekrar gerçekleşmiyor', 'uyari', 'bekler', 'ika', 'olagan', 'olagan', 'Panelde coinin kilitli olduğunu görün.'),
  K11: tur('Pay sınırı aşıldı', 'sorun', 'bugun', 'ika', 'sermaye', 'olagan', 'Panelde coin payının sınırın altına indiğini görün.', { geri: 'alinmaz' }),
  K12: tur('Satış beklenenden kötü oldu', 'sorun', 'bugun', 'siz', 'sermaye', 'olagan', 'Binance\'te satışın fiyatını görün.', { geri: 'alinmaz' }),
  K13: tur('USDT değer kaybediyor', 'kritik', 'acil', 'siz', 'sermaye', 'kisitli', 'USDT fiyatını Binance\'te kendiniz görün.', { iyi: 'yukari' }),
  K14: tur('Yeni coin adayı bulundu', 'bilgi', 'bekler', 'siz', 'olagan', 'olagan', 'Panelde coin listesine bakın.', { taraf: 'firsat' }),
  K15: tur('Ayar ya da kural değişikliği', 'bilgi', 'bekler', 'siz', 'olagan', 'olagan', 'Ayarlar sayfasında yeni değeri görün.'),
  K16: tur('Pay artırma ya da gerçek paraya geçiş', 'uyari', 'bekler', 'siz', 'sermaye', 'olagan', 'Panelde yeni payı ve çalışma türünü görün.', { geri: 'kismen' }),
  K17: tur('Normal alım', 'bilgi', 'bekler', 'ika', 'olagan', 'olagan', '', { vaka: false }),
  K18: tur('Freqtrade koruması devreye girdi', 'uyari', 'bekler', 'ika', 'olagan', 'olagan', 'Panelde kilidin bitiş saatine bakın.'),
  K19: tur('Fiyat verisi eski ya da yok', 'kritik', 'acil', 'ika', 'veri', 'bilinmiyor', 'Panelde fiyatın saatinin güncel olduğunu görün.'),
  K20: tur('Sonucu bilinmeyen emir', 'kritik', 'acil', 'siz', 'veri', 'koruma', 'Binance\'te emrin sonucunu kendiniz görün.'),
  K21: tur('Emir kısmen gerçekleşti', 'bilgi', 'bekler', 'ika', 'olagan', 'olagan', '', { vaka: false }),
  K22: tur('Kesin yasak', 'uyari', 'bekler', 'siz', 'hesap', 'olagan', 'Geçmiş sayfasında isteğin reddedildiğini görün.'),
  K23: tur('Sorun düzelince devam', 'bilgi', 'bekler', 'ika', 'olagan', 'olagan', '', { vaka: false, iyilestirir: ['K02'] }),

  Y01: tur('Günlük kayıp sınıra yaklaşıyor', 'uyari', 'bugun', 'ika', 'sermaye', 'olagan', 'Panelde günlük kaybın sınırdan uzaklaştığını görün.', { iyi: 'asagi' }),
  Y02: tur('Tepeden düşüş sınıra yaklaşıyor', 'uyari', 'bugun', 'siz', 'sermaye', 'olagan', 'Panelde tepeden düşüşün sınırdan uzaklaştığını görün.', { iyi: 'asagi' }),
  Y03: tur('Coin payı sınıra yaklaşıyor', 'uyari', 'bekler', 'ika', 'sermaye', 'olagan', 'Panelde coin payına bakın.', { iyi: 'asagi' }),

  D01: tur('Sistemden haber gelmiyor', 'kritik', 'acil', 'yonetici', 'veri', 'bilinmiyor', 'Panelde son okuma saatinin güncel olduğunu görün.'),
  D02: tur('Telefon bildirimi ulaşmıyor', 'sorun', 'bugun', 'siz', 'baglanti', 'olagan', 'Deneme haberinin telefonunuza geldiğini görün.'),
  D03: tur('Borsa anahtarının süresi doluyor', 'uyari', 'bekler', 'siz', 'hesap', 'olagan', 'Binance\'te anahtarın yeni bitiş gününü görün.'),
  D04: tur('Binance hesabı kısıtladı ya da belge istedi', 'kritik', 'bugun', 'siz', 'hesap', 'kisitli', 'Binance\'te hesabın kısıtsız olduğunu görün.'),
  D05: tur('Sunucunun saati kaydı', 'kritik', 'acil', 'yonetici', 'veri', 'bilinmiyor', 'Sunucu yöneticisinden saatin düzeldiğini öğrenin.'),
  D06: tur('Disk doldu ya da kayıt bozuldu', 'kritik', 'bugun', 'yonetici', 'veri', 'koruma', 'Geçmiş sayfasında kaydın eksiksiz olduğunu görün.'),
  D07: tur('Hesaba para yatırıldı ya da hesaptan para çekildi', 'bilgi', 'bekler', 'siz', 'hesap', 'olagan', 'Binance\'te para hareketini görün.'),
  D08: tur('Hesap sahibine ulaşılamıyor', 'sorun', 'bugun', 'siz', 'olagan', 'kisitli', 'Hesap sahibinin paneli açtığını görün.'),
  D09: tur('Şüpheli haber ya da oltalama', 'kritik', 'acil', 'siz', 'hesap', 'kisitli', 'Haberi panelden doğrulayın. Bağlantıya tıklamayın.'),
  D10: tur('Sunucu yöneticisi değişti', 'sorun', 'bugun', 'siz', 'hesap', 'olagan', 'Binance\'te yeni anahtarın çalıştığını görün.'),
  D11: tur('Para yavaş yavaş eriyor', 'sorun', 'bugun', 'siz', 'sermaye', 'olagan', 'Geçmiş sayfasında haftalık sonucu görün.', { iyi: 'asagi' }),
  D12: tur('Vergi ya da beyan zamanı', 'bilgi', 'bekler', 'siz', 'olagan', 'olagan', 'İşlem kaydını muhasebecinize verdiğinizi yazın.'),
  D13: tur('Canlı ayar belgedeki ayardan farklı', 'uyari', 'bekler', 'siz', 'olagan', 'olagan', 'Ayarlar sayfasını belgeyle karşılaştırın.'),
  D14: tur('Acil durdurma yapıldı', 'kriz', 'acil', 'siz', 'sermaye', 'elle', 'Binance\'te açık işlemleri ve emirleri kendiniz görün.', { kontrol: 'baslat' }),

  T01: tur('Aynı anda birden çok sorun var', 'kritik', 'acil', 'siz', 'sermaye', 'koruma', 'Açık sorunların tek tek kapandığını görün.'),
  X00: tur('Tanınmayan olay', 'kritik', 'acil', 'siz', 'veri', 'koruma', 'Olayın ne olduğunu sunucu yöneticisiyle birlikte bulun.', { guven: 'dogrulanmadi' }),

  I01: tur('Dönem kârla bitti', 'bilgi', 'bekler', 'siz', 'olagan', 'olagan', 'Geçmiş sayfasında dönemin sonucunu görün.', { taraf: 'iyi' }),
  I02: tur('Para yeni tepesine ulaştı', 'bilgi', 'bekler', 'siz', 'olagan', 'olagan', 'Tepenin tek bir bozuk fiyattan gelmediğini görün.', { taraf: 'iyi' }),
  I03: tur('Uzun süredir sorun yok', 'bilgi', 'bekler', 'siz', 'olagan', 'olagan', 'Deneme haberiyle haber yolunu deneyin.', { taraf: 'iyi' }),
};

/* Kural seçilmezse olayın düştüğü tür. "null" olan olay vaka açmaz. */
export const OLAY_TUR = {
  STOP_MISSING: 'K01', FT_SILENT: 'K02', EXCH_DOWN: 'K03', DAY_LOSS: 'K04', DRAWDOWN: 'K05', BALANCE_DIFF: 'K06', EXTERNAL_TRADE: 'K07', KEY_ERROR: 'K08',
  DELIST: 'K09', ENTRY_CANCEL: 'K10', OVER_CAP: 'K11', BAD_FILL: 'K12', USDT_DEPEG: 'K13', NEW_COIN: 'K14', CONFIG_CHANGE: 'K15', CAP_RAISE: 'K16',
  LIVE_REQUEST: 'K16', ENTRY_SIGNAL: null, PROTECTION: 'K18', DATA_STALE: 'K19', ORDER_UNKNOWN: 'K20', PARTIAL_FILL: null, DELETE_RECORD: 'K22',
  RECOVERED: null, APPROVAL: null,
};
