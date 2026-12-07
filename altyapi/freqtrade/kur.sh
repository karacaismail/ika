#!/bin/sh
# Freqtrade'i sunucuya kurar ya da günceller. Sunucuda root olarak çalıştırılır.
# Betik bu klasörün ve strateji dosyalarının /opt/ika-freqtrade/kaynak klasörüne kopyalandığını varsayar.
# Betik parolaları ilk çalışmada üretir ve .env dosyasına yazar. Parolaları ekrana yazmaz.
set -eu
KOK=/opt/ika-freqtrade
SRC="$KOK/kaynak"
test "$(id -u)" = 0 || { echo "Bu betik root olarak çalışır." >&2; exit 1; }
install -d -m 755 "$KOK"
install -d -o 1000 -g 1000 -m 750 "$KOK/user_data" "$KOK/user_data/strategies" "$KOK/user_data/logs"
install -m 644 "$SRC/docker-compose.yml" "$KOK/docker-compose.yml"
install -o 1000 -g 1000 -m 640 "$SRC/config.json" "$KOK/user_data/config.json"
install -o 1000 -g 1000 -m 640 "$SRC/IkaStrateji.py" "$SRC/ika_koruma.py" "$SRC/ika_sinyal.py" "$KOK/user_data/strategies/"
if [ ! -s "$KOK/.env" ]; then
  umask 077
  {
    echo "FREQTRADE__API_SERVER__USERNAME=ika"
    echo "FREQTRADE__API_SERVER__PASSWORD=$(openssl rand -hex 16)"
    echo "FREQTRADE__API_SERVER__JWT_SECRET_KEY=$(openssl rand -hex 32)"
    echo "FREQTRADE__API_SERVER__WS_TOKEN=$(openssl rand -hex 24)"
    echo "# Borsa anahtarını yalnız hesap sahibi yazar. Anahtar yazılana kadar bot gerçek emir veremez."
    echo "# FREQTRADE__EXCHANGE__KEY="
    echo "# FREQTRADE__EXCHANGE__SECRET="
  } > "$KOK/.env"
  echo "Parolalar üretildi: $KOK/.env"
fi
chmod 600 "$KOK/.env"
cd "$KOK" && docker compose pull -q && docker compose up -d
echo "Freqtrade çalışıyor. Yerel adres: http://127.0.0.1:18090"
