#!/bin/sh
# Yayın klasörünü hazırlar. Klasör yalnız sitenin gösterdiği dosyaları taşır.
# Kullanım: sh site.sh <çıktı klasörü> <yayın klasörü> <sürüm>
set -e
OUT="${1:-./cikti}"; SITE="${2:-./site}"; VER="${3:-yerel}"
rm -rf "$SITE"; mkdir -p "$SITE"
for f in ika-panel.html ika-editor.js ika-grafik.js; do
  test -s "$OUT/$f" || { echo "Eksik dosya: $OUT/$f" >&2; exit 1; }
  cp "$OUT/$f" "$SITE/$f"
done
# Site adresi doğrudan paneli açar.
cp "$OUT/ika-panel.html" "$SITE/index.html"
# Deploy bu dosyayı okur ve yeni sürümün yayında olduğunu doğrular.
printf '%s\n' "$VER" > "$SITE/surum.txt"
echo "Yayın klasörü hazır: $SITE (sürüm $VER)"
