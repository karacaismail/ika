"""IKA stratejisi. Bu dosya Freqtrade'in "user_data/strategies" klasörüne konur.
"ika_koruma.py" dosyası da aynı klasöre konur.

"ika_sinyal.py" dosyası da aynı klasöre konur.

Alım kuralı "Düşüşte al" kuralıdır. Kuralı hesap sahibi seçti. Kural kâr sözü vermez.
Korumalar Freqtrade'in içinde çalışır. Bu yüzden panel kapalıyken de çalışır.

Bu dosya gerçek parayla henüz denenmedi.
"""
import logging

import talib.abstract as ta

from freqtrade.persistence import Trade
from freqtrade.strategy import IStrategy

from ika_koruma import alim_izni, ayar_oku, izinli_tutar
from ika_sinyal import dususte_al, korumalar, satis

log = logging.getLogger(__name__)


class IkaStrateji(IStrategy):
    INTERFACE_VERSION = 3
    can_short = False
    timeframe = "1h"
    # Koruyucu satış mesafesi. Panelin "En büyük koruyucu satış mesafesi" ayarıyla aynıdır.
    stoploss = -0.08
    # Koruyucu satış emri borsada durur. Böylece Freqtrade kapalıyken de emir çalışır.
    order_types = {"entry": "limit", "exit": "limit", "stoploss": "market", "stoploss_on_exchange": True}
    # Kâr hedefiyle kendiliğinden satış kapalıdır.
    minimal_roi = {"0": 100}
    # 200 mumluk ortalama için önce 200 mum gerekir.
    startup_candle_count = 210
    use_exit_signal = True

    @property
    def protections(self):
        """7/24 korumalar. Freqtrade bu listeyi kendi içinde uygular."""
        return [{k: v for k, v in x.items() if k != "ad"} for x in korumalar(self.config.get("ika"))]

    def _ayar(self):
        return ayar_oku(self.config.get("ika"))

    def _para(self, pair):
        """Botun toplam parasını ve bu coindeki açık parayı verir. Okunamazsa None verir."""
        try:
            toplam = self.wallets.get_total_stake_amount()
            coindeki = sum(t.stake_amount for t in Trade.get_trades_proxy(pair=pair, is_open=True))
            return toplam, coindeki
        except Exception:  # Bakiye okunamazsa alım yapılmaz.
            log.exception("IKA: bakiye okunamadı.")
            return None, None

    def _usdt(self, ayar):
        try:
            return self.dp.ticker(ayar["usdt_olcu_cifti"])
        except Exception:  # Fiyat okunamazsa alım yapılmaz.
            log.exception("IKA: USDT fiyatı okunamadı.")
            return None

    def populate_indicators(self, dataframe, metadata):
        dataframe["rsi"] = ta.RSI(dataframe, timeperiod=14)
        dataframe["ema200"] = ta.EMA(dataframe, timeperiod=200)
        return dataframe

    def populate_entry_trend(self, dataframe, metadata):
        dataframe["enter_long"] = 0
        dataframe.loc[dususte_al(dataframe), ["enter_long", "enter_tag"]] = (1, "dususte_al")
        return dataframe

    def populate_exit_trend(self, dataframe, metadata):
        dataframe["exit_long"] = 0
        dataframe.loc[satis(dataframe), ["exit_long", "exit_tag"]] = (1, "rsi_yuksek")
        return dataframe

    def custom_stake_amount(self, pair, current_time, current_rate, proposed_stake, min_stake, max_stake,
                            leverage, entry_tag, side, **kwargs):
        """Kural 1: coin üst sınırını aşan alım kalan yere kırpılır. 0 dönerse Freqtrade alım yapmaz."""
        toplam, coindeki = self._para(pair)
        tutar = izinli_tutar(self._ayar(), pair, toplam, coindeki, proposed_stake, min_stake)
        if tutar != proposed_stake:
            log.info("IKA: %s alımı %s yerine %s oldu. Neden: coin üst sınırı.", pair, proposed_stake, tutar)
        return tutar

    def confirm_trade_entry(self, pair, order_type, amount, rate, time_in_force, current_time, entry_tag,
                            side, **kwargs):
        """Kural 1 ve 2: emir gitmeden hemen önce üst sınır ve USDT fiyatı yeniden denetlenir."""
        ayar = self._ayar()
        toplam, coindeki = self._para(pair)
        izin, neden = alim_izni(ayar, pair, toplam, coindeki, amount * rate, self._usdt(ayar))
        if not izin:
            log.warning("IKA: %s", neden)
        return izin
