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
# Nöbetçi derlenmiş tek dosyadır. Dosyayı "sh derle.sh" üretir.
install -d -m 755 "$KOK/nobetci"
install -d -o 1000 -g 1000 -m 700 "$KOK/nobetci-veri"
# Hesap sahibinin onayladığı coinler bu dosyada durur. Freqtrade dosyayı dakikada bir okur. Dosyaya yalnız nöbetçi yazar.
install -d -o 1000 -g 1000 -m 750 "$KOK/user_data/ika-onay"
if [ ! -s "$KOK/user_data/ika-onay/coinler.json" ]; then
  echo '{"pairs":[],"refresh_period":60}' > "$KOK/user_data/ika-onay/coinler.json"
  chown 1000:1000 "$KOK/user_data/ika-onay/coinler.json"; chmod 644 "$KOK/user_data/ika-onay/coinler.json"
fi
install -m 644 "$SRC/ika-nobetci.mjs" "$KOK/nobetci/ika-nobetci.mjs"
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
# Nöbetçinin kodu değiştiyse kap yeni kodu yeniden başlayınca okur.
docker compose restart nobetci
echo "Freqtrade çalışıyor. Yerel adres: http://127.0.0.1:18090"
echo "Nöbetçi çalışıyor. Yerel adres: http://127.0.0.1:18091"
