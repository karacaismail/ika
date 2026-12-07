"""IKA alım ve satış sinyali ile Freqtrade korumaları. Bu dosya Freqtrade'i içe aktarmaz.

Alım kuralının adı "Düşüşte al" kuralıdır. Kuralı hesap sahibi seçti.
Kural bir ders kitabı örneğidir. Kural kâr sözü vermez ve zarar ettirebilir.

Korumalar Freqtrade'in içinde çalışır. Bu yüzden panel kapalıyken de çalışır.
"""
from ika_koruma import _sayi

# Sınırlar panelin "Ayarlar" sayfasındaki başlangıç değerleridir.
VARSAYILAN = {"gunluk_kayip_yuzde": 2.0, "tepeden_dusus_yuzde": 10.0}
RSI_ALIM = 30
RSI_SATIS = 70


def dususte_al(df):
    """Alım koşulu: RSI 30'un altındadır ve fiyat 200 mumluk ortalamanın üstündedir.
    Okunamayan değer alım sayılmaz, çünkü boş değerle karşılaştırma yanlış sonuç verir."""
    return (df["rsi"] < RSI_ALIM) & (df["close"] > df["ema200"]) & (df["volume"] > 0)


def satis(df):
    """Satış koşulu: RSI 70'in üstündedir."""
    return (df["rsi"] > RSI_SATIS) & (df["volume"] > 0)


def _yuzde(ham, ad):
    """Sınırı oran olarak verir. Bozuk değer varsayılana döner."""
    d = _sayi(ham.get(ad)) if isinstance(ham, dict) else None
    if d is None or not 0 < d <= 50:
        d = VARSAYILAN[ad]
    return round(d / 100, 6)


def korumalar(ham):
    """Freqtrade'in koruma listesini verir. Mum süresi 1 saattir.
    "ad" alanı yalnız okumayı kolaylaştırır. Strateji bu alanı Freqtrade'e vermez."""
    return [
        # Satıştan sonra aynı coinde 2 saat alım yapılmaz.
        {"ad": "bekleme", "method": "CooldownPeriod", "stop_duration_candles": 2},
        # Bir coin 24 saatte 2 kez koruyucu satışla kapanırsa o coin 12 saat kilitlenir.
        {"ad": "art_arda_zarar", "method": "StoplossGuard", "lookback_period_candles": 24, "trade_limit": 2,
         "stop_duration_candles": 12, "only_per_pair": True},
        # Son 24 saatin kaybı günlük sınırı aşarsa bütün alımlar 24 saat durur.
        {"ad": "gunluk_kayip", "method": "MaxDrawdown", "lookback_period_candles": 24, "trade_limit": 1,
         "stop_duration_candles": 24, "max_allowed_drawdown": _yuzde(ham, "gunluk_kayip_yuzde")},
        # Son 7 günün tepeden düşüşü sınırı aşarsa bütün alımlar 7 gün durur.
        {"ad": "tepeden_dusus", "method": "MaxDrawdown", "lookback_period_candles": 168, "trade_limit": 1,
         "stop_duration_candles": 168, "max_allowed_drawdown": _yuzde(ham, "tepeden_dusus_yuzde")},
    ]
