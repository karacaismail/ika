#!/bin/sh
# Siteyi sunucuya gönderir ve yayındaki sürümü değiştirir.
# Kullanım: sh altyapi/gonder.sh <yayın klasörü> <sürüm>
#           sh altyapi/gonder.sh --geri <sürüm>
# Gereken ortam değişkenleri: DEPLOY_HOST, DEPLOY_USER, DEPLOY_SSH_KEY, DEPLOY_KNOWN_HOSTS, SITE_DOMAIN.
# DEPLOY_PORT boşsa 22 kullanılır. DEPLOY_ROOT boşsa sunucudaki kök klasör /srv/ika olur.
set -eu
ROOT="${DEPLOY_ROOT:-/srv/ika}"
# Klasör adı sunucuda komut gibi çalışmamalıdır.
echo "$ROOT" | grep -Eq '^/[A-Za-z0-9_./-]+$' || { echo "Geçersiz klasör: $ROOT" >&2; exit 1; }
KEEP=5
for v in DEPLOY_HOST DEPLOY_USER DEPLOY_SSH_KEY DEPLOY_KNOWN_HOSTS SITE_DOMAIN; do
  eval "x=\${$v:-}"; test -n "$x" || { echo "Eksik ayar: $v" >&2; exit 1; }
done
PORT="${DEPLOY_PORT:-22}"
# Deneme ortamı başka bir adres verebilir. Normalde site adresi kullanılır.
ADRES="${SAGLIK_ADRESI:-https://$SITE_DOMAIN}"
if [ "$1" = "--geri" ]; then GERI=1; VER="$2"; else GERI=0; SITE="$1"; VER="$2"; fi
# Sürüm adı yalnız commit kimliği olabilir. Böylece ad sunucuda komut gibi çalışmaz.
echo "$VER" | grep -Eq '^[0-9a-f]{7,40}$' || { echo "Geçersiz sürüm adı: $VER" >&2; exit 1; }

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
umask 077
printf '%s\n' "$DEPLOY_SSH_KEY" > "$TMP/key"
printf '%s\n' "$DEPLOY_KNOWN_HOSTS" > "$TMP/known_hosts"
# Sunucunun kimliği kayıtlı kimlikle aynı olmalıdır. Bilinmeyen sunucuya bağlanılmaz.
SSH="ssh -i $TMP/key -p $PORT -o UserKnownHostsFile=$TMP/known_hosts -o StrictHostKeyChecking=yes -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=15"
DEST="$DEPLOY_USER@$DEPLOY_HOST"

if [ "$GERI" = 0 ]; then
  test -s "$SITE/index.html" || { echo "Yayın klasörü boş: $SITE" >&2; exit 1; }
  $SSH "$DEST" "mkdir -p $ROOT/surumler/$VER.yeni"
  rsync -az --delete -e "$SSH" "$SITE/" "$DEST:$ROOT/surumler/$VER.yeni/"
  $SSH "$DEST" "rm -rf $ROOT/surumler/$VER && mv $ROOT/surumler/$VER.yeni $ROOT/surumler/$VER"
else
  $SSH "$DEST" "test -s $ROOT/surumler/$VER/index.html" || { echo "Bu sürüm sunucuda yok: $VER" >&2; exit 1; }
fi

# Önceki sürümün adı saklanır. Yeni sürüm açılmazsa site önceki sürüme döner.
ONCE="$($SSH "$DEST" "readlink $ROOT/yayin 2>/dev/null || true")"
# Bağlantı tek adımda değişir. Site hiçbir an yarım sürüm göstermez.
$SSH "$DEST" "ln -sfn surumler/$VER $ROOT/yayin.yeni && mv -Tf $ROOT/yayin.yeni $ROOT/yayin"

OK=0
i=0
while [ "$i" -lt "${SAGLIK_DENEME:-6}" ]; do
  i=$((i + 1))
  if [ "$(curl -fsS --max-time 10 "$ADRES/surum.txt?t=$i" 2>/dev/null || true)" = "$VER" ]; then OK=1; break; fi
  sleep "${SAGLIK_BEKLEME:-5}"
done
if [ "$OK" = 0 ]; then
  echo "Site yeni sürümü göstermiyor. Önceki sürüme dönülüyor." >&2
  case "$ONCE" in surumler/*) $SSH "$DEST" "ln -sfn $ONCE $ROOT/yayin.yeni && mv -Tf $ROOT/yayin.yeni $ROOT/yayin" ;; esac
  exit 1
fi
# Yalnız son birkaç sürüm saklanır. Yayındaki sürüm silinmez.
$SSH "$DEST" "cd $ROOT/surumler && ls -1t | grep -v '\\.yeni\$' | tail -n +$((KEEP + 1)) | grep -vx '$VER' | xargs -r rm -rf --"
echo "Yayındaki sürüm: $VER ($ADRES)"
