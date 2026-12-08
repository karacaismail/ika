"""Karşılaştırma için aday alım kuralları. Bu dosya yalnız geçmiş denemede kullanılır.

Canlı bot bu dosyayı okumaz. Dosya "user_data/deneme-strateji" klasöründe durur.
Her aday IKA stratejisinin korumalarını, koruyucu satışını ve tutar sınırını aynen kullanır.
Adaylar ders kitabı kurallarıdır. Hiçbiri kâr sözü vermez. Sayılar geçmişe göre ayarlanmadı.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "strategies"))

import talib.abstract as ta  # noqa: E402

from IkaStrateji import IkaStrateji  # noqa: E402

GUN = 24  # Bir günde 24 saatlik mum vardır.


class _Aday(IkaStrateji):
    """Ortak taban. Bütün adaylar aynı sayıda ön mum ister. Böylece deneme aynı gün başlar."""
    startup_candle_count = 200 * GUN + 10

    def populate_indicators(self, dataframe, metadata):
        df = super().populate_indicators(dataframe, metadata)
        df["ema50"] = ta.EMA(df, timeperiod=50)
        df["ema200g"] = ta.EMA(df, timeperiod=200 * GUN)
        df["tepe20"] = df["high"].rolling(20 * GUN).max().shift(1)
        df["dip10"] = df["low"].rolling(10 * GUN).min().shift(1)
        bb = ta.BBANDS(df, timeperiod=20, nbdevup=2.0, nbdevdn=2.0)
        df["bb_alt"], df["bb_orta"] = bb["lowerband"], bb["middleband"]
        return df

    def _al(self, df):
        raise NotImplementedError

    def _sat(self, df):
        raise NotImplementedError

    def populate_entry_trend(self, dataframe, metadata):
        dataframe["enter_long"] = 0
        dataframe.loc[self._al(dataframe) & (dataframe["volume"] > 0), ["enter_long", "enter_tag"]] = (1, self.__class__.__name__)
        return dataframe

    def populate_exit_trend(self, dataframe, metadata):
        dataframe["exit_long"] = 0
        dataframe.loc[self._sat(dataframe) & (dataframe["volume"] > 0), ["exit_long", "exit_tag"]] = (1, "kural")
        return dataframe


class A0Mevcut(_Aday):
    """Şimdiki kural. RSI 30'un altındayken ve fiyat 200 saatlik ortalamanın üstündeyken alır."""
    def _al(self, df):
        return (df["rsi"] < 30) & (df["close"] > df["ema200"])

    def _sat(self, df):
        return df["rsi"] > 70


class A1TrendKesisim(_Aday):
    """Trend takibi. 50 saatlik ortalama 200 saatlik ortalamayı yukarı kesince alır, aşağı kesince satar."""
    def _al(self, df):
        return (df["ema50"] > df["ema200"]) & (df["ema50"].shift(1) <= df["ema200"].shift(1))

    def _sat(self, df):
        return df["ema50"] < df["ema200"]


class A2Kirilim(_Aday):
    """Kırılım. Fiyat son 20 günün tepesini geçince alır. Fiyat son 10 günün dibinin altına inince satar."""
    def _al(self, df):
        return df["close"] > df["tepe20"]

    def _sat(self, df):
        return df["close"] < df["dip10"]


class A3BantDonus(_Aday):
    """Banttan dönüş. Fiyat alt bandın altına inince ve 200 saatlik ortalamanın üstündeyken alır. Orta bantta satar."""
    def _al(self, df):
        return (df["close"] < df["bb_alt"]) & (df["close"] > df["ema200"])

    def _sat(self, df):
        return df["close"] > df["bb_orta"]


class A4UzunTrendDusus(_Aday):
    """Uzun trendde düşüş. Fiyat 200 günlük ortalamanın üstündeyken ve RSI 35'in altındayken alır.
    RSI 70'i geçince ya da fiyat 200 günlük ortalamanın altına inince satar."""
    def _al(self, df):
        return (df["rsi"] < 35) & (df["close"] > df["ema200g"])

    def _sat(self, df):
        return (df["rsi"] > 70) | (df["close"] < df["ema200g"])


class A5UzunTrend(_Aday):
    """Uzun trend. Fiyat 200 günlük ortalamanın üstüne çıkınca alır, altına inince satar."""
    def _al(self, df):
        return (df["close"] > df["ema200g"]) & (df["close"].shift(1) <= df["ema200g"].shift(1))

    def _sat(self, df):
        return df["close"] < df["ema200g"]
