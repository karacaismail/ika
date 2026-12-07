"""IKA koruma kuralları. Bu dosya Freqtrade'i içe aktarmaz, bu yüzden tek başına denenir.

Kurallar panel kapalıyken de çalışır, çünkü strateji bu dosyayı Freqtrade'in içinde çağırır.
Her kural şüphede alımı durdurur. Okunamayan sayı "sorun yok" sayılmaz.

Ayarlar Freqtrade ayar dosyasındaki "ika" bölümünden okunur. Örnek:
    "ika": {"max_coin_yuzde": 25, "coin_sinir": {"BTC": 20}, "usdt_taban": 0.98, "usdt_olcu_cifti": "USDC/USDT"}
"""
import math

# Varsayılan değerler panelin "Ayarlar" sayfasındaki başlangıç değerleridir.
VARSAYILAN = {"max_coin_yuzde": 25.0, "usdt_taban": 0.98, "usdt_olcu_cifti": "USDC/USDT"}


def _sayi(x):
    """Gerçek ve sonlu sayıyı verir. Başka her değer için None verir."""
    if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x):
        return None
    return float(x)


def ayar_oku(ham):
    """Ayar bölümünü okur. Bozuk ya da eksik değer varsayılana döner."""
    ham = ham if isinstance(ham, dict) else {}
    genel = _sayi(ham.get("max_coin_yuzde"))
    if genel is None or not 0 < genel <= 100:
        genel = VARSAYILAN["max_coin_yuzde"]
    taban = _sayi(ham.get("usdt_taban"))
    if taban is None or not 0 < taban <= 1:
        taban = VARSAYILAN["usdt_taban"]
    cift = ham.get("usdt_olcu_cifti")
    if not isinstance(cift, str) or "/" not in cift:
        cift = VARSAYILAN["usdt_olcu_cifti"]
    sinir = {}
    kaynak = ham.get("coin_sinir")
    for coin, deger in (kaynak.items() if isinstance(kaynak, dict) else []):
        d = _sayi(deger)
        # Coinin kendi sınırı genel sınırı geçemez.
        if isinstance(coin, str) and d is not None and d >= 0:
            sinir[coin.upper()] = min(d, genel)
    return {"max_coin_yuzde": genel, "coin_sinir": sinir, "usdt_taban": taban, "usdt_olcu_cifti": cift}


def coin_siniri(ayar, pair):
    """Coinin üst sınırını yüzde olarak verir. Örnek: "BTC/USDT" için 25."""
    coin = str(pair).split("/")[0].upper()
    return ayar["coin_sinir"].get(coin, ayar["max_coin_yuzde"])


def kalan_yer(ayar, pair, toplam, coindeki):
    """Coinde üst sınıra kadar kalan parayı verir. Sayı bilinmiyorsa None verir."""
    toplam, coindeki = _sayi(toplam), _sayi(coindeki)
    if toplam is None or toplam <= 0 or coindeki is None or coindeki < 0:
        return None
    return toplam * coin_siniri(ayar, pair) / 100 - coindeki


def izinli_tutar(ayar, pair, toplam, coindeki, istenen, en_az=None):
    """Alımın izinli tutarını verir. Sınırı aşan alım kalan yere kırpılır. Alım olmayacaksa 0 verir."""
    istenen, yer = _sayi(istenen), kalan_yer(ayar, pair, toplam, coindeki)
    if istenen is None or istenen <= 0 or yer is None or yer <= 0:
        return 0
    tutar = min(istenen, yer)
    alt = _sayi(en_az)
    if alt is not None and tutar < alt:
        return 0
    return tutar


def usdt_fiyati(ticker):
    """USDT'nin dolar fiyatını ölçü çiftinden hesaplar. Ölçü çifti "USDC/USDT" ise fiyat 1 / son fiyattır.
    USDC burada doların yerine kullanılır. Bu bir yaklaşımdır."""
    son = _sayi(ticker.get("last")) if isinstance(ticker, dict) else None
    if son is None or son <= 0:
        return None
    return 1 / son


def usdt_guvenli(ayar, ticker):
    """USDT fiyatı tabanın üstündeyse True verir. Okunamayan fiyat güvenli sayılmaz."""
    fiyat = usdt_fiyati(ticker)
    return fiyat is not None and fiyat >= ayar["usdt_taban"]


def alim_izni(ayar, pair, toplam, coindeki, tutar, usdt_ticker):
    """Alımdan hemen önceki son denetim. (izin, neden) verir. Neden kayda yazılır."""
    if not usdt_guvenli(ayar, usdt_ticker):
        fiyat = usdt_fiyati(usdt_ticker)
        if fiyat is None:
            return False, "USDT fiyatı okunamadı. Alım yapılmadı."
        return False, "USDT fiyatı %.3f dolar. Taban %.3f dolar. Alım yapılmadı." % (fiyat, ayar["usdt_taban"])
    yer, tutar = kalan_yer(ayar, pair, toplam, coindeki), _sayi(tutar)
    if yer is None or tutar is None:
        return False, "Bakiye okunamadı. Alım yapılmadı."
    # Yuvarlama payı: binde bir.
    if tutar > yer * 1.001:
        return False, "%s için üst sınır yüzde %g. Alım sınırı aşıyor. Alım yapılmadı." % (pair, coin_siniri(ayar, pair))
    return True, ""
