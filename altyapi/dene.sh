#!/bin/sh
# Deploy yolunu bu bilgisayarda baştan sona dener. Gerçek sunucuya dokunmaz.
# Site kabı gerçek kurulumdaki kısıtlarla çalışır.
# Betik iki geçici kap açar. Birinci kap sunucudur, ikinci kap siteyi sunar.
# Kullanım: sh altyapi/dene.sh
set -eu
DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
temizle() { docker rm -f ika-dene-sunucu ika-dene-web >/dev/null 2>&1 || true; docker volume rm ika-dene-srv >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap temizle EXIT
temizle; TMP="$(mktemp -d)"
hata() { echo "BAŞARISIZ: $1" >&2; exit 1; }
gor() { curl -fsS --max-time 5 "http://127.0.0.1:18080/$1"; }

ssh-keygen -q -t ed25519 -N '' -C ika-dene -f "$TMP/key"
docker volume create ika-dene-srv >/dev/null
docker run -d --name ika-dene-sunucu -p 127.0.0.1:12222:22 -v ika-dene-srv:/srv/ika -v "$DIR":/kur:ro debian:12-slim sleep 3600 >/dev/null
docker exec ika-dene-sunucu sh -c 'apt-get update -qq >/dev/null && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq openssh-server rsync >/dev/null 2>&1 && mkdir -p /run/sshd'
docker exec -e IKA_SERVIS=hayir ika-dene-sunucu sh /kur/kur.sh dene.ornek "$(cat "$TMP/key.pub")" >/dev/null
docker exec ika-dene-sunucu /usr/sbin/sshd
docker run -d --name ika-dene-web -p 127.0.0.1:18080:80 --read-only --cap-drop ALL --cap-add NET_BIND_SERVICE --security-opt no-new-privileges:true -v /data -v /config -e SITE_DOMAIN=:80 -v "$DIR/Caddyfile":/etc/caddy/Caddyfile:ro -v ika-dene-srv:/srv/ika:ro caddy:2.10-alpine >/dev/null

export DEPLOY_HOST=127.0.0.1 DEPLOY_PORT=12222 DEPLOY_USER=ika-deploy SITE_DOMAIN=dene.ornek
export SAGLIK_ADRESI=http://127.0.0.1:18080 SAGLIK_BEKLEME=1
DEPLOY_SSH_KEY="$(cat "$TMP/key")"; export DEPLOY_SSH_KEY
DEPLOY_KNOWN_HOSTS="[127.0.0.1]:12222 $(docker exec ika-dene-sunucu cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"; export DEPLOY_KNOWN_HOSTS

i=0; until [ "$(gor surum.txt 2>/dev/null || true)" = ilk ]; do i=$((i + 1)); [ "$i" -lt 20 ] || hata "bekleme sayfası açılmadı"; sleep 1; done
echo "1. Bekleme sayfası açıldı."

site() { mkdir -p "$TMP/s$1"; echo "<p>surum $1</p>" > "$TMP/s$1/index.html"; echo "$1" > "$TMP/s$1/surum.txt"; }
site aaaaaaa1; site bbbbbbb2; site ccccccc3
sh "$DIR/gonder.sh" "$TMP/saaaaaaa1" aaaaaaa1 >/dev/null; [ "$(gor surum.txt)" = aaaaaaa1 ] || hata "ilk sürüm yayına girmedi"
gor index.html | grep -q "surum aaaaaaa1" || hata "site ilk sürümü göstermiyor"
echo "2. İlk sürüm yayına girdi."
sh "$DIR/gonder.sh" "$TMP/sbbbbbbb2" bbbbbbb2 >/dev/null; [ "$(gor surum.txt)" = bbbbbbb2 ] || hata "ikinci sürüm yayına girmedi"
echo "3. İkinci sürüm yayına girdi."
sh "$DIR/gonder.sh" --geri aaaaaaa1 >/dev/null; [ "$(gor surum.txt)" = aaaaaaa1 ] || hata "geri dönüş çalışmadı"
echo "4. Geri dönüş çalıştı."
if sh "$DIR/gonder.sh" --geri ddddddd4 >/dev/null 2>&1; then hata "olmayan sürüme dönüldü"; fi
[ "$(gor surum.txt)" = aaaaaaa1 ] || hata "olmayan sürüm isteği siteyi bozdu"
echo "5. Olmayan sürüm reddedildi."
if SAGLIK_ADRESI=http://127.0.0.1:18081 SAGLIK_DENEME=2 sh "$DIR/gonder.sh" "$TMP/sccccccc3" ccccccc3 >/dev/null 2>&1; then hata "açılmayan sürüm başarılı sayıldı"; fi
[ "$(gor surum.txt)" = aaaaaaa1 ] || hata "açılmayan sürümden sonra site önceki sürüme dönmedi"
echo "6. Açılmayan sürümde site önceki sürüme döndü."
if DEPLOY_KNOWN_HOSTS="[127.0.0.1]:12222 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" sh "$DIR/gonder.sh" "$TMP/sccccccc3" ccccccc3 >/dev/null 2>&1; then hata "kimliği tutmayan sunucuya bağlanıldı"; fi
echo "7. Kimliği tutmayan sunucu reddedildi."
if sh "$DIR/gonder.sh" "$TMP/sccccccc3" 'x;id' >/dev/null 2>&1; then hata "geçersiz sürüm adı kabul edildi"; fi
echo "8. Geçersiz sürüm adı reddedildi."
curl -fsS --max-time 5 -D "$TMP/h" -o /dev/null http://127.0.0.1:18080/
grep -qi '^x-content-type-options: nosniff' "$TMP/h" || hata "güvenlik başlığı yok"
grep -qi '^cache-control: no-cache' "$TMP/h" || hata "önbellek başlığı yok"
echo "9. Güvenlik ve önbellek başlıkları var."
echo "Deploy denemesi geçti."
