// Tık kapısı: her iş, sayfasına gelindikten sonra en çok kaç tık ister?
// Geniş ekranda sınır 1 tıktır. Telefonda sınır 2 dokunuştur. Onay penceresindeki son tık sayılmaz.
// Geniş ekranda hiçbir grup kapalı başlamaz. İş listesi "ika-envanter-ve-fark.md" belgesindeki listedir.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/binance\.vision/, r => r.abort());
  await page.routeWebSocket(/binance\.vision/, ws => ws.close());
});

const open = async (page, hash) => { await page.goto('/ika-panel.html#' + hash); await expect(page.locator('#h-ekran')).toBeVisible(); };
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await expect(page).toHaveURL(new RegExp('#' + hash + '$')); };
const DLG = '#dlg[open]';
const row = id => 'main [data-row="' + id + '"]';
// Hazırlık adımları sayılmaz. Bir olay çalıştırır. Telefonda grup önce açılır.
const runSim = async (page, label) => {
  await go(page, 'deneme');
  const b = page.getByRole('button', { name: label });
  if (!(await b.isVisible())) { const c = page.locator('main details[data-group^="sim-"]:not([open]) > summary'); while (await c.count()) await c.first().click(); }
  await b.click();
};
// Bir satış emri oluşturur. Böylece emir listesi dolar.
const makeOrder = async page => {
  await go(page, 'coin/BTC'); await page.locator('main [data-act="sell"][data-arg="BTC:half"]').click();
  await page.locator(DLG + ' [data-act="sell-go"]').click(); await expect(page.locator(DLG)).toHaveCount(0);
};

/* Her iş: ad, sayfa, isteğe bağlı hazırlık, adımlar ve beklenen sonuç.
   "genis" ve "dar" ayrı adım listesidir. Tek liste verilirse ikisi için de geçerlidir. Adım bir seçicidir. */
const JOBS = [
  // Durum
  { ad: 'şimdi yapılacak işi görmek', sayfa: 'durum', adim: [], sonuc: p => p.locator('main section.u-next .t-answer').first() },
  // Bekleyen karar sayfanın ilk kartıdır. Karara gitmek için dokunmak gerekmez.
  { ad: 'karttan karara gitmek', sayfa: 'durum', adim: [], sonuc: p => p.locator('main section.u-next[aria-labelledby="d2"] [data-act="karar"]').first() },
  { ad: 'toplam parayı görmek', sayfa: 'durum', adim: [], sonuc: p => p.getByText('Toplam para').or(p.locator('.t-big')).first() },
  { ad: 'paranın dağılımını görmek', sayfa: 'durum', genis: [], dar: ['[data-group="dagilim"] > summary'], sonuc: p => p.locator('[data-group="dagilim"] .alloc-bar') },
  { ad: 'sistemin ayrıntılarını görmek', sayfa: 'durum', genis: [], dar: ['[data-group="sistem"] > summary'], sonuc: p => p.locator('[data-group="sistem"] .t-health') },
  { ad: 'son olayları görmek', sayfa: 'durum', adim: [], sonuc: p => p.getByRole('heading', { name: 'Son olaylar' }) },
  { ad: 'bekleyen kararı Durum sayfasından vermek', sayfa: 'durum', adim: ['main section[aria-labelledby="d2"] [data-act="karar"] >> nth=-1'], sonuc: p => p.getByText('Şu an sizden beklenen karar yok.') },
  { ad: 'yeni alımı durdurmak', sayfa: 'durum', adim: ['main [data-act="acil-do"][data-arg="entry"]'], sonuc: p => p.getByText('Yeni alımı siz durdurdunuz.').first() },
  { ad: 'hepsini satmak', sayfa: 'durum', adim: ['main [data-act="acil-do"][data-arg="all"]'], sonuc: p => p.locator(DLG + ' [data-act="acil-go"]') },
  // Kararlar
  { ad: 'karar vermek', sayfa: 'kararlar', adim: ['main [data-act="karar"] >> nth=-1'], sonuc: p => p.getByText('Şu an sizden beklenen karar yok.') },
  { ad: 'süre dolmuş gibi denemek', sayfa: 'kararlar', adim: ['main [data-act="timeout"]'], sonuc: p => p.getByText('Şu an sizden beklenen karar yok.') },
  // Coinler
  { ad: 'coin listesini görmek', sayfa: 'coinler', adim: [], sonuc: p => p.locator(row('BTC')) },
  { ad: 'coinin yarısını satmak', sayfa: 'coinler', genis: [row('BTC') + ' [data-act="sell"][data-arg="BTC:half"]'], dar: [row('BTC') + ' [data-act="coin-menu"]', DLG + ' [data-act="sell"][data-arg="BTC:half"]'], sonuc: p => p.locator(DLG + ' [data-act="sell-go"][data-arg="BTC:half"]') },
  { ad: 'coinin tamamını satmak', sayfa: 'coinler', genis: [row('BTC') + ' [data-act="sell"][data-arg="BTC:full"]'], dar: [row('BTC') + ' [data-act="coin-menu"]', DLG + ' [data-act="sell"][data-arg="BTC:full"]'], sonuc: p => p.locator(DLG + ' [data-act="sell-go"][data-arg="BTC:full"]') },
  { ad: 'coinde alımı dondurmak', sayfa: 'coinler', genis: [row('ETH') + ' [data-act="lock"]'], dar: [row('ETH') + ' [data-act="coin-menu"]', DLG + ' [data-act="lock"]'], sonuc: p => p.locator('[data-toast]').getByText('ETH için alım donduruldu.') },
  { ad: 'coinin sınırını artırmak', sayfa: 'coinler', genis: [row('ETH') + ' [data-act="raise"]'], dar: [row('ETH') + ' [data-act="coin-menu"]', DLG + ' [data-act="raise"]'], sonuc: p => p.locator(DLG).getByText('üst sınırı artırılsın mı?') },
  { ad: 'coinin sınırını azaltmak', sayfa: 'coinler', genis: [row('ETH') + ' [data-act="lower"]'], dar: [row('ETH') + ' [data-act="coin-menu"]', DLG + ' [data-act="lower"]'], sonuc: p => p.locator('[data-toast]').getByText('ETH üst sınırı') },
  // Fiyat
  { ad: 'canlı fiyat grafiğini görmek', sayfa: 'fiyat', adim: [], sonuc: p => p.locator('main [data-gr-slot]') },
  { ad: 'grafikte başka coine geçmek', sayfa: 'fiyat', adim: ['main [data-act="fiyat-coin"][data-arg="ETH"]'], sonuc: p => p.locator('main [data-act="fiyat-coin"][data-arg="ETH"][aria-pressed="true"]') },
  // Geçmiş
  { ad: 'olay kaydını görmek', sayfa: 'gecmis', hazirlik: p => runSim(p, 'Binance bağlantısı koptu'), adim: [], sonuc: p => p.locator('main [data-row^="e"]').first() },
  { ad: 'emir listesini görmek', sayfa: 'gecmis', hazirlik: makeOrder, genis: [], dar: ['main [data-act="hist-tab"][data-arg="emir"]'], sonuc: p => p.locator('main [data-act="reply"]').first() },
  { ad: 'emrin beş durumunu okumak', sayfa: 'gecmis', genis: [], dar: ['main [data-act="hist-tab"][data-arg="emir"]', '[data-group="emir-durum"] > summary'], sonuc: p => p.locator('[data-group="emir-durum"]').getByText('Borsa yanıt vermedi.') },
  { ad: 'emre borsa yanıtı seçmek', sayfa: 'gecmis', hazirlik: makeOrder, genis: ['main [data-act="reply"] >> nth=0'], dar: ['main [data-act="hist-tab"][data-arg="emir"]', 'main [data-act="reply"] >> nth=0'], sonuc: p => p.locator('[data-toast].show').getByText(/^(?!Satış emri E-\d+ gönderildi)/) },
  { ad: 'olayları süzmek', sayfa: 'gecmis', adim: ['main [data-act="filter"][data-arg="Siz"]'], sonuc: p => p.locator('main [data-act="filter"][data-arg="Siz"][aria-pressed="true"]') },
  // Kurallar
  { ad: 'kural listesini görmek', sayfa: 'kurallar', adim: [], sonuc: p => p.locator(row('K04')) },
  { ad: 'karar düzeylerini ve kural sayılarını görmek', sayfa: 'kurallar', genis: [], dar: ['[data-group="duzey"] > summary'], sonuc: p => p.locator('[data-group="duzey"]').getByText(/Bu düzeyde \d+ açık kural var\./).first() },
  { ad: 'son değerlendirmeyi görmek', sayfa: 'kurallar', genis: [], dar: ['[data-group="son"] > summary'], sonuc: p => p.locator('[data-group="son"]').getByText(/kural denetledi|Henüz olay yok/) },
  { ad: 'kuralı pencerede düzenlemek', sayfa: 'kurallar', genis: [row('K04') + ' [data-act="rule-dialog"]'], dar: [row('K04') + ' [data-act="rule-menu"]', DLG + ' [data-act="rule-dialog"]'], sonuc: p => p.locator(DLG + ' [data-reditor]') },
  { ad: 'kuralı editörde açmak', sayfa: 'kurallar', genis: [row('K04') + ' [data-act="edit-visual"]'], dar: [row('K04') + ' [data-act="rule-menu"]', DLG + ' [data-act="edit-visual"]'], sonuc: p => p.locator('dialog.ed-ws[open]') },
  { ad: 'kuralı kopyalamak', sayfa: 'kurallar', genis: [row('K04') + ' [data-act="rule-copy"]'], dar: [row('K04') + ' [data-act="rule-menu"]', DLG + ' [data-act="rule-copy"]'], sonuc: p => p.locator(DLG + ' [data-reditor]') },
  { ad: 'hızlı kural eklemek', sayfa: 'kurallar', genis: [], dar: ['main a[href="#editor/yeni"]'], sonuc: p => p.getByRole('heading', { name: 'Hızlı kural ekle' }) },
  // Deneme
  { ad: 'bir olayı denemek', sayfa: 'deneme', genis: ['main [data-act="sim"] >> nth=2'], dar: ['[data-group="sim-0"] > summary', 'main [data-act="sim"] >> nth=2'], sonuc: p => p.getByRole('heading', { name: 'Son olay' }) },
  { ad: 'deneme modunu açmak', sayfa: 'deneme', adim: ['main [data-act="sim-dry"]'], sonuc: p => p.locator('main [data-act="sim-dry"][aria-checked="true"]') },
  { ad: 'kararın beş adımını görmek', sayfa: 'deneme', hazirlik: p => runSim(p, 'Binance bağlantısı koptu'), genis: [], dar: ['[data-group="iz"] > summary'], sonuc: p => p.locator('[data-group="iz"]').getByRole('heading', { name: '5. Sonuç' }) },
  { ad: 'aynı olayı yeniden iletmek', sayfa: 'deneme', hazirlik: p => runSim(p, 'Binance bağlantısı koptu'), adim: ['main [data-act="redeliver"]'], sonuc: p => p.locator('[data-toast].show').getByText(/ikinci|yeniden|daha önce|zaten/i) },
  // Rehber
  { ad: 'stratejinin beş adımını okumak', sayfa: 'rehber', genis: [], dar: ['[data-group="strateji"] > summary'], sonuc: p => p.getByRole('heading', { name: '5. Portföyün sigortası' }) },
  { ad: 'geçiş kapılarını görmek', sayfa: 'rehber', genis: [], dar: ['[data-group="gecis"] > summary'], sonuc: p => p.locator('[data-group="gecis"]').getByText('Sızıntı testi') },
  { ad: 'gerçek paraya geçişi istemek', sayfa: 'rehber', genis: ['main [data-act="live"]'], dar: ['[data-group="gecis"] > summary', 'main [data-act="live"]'], sonuc: p => p.locator('[data-toast].show').getByText(/geçiş|engel|deneme|kapı/i) },
  // Ayarlar
  { ad: 'değişmeyen kuralları okumak', sayfa: 'ayarlar', genis: [], dar: ['[data-group="sabit"] > summary'], sonuc: p => p.locator('[data-group="sabit"] li').first() },
  { ad: 'Freqtrade ayarlarını okumak', sayfa: 'ayarlar', genis: [], dar: ['[data-group="freqtrade"] > summary'], sonuc: p => p.locator('[data-group="freqtrade"] li').first() },
  { ad: 'geçiş kapılarının özetini görmek', sayfa: 'ayarlar', genis: [], dar: ['[data-group="gecis"] > summary'], sonuc: p => p.locator('[data-group="gecis"]').getByText(/\d+ kapıdan \d+ tanesi geçildi\./) },
];

for (const j of JOBS) {
  test('tık kapısı: ' + j.ad, async ({ page }) => {
    const wide = page.viewportSize().width >= 1024, steps = j.adim || (wide ? j.genis : j.dar), limit = wide ? 1 : 2;
    expect(steps.length, 'bu iş ' + steps.length + ' tık istiyor').toBeLessThanOrEqual(limit);
    await open(page, 'durum');
    if (j.hazirlik) await j.hazirlik(page);
    await go(page, j.sayfa);
    for (const s of steps) await page.locator(s).click({ timeout: 4000 });
    await expect(j.sonuc(page)).toBeVisible({ timeout: 4000 });
  });
}

test('geniş ekranda hiçbir grup kapalı başlamaz', async ({ page }) => {
  test.skip(page.viewportSize().width < 1024, 'Telefonda gruplar kapalı başlar.');
  await open(page, 'durum');
  for (const h of ['durum', 'kararlar', 'coinler', 'fiyat', 'kurallar', 'gecmis', 'deneme', 'rehber', 'ayarlar']) {
    await go(page, h);
    expect(await page.locator('main details:not([open])').count(), h + ' sayfasında kapalı grup var').toBe(0);
  }
});

test('geniş ekranda menü Fiyat sayfasını gösterir', async ({ page }) => {
  test.skip(page.viewportSize().width < 1024, 'Telefonda Fiyat sayfası "Diğer" listesindedir.');
  await open(page, 'durum');
  await page.locator('[data-tabs] a[href="#fiyat"]').click();
  await expect(page.locator('#h-ekran')).toHaveText('Fiyat');
});
