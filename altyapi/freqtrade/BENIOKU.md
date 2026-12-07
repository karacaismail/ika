# Freqtrade kurulumu

Bu klasör Freqtrade'i sunucuya kurar. Panel Freqtrade'e bu kurulumun adresinden bağlanır.

## Kurulum ne yapar

- Freqtrade bir Docker kabında çalışır.
- Freqtrade adresi yalnız sunucunun içine açılır.
- Tailscale adresi HTTPS ile dışarı verir. Adres yalnız Tailscale ağından açılır.
- Freqtrade yalnız panelin site adresinden gelen istekleri kabul eder.
- Bot deneme modunda başlar. Deneme modunda bütün işlemler sanaldır.
- Strateji alım sinyali üretmez. Bu yüzden bot kendiliğinden alım yapmaz.

## Dosyalar

| Dosya | İşi |
| --- | --- |
| `docker-compose.yml` | Freqtrade servisini tanımlar. |
| `config.json` | Botun ayarıdır. Bu dosyada gizli bilgi yoktur. |
| `kur.sh` | Freqtrade'i kurar ya da günceller. |
| `dene.mjs` | Panelin bağlantı kodunu gerçek sunucuya karşı dener. |

## Kurulum adımları

Sunucu yöneticisi bu adımları yapar.

1. Sunucuda `/opt/ika-freqtrade/kaynak` klasörünü açın.
2. Bu klasördeki dosyaları o klasöre kopyalayın.
3. Depodaki `freqtrade/IkaStrateji.py` ve `freqtrade/ika_koruma.py` dosyalarını da aynı klasöre kopyalayın.
4. `sh /opt/ika-freqtrade/kaynak/kur.sh` komutunu root olarak çalıştırın.
5. `tailscale serve --bg --https=8443 http://127.0.0.1:18090` komutunu çalıştırın.

Betik parolaları ilk çalışmada üretir. Parolalar `/opt/ika-freqtrade/.env` dosyasında durur. Bu dosyayı yalnız root okur.

## Panelden bağlanma

1. Cihazınızda Tailscale'i açın. Tailscale'in ad çözümü de açık olmalıdır.
2. Panelde "Bağlantı" sayfasını açın.
3. Adres alanına `https://<sunucu adı>.<ağ adı>.ts.net:8443` yazın.
4. Kullanıcı adına `ika` yazın.
5. Parolayı sunucudaki `.env` dosyasından okuyun ve yazın.

## Gerçek paraya geçiş

Bu adımı yalnız hesap sahibi yapar.

1. Borsada yalnız alım satım izni olan bir anahtar üretin. Anahtara para çekme izni vermeyin.
2. Anahtarı `/opt/ika-freqtrade/.env` dosyasındaki iki satıra yazın.
3. `config.json` dosyasında `dry_run` değerini `false` yapın.
4. `docker compose up -d` komutuyla servisi yeniden kurun.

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
