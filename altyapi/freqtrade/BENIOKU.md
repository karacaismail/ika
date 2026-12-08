# Freqtrade kurulumu

Bu klasör Freqtrade'i sunucuya kurar. Panel Freqtrade'e bu kurulumun adresinden bağlanır.

## Kurulum ne yapar

- Freqtrade bir Docker kabında çalışır.
- Freqtrade adresi yalnız sunucunun içine açılır.
- Tailscale adresi HTTPS ile dışarı verir. Adres yalnız Tailscale ağından açılır.
- Freqtrade yalnız panelin site adresinden gelen istekleri kabul eder.
- Bot deneme modunda başlar. Deneme modunda bütün işlemler sanaldır.
- Bot kendiliğinden alım ve satım yapar. Kuralı aşağıdaki "Alım ve satım kuralı" bölümü anlatır.
- Korumalar botun içinde çalışır. Bu yüzden korumalar panel kapalıyken de çalışır.

## Dosyalar

| Dosya | İşi |
| --- | --- |
| `docker-compose.yml` | Freqtrade servisini tanımlar. |
| `config.json` | Botun ayarıdır. Bu dosyada gizli bilgi yoktur. |
| `kur.sh` | Freqtrade'i kurar ya da günceller. |
| `ika-nobetci.mjs` | Nöbetçinin derlenmiş dosyasıdır. Dosyayı `sh derle.sh` komutu `cikti` klasörüne üretir. |
| `canli.sh` | Botu gerçek paraya geçirir ya da sanal moda geri alır. |
| `dene.mjs` | Panelin bağlantı kodunu gerçek sunucuya karşı dener. |

## Kurulum adımları

Sunucu yöneticisi bu adımları yapar.

1. Sunucuda `/opt/ika-freqtrade/kaynak` klasörünü açın.
2. Bu klasördeki dosyaları o klasöre kopyalayın.
3. Depodaki `freqtrade/IkaStrateji.py`, `freqtrade/ika_koruma.py` ve `freqtrade/ika_sinyal.py` dosyalarını da aynı klasöre kopyalayın.
4. Depoda `sh derle.sh ./cikti` komutunu çalıştırın. Sonra `cikti/ika-nobetci.mjs` dosyasını da aynı klasöre kopyalayın.
5. `sh /opt/ika-freqtrade/kaynak/kur.sh` komutunu root olarak çalıştırın.
5. `tailscale serve --bg --https=8443 http://127.0.0.1:18090` komutunu çalıştırın.

Betik parolaları ilk çalışmada üretir. Parolalar `/opt/ika-freqtrade/.env` dosyasında durur. Bu dosyayı yalnız root okur.

## Panelden bağlanma

1. Cihazınızda Tailscale'i açın. Tailscale'in ad çözümü de açık olmalıdır.
2. Panelde "Bağlantı" sayfasını açın.
3. Adres alanına `https://<sunucu adı>.<ağ adı>.ts.net:8443` yazın.
4. Kullanıcı adına `ika` yazın.
5. Parolayı sunucudaki `.env` dosyasından okuyun ve yazın.

## Alım ve satım kuralı

Kuralın adı "Düşüşte al" kuralıdır. Kuralı hesap sahibi seçti.
Kural bir ders kitabı örneğidir. Kural kâr sözü vermez ve zarar ettirebilir.

Bot her saat başı üç coine bakar. Coinler BTC, ETH ve BNB coinleridir.

- Bot şu iki koşul birlikte sağlanınca alır. RSI 30'un altındadır. Fiyat 200 saatlik ortalamanın üstündedir.
- Bot RSI 70'in üstüne çıkınca satar.
- Fiyat alıştan sonra yüzde 8 düşerse borsa koruyucu satışı yapar.
- Bot bir alımda 20 USDT harcar. Bot aynı anda en çok 3 işlem açar.

RSI, fiyatın son 14 saatte ne kadar hızlı düştüğünü ya da çıktığını gösteren bir sayıdır.

Satış kuralını hesap sahibi seçmedi. Satış kuralı, alım kuralının ders kitabındaki karşılığıdır.

## 7/24 korumalar

Bu korumalar botun içinde çalışır. Panel kapalıyken de çalışır.

| Koruma | Ne yapar |
| --- | --- |
| Bekleme | Bot bir coini sattıktan sonra o coini 2 saat almaz. |
| Art arda zarar | Bir coin 24 saatte 2 kez koruyucu satışla kapanırsa bot o coini 12 saat almaz. |
| Günlük kayıp | Son 24 saatin kaybı yüzde 2'yi aşarsa bot 24 saat alım yapmaz. |
| Tepeden düşüş | Son 7 günün düşüşü yüzde 10'u aşarsa bot 7 gün alım yapmaz. |
| Coin sınırı | Bot bir coine paranın en çok yüzde 25'ini koyar. |
| USDT kontrolü | USDT 0,98 doların altına düşerse bot alım yapmaz. |

Korumalar yalnız alımı durdurur. Açık işlemin koruyucu satışı borsada durmaya devam eder.

İki yüzde sınırı `config.json` dosyasındaki `ika` bölümünden değişir.
Alan adları `gunluk_kayip_yuzde` ve `tepeden_dusus_yuzde` adlarıdır.

## Nöbetçi

Nöbetçi, panelin kurallarını sunucuda 7/24 çalıştıran küçük bir programdır.
Nöbetçi panelin kural kodunu aynen kullanır. Bu yüzden panel ile nöbetçi aynı kararı verir.

- Nöbetçi Freqtrade'i 5 saniyede bir okur.
- Nöbetçi bir sorun görünce kuralı çalıştırır.
- Nöbetçi yalnız riski azaltan işi gönderir. Nöbetçi yeni alımı durdurur, coini dondurur ve işlemi yeniden okutur.
- Nöbetçi kuralın satışını hesap sahibine sormadan gönderir. Örneğin bir coinin payı sınırı aşarsa nöbetçi fazla kısmı satar.
- Nöbetçi bekleyen emri olan coinde satış göndermez. Güncel fiyat okunamazsa nöbetçi kısmi satış göndermez.
- Nöbetçi alım açmaz ve kilit açmaz. Bu işler panelde hesap sahibini bekler.
- Nöbetçi çalışırken panel satış göndermez. Satışı nöbetçi gönderir. Böylece aynı satış iki kez gitmez.
- Nöbetçi yoksa panel kuralın satışını hesap sahibine sormadan gönderir.
- Panel bağlanırken ya da uzun bir aradan sonra gördüğü sorunda önce hesap sahibine sorar.
- Sanal modda nöbetçi borsa anahtarını görmez. Gerçek parada nöbetçi anahtarı yalnız okuma için kullanır.

### Nöbetçinin dış gözü

Freqtrade bazı şeyleri bilmez. Nöbetçi bu bilgileri borsadan kendisi okur. Bu parçanın adı "dış göz"dür.

Aşağıdaki üç kural için dış göz anahtar kullanmaz. Dış göz yalnız herkese açık bilgiyi okur.

| Kural | Dış gözün baktığı şey | Kaynak |
|---|---|---|
| K03 | Binance yanıt veriyor mu? | Binance'in herkese açık "ping" adresi |
| K09 | Binance hangi coini listeden çıkaracak? | Binance'in duyuru listesi |
| K13 | USDT kaç dolar? | Kraken borsasının herkese açık fiyatı |

İki kuralın bilgisi Freqtrade'in kendi kaydından çıkar. Bu iki kural nöbetçisiz panelde de çalışır.

| Kural | Bakılan şey |
|---|---|
| K10 | Bir coinin alım emri son 24 saatte kaç kez dolmadan kayboldu? |
| K12 | Koruyucu satışın kaybı planlanan kaybın kaç katı oldu? |

Üç kural borsa anahtarı ister. Hesap sahibi 8 Aralık 2026 Salı günü buna izin verdi.

| Kural | Dış gözün baktığı şey |
|---|---|
| K06 | Borsa cüzdanındaki coin, açık işlemin miktarından az mı? |
| K07 | Borsada Freqtrade'in vermediği bir satış var mı? |
| K08 | Binance anahtarı kabul ediyor mu ve işlem yetkisi açık mı? |

Anahtar için kurallar şunlardır:

- Nöbetçi anahtarı `.env` dosyasından alır. Anahtarı oraya yalnız hesap sahibi `canli.sh` ile yazar.
- Nöbetçi anahtarla yalnız iki adresi okur: hesap özeti ve son işlemler. Nöbetçi anahtarla emir vermez.
- Nöbetçi anahtarı hiçbir dosyaya ve hiçbir yanıta yazmaz.
- Sanal modda anahtar yoktur. Bu üç kural sanal modda çalışmaz.
- Nöbetçi cüzdandan yalnız izlenen coinleri panele verir.
- K06 eksiği üç dakika bekler. Çünkü borsa koruyucu satışı yapınca Freqtrade bunu biraz sonra görür.
- K07 bir dakikadan yeni satışa bakmaz. Nöbetçi açılmadan önceki satışlara da bakmaz.

### Yeni coin adayı

K14 kuralı için dış göz 6 saatte bir aday arar. Aday şu koşulları sağlayan coindir:

1. Coin Binance'te USDT ile işlem görür ve işleme açıktır.
2. Coin listenizde yoktur ve Binance coini çıkarmayacaktır.
3. Coin dolara sabitlenen bir coin değildir.
4. Alış ile satış farkı yüzde 0,15'ten azdır.
5. Coin en az 365 gündür Binance'tedir.

Bu koşulları sağlayanlar içinden son 24 saatte en çok işlem gören coin aday olur.
Bu seçim bir yatırım tavsiyesi değildir. Seçim yalnız kuralın koşullarını uygular.

Nöbetçi adayı kendi başına eklemez. Sıra şöyledir:

1. Nöbetçi adayı bulur. Panel "Kararlar" bölümünde bir kart açar.
2. Hesap sahibi "Onayla" ya da "Reddet" der.
3. Onayda nöbetçi coini `user_data/ika-onay/coinler.json` dosyasına yazar.
4. Freqtrade bu dosyayı dakikada bir okur ve coini listesine ekler. Alım hemen yapılmaz.
5. Rette nöbetçi o coini 30 gün önermez.

Nöbetçi yalnız o an önerdiği coini ekler. Başka bir coin için gelen onayı reddeder.
Onayla eklenen coin "Bağlantı" sayfasındaki düğmeyle listeden çıkar.

Dış gözün sınırları şunlardır:

- Duyuru listesi resmî bir API değildir. Binance adresi değiştirirse nöbetçi duyuruyu okuyamaz. Panel o zaman "Nöbetçi duyuruyu okuyamadı." yazar.
- Nöbetçi yalnız "Binance Will Delist ... on ..." biçimindeki başlığı sayar. Marj ve vadeli işlem duyuruları sayılmaz.
- K09 yalnız elinizdeki coinde çalışır. Coin elinizde değilse nöbetçi yalnız haber verir.
- Okunamayan bilgi boş kalır. Boş bilgi hiçbir kuralı çalıştırmaz.
- K03 yeni alımı durdurur. Binance dönünce alımı yeniden hesap sahibi açar.

Panel kuralları, ayarları ve coin sınırlarını nöbetçiye gönderir.

1. Panel bağlanınca nöbetçiye bakar.
2. Nöbetçide kayıt yoksa panel kaydı kendisi gönderir.
3. Siz bir kuralı ya da ayarı değiştirince panel yeni kaydı gönderir.
4. Nöbetçide başka bir cihazın kaydı varsa panel kaydı ezmez. Panel "Bağlantı" sayfasında bir düğme gösterir.

Nöbetçinin adresi Freqtrade adresinin altındaki `/ika` yoludur. Sunucu yöneticisi yolu şu komutla açar:

```bash
tailscale serve --bg --https=8443 --set-path /ika http://127.0.0.1:18091
```

Nöbetçi her istekte Freqtrade oturum anahtarını ister. Nöbetçinin ayrı parolası yoktur.
Nöbetçi kaydını `/opt/ika-freqtrade/nobetci-veri` klasöründe saklar.

Panel ile nöbetçi aynı anda çalışabilir. İkisi de işten önce durumu yeniden okur.
İkisi aynı anda aynı coini dondurursa iki kilit oluşabilir. Panel kilidi açarken ikisini de açar.

## Geçmiş veriyle deneme

Kural 1 Ocak 2026 ile 7 Aralık 2026 arasındaki veriyle denendi. Başlangıç parası 1000 USDT idi.

- Bot 21 işlem yaptı. 18 işlem kârla, 3 işlem zararla kapandı.
- Toplam sonuç artı 4,09 USDT oldu. Bu sonuç paranın yüzde 0,41'idir.
- Aynı dönemde üç coinin fiyatı ortalama yüzde 48 düştü.

Geçmiş sonuç gelecek için söz değildir. Bu deneme gerçek emirle yapılmadı.

## Gerçek paraya geçiş

Bu adımı yalnız hesap sahibi yapar.

1. Borsada yeni bir anahtar üretin. Anahtara yalnız okuma ve spot işlem izni verin.
2. Anahtara para çekme izni vermeyin.
3. Anahtarı sunucunun IP adresiyle sınırlayın.
4. Borsadaki spot hesabınızda USDT bulunsun. Bot en çok 60 USDT kullanır.
5. Sunucuya root olarak bağlanın.
6. `sh /opt/ika-freqtrade/kaynak/canli.sh gercek` komutunu çalıştırın.
7. Betik onay ister. `GERCEK` yazın.
8. Betik anahtarı ve gizli anahtarı sorar. İkisini yapıştırın. Yazdığınız ekranda görünmez.

Betik sanal işlem kaydını ayırır ve botu gerçek parayla yeniden başlatır.

Sanal moda dönmek için `sh /opt/ika-freqtrade/kaynak/canli.sh sanal` komutunu çalıştırın.
Açık gerçek işlem varsa betik durur. Önce o işlemleri panelden satın.

Anahtar depoya, sohbete ve e-postaya yazılmaz.

## Deneme

```sh
IKA_FT_ADRES=... IKA_FT_KULLANICI=ika IKA_FT_PAROLA=... node altyapi/freqtrade/dene.mjs
```

Deneme 13 denetim yapar. Örneğin yeni alımı durdurur ve botu yeniden başlatır.

Deneme gerçek parayla çalışan sunucuda çalışmayı reddeder.

## Sanal işlem denemesi

`dene-islem.mjs` dosyası satış yolunu sanal bir işlemle dener. Deneme bir alım açar, önce yarısını, sonra tamamını satar.

Bu deneme için sunucudaki `config.json` dosyasında `force_entry_enable` değeri `true` olmalıdır. Deneme bitince değeri yeniden `false` yapın.

Bu deneme de gerçek parayla çalışan sunucuda çalışmayı reddeder.

## Alım kuralının geçmiş denemesi

`gecmis-dene.sh` betiği alım kuralını geçmiş fiyatlarla dener. Betik sunucuda root olarak çalışır.

Betik şu işleri sırayla yapar:

1. Betik geçmiş saatlik fiyatları Binance'ten indirir. Bu iş için borsa anahtarı gerekmez.
2. Betik alım kuralını ve korumaları bu fiyatlarla çalıştırır.
3. Betik özeti `user_data/ika-onay/kanit.json` dosyasına yazar.

Deneme ayrı ve geçici bir kapta çalışır. Deneme çalışan Freqtrade'e dokunmaz ve emir göndermez.

Nöbetçi özeti panele verir. Panel özeti "Bağlantı" sayfasındaki "Alım kuralının geçmiş denemesi" bölümünde gösterir.

Başlangıç gününü siz seçebilirsiniz. Örneğin `sh gecmis-dene.sh 20240101` komutu denemeyi 1 Ocak 2024 Pazartesi gününden başlatır.

Özet bir söz değildir. Geçmiş sonuç geleceği göstermez. Alıp bekleyen kişinin sonucu denemenin bittiği güne göre çok değişir.

## Telefon bildirimi

Nöbetçi önemli kaydı Telegram ile telefonunuza gönderir. Örneğin bir coin koruyucu satışla kapanınca mesaj gelir.

Nöbetçi şu kayıtları gönderir:

- Nöbetçinin gördüğü olaylar.
- Kuralın yaptığı işler.
- Kararınızı bekleyen sorular.
- Freqtrade'in okunamadığı anlar.

Nöbetçi Telegram'a yalnız mesaj gönderir. Nöbetçi Telegram'dan komut okumaz. Bu yüzden Telegram'dan bota emir verilemez.

Nöbetçi aynı mesajı 10 dakika içinde yinelemez. Nöbetçi saatte en çok 20 mesaj gönderir.

Bildirimi yalnız hesap sahibi açar. Sıra şöyledir:

1. Telegram'da "BotFather" ile bir bot açın. BotFather size bir anahtar verir.
2. Açtığınız bota Telegram'dan bir mesaj yazın.
3. Sunucuda `sh bildirim.sh ac` komutunu çalıştırın.
4. Anahtarı betiğe yapıştırın. Anahtar ekranda görünmez.

Betik anahtarı `.env` dosyasına yazar. Anahtar depoya ve kayda girmez.

`sh bildirim.sh dene` komutu bir deneme mesajı gönderir. `sh bildirim.sh kapat` komutu bildirimi kapatır.

Mesajlar Telegram'ın sunucularından geçer. Mesajda coin adı ve yapılan iş yazar. Mesajda parola ve borsa anahtarı yazmaz.

Nöbetçi durursa mesaj da gelmez. Nöbetçinin sustuğunu haber veren ayrı bir alarm henüz yok.

## Aday alım kurallarının karşılaştırması

`freqtrade/deneme/ika_adaylar.py` dosyası altı alım kuralı içerir. Dosya yalnız geçmiş denemede kullanılır. Canlı bot bu dosyayı okumaz.

Sunucuda dosya `user_data/deneme-strateji` klasöründe durur. Deneme `--strategy-path` ve `--strategy-list` seçenekleriyle çalışır.

Her aday aynı korumaları, aynı koruyucu satışı ve aynı alım tutarını kullanır. Böylece yalnız alım ve satım kuralı değişir.

Adaylar ders kitabı kurallarıdır. Sayılar geçmişe göre ayarlanmadı. Altı aday arasından en iyisini seçmek de bir yanılgı kaynağıdır. Hiçbir sonuç kâr sözü değildir.
