#!/bin/sh
# Sunucuyu bir kez hazırlar. Debian ya da Ubuntu sunucuda root olarak çalıştırılır.
# Kullanım: sh kur.sh <site adresi> "<deploy açık anahtarı>"
# Örnek:    sh kur.sh panel.ornek.com "ssh-ed25519 AAAA... ika-deploy"
# Betik Docker Engine'in kurulu olduğunu varsayar. Betik güvenlik duvarına dokunmaz.
set -eu
DOMAIN="${1:?Site adresi gerekli}"; PUBKEY="${2:?Deploy açık anahtarı gerekli}"
test "$(id -u)" = 0 || { echo "Bu betik root olarak çalışır." >&2; exit 1; }
# IKA_SERVIS=hayir verilirse betik yalnız klasörleri ve kullanıcıyı hazırlar. Deneme ortamı bunu kullanır.
SERVIS="${IKA_SERVIS:-evet}"
if [ "$SERVIS" = evet ]; then command -v docker >/dev/null || { echo "Docker Engine kurulu değil." >&2; exit 1; }; fi
command -v rsync >/dev/null || apt-get install -y rsync

# Deploy kullanıcısı yalnız site klasörüne yazar. Kullanıcının parolası ve sudo yetkisi yoktur.
id ika-deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/sh ika-deploy
install -d -o ika-deploy -g ika-deploy -m 755 /srv/ika /srv/ika/surumler
install -d -o ika-deploy -g ika-deploy -m 700 /home/ika-deploy/.ssh
printf '%s\n' "$PUBKEY" > /home/ika-deploy/.ssh/authorized_keys
chown ika-deploy:ika-deploy /home/ika-deploy/.ssh/authorized_keys; chmod 600 /home/ika-deploy/.ssh/authorized_keys

# İlk sürüm gelene kadar site kısa bir bekleme sayfası gösterir.
if [ ! -e /srv/ika/yayin ]; then
  install -d -o ika-deploy -g ika-deploy /srv/ika/surumler/ilk
  printf '<!doctype html><meta charset="utf-8"><title>IKA paneli</title><p>Panel henüz yayınlanmadı.</p>\n' > /srv/ika/surumler/ilk/index.html
  printf 'ilk\n' > /srv/ika/surumler/ilk/surum.txt
  chown -R ika-deploy:ika-deploy /srv/ika/surumler/ilk
  su ika-deploy -c "ln -sfn surumler/ilk /srv/ika/yayin"
fi

if [ "$SERVIS" = evet ]; then
  install -d -m 755 /opt/ika-site
  DIR="$(cd "$(dirname "$0")" && pwd)"
  cp "$DIR/docker-compose.yml" "$DIR/Caddyfile" /opt/ika-site/
  printf 'SITE_DOMAIN=%s\n' "$DOMAIN" > /opt/ika-site/.env
  cd /opt/ika-site && docker compose up -d
fi
echo "Sunucu hazır. Site adresi: https://$DOMAIN"
echo "Sunucunun kimliği aşağıdadır. DEPLOY_KNOWN_HOSTS değerini şöyle yazın:"
echo "  <DEPLOY_HOST değeri> <aşağıdaki satır>"
echo "SSH kapısı 22 değilse baştaki değeri [adres]:kapı biçiminde yazın."
cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub
