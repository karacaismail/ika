# IKA paneli kaynak kodu

Bu klasör IKA panelinin kaynak kodudur. Klasör 5 Aralık 2026 Cumartesi günü oluşturuldu.

Panel örnek veriyle çalışır. Panel gerçek borsaya bağlı değildir.

## Derleme

Derlemek için şu komutu çalıştırın:

```bash
sh derle.sh
```

Betik altı iş yapar:

1. Paneli derler.
2. Editörü derler.
3. Fiyat grafiğini derler.
4. Renk denetimini çalıştırır.
5. Kural sözlüğünü motordan üretir.
6. Bütün testleri çalıştırır.

Çıktı `cikti` klasörüne yazılır. Başka bir klasör isterseniz klasörün yolunu komutun sonuna yazın.

İlk derlemede editörün ve grafiğin paketleri kurulur. Bunun için internet gerekir.

## Çıktı dosyaları

- `ika-panel.html` paneldir. Panel yeni koddan üretilir. Kaynak `uygulama/` klasöründedir. Yapı `uygulama/MIMARI.md` dosyasında anlatılır.
- Panel 6 Aralık 2026 Pazar günü yeni koda geçti. Eski paneldeki bütün özellikler yeni koddadır. Liste `ika-ozellik-listesi.md` dosyasındadır.
- `ika-panel-eski.html` eski paneldir. Eski panel yalnız karşılaştırma için üretilir. Eski panel yama betikleriyle üretilir.
- `taslak/` klasöründe sayfa kalıbı, yardımcılar ve derleme betiği durur.
- `ika-editor.js` görsel editördür. Panel bu dosyayı yalnız editör açılınca yükler.
- `ika-grafik.js` canlı fiyat grafiğidir. Panel bu dosyayı yalnız coin sayfası açılınca yükler.
- `kural-penceresi.js` pencereli kural düzenleyicidir.
- `ika-sozluk.json` kural sözlüğüdür. Arka uç bu sözlüğü uygular.
- Panel kayıtlı kuralları eski panelin anahtarından okur. Taslakta kaydedilen kurallar da okunur.

Panel, editör dosyası ve grafik dosyası aynı klasörde durmalıdır.

Fiyat grafiği Binance'in herkese açık fiyatını gösterir. Bunun için internet gerekir. Grafik anahtar ya da hesap bilgisi kullanmaz. Panelin kuralları yine örnek veriyle çalışır.

## Önemli dosyalar

- `engine.js` kural motorudur. Panel motoru yalnız çağırır.
- `ui-before-patch.js` panelin ilk arayüz kodudur. `patch_*.py` betikleri bu kodu sırayla günceller.
- `editor/src/main.jsx` görsel editördür.
- `editor/src/tree.js` editörün koşul ağacıdır.
- `editor/src/draft.js` editör taslağını tarayıcıda saklar.
- `grafik/src/veri.js` fiyat verisini okur ve denetler.
- `grafik/src/canli.js` canlı bağlantıyı yönetir. Aynı anda tek bağlantı açık kalır.
- `grafik/src/main.js` fiyat grafiğini çizer. Grafik TradingView Lightweight Charts™ ile çizilir. Lisansı Apache 2.0'dır.
- `sozluk.cjs` kural sözlüğünü üretir.
- `style.css`, `editor.css` ve `grafik.css` görünümü belirler. Renkler yalnız `style.css` içindeki tokenlardan gelir.
- `renk-denetimi.mjs` kural dışı rengi reddeder.
- `*.test.cjs` ve `*.test.mjs` dosyaları testlerdir.

## Bilinen sınırlar

- Safari, gerçek telefon ve ekran okuyucu ile deneme yapılmadı.
- `patch_*.py` betikleri metin arayıp değiştirir. Bu yol kolay bozulur. İleride arayüz kodu tek dosyada toplanmalıdır.
- Klasör henüz bir Git deposu değildir. Lisans da seçilmedi.

## Yayın ve lisans

GitHub her gönderimde paneli derler ve testleri çalıştırır. `main` dalına gelen ve testi geçen sürüm siteye gider.

Kurulum adımları [altyapi/BENIOKU.md](altyapi/BENIOKU.md) dosyasındadır.

Kaynak kodun lisansı MIT lisansıdır. Lisans metni [LICENSE](LICENSE) dosyasındadır.
