#!/bin/sh
# Botu gerçek paraya geçirir ya da sanal moda geri alır. Sunucuda root olarak çalıştırılır.
# Bu betiği yalnız hesap sahibi çalıştırır. Borsa anahtarını yalnız hesap sahibi yazar.
# Kullanım: sh canli.sh gercek   ya da   sh canli.sh sanal
set -eu
KOK=/opt/ika-freqtrade
ENV="$KOK/.env"
VT="$KOK/user_data/tradesv3.sqlite"
test "$(id -u)" = 0 || { echo "Bu betik root olarak çalışır." >&2; exit 1; }
test -s "$ENV" || { echo "Önce kur.sh betiğini çalıştırın." >&2; exit 1; }
test -t 0 || { echo "Bu betik yalnız elle çalışır. Betiği bir terminalde çalıştırın." >&2; exit 1; }

acik_islem() {
  test -s "$VT" || { echo 0; return; }
  python3 -c 'import sqlite3,sys; print(sqlite3.connect(sys.argv[1]).execute("select count(*) from trades where is_open=1").fetchone()[0])' "$VT"
}
ayar_sil() { sed -i -e '/^FREQTRADE__EXCHANGE__KEY=/d' -e '/^FREQTRADE__EXCHANGE__SECRET=/d' -e '/^FREQTRADE__DRY_RUN=/d' "$ENV"; }
kayit_ayir() { test -s "$VT" && mv "$VT" "$KOK/user_data/tradesv3.$1.$(date +%Y%m%d-%H%M%S).sqlite"; return 0; }
yeniden() { chmod 600 "$ENV"; cd "$KOK" && docker compose up -d --force-recreate; }

case "${1:-}" in
  gercek)
    grep -q '^FREQTRADE__DRY_RUN=false' "$ENV" && { echo "Bot zaten gerçek parayla çalışıyor."; exit 0; }
    echo "Bot gerçek parayla alım ve satım yapacak. Zarar edebilirsiniz."
    echo "Borsa anahtarında yalnız okuma ve spot işlem izni olsun. Para çekme izni olmasın."
    echo "Anahtarı sunucunun IP adresiyle sınırlayın."
    printf 'Devam etmek için GERCEK yazın: '; read -r ONAY
    test "$ONAY" = GERCEK || { echo "Vazgeçildi."; exit 1; }
    stty -echo; trap 'stty echo' EXIT
    printf 'Borsa anahtarı (API key): '; read -r ANAHTAR; echo
    printf 'Borsa gizli anahtarı (secret): '; read -r GIZLI; echo
    stty echo; trap - EXIT
    test -n "$ANAHTAR" && test -n "$GIZLI" || { echo "Anahtar boş olamaz." >&2; exit 1; }
    cd "$KOK" && docker compose stop
    kayit_ayir sanal
    ayar_sil
    umask 077
    { echo "FREQTRADE__EXCHANGE__KEY=$ANAHTAR"; echo "FREQTRADE__EXCHANGE__SECRET=$GIZLI"; echo "FREQTRADE__DRY_RUN=false"; } >> "$ENV"
    yeniden
    echo "Bot gerçek parayla çalışıyor. Sanal moda dönmek için: sh canli.sh sanal"
    ;;
  sanal)
    N=$(acik_islem)
    if grep -q '^FREQTRADE__DRY_RUN=false' "$ENV" && [ "$N" != 0 ]; then
      echo "Açık $N gerçek işlem var. Önce bu işlemleri panelden satın." >&2; exit 1
    fi
    cd "$KOK" && docker compose stop
    grep -q '^FREQTRADE__DRY_RUN=false' "$ENV" && kayit_ayir gercek
    ayar_sil
    yeniden
    echo "Bot sanal modda çalışıyor. Borsa anahtarı dosyadan silindi."
    ;;
  *) echo "Kullanım: sh canli.sh gercek | sanal" >&2; exit 2 ;;
esac
