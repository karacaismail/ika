#!/bin/sh
# Paneli ve editörü derler. Sonra renk denetimini çalıştırır.
# Kullanım: sh derle.sh <çıktı klasörü>
set -e
cd "$(dirname "$0")"
OUT="${1:-./cikti}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
cp ui-before-patch.js ui.js
python3 patch_ui.py
python3 patch_flow.py
python3 patch_icons.py
python3 patch_guard.py
python3 patch_gap.py
python3 patch_editor.py
python3 patch_fiyat.py
python3 patch_kural.py
node --check ui.js
(cd editor && test -d node_modules || npm ci) 
(cd editor && node build.mjs "$OUT/ika-editor.js")
(cd grafik && test -d node_modules || npm ci)
(cd grafik && node build.mjs "$OUT/ika-grafik.js")
# Eski panel karşılaştırma için "ika-panel-eski.html" adıyla üretilir.
python3 build.py "$OUT/ika-panel-eski.html"
node renk-denetimi.mjs "$OUT/ika-panel-eski.html"
(cd uygulama && test -d node_modules || npm ci)
# Panel yeni koddan üretilir. Kaynak "uygulama/" klasöründedir.
python3 taslak/derle.py "$OUT/ika-panel.html"
node renk-denetimi.mjs "$OUT/ika-panel.html"
node sozluk.cjs "$OUT/ika-sozluk.json"
# Nöbetçi sunucuda çalışır. Site bu dosyayı yayımlamaz.
(cd uygulama && node build-nobetci.mjs "$OUT/ika-nobetci.mjs")
node --test *.test.cjs *.test.mjs
