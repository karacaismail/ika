#!/bin/sh
# Bütün kapıyı çalıştırır: derleme, birim testleri, renk denetimi ve tarayıcı testleri.
# Tarayıcı testleri tık kapısını da içerir. Bakın: e2e/tik.spec.js.
# Kullanım: sh kapi.sh
set -e
cd "$(dirname "$0")"
sh derle.sh ./cikti
cd e2e
test -d node_modules || npm ci
npx playwright test
