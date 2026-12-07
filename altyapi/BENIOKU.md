# Siteyi yayına alma

Bu klasör panelin sitesini kurar ve günceller.

Panel yalnız duran dosyalardan oluşur. Sunucuda panel için ayrı bir program çalışmaz.

## Akış nasıl çalışır

1. Geliştirici değişikliği `main` dalına gönderir.
2. GitHub paneli derler ve bütün testleri çalıştırır.
3. Testler geçerse GitHub dosyaları sunucuya gönderir.
4. Sunucu yeni sürümü tek adımda yayına alır.
5. GitHub sitenin yeni sürümü gösterdiğini denetler.
6. Site yeni sürümü göstermezse sunucu önceki sürüme döner.

Bir test başarısız olursa siteye hiçbir şey gitmez.

## Dosyalar

| Dosya | İşi |
| --- | --- |
| `kur.sh` | Sunucuyu bir kez hazırlar. |
| `docker-compose.yml` | Siteyi sunan Caddy servisini tanımlar. |
| `Caddyfile` | Site adresini, HTTPS'i ve güvenlik başlıklarını ayarlar. |
| `gonder.sh` | Yeni sürümü gönderir ya da eski sürüme döner. |
| `dene.sh` | Bütün yolu geçici kaplarda dener. Gerçek sunucuya dokunmaz. |

## İlk kurulum

Kurulumu üç kişi yapar. Her adımın sahibi adımın başında yazar.

### 1. Alan adı

Alan adı sorumlusu bir A kaydı açar. Kayıt site adresini sunucunun IP adresine bağlar.

Örneğin kayıt `panel.ornek.com` adresini `203.0.113.10` adresine bağlar.

Sunucu yöneticisi kaydın adını ve değerini alan adı sorumlusuna yazılı verir.

### 2. Deploy anahtarı

Sunucu yöneticisi yalnız bu iş için yeni bir SSH anahtarı üretir.

```sh
ssh-keygen -t ed25519 -N '' -C ika-deploy -f ika-deploy
```

Komut iki dosya üretir. `ika-deploy` gizli anahtardır. `ika-deploy.pub` açık anahtardır.

Gizli anahtar depoya, sohbete ve e-postaya yazılmaz.

### 3. Sunucu

Sunucu Debian ya da Ubuntu olmalıdır. Sunucuda Docker Engine kurulu olmalıdır.

Güvenlik duvarı 80 ve 443 numaralı kapıları açmalıdır. Betik güvenlik duvarına dokunmaz.

Sunucu yöneticisi bu klasörü sunucuya kopyalar. Sonra şu komutu root olarak çalıştırır.

```sh
sh kur.sh panel.ornek.com "$(cat ika-deploy.pub)"
```

Betik şunları yapar:

- `ika-deploy` adlı kullanıcıyı açar. Bu kullanıcının parolası ve sudo yetkisi yoktur.
- `/srv/ika` klasörünü açar. Site dosyaları bu klasörde durur.
- Caddy servisini `/opt/ika-site` klasöründen başlatır.
- Sunucunun kimlik satırını ekrana yazar.

Caddy HTTPS sertifikasını kendisi alır. Bunun için alan adı kaydı önce çalışmalıdır.

### 4. GitHub ayarları

Depo sahibi GitHub'da "Settings" sayfasını açar. Sonra "Environments" bölümünde `production` ortamını açar.

Depo sahibi şu gizli değerleri `production` ortamına yazar:

| Ad | Değer |
| --- | --- |
| `DEPLOY_HOST` | Sunucunun adresi. |
| `DEPLOY_USER` | `ika-deploy` |
| `DEPLOY_SSH_KEY` | Gizli anahtar dosyasının tamamı. |
| `DEPLOY_KNOWN_HOSTS` | Sunucunun adresi ve `kur.sh` betiğinin yazdığı kimlik satırı. |
| `DEPLOY_PORT` | SSH kapısı. Kapı 22 ise bu değer boş kalabilir. |

Depo sahibi site adresini `production` ortamındaki `SITE_DOMAIN` değişkenine yazar. Örnek değer `panel.ornek.com` adresidir.

Depo sahibi en son `DEPLOY_ENABLED` değişkenine `true` yazar. Bu değişken ortamda değil, deponun kendi değişkenlerinde durur.

`DEPLOY_ENABLED` değeri `true` olmadan siteye hiçbir şey gitmez. Testler yine çalışır.

## Sunucuda Caddy zaten çalışıyorsa

İkinci bir Caddy kurulmaz. İkinci Caddy aynı kapıları ister ve çalışan siteleri bozar.

Sunucu yöneticisi bu durumda `kur.sh` betiğini `IKA_SERVIS=hayir` değeriyle çalıştırır. Betik o zaman yalnız kullanıcıyı ve klasörü hazırlar.

Sunucu yöneticisi sonra `mevcut-caddy.ornek` dosyasını mevcut Caddy'nin site klasörüne kopyalar. Sunucu yöneticisi dosyadaki adresi ve klasörü düzeltir.

Sunucu yöneticisi en son Caddy'ye ayarı yeniden okutur. Bu işlem öteki siteleri kesmez.

Site klasörü `/srv/ika` değilse depo sahibi `DEPLOY_ROOT` değişkenine klasörü yazar.

## SSH kapısı internete kapalıysa

GitHub sunucuya Tailscale ağından bağlanır. Güvenlik duvarında yeni kapı açılmaz.

Bu yolda gizli değer yoktur. Tailscale, GitHub'ın `production` ortamı için verdiği kimliğe güvenir.

1. Tailscale yöneticisi `tag:ci` etiketini açar.
2. Tailscale yöneticisi "Trust credentials" sayfasında "OpenID Connect" türünde bir kayıt açar.
3. Tailscale yöneticisi "Issuer" alanında "GitHub" seçer.
4. Tailscale yöneticisi "Subject" alanına GitHub'ın bu depo için verdiği kimliği yazar. Kimliğin sonu `:environment:production` olur.

   Kimliğin başını şu komut gösterir: `gh api repos/<sahip>/<depo>/actions/oidc/customization/sub`

   Yeni depolarda kimliğin başı sayı da taşır. Örnek: `repo:sahip@123/depo@456:environment:production`
5. Tailscale yöneticisi yalnız "Auth Keys" yazma iznini ve `tag:ci` etiketini seçer.
6. Depo sahibi kaydın iki kimliğini `production` ortamının değişkenlerine yazar: `TS_OAUTH_CLIENT_ID` ve `TS_AUDIENCE`.
7. Depo sahibi `DEPLOY_TAILSCALE` değişkenine `true` yazar.
8. Depo sahibi `DEPLOY_HOST` değerine sunucunun Tailscale adresini yazar.

## Kabul denetimi

Sunucu yöneticisi kurulumdan sonra şunları denetler:

1. `https://<site adresi>/surum.txt` adresi `ilk` yazar.
2. İlk gönderimden sonra aynı adres commit kimliğini yazar.
3. Site adresi paneli açar.
4. `http://` ile açılan adres `https://` adresine gider.

## Önceki sürüme dönme

Sunucu son 5 sürümü saklar.

1. Depo sahibi GitHub'da "Actions" sayfasını açar.
2. Depo sahibi "Önceki sürüme dön" akışını seçer.
3. Depo sahibi dönülecek commit kimliğini yazar ve akışı başlatır.

Akış siteyi o sürüme döndürür. Akış sonra sitenin o sürümü gösterdiğini denetler.

## Freqtrade bağlantısı için not

Site HTTPS ile açılır. Tarayıcı HTTPS sayfasından `http://` adresine istek göndermez.

Bu yüzden Freqtrade adresi de HTTPS olmalıdır. Freqtrade ayarındaki `CORS_origins` listesi site adresini içermelidir.

Freqtrade adresi herkese açık internete açılmamalıdır. Örneğin adres yalnız özel ağdan açılabilir.

## Yerel deneme

```sh
sh altyapi/dene.sh
```

Deneme dokuz denetim yapar. Örneğin açılmayan sürümde sitenin önceki sürüme döndüğünü denetler.

Bu deneme gerçek sunucuyu, gerçek alan adını ve gerçek sertifikayı denemez.
