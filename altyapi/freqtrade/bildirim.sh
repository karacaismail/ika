#!/bin/sh
# Telefon bildirimini açar, kapatır ya da dener. Sunucuda root olarak çalıştırılır.
# Bu betiği yalnız hesap sahibi çalıştırır. Bot anahtarını yalnız hesap sahibi yazar.
# Nöbetçi Telegram'a yalnız mesaj gönderir. Telegram'dan komut okumaz.
# Kullanım: sh bildirim.sh ac   ya da   sh bildirim.sh kapat   ya da   sh bildirim.sh dene
set -eu
KOK=/opt/ika-freqtrade
ENV="$KOK/.env"
API=https://api.telegram.org/bot
test "$(id -u)" = 0 || { echo "Bu betik root olarak çalışır." >&2; exit 1; }
test -s "$ENV" || { echo "Önce kur.sh betiğini çalıştırın." >&2; exit 1; }

# Anahtar komut satırına yazılmaz. Adres curl'e standart girdiden verilir.
tg() { A="$1"; M="$2"; shift 2; printf 'url = "%s%s/%s"\n' "$API" "$A" "$M" | curl -sS -m 15 -K - "$@"; }
sil() { sed -i -e '/^IKA_TELEGRAM_TOKEN=/d' -e '/^IKA_TELEGRAM_CHAT=/d' "$ENV"; }
yeniden() { chmod 600 "$ENV"; cd "$KOK" && docker compose up -d nobetci; }
oku() { sed -n "s/^$1=//p" "$ENV" | tail -1; }

case "${1:-}" in
  ac)
    test -t 0 || { echo "Bu betik yalnız elle çalışır. Betiği bir terminalde çalıştırın." >&2; exit 1; }
    echo "1. Telegram'da BotFather ile bir bot açın. BotFather size bir anahtar verir."
    echo "2. Açtığınız bota Telegram'dan bir mesaj yazın. Örneğin: merhaba"
    echo "3. Anahtarı aşağıya yapıştırın. Anahtar ekranda görünmez."
    stty -echo; trap 'stty echo' EXIT
    printf 'Bot anahtarı: '; read -r ANAHTAR; echo
    stty echo; trap - EXIT
    echo "$ANAHTAR" | grep -Eq '^[0-9]{5,15}:[A-Za-z0-9_-]{20,80}$' || { echo "Anahtar tanınmıyor." >&2; exit 1; }
    # Bota en son yazan kişinin sohbet numarası okunur.
    SOHBET="$(tg "$ANAHTAR" getUpdates | python3 -c '
import json, sys
try:
    r = json.load(sys.stdin).get("result", [])
    c = [u["message"]["chat"] for u in r if isinstance(u.get("message"), dict) and u["message"].get("chat", {}).get("type") == "private"]
    print(c[-1]["id"] if c else "")
except Exception:
    print("")')"
    test -n "$SOHBET" || { echo "Bota yazılmış mesaj bulunamadı. Önce bota bir mesaj yazın, sonra betiği yeniden çalıştırın." >&2; exit 1; }
    tg "$ANAHTAR" sendMessage --data-urlencode "chat_id=$SOHBET" --data-urlencode "text=IKA: Telefon bildirimi açıldı." | grep -q '"ok":true' \
      || { echo "Deneme mesajı gönderilemedi. Hiçbir şey değişmedi." >&2; exit 1; }
    sil
    umask 077
    { echo "IKA_TELEGRAM_TOKEN=$ANAHTAR"; echo "IKA_TELEGRAM_CHAT=$SOHBET"; } >> "$ENV"
    yeniden
    echo "Telefon bildirimi açık. Telefonunuza bir deneme mesajı gitti."
    ;;
  kapat)
    sil
    yeniden
    echo "Telefon bildirimi kapalı. Botu Telegram'da BotFather ile silebilirsiniz."
    ;;
  dene)
    ANAHTAR="$(oku IKA_TELEGRAM_TOKEN)"; SOHBET="$(oku IKA_TELEGRAM_CHAT)"
    test -n "$ANAHTAR" && test -n "$SOHBET" || { echo "Telefon bildirimi kapalı. Açmak için: sh bildirim.sh ac" >&2; exit 1; }
    tg "$ANAHTAR" sendMessage --data-urlencode "chat_id=$SOHBET" --data-urlencode "text=IKA: Bu bir deneme mesajıdır." | grep -q '"ok":true' \
      && echo "Deneme mesajı gitti." || { echo "Deneme mesajı gönderilemedi." >&2; exit 1; }
    ;;
  *)
    echo "Kullanım: sh bildirim.sh ac   ya da   sh bildirim.sh kapat   ya da   sh bildirim.sh dene" >&2; exit 1
    ;;
esac
