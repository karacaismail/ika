#!/bin/sh
# Alım kuralını geçmiş fiyatlarla dener ve özeti yazar. Sunucuda root olarak çalıştırılır.
# Deneme ayrı ve geçici bir kapta çalışır. Çalışan Freqtrade'e dokunmaz ve emir göndermez.
# Betik borsa anahtarı kullanmaz. Geçmiş fiyatlar herkese açıktır.
# Özet "user_data/ika-onay/kanit.json" dosyasına yazılır. Nöbetçi özeti panele verir.
# Kullanım: sh gecmis-dene.sh [başlangıç günü]. Örnek: sh gecmis-dene.sh 20230201
set -eu
KOK=/opt/ika-freqtrade
BAS="${1:-20230201}"
SON="$(date -u +%Y%m%d)"
test "$(id -u)" = 0 || { echo "Bu betik root olarak çalışır." >&2; exit 1; }
echo "$BAS" | grep -Eq '^20[0-9]{6}$' || { echo "Başlangıç günü tanınmıyor. Örnek: 20230201" >&2; exit 1; }
cd "$KOK"
# Denenen coinler: ayardaki coinler ve sizin onayınızla eklenen coinler.
CIFTLER="$(python3 - <<'PY'
import json, re
c = json.load(open("user_data/config.json"))["exchange"]["pair_whitelist"]
try:
    c += json.load(open("user_data/ika-onay/coinler.json")).get("pairs", [])
except Exception:
    pass
print(" ".join(dict.fromkeys(p for p in c if isinstance(p, str) and re.fullmatch(r"[A-Z0-9]{2,15}/[A-Z0-9]{2,10}", p))))
PY
)"
test -n "$CIFTLER" || { echo "Denenecek coin bulunamadı." >&2; exit 1; }
KAP="docker compose run --rm --no-deps -T freqtrade"
# 200 mumluk ortalama için başlangıçtan önceki fiyatlar da gerekir. Bu yüzden indirme 40 gün erken başlar.
ERKEN="$(date -u -d "$BAS -40 days" +%Y%m%d)"
# shellcheck disable=SC2086
$KAP download-data --config /freqtrade/user_data/config.json --pairs $CIFTLER --timeframes 1h --timerange "$ERKEN-$SON" > /dev/null
# shellcheck disable=SC2086
$KAP backtesting --config /freqtrade/user_data/config.json --strategy IkaStrateji --timeframe 1h --pairs $CIFTLER \
  --timerange "$BAS-$SON" --enable-protections --export trades > /dev/null
python3 - <<'PY'
import json, os, time, zipfile
from datetime import datetime, timezone
kok = "user_data/backtest_results"
son = json.load(open(kok + "/.last_result.json"))["latest_backtest"]
z = zipfile.ZipFile(os.path.join(kok, son))
ad = [n for n in z.namelist() if n.endswith(".json") and "_config" not in n and ".meta" not in n][0]
s = json.loads(z.read(ad))["strategy"]["IkaStrateji"]
ms = lambda t: int(datetime.strptime(t, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp() * 1000)
stop = [r for r in s.get("exit_reason_summary", []) if "stop" in str(r.get("key", ""))]
ozet = {"v": 1, "at": int(time.time() * 1000), "from": ms(s["backtest_start"]), "to": ms(s["backtest_end"]), "pairs": s["pairlist"],
        "trades": s["total_trades"], "wins": s["wins"], "losses": s["losses"], "avgPct": round((s.get("profit_mean") or 0) * 100, 2),
        "totalUsdt": round(s["profit_total_abs"], 2), "stakeUsdt": float(s["stake_amount"]), "startUsdt": float(s["starting_balance"]),
        "marketPct": round(s["market_change"] * 100, 2), "ddPct": round(s["max_drawdown_account"] * 100, 2),
        "stopN": sum(r["trades"] for r in stop), "stopUsdt": round(sum(r["profit_total_abs"] for r in stop), 2)}
yol = "user_data/ika-onay/kanit.json"
open(yol + ".yeni", "w").write(json.dumps(ozet))
os.chown(yol + ".yeni", 1000, 1000); os.chmod(yol + ".yeni", 0o644); os.replace(yol + ".yeni", yol)
print("Deneme bitti. Alım sayısı: %d. Toplam sonuç: %s USDT. Alıp bekleyenin sonucu: yüzde %s." % (ozet["trades"], ozet["totalUsdt"], ozet["marketPct"]))
PY
