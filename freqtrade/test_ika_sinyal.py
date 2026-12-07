"""Alım ve satış sinyalinin ve 7/24 korumaların testleri. pandas gerekir, Freqtrade gerekmez.
Çalıştırma: python3 -m unittest test_ika_sinyal -v"""
import unittest

import pandas as pd

from ika_sinyal import dususte_al, satis, korumalar

NAN = float("nan")


def tablo(**sutun):
    return pd.DataFrame(sutun)


class Alim(unittest.TestCase):
    def test_rsi_dusuk_ve_fiyat_ortalamanin_ustundeyse_alir(self):
        df = tablo(rsi=[25.0], close=[110.0], ema200=[100.0], volume=[5.0])
        self.assertEqual(list(dususte_al(df)), [True])

    def test_rsi_30_ve_ustunde_almaz(self):
        df = tablo(rsi=[30.0, 45.0], close=[110.0, 110.0], ema200=[100.0, 100.0], volume=[5.0, 5.0])
        self.assertEqual(list(dususte_al(df)), [False, False])

    def test_fiyat_ortalamanin_altindaysa_almaz(self):
        df = tablo(rsi=[20.0, 20.0], close=[99.0, 100.0], ema200=[100.0, 100.0], volume=[5.0, 5.0])
        self.assertEqual(list(dususte_al(df)), [False, False])

    def test_hacim_yoksa_almaz(self):
        df = tablo(rsi=[20.0], close=[110.0], ema200=[100.0], volume=[0.0])
        self.assertEqual(list(dususte_al(df)), [False])

    def test_okunamayan_deger_alim_sayilmaz(self):
        df = tablo(rsi=[NAN, 20.0, 20.0], close=[110.0, NAN, 110.0], ema200=[100.0, 100.0, NAN], volume=[5.0, 5.0, 5.0])
        self.assertEqual(list(dususte_al(df)), [False, False, False])


class Satis(unittest.TestCase):
    def test_rsi_70_ustunde_satar(self):
        df = tablo(rsi=[71.0, 70.0, 50.0, NAN], volume=[5.0, 5.0, 5.0, 5.0])
        self.assertEqual(list(satis(df)), [True, False, False, False])


class Koruma(unittest.TestCase):
    def test_varsayilan_korumalar_panelin_sinirlarini_tasir(self):
        k = {x["ad"]: x for x in korumalar(None)}
        self.assertEqual(k["gunluk_kayip"]["max_allowed_drawdown"], 0.02)
        self.assertEqual(k["tepeden_dusus"]["max_allowed_drawdown"], 0.10)
        self.assertTrue(k["art_arda_zarar"]["only_per_pair"])

    def test_ayar_sinirlari_degistirir(self):
        k = {x["ad"]: x for x in korumalar({"gunluk_kayip_yuzde": 1.5, "tepeden_dusus_yuzde": 6})}
        self.assertEqual(k["gunluk_kayip"]["max_allowed_drawdown"], 0.015)
        self.assertEqual(k["tepeden_dusus"]["max_allowed_drawdown"], 0.06)

    def test_bozuk_ayar_varsayilana_doner(self):
        for bozuk in ({"gunluk_kayip_yuzde": -1}, {"gunluk_kayip_yuzde": "2"}, {"gunluk_kayip_yuzde": 80}, "x"):
            k = {x["ad"]: x for x in korumalar(bozuk)}
            self.assertEqual(k["gunluk_kayip"]["max_allowed_drawdown"], 0.02)

    def test_her_koruma_freqtrade_yontemi_ve_sure_tasir(self):
        for x in korumalar(None):
            self.assertIn(x["method"], ("CooldownPeriod", "StoplossGuard", "MaxDrawdown"))
            self.assertGreater(x["stop_duration_candles"], 0)


if __name__ == "__main__":
    unittest.main()
