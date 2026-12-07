"""Koruma kurallarının testleri. Freqtrade gerekmez.
Çalıştırma: python3 -m unittest test_ika_koruma -v"""
import unittest
from ika_koruma import ayar_oku, izinli_tutar, usdt_fiyati, usdt_guvenli, alim_izni


class Ayar(unittest.TestCase):
    def test_bos_ayar_varsayilan_degerleri_verir(self):
        a = ayar_oku(None)
        self.assertEqual(a["max_coin_yuzde"], 25)
        self.assertEqual(a["usdt_taban"], 0.98)
        self.assertEqual(a["usdt_olcu_cifti"], "USDC/USDT")

    def test_bozuk_deger_varsayilana_doner(self):
        a = ayar_oku({"max_coin_yuzde": "çok", "usdt_taban": -1, "coin_sinir": {"BTC": 10, "ETH": "x"}})
        self.assertEqual(a["max_coin_yuzde"], 25)
        self.assertEqual(a["usdt_taban"], 0.98)
        self.assertEqual(a["coin_sinir"], {"BTC": 10.0})

    def test_coinin_kendi_siniri_genel_siniri_gecemez(self):
        a = ayar_oku({"max_coin_yuzde": 20, "coin_sinir": {"BTC": 50}})
        self.assertEqual(a["coin_sinir"]["BTC"], 20)


class Tutar(unittest.TestCase):
    A = ayar_oku({"max_coin_yuzde": 25})

    def test_sinirin_altindaki_alim_degismez(self):
        self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=100, coindeki=0, istenen=10, en_az=5), 10)

    def test_siniri_asan_alim_kalan_yere_kirpilir(self):
        self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=100, coindeki=20, istenen=10, en_az=5), 5)

    def test_kalan_yer_en_az_tutardan_kucukse_alim_yapilmaz(self):
        self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=100, coindeki=22, istenen=10, en_az=5), 0)

    def test_sinir_doluysa_alim_yapilmaz(self):
        self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=100, coindeki=25, istenen=10, en_az=5), 0)

    def test_coinin_kendi_siniri_kullanilir(self):
        a = ayar_oku({"max_coin_yuzde": 25, "coin_sinir": {"ETH": 10}})
        self.assertEqual(izinli_tutar(a, "ETH/USDT", toplam=100, coindeki=0, istenen=20, en_az=5), 10)
        self.assertEqual(izinli_tutar(a, "BTC/USDT", toplam=100, coindeki=0, istenen=20, en_az=5), 20)

    def test_bilinmeyen_sayi_alimi_durdurur(self):
        for kotu in (None, float("nan"), 0, -5):
            self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=kotu, coindeki=0, istenen=10, en_az=5), 0)
        self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=100, coindeki=None, istenen=10, en_az=5), 0)
        self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=100, coindeki=0, istenen=float("nan"), en_az=5), 0)

    def test_en_az_tutar_bilinmiyorsa_kirpilan_alim_yine_yapilir(self):
        self.assertEqual(izinli_tutar(self.A, "BTC/USDT", toplam=100, coindeki=20, istenen=10, en_az=None), 5)


class Usdt(unittest.TestCase):
    A = ayar_oku(None)

    def test_fiyat_olcu_ciftinden_hesaplanir(self):
        self.assertAlmostEqual(usdt_fiyati({"last": 1.0}), 1.0)
        self.assertAlmostEqual(usdt_fiyati({"last": 1.05}), 1 / 1.05)

    def test_okunamayan_fiyat_bilinmiyor_sayilir(self):
        for t in (None, {}, {"last": None}, {"last": 0}, {"last": float("nan")}, {"last": "1"}):
            self.assertIsNone(usdt_fiyati(t))

    def test_taban_ustundeki_fiyat_guvenlidir(self):
        self.assertTrue(usdt_guvenli(self.A, {"last": 1.0}))
        self.assertTrue(usdt_guvenli(self.A, {"last": 1.02}))

    def test_tabanin_altindaki_fiyat_guvenli_degildir(self):
        self.assertFalse(usdt_guvenli(self.A, {"last": 1.03}))

    def test_okunamayan_fiyat_guvenli_sayilmaz(self):
        self.assertFalse(usdt_guvenli(self.A, None))


class Izin(unittest.TestCase):
    A = ayar_oku({"max_coin_yuzde": 25})

    def test_her_sey_uygunsa_alim_olur(self):
        ok, neden = alim_izni(self.A, "BTC/USDT", toplam=100, coindeki=0, tutar=10, usdt_ticker={"last": 1.0})
        self.assertTrue(ok)
        self.assertEqual(neden, "")

    def test_usdt_dusukse_alim_olmaz_ve_neden_yazilir(self):
        ok, neden = alim_izni(self.A, "BTC/USDT", toplam=100, coindeki=0, tutar=10, usdt_ticker={"last": 1.05})
        self.assertFalse(ok)
        self.assertIn("USDT", neden)

    def test_son_anda_siniri_asan_alim_olmaz(self):
        ok, neden = alim_izni(self.A, "BTC/USDT", toplam=100, coindeki=20, tutar=10, usdt_ticker={"last": 1.0})
        self.assertFalse(ok)
        self.assertIn("üst sınır", neden)


if __name__ == "__main__":
    unittest.main()
