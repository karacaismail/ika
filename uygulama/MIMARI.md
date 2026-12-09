# IKA yeni düzen: arayüzün yapısı

Bu belge yeni düzen taslağının kaynak yapısını anlatır.
Taslağın çıktısı `ika-taslak.html` dosyasıdır.
Eski panel (`ika-panel.html`) bu yapıyı kullanmaz. Eski panel yerinde kalır.

## Amaç

Arayüz önce telefona göre kurulur. En dar ekran 320 CSS px genişliğindedir.
Geniş ekranda aynı arayüz daha çok bilgiyi aynı anda gösterir.
Geniş düzen 64rem genişlikte açılır. Bu, 1024 CSS px demektir.
Masaüstü ölçüsü 1280 CSS px genişliktir.

Yapı üç sorunu çözer:

1. Eski taslak tek bir dosyaydı. Her ekran ve her iş o dosyadaydı.
2. Masaüstünde ekran yalnız bir sütundu. Tablo, gösterge kartı ve iki sütun yoktu.
3. Aynı parça her ekranda yeniden yazılıyordu. Örneğin ölçü çubuğu ve satır listesi.

## Katmanlar

Kaynak `uygulama/src` klasöründedir. Klasörler şunlardır:

- `core` klasörü çekirdektir. Bileşen tabanı, durum deposu ve modül kaydı buradadır. Ekran genişliği ve denetleyici de buradadır.
- `domain` klasöründe model vardır. `IkaModel` sınıfı kural motorunu sarar. Arayüz motoru yalnız bu sınıf üzerinden görür.
- `services` klasöründe ortak servisler vardır. Pencere, bildirim, paket yükleyici ve klavye odağı buradadır.
- `ui` klasörü ana bileşen kütüphanesidir. Modüller bileşeni yalnız `ui/index.js` dosyasından alır.
- `features` klasöründe modüller vardır. Her bölümün kendi klasörü vardır.
- `main.js` giriş noktasıdır. Parçalar yalnız burada birleşir.

## Rollerin dağılımı

Yapı MVC ve MVVM düzenini birlikte kullanır.

- Model `IkaModel` sınıfıdır. Model örnek durumu ve kural kaydını tutar. Sık kullanılan hesaplar da modeldedir.
- Her modülde bir görünüm modeli sınıfı vardır. Örnek `DurumViewModel` sınıfıdır. Bu sınıf motorun durumundan düz veri çıkarır. Sınıf HTML üretmez. Bu yüzden testte tarayıcı gerekmez.
- Görünüm, görünüm modelini okur. Sonra bileşenlerle HTML üretir.
- Denetleyici `App` sınıfıdır. Denetleyici adresi okur ve doğru ekranı çizer. Tıklanan işi doğru modüle gönderir.
- Her iş modülün `actions()` yöntemindedir. İş modeli değiştirir. Sonra `ctx.render()` ile ekranı yeniden çizdirir.

## Modül kuralları

Her modül `Feature` sınıfından türer. Modül iki şey verir:

- `views()` yöntemi ekranları verir. Örnek ekran adı `durum` olur.
- `actions()` yöntemi işleri verir. Örnek iş adı `resume` olur.

Modüller birbirini içe aktarmaz.
Ortak araçlar `ctx` nesnesiyle gelir. Örnek: `ctx.toast()` ve `ctx.dialog`.
Aynı ekran ya da iş iki modülde kayıtlı olursa kayıt hata verir.
Birden çok modülü ilgilendiren iş `main.js` dosyasındaki ortak modüldedir. Örnek: "Örneği baştan başlat".
"Örneği baştan başlat" her modülün ekran seçimini de sıfırlar. Örneğin "Kararlar" yeniden "Bekleyen" sekmesiyle açılır. Eski taslak yalnız kayıt süzgecini sıfırlıyordu.

Modül çizimden önce ve sonra iş yapabilir. Bunun için `install(app)` yöntemini yazar.
Örnek: grafik ve editör kabı sayfa yeniden çizilince kaybolmaz. Kap çizimden önce sayfadan çıkar ve sonra geri konur.

## Ana bileşenler

Bileşenler `Component` sınıfından türer. Bileşen yalnız kendine verilen özelliklerden HTML üretir.
Bileşen durumu değiştirmez. Düğme yalnız iş adını (`data-act`) ve değerini (`data-arg`) taşır.
Şablona giren her yazı kaçışlanır. Bu iş `html` şablonuyla yapılır.

| Bileşen | Görev | Geniş ekranda |
| --- | --- | --- |
| `PageHeader` | Sayfanın tek başlığı ve geri bağlantısı | Sağda düğme alabilir |
| `Section` | Ayrı içerik bloğu | Daha geniş iç boşluk |
| `Grid` | Sütun düzeni | İki sütun olur |
| `Disclosure` | Açılır grup | İstenirse açık bölüm olur |
| `Kpi`, `KpiGrid` | Gösterge kartı | Dört sütun olur |
| `Measure`, `Meter` | Sınırı olan ölçü | Aynı kalır |
| `DataTable` | Veri listesi | Tablo olur |
| `RowLinks` | Bağlantı satırları | Aynı kalır |
| `Feed` | Kısa olay akışı | Aynı kalır |
| `AllocationBar` | Paranın dağılımı | Aynı kalır |
| `Steps` | Sıralı adımlar | Aynı kalır |
| `ConditionTree` | Koşul ağacı | Aynı kalır |
| `Segmented` | Süzgeç düğmeleri | Aynı kalır |
| `Switch` | Açma kapama anahtarı | Aynı kalır |
| `ChoiceGroup` | Tek seçimli liste | Aynı kalır |
| `StateMark`, `LevelTag`, `BotPill` | Durum işaretleri | Aynı kalır |

## Ekrana uyum

Ekranın genişliğini `Viewport` sınıfı okur. Sınıf yalnız alanın genişliğine bakar.
Cihaz adına ve tarayıcı adına bakılmaz.
Genişlik değişince ekran yeniden çizilir. Süzgeç seçimi korunur.
Ayar alanına yazılan değer çizimden önce kaydedilir. Odak aynı düğmeye, alana ya da bağlantıya döner.
Tablo kabına taşınca odak alır. Taşmayan tablo fazladan Tab durağı olmaz.

Veri tablosu iki görünümü aynı anda sayfaya koymaz.
Telefonda her satır bir karttır. Geniş ekranda satırlar tablodur.
Her satır `data-row` özelliğini taşır. Testler satırı bu adla bulur.

Telefonda menü alttaki beş sekmedir.
Geniş ekranda menü soldadır. "Diğer" bölümünün altı sayfası da menüde görünür.

## Derleme

1. `uygulama/build.mjs` modülleri tek bir betikte toplar. Araç esbuild 0.28.2 sürümüdür.
2. `taslak/derle.py` bu betiği, motoru ve stilleri tek bir HTML dosyasına koyar.
3. `derle.sh` bütün derlemeyi ve denetimleri sırayla çalıştırır.

Yeni bağımlılık eklenmedi. Arayüz çatısı (framework) kullanılmadı.

## Testler

- `uygulama.test.mjs` dosyası çekirdeği, bileşenleri ve görünüm modellerini dener. Bu testte tarayıcı gerekmez.
- `e2e/taslak.spec.js` dosyası ekranı Chromium ve WebKit ailesinde dener. Genişlik 320 ve 1280 CSS px olur.
- Firefox testi kullanıcı kararıyla çalıştırılmaz.

## Yeni modül eklemek

1. `features` altında yeni bir klasör açın.
2. Görünüm modeli sınıfını yazın. Önce onun testini yazın.
3. `Feature` sınıfından türeyen modülü yazın. Ekranı `views()`, işleri `actions()` verir.
4. Modülü `main.js` dosyasında kayda ekleyin.
5. Ekran yeni bir adresse adresi `taslak/yardim.js` dosyasındaki listeye ekleyin.

## Tablo sütununun genişliği

`DataTable` sütununa `size` değeri verilebilir. Değer `name` ya da `text` olur.

Bu değer sütuna okunabilir bir en az genişlik verir. Tablo sığmazsa sütun daralmaz. Tablo kendi alanında yana kayar.

## Tık kuralı

Kullanıcı bir sayfadadır. Sayfadaki her iş en çok bir tıkla başlar. Telefonda sınır iki dokunuştur.

Onay penceresindeki son tık sayılmaz. Para ile ilgili işlerde onay kalır.

Bu kuralı üç karar sağlar:

1. Geniş ekranda içerik açık durur. Açılır grup (`Disclosure`) geniş ekranda `wideOpen` ile açık bir bölüm olur.
2. İş, nesnenin yanında durur. Geniş ekranda coin ve kural işleri tablo satırındadır.
3. Telefonda satırın işleri "İşlemler" penceresindedir. `DataTable` bileşeninin `actions` özelliği kartın altına bu düğmeyi koyar.

Kuralı `e2e/tik.spec.js` dosyası denetler. Dosyada her iş ve adımları yazılıdır. Bir iş sınırı aşarsa test başarısız olur.

Aynı dosya geniş ekranda kapalı grup da arar. Kapalı grup bulursa test başarısız olur.

Yeni bir iş eklerseniz bu dosyaya bir satır ekleyin. Satıra işin adını yazın. Sayfasını ve düğmenin seçicisini de yazın.

Bütün kapıyı `sh kapi.sh` komutu çalıştırır.

## Canlı bağlantı

Panel iki veriyle çalışır: örnek veri ve canlı veri.

- `services/freqtrade.js` dosyası işlem sunucusuyla konuşur. Başka hiçbir dosya sunucuya istek atmaz.
- `domain/live.js` dosyası sunucunun cevabını panelin durumuna çevirir.
- `features/baglanti` modülü giriş sayfasını çizer ve veriyi düzenli okur.

Parola saklanmaz. Tarayıcıda yalnız sunucu adresi ve yenileme anahtarı durur.

Canlı bağlantıda yalnız okuma işleri çalışır. Bu işler `domain/live.js` içindeki `LIVE_ALLOWED` listesindedir.

Listede olmayan her iş kapalıdır. Yeni yazılan iş de kendiliğinden kapalıdır. Bir işi Freqtrade'e bağlayınca o işi listeye ekleyin.

Motor da kendini korur. Canlı bağlantıda `submitRule` ve `submitDraft` değişiklik yapmaz. Editör bu yüzden canlıda kural kaydedemez.

Şifresiz "http" adresi yalnız yerel ağda ve Tailscale ağında kabul edilir. Kural `services/freqtrade.js` içindeki `privateHost` işlevindedir.

Her isteğin süresi 10 saniyedir. Okur bir alana yazarken ekran yeniden çizilmez.

Ölçülmeyen sağlık satırı `na` değerini taşır. Panel o satır için "sorun yok" demez.

## Gerçek komutlar

Canlı bağlantıda bazı düğmeler Freqtrade'e komut gönderir. Bu düğmelerin adları `domain/live.js` içindeki `LIVE_COMMANDS` listesindedir.

- `liveCommand` işlevi yalnız planı kurar. İşlev istek göndermez.
- `features/baglanti` içindeki `command` işlevi planı gönderir. Sonra durumu sunucudan yeniden okur.
- `commandReport` işlevi sonucu düz cümleyle anlatır.

Panel sonucu tahmin etmez. Panel emin olmadığı sonucu "bilinmiyor" diye söyler.

Şu kurallar korunmalıdır:

- Riski artıran iş önce onay ister. Örneğin yeni alımı açmak onay ister.
- Onay penceresinde odak "Vazgeç" düğmesinde başlar.
- Pencere açıldıktan sonraki ilk yarım saniyede gelen onay sayılmaz.
- Satış düğmesi işlemin kimliğini ve miktarını taşır. İşlem değiştiyse panel satış göndermez.
- Veri kaynağı değişince açık pencere kapanır. Örnek veriyle açılan pencere canlıda iş yapmaz.
- Panel hiçbir komutu kendiliğinden yeniden göndermez.

## Gerçek olaylar

Kural düzeni üç parçadır: olay, koşul ve iş. Bu bölüm ilk parçayı anlatır.

- `domain/live-events.js` dosyası iki okuma arasındaki farka bakar ve olay üretir.
- Olayın `ev` alanı motorun olay adıdır. Örneğin `STOP_MISSING` adıdır.
- `features/baglanti` içindeki `emit` işlevi olayı kayda yazar. Sorun bildiren olayı ekranda da duyurur.

Bu dosya kural çalıştırmaz ve istek göndermez. Kurallar sonraki adımda bu olaylara bağlanacak.

## Kuralın gerçek olaya bağlanması

Kod `uygulama/src/domain/live-rules.js` dosyasındadır. Dosya hiçbir istek göndermez, yalnız planı kurar.

- `liveReact` olayı kurala verir. Motor kuralı durumun bir kopyasında çalıştırır. Gerçek durum değişmez.
- `freshFacts` olayın bilgisini güncel durumdan yeniden kurar. Koşul kalktıysa sonuç boştur.
- `diffEffects` kopya ile gerçek durumun farkını okur. `effectsPlan` farkı Freqtrade isteğine çevirir.
- IKA'nın kendi planına yalnız üç istek girer: `/pause`, `/locks` ve `/trades/{id}/reload`.
- `/forceexit` isteği yalnız kararınızdan sonra gider. `liveReact` satış için karar açar.
- `/start` ve `DELETE /locks/{id}` yalnız `liveResolve` içinden, sizin kararınızla gider.
- `hold` açıkken bütün işler sorulur. Panel bağlanırken ve uzun aradan sonra `hold` açıktır.
- `LIVE_RUN.K11` satılacak fazlayı güncel durumdan hesaplar. Bu satış bütün coini satmaz.

Gönderim `features/baglanti/index.js` dosyasındadır.

- `drain` olayları sırayla işler. `handle` her olaydan önce durumu yeniden okur.
- `alone` tarayıcının `navigator.locks` kilidini kullanır. Kilit yoksa iş kilitsiz yürür.
- Gönderim bayrağını yalnız `execute` tutar.
- IKA'nın durdurması tarayıcıda `ika-canli-durdurma-v1` anahtarıyla hatırlanır.

Testler `canli-kural.test.mjs` ve `e2e/canli.spec.js` dosyalarındadır.

## Sınır ve ayarın canlıya bağlanması

- `liveCommand` içindeki `lower` ve `lower-go` coin sınırını azaltır. Plan `cap` alanını taşır.
- `execute` sınırı komuttan önce değiştirir. Satış tamamlanmazsa rapor bunu söyler.
- `lower-go` isteği işlem numarasını, miktarı ve gösterilen tutarı taşır. `grew` tutarın büyüdüğünü denetler.
- `raise` pay artırma isteğini `CAP_RAISE` olayıyla kurala verir.
- `liveDraft` ayar taslağını durumun bir kopyasında işler. Motora `copy` seçeneğini verir.
- `settingEvents` sınır ya da ayar değişince doğan olayları üretir.
- Karar kartı gösterdiği satış tutarını `liveEvent.usdt` alanında saklar.
- Motordaki `heldCoins` canlıda yalnız açık işlemi olan coinleri sayar.

Testler `canli-ayar.test.mjs` dosyasındadır.

## Canlı kayıt ve yedek

Kod `uygulama/src/domain/live-store.js` dosyasındadır.

- `exportLive` durumun saklanan kısmını verir. `importLive` kaydı denetleyerek yükler.
- Anahtar sunucuya göredir: `ika-canli-kayit-v1:` ve sunucu adresi.
- Bekleyen kararlar (`queue`) saklanmaz ve yüklenmez. Verilmiş kararlar düğmesiz yüklenir.
- `IkaModel.saveLive` kaydı yazar. Kayıt değişmediyse yazmaz.
- `IkaModel.pullLive` ve `otherLive` başka sekmenin kaydını alır. Bir iş gönderilirken kayıt alınmaz.
- `applyLive` içindeki `capMemo` listeden çıkan coinin sınırını hatırlar.
- `makeBackup` yedek dosyasını üretir. `readBackup` dosyayı denetler ve riski artıran değişiklikleri listeler.
- Geri yükleme kaydı tarayıcıya yazar ve sayfayı yeniler. Panel kaydı olağan denetimle okur.

Testler `canli-kayit.test.mjs` dosyasındadır.

## Şimdi yapılacak iş kartı ve koşullu düğmeler

- `durum-viewmodel.js` içindeki `nextJob` tek işi seçer. Sıra şudur: bağlantı, alarm, durmuş IKA, korumasız işlem, bekleyen karar, iş yok.
- Kart riski artıran iş önermez. Kartta en çok bir düğme vardır.
- `durum-odak` işi odağı sayfadaki ilk karar düğmesine taşır.
- Canlı bağlantıda çalışmayan düğme çizilmez. `e2e/canli.spec.js` içindeki "hiçbir sayfada çalışmayan düğme yoktur" testi bunu denetler.
- Yeni bir düğme eklerseniz düğmenin işini `LIVE_ALLOWED` ya da `LIVE_COMMANDS` listesine ekleyin. Ya da düğmeyi canlıda çizmeyin.

Testler `simdi.test.mjs` dosyasındadır.

## Sonuçlar ve kalan Freqtrade işleri

- `snapshot` üç ek isteği hataya dayanıklı okur: `/trades`, `/performance` ve `/blacklist`. Okunamayan veri `null` olur.
- `applyLive` şunları üretir: `closed`, `perf`, `profitSum`, `blacklist` ve `ftLocks`.
- `features/gecmis/sonuc.js` sonuçların görünüm modelini ve iki görünümünü taşır.
- `liveCommand` üç yeni işi bilir: `kara-al`, `kara-cikar` ve `ayar-okut`. Son ikisi onay ister.
- IKA'nın otomatik planı bu üç isteği hiç göndermez.

Testler `canli-sonuc.test.mjs` ve `canli-kalan.test.mjs` dosyalarındadır.

## Canlıda kural düzenleme

- Dört editör kuralı `E.submitRule` ile kaydeder. Motor canlı durumda kaydı `IkaEngine.liveRule` yoluna verir. Yol yoksa motor kaydı reddeder.
- `BaglantiFeature.ruleSubmit` bu yoldur. Yol `live-rules.js` içindeki `liveRule` işini çağırır.
- `liveRule` taslağı durumun kopyasında işler. `adopt` kural kayıtlarını gerçek duruma geçirir.
- `liveResolve` içindeki `apply_rule` sunucuya istek göndermez.
- Kart açıldıktan sonra kural sürümü değiştiyse `liveResolve` kartı kapatır ve iş göndermez.
- Kurallar başka sekmede değişirse `main.js` canlıda sayfayı yeniler.

Testler `canli-kural-kayit.test.mjs` dosyasındadır.

## Nöbetçi

Nöbetçi, kuralları sunucuda 7/24 çalıştırır. Kod `nobetci/` klasöründedir.

- `nobetci/cekirdek.js` panelin `domain/` kodunu kullanır. Nöbetçi olayı `detectEvents` ile bulur ve kuralı `liveReact` ile seçer.
- Nöbetçi `liveReact` işlevini `selfSell` seçeneğiyle çağırır. Böylece kuralın satışı sorulmadan plana girer ve `/forceexit` ile gider.
- Panel nöbetçi yokken `selfSell` seçeneğini açar. Panel nöbetçi çalışırken `leaveSells` seçeneğini açar ve satışı nöbetçiye bırakır.
- Panel nöbetçiyi henüz ararken iki seçeneği de açmaz. Bu durumda satış sorulur.
- Nöbetçi `/start`, `/forceenter` ve `DELETE` isteği göndermez. Plan böyle bir iş taşırsa nöbetçi o işi atlar.
- `nobetci/sunucu.js` iki adres verir: `GET /durum` ve `PUT /kayit`. Her istek Freqtrade oturum anahtarını taşır.
- `nobetci/goz.js` dış gözdür. Binance'in durumunu, USDT fiyatını ve çıkarma duyurusunu okur. Sonuç okumaya `dis` alanı olarak eklenir.
- `applyLive` `dis` alanını `s.ext` alanına yazar. `detectEvents` bu alandan `EXCH_DOWN`, `USDT_DEPEG` ve `DELIST` olayını üretir.
- `applyLive` dolmadan kaybolan alım emrini `s.cancelLog` alanında sayar. `detectEvents` bundan `ENTRY_CANCEL` olayını üretir.
- `applyLive` koruyucu satışla kapanan işlemi `s.stopExits` alanına yazar. `detectEvents` yeni kapanan işlemden `BAD_FILL` olayını üretir.
- Borsa anahtarı varsa `goz.js` hesabı da okur: anahtarın durumu, cüzdan ve son satışlar. İmzalı istek yalnız `GET` olur ve yalnız iki adrese gider.
- `applyLive` bu bilgiden `KEY_ERROR`, `BALANCE_DIFF` ve `EXTERNAL_TRADE` olayının verisini kurar. Sanal modda bu veri kullanılmaz.
- `goz.js` yeni coin adayını da arar. `detectEvents` adaydan `NEW_COIN` olayını üretir. K14 yalnız sorar.
- Kararınız `PUT /ika/coin` isteğiyle nöbetçiye gider. Plandaki `side` alanı isteğin nöbetçiye gittiğini söyler.
- Nöbetçi onaylı coini bir dosyaya yazar. Freqtrade dosyayı `RemotePairList` ile okur.
- Panel `dis` alanını nöbetçinin `/ika/durum` yanıtından alır. Üç dakikadan eski bilgi kullanılmaz.
- `domain/nobet.js` panel ile nöbetçinin ortak parçasıdır. Paketi kurar ve paketin imzasını hesaplar.
- Panel tarafı `features/baglanti` içindeki `nobet` işlevidir. İstek `FreqtradeClient.side` ile gider.
- `side` isteği oturumu kapatmaz. Böylece nöbetçinin hatası Freqtrade bağlantısını bozmaz.
- `uygulama/build-nobetci.mjs` nöbetçiyi tek dosyada toplar. `derle.sh` dosyayı `cikti/ika-nobetci.mjs` adıyla üretir.
- Testler `nobetci.test.mjs` dosyasındadır.

## "Özet" sayfası

Panel açılınca "Özet" sayfası gelir. Sayfanın kodu `src/features/ozet/index.js` dosyasındadır.

Sayfa altı parçadır ve sırası sabittir:

1. Veri ve mod.
2. Şimdi yapılacak iş.
3. Paranız.
4. Siz yokken olanlar.
5. Sınırlar.
6. Alım kuralının sonucu.

Sayfa önce "Bir şey yapmam gerekiyor mu?" sorusunu cevaplar. Sonra "Param ne durumda?" sorusunu cevaplar.

Sayfaya yeni parça eklemeyin. Yeni bilgi bu altı parçadan birine girer ya da "Durum" sayfasına gider. Örneğin sistem ayrıntıları ve acil düğmeler "Durum" sayfasındadır.

Uyarı ayrı parça değildir. Uyarı yalnız sorun varken birinci parçanın içinde görünür.

"Paranız" parçası bugünkü kazancı da yazar. Bu sayı yalnız bugün kapanan işlemleri sayar. Açık işlemler bu sayıya girmez.

Panel bu sayıyı Freqtrade'in günlük özetinden okur. Freqtrade günü UTC saatiyle gece yarısında başlatır. Sayfa bu saati tarayıcının yerel saatiyle yazar.

Sunucu sayıyı vermezse sayfa "Bugünkü kazanç okunamadı." yazar. Sayfa sıfır yazmaz.

"Paranız" parçasında dönem seçilir. Dört dönem vardır: "Bugün", "Hafta", "14 gün" ve "28 gün". "Hafta" son 7 gündür.

Dönemin hesabı `src/domain/donem.js` dosyasındadır. Günlük sonuç Freqtrade'in günlük özetinden gelir. Coin sonucu kapanan işlemlerden hesaplanır.

"Paranız" parçasında üç görünüm vardır: "Liste", "Kutu" ve "Grafik". Grafik her günün sonucunu bir çubukla gösterir.

Grafiği Lightweight Charts çizer. Grafiğin kodu `grafik/src/cubuk.js` dosyasındadır. Panel grafik paketini yalnız "Grafik" görünümü seçilince yükler.

Panel borsaya bağlı değilken dönem ve grafik örnek işlemlerle çalışır.

"Siz yokken olanlar" parçası olay akışıdır. Bu parça öbür parçalara benzemez. Yüzeyi koyudur ve solunda zaman çizgisi vardır. En yeni kayıt en üstte, vurgulu durur.

"Durum" sayfası "Diğer" bölümünün altındadır.

## Aşağı çekince yenileme

Telefonda sayfa en üstteyken parmakla aşağı çekilir. Parmak bırakılınca sayfa yeniden yüklenir.

Kod `src/services/cek-yenile.js` dosyasındadır. Yeniden yükleme sitenin son sürümünü getirir. Panel açılınca veriyi de yeniden okur.

Tarayıcının kendi çekme hareketi kapalıdır. Böylece sayfa iki kez yenilenmez.

Pencere ya da kural editörü açıkken hareket çalışmaz. Kaydedilmemiş değişiklik varken de çalışmaz. Böylece yazılan şey kaybolmaz.

## Veri dili

Sayfalarda sayı önce okunur, açıklama ikinci sırada kalır. Kurallar `uygulama.css` dosyasındaki "Veri dili" bölümündedir.

- Bölüm başlığı sessizdir. Sayı ve cevap güçlüdür.
- Kazanç ve zarar rozetle gösterilir. Rozet ok ve renk taşır. Ekran okuyucu tam cümleyi okur.
- Durum rengi zemin olmaz. Renk denetimi bunu reddeder.
- Liste satırının işleri satırla aynı kutudadır. "İşlemler" düğmesi küçük ve sağdadır.
- Süzgeç düğmeleri tek bir rayda durur. Seçili düğme yüzer.
- Sekmelerde gösterge seçili sekmeye kayar. Kod `src/services/sekme.js` dosyasındadır.

## Eleştiri turlarından gelen kararlar

Arayüzü bağımsız modeller iki turda inceledi. Bu bölüm o turlardan çıkan kalıcı kararları yazar.

- "Özet" sayfası önce parayı ve bugünün işaretli sonucunu gösterir. Bekleyen karar ikinci sıradadır.
- Karar seçenekleri aynı ağırlıktadır. Güvenli seçenek önce yazılır. Seçeneğin notu işaret taşır.
- "Durum" sayfası bekleyen kararı bir kez gösterir. Karar varsa karar kartı ilk bölümdür.
- "Durum" sayfası sorunlu parçayı başlığın altında açık yazar.
- Telefonda kural kartı kısadır. Olay ve koşul kuralın sayfasındadır.
- Sınır satırı yüzdeyi, çubuğu ve para karşılığını birlikte verir. Sınırın yüzde 80'i dolunca "Sınıra yakın." yazar.
- Kural bir sınır ayarı kullanıyorsa kural sayfası bugünkü değeri de gösterir.
- Coin sayfası önce coinin kendi sayılarını, sonra canlı fiyatı gösterir.
- Sekme rayı nötr renktedir. Süzgeç rayı eylem rengindedir, çünkü renk denetimi düğme zemininde iskelet rengine izin vermez.
- Acil durdurma penceresinde onay düğmesi seçilen işin adını taşır.
- Alt sayfada üst bölüm menüde vurgulu kalır.
- "Durum" sayfası parayı, sınırları ve olayları yinelemez. Para ve olaylar "Özet" sayfasındadır. Paranın dağılımı "Coinler" sayfasındadır.
- Coin ve kural tablosunda satırda tek düğme vardır. Düğmenin adı "İşlemler" düğmesidir. Bu yüzden satır işi geniş ekranda da iki tık ister.
- Coin tablosunda her sayı kendi sütunundadır ve sağa yaslıdır. Açık işlemin sonucu yüzde ve USDT olarak yazılır.
- Koruyucu satış fiyatının yanında fiyata uzaklığı yazar. Örneğin "Şimdiki fiyatın yüzde 4 altında."
- Kural ve kayıt cümlelerinde Freqtrade adresi yazmaz. Örneğin "/stopentry" yazısı cümlede durmaz.
- Üstteki durdurma düğmesinin adı "Acil durdur" düğmesidir. Açılan pencerenin başlığıyla aynı sözü kullanır.
- "Süre dolmuş gibi dene" düğmesi karar kartında durmaz. Düğme yalnız örnek veride, kartların altındaki ayrı bölümdedir.
- Karar seçeneği tam genişlikte bir satırdır.
- Düzey etiketi uyarı rengi taşımaz. Sarı ve kırmızı yalnız gerçek uyarı içindir.
- Grafik, geçmiş mumlar gelince "yükleniyor" demez. Canlı fiyatı beklediğini yazar.
- "Geçmiş" sayfasında indirme düğmesi listenin altındadır. "Ayarlar" sayfasında başlangıç değerleri düğmesi sayfanın sonundadır.
- Yazı tipi "Roboto Condensed" yazı tipidir. Bu yazı tipinde Türk lirası simgesi vardır. "Ubuntu Condensed" yazı tipinde bu simge yoktur.
- Köşeler az yuvarlaktır. Düğme ve alan köşesi 5 pikseldir. Kutu köşesi 6 pikseldir. Hap biçimli parçalar tam yuvarlak kalır.
- Rozet tam dairedir. Rozetin içindeki sayı yatayda ve dikeyde ortadadır. Bunu bir tarayıcı testi denetler.

## Sıkışık yerleşim kararları

- Sayfa başı tek bloktur. Geniş ekranda başlık ve açıklama aynı satırda durur.
- Geniş ekranda üst şerit tek satırdır.
- Logo "Özet" sayfasını açar.
- Karar seçenekleri yan yana ve eşit genişlikte durur. Dar kartta alt alta iner.
- "İşlemler" penceresinde düğmeler tek sütunda ve eşit genişlikte durur.
- Ayar, sistem parçası, dağılım ve emir durumu tek satırlık sıralarla gösterilir.
- Geniş ekranda düğme satırı boyunca uzamaz.
- Tablonun son satırının altında çizgi olmaz.
- Üst şerit ayrı bir yüzeydir. Şeridin altında çizgi vardır.
- Üst şeritte arama vardır. Arama sayfa, coin ve kural bulur.
- "Özet" sayfasında görünüm seçimi bölüm başlığının sağındadır. Düğmeler yalnız ikondur.
- "İşlemler" penceresi bir menüdür. Satırların yazısı soldadır.
- Zemin renkleri kahve ile nötr siyahın ortasındadır.

## Estetik kapısı

Görünüş kuralları `e2e/estetik.spec.js` dosyasında koşul olarak yazılıdır.
Kapı her sayfayı telefon ve geniş ekranda ölçer.
Kapı durumu değişmiş sayfayı da ölçer. Örneğin karar verildikten sonraki sayfayı ölçer.
Bir kural bozulursa test düşer ve yayın durur.

- K1: Sayfa yana taşmaz.
- K2: Yazı dikey dizilmez.
- K3: Aynı gruptaki düğmeler aynı boydadır. Alt alta duran düğmeler aynı genişliktedir.
- K4: Geniş ekranda düğme satır boyunca uzamaz.
- K5: Son satırın altında çizgi olmaz.
- K6: Kutunun sol ve sağ iç boşluğu eşittir.
- K7: Sayfanın parçaları aynı sol kenardan başlar.
- K8: Sayfa başı sıkışıktır.
- K9: Bir kutuda en çok bir ana düğme olur.
- K10: Boş kutu çizilmez.
- K11: Geniş ekranda iki sütun dengelidir.
- K12: Yazı 14 pikselden küçük olmaz.
- K13: Düğme en az 44 piksel yüksektir.
- K14: Menü penceresindeki satırlar aynı zemini taşır.

Yeni bir görünüş kusuru bulunursa önce kapıya kuralı eklenir. Sonra kusur düzeltilir.

## Vaka motoru

Vaka, yaşam yolu izlenen bir olaydır. Örneğin "Günlük kayıp sınırı" olayı bir vakadır.

Kural motoru bir olayda ne yapılacağını seçer. Vaka motoru o olayın sonra hangi durumda olduğunu izler.

Vaka motoru iş yapmaz ve istek göndermez. Motor alım ve satım kararını değiştirmez.

### Dosyalar

- `domain/vaka-katalog.js` tanımları taşır: boyutlar, olay türleri, süreler ve kontrol listesi.
- `domain/vaka-motor.js` motordur. Motor saf işlevlerden oluşur.
- `domain/vaka-depo.js` kaydı denetleyerek okur. Bozuk vaka yüklenmez.
- `nobetci/vaka-db.js` kaydı sunucuda SQLite dosyasına yazar.
- Testler `vaka.test.mjs` dosyasındadır. Nöbetçi bağlantısının testleri `nobetci.test.mjs` dosyasındadır.

### Bir vakanın taşıdığı bilgiler

| Bilgi | Değerler |
|---|---|
| Ciddiyet | Bilgi, uyarı, sorun, kritik, kriz |
| Acele | Bekleyebilir, bugün, acil |
| Yön | İyileşiyor, sabit, kötüleşiyor, dalgalı, bilinmiyor |
| Güven | Doğrulandı, doğrulanmadı, kaynaklar çelişiyor, bilgi eski |
| Geri alma | Geri alınır, kısmen geri alınır, geri alınmaz |
| Sıra | IKA, siz, sunucu yöneticisi, Binance |
| Aşama | Yeni, görüldü, inceleniyor, karar bekliyor, yapılıyor, beklemede, yapıldı, doğrulandı, kapandı |

Öncelik bu bilgilerden hesaplanır. Öncelik `P0` ile `P4` arasındadır. `P0` en öndedir.

### Motorun kuralları

- Aynı olay açık vakayı yineler. Motor ikinci bir vaka açmaz.
- Tanınmayan olay `X00` türünü alır. Tanınmayan olay güvenli sayılmaz.
- Reddedilen iş kaydı değiştirmez ve günlüğe yazmaz.
- "Yapıldı" ile "doğrulandı" ayrı aşamalardır. Doğrulama yöntemi yazılmadan vaka doğrulanmaz.
- IKA kritik bir vakayı kendi doğrulayamaz. Bu vakayı bir insan doğrular.
- Kritik vaka ders yazılmadan kapanmaz.
- Susturma bitiş zamanı ister. Kriz susturulamaz.
- Karar süresi dolunca güvenli seçenek geçerli kalır. Vaka gecikmiş sayılır.
- Nöbetçi karar bekleyen vakaya süre yazmaz. Canlı bağlantıda karar süresi işlemez ve karar sizde bekler.
- Görülmeyen vaka üç basamak yükselir: telefon, ikinci kanal ve sunucu yöneticisi.
- Ölçü sınırın yüzde 80'ine gelince uyarı vakası açılır.
- Bir kaynak 3 dakika susarsa `D01` vakası açılır.
- Aynı anda 3 sorun açıksa `T01` vakası açılır.
- Tepeden düşüş ve acil durdurma vakası yeniden başlatma listesi bitmeden doğrulanmaz.
- Bu iki vaka yanlış alarmla da kapanmaz.
- Sorun geri gelirse "yapıldı" aşamasındaki vaka yeniden "yeni" olur.
- Her vaka yalnız kendi ölçüsüyle düzelir. Örneğin Freqtrade dönünce Binance vakası düzelmiş sayılmaz.
- Bir süre en çok 30 gün olur.
- Ölçüm dakikada en çok bir kez yazılır.

### Çalışma düzeni

Çalışma düzeni en kısıtlı açık vakadan gelir. Düzenler şunlardır: olağan çalışma, yeni alım kapalı, yalnız koruma, yalnız siz ve durum bilinmiyor.

Doğrulanmayan vaka düzeni tutar. Bir engelin kalkması öbür engeli kaldırmaz.

Çalışma düzeni bugün yalnız bilgidir. Düzen Freqtrade'e henüz komut göndermez.

### Veri tabanı

Dosya sunucuda `/veri/vaka.sqlite` yolundadır. Yol `IKA_VAKA` değişkeniyle değişir.

| Tablo | İçerik |
|---|---|
| `vaka` | Her vakanın son durumu |
| `gunluk` | Her değişikliğin satırı |
| `tur` | Olay türleri |
| `boyut` | Boyutların değerleri ve Türkçe adları |
| `kalp` | Kaynakların son haber saati |
| `sema` | Şema sürümü ve son vaka numarası |

`gunluk` tablosuna yalnız satır eklenir. Veri tabanı satırı değiştirmeyi ve silmeyi reddeder.

`acik_vaka` ve `sira_sizde` hazır görünümlerdir. Örneğin `SELECT * FROM sira_sizde` sizi bekleyen vakaları verir.

SQLite açılamazsa kayıt `/veri/vaka.sqlite.json` dosyasına yazılır. Kayıt okunamazsa nöbetçi vakaları yalnız bellekte tutar ve eski kaydın üstüne yazmaz. Vaka kaydının hatası nöbeti durdurmaz.

### Nöbetçi bağlantısı

- `isle` her olaydan sonra `vakaOlay` yöntemini çağırır. Seçilen kural vakanın türü olur.
- `tur` her turun sonunda `vakaTik` yöntemini çağırır. Motorun istediği haber telefona gider.
- `GET /durum` yanıtındaki `vaka` alanı özeti ve açık vakaların kartlarını taşır.
- `PUT /vaka` panelden gelen işi taşır. İşi hesap sahibi yapmış sayılır.

### Kural

Yeni kural eklenince `vaka-katalog.js` dosyasına türü de eklenir. Tür eksikse `vaka.test.mjs` testi düşer.

Türlerin ciddiyeti, acelesi ve süreler geliştiricinin önerisidir. Hesap sahibi bu değerleri değiştirebilir.

### Vakalar sayfası

Sayfanın kodu `uygulama/src/features/vakalar/index.js` dosyasındadır. Sayfa "Diğer" bölümünün altındadır.

- Canlı bağlantıda panel kartları nöbetçiden okur. Panel işi `PUT /ika/vaka` isteğiyle nöbetçiye gönderir.
- Örnek veride panel üç örnek vakayı kendi belleğinde tutar. Sayfa bunların örnek olduğunu yazar.
- Her kartta tek ana düğme vardır. Ana düğme sıradaki tek iştir. Bu işi motorun `isler` işlevi seçer.
- Öbür işler "Başka bir iş" penceresindedir: bekletme, susturma, yanlış alarm ve not.
- Girdi isteyen iş pencere açar. Motorun ret cümlesi pencerede okunur.
- Kontrol listesi kartta durur. Liste yalnız iş yapıldıktan sonra görünür.
- Nöbetçi ve panel kart listesini motorun aynı `liste` işleviyle üretir.
- Panelden gelen coin kararı karar bekleyen coin vakasını kapatır. Bunu nöbetçideki `vakaKarar` yapar.
- Her kart vakanın son 8 günlük satırını gösterir. En yeni satır en üsttedir. Kalan satırın sayısı kartta yazar.
- Günlük cümlesini motorun `satirCumle` işlevi kurar. Cümlede özne başta, yüklem sonda durur.
- Sayfanın sonunda son 20 kapanan vaka durur. Her vaka kapalı bir satırdır. Satır açılınca sonuç ve günlük okunur.
- Eski nöbetçi günlüğü ve kapanan vakaları göndermez. Sayfa bu durumu yazar.
- Art arda gelen aynı günlük cümlesi bir kez yazılır. Bir cümle pakette en çok 300 harf olur.
- Satır ve vaka sayımı yalnız nöbetçinin belleğini görür. Bellek 3000 günlük satırı ve 300 kapanan vaka tutar.
- Tarih gün, ay adı, yıl ve gün adıyla yazılır. Saat tarayıcının saat dilimine göredir.

### Eksik kalanlar

- Kapanan vaka sayfadan yeniden açılamaz. Motor bu işi bilir, sayfada düğmesi yoktur.
- Sayfa yalnız son 20 kapanan vakayı ve her vakanın son 8 günlük satırını gösterir. Daha eskisi veri tabanında durur.
- Kural sorularının kararı vakayı ilerletmez. Yalnız coin kararı vakayı ilerletir.
- Çalışma düzeni Freqtrade'e komut göndermez.
- İkinci haber kanalı ve sunucu yöneticisine haber yolu yoktur. Motor yalnız bu haberi ister.
- Yazılımın dışındaki olaylar (`D` türleri) elle açılır. Panelde bunun düğmesi yoktur.

## Karar kartı

- Karar kartı sadedir: soru, açıklama, seçenekler ve tek risk cümlesi.
- Risk cümlesi düğmelerin altında bir kez yazar. Örneğin: “Reddet” seçeneği güvenlidir. “Onayla” seçeneği riski artırır.
- Süre gerçekten işliyorsa süre cümlesi kartta görünür. Süre işlemiyorsa cümle "Kararın ayrıntıları" bölümündedir.
- Telefonda "Kararın ayrıntıları" kapalı bir gruptur. Geniş ekranda ayrıntılar kartın sağ sütununda açık durur.
- Geniş ekranda her karar tam satırdır. Kartın yanında boşluk kalmaz.
- "Özet" sayfasında uyarılar durum satırlarıyla aynı işaret sütununda durur. Noktalı liste kullanılmaz.
- Bu kurallar estetik kapısında K15 ve K16 kurallarıdır.
- Geniş ekranda vaka kartı da tam satırdır. Ayrıntı ve günlük sağ sütunda açık durur.
- Durum listesinde satır adları aynı sol kenardan başlar. Bu kural estetik kapısında K17 kuralıdır.
- Adım adım anlatımda adım başlığı açıklamadan büyüktür. Adımların arasında çizgi vardır. Bu kural K18 kuralıdır.
- Geniş ekranda yan menü tek seviyedir. "Diğer" başlığı ve "Diğer" sayfası yoktur. Telefonda "Diğer" sayfası kalır, çünkü alt menüde beş yer vardır.
- "Özet" sayfasında dönem seçimi solda, görünüm seçimi sağda ve aynı satırdadır.
- "Coinler" tablosunda coinin değeri adının altındadır.
- Karar düzeyinin adı renk taşımaz. Menü penceresinde satırlar aynı renktedir. Bunlar K20 ve K21 kurallarıdır.
- Geniş ekranda sayfa başlığının düğmesi satırın sağ ucundadır. Bu K22 kuralıdır. Karar düzeyi kartlarının adları tek renktir. Bu K23 kuralıdır.
- Telefonda bildirim alt menünün üstünde durur.
- Seçim rayı ".seg" eylem rengini kullanır. Renk denetimi iskelet rengini reddeder. "Siz yokken olanlar" kartının zemini testle korunur.
