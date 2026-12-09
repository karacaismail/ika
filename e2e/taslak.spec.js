// IKA paneli: yerleşim, klavye, fare ve bütün işler. Veri örnektir. Borsa bağlantısı kapatılır.
import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const SCREENS = ['durum', 'kararlar', 'coinler', 'coin/BTC', 'fiyat', 'kurallar', 'kural/K04', 'editor/yeni', 'diger', 'gecmis', 'ayarlar', 'rehber', 'deneme', 'baglanti'];

test.beforeEach(async ({ page }) => {
  // Grafik herkese açık Binance verisini ister. Test bu isteği kapatır. Böylece sonuç ağa bağlı olmaz.
  await page.route(/binance\.vision/, r => r.abort());
  await page.routeWebSocket(/binance\.vision/, ws => ws.close());
});
const open = async (page, hash) => { await page.goto('/ika-panel.html#' + hash); await expect(page.locator('#h-ekran')).toBeVisible(); };
// Sayfa yeniden yüklenmez. Örnekteki durum korunur.
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await expect(page).toHaveURL(new RegExp('#' + hash + '$')); };
// Odaktaki öğenin görünümü, aynı öğenin odaksız görünümüyle karşılaştırılır. Odakla gelen çevre çizgisi hatadır.
const focusInfo = page => page.evaluate(() => {
  const a = document.activeElement, pick = () => { const cs = getComputedStyle(a); return { outline: cs.outlineStyle, ring: cs.boxShadow, deco: cs.textDecorationLine, bg: cs.backgroundColor }; };
  const on = pick(); a.blur(); const off = pick(); a.focus();
  return { tag: a.tagName, act: a.dataset.act || '', on, off };
});
// Safari Tab tuşuyla yalnız form alanlarına gider. Bütün düğmeler için Option ve Tab birlikte basılır.
const tabKey = browserName => browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
// Telefonda grup kapalıdır ve açılır. Geniş ekranda aynı grup açık bir bölüm olabilir. İkisinde de içerik görünür olur.
const reveal = async (page, group) => {
  const g = page.locator('[data-group="' + group + '"]');
  if (await g.evaluate(e => e.tagName === 'DETAILS' && !e.open)) await g.locator('> summary').click();
  return g;
};
// Liste satırı: telefonda kart, geniş ekranda tablo satırıdır. İkisi de "data-row" taşır.
const ROW = 'main [data-row]';
// Sayfadaki bütün kapalı grupları açar. Her tıklamadan sonra liste yeniden okunur.
// Telefonda emirler ayrı sekmededir. Geniş ekranda emirler aynı sayfadadır ve sekme yoktur.
const ordersTab = async page => { await expect(page.locator('#h-ekran')).toHaveText('Geçmiş'); const b = page.locator('main [data-act="hist-tab"][data-arg="emir"]'); if (await b.count()) await b.click(); };
// Emir satırının adı emir numarasıdır. Örneğin "E-101". Olay satırı "e" ile başlar.
const ORDER_ROW = page => page.locator('main [data-row^="E-"]').first();
const openAll = async page => { const c = page.locator('main details:not([open]) > summary'); while (await c.count()) await c.first().click(); };

for (const h of SCREENS) {
  test('ekran yana taşmaz ve yazı en az 14 px: ' + h, async ({ page }) => {
    await open(page, h);
    const r = await page.evaluate(() => {
      const els = [...document.querySelectorAll('body *')].filter(e => e.offsetParent !== null && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
      return { over: document.documentElement.scrollWidth - innerWidth, min: Math.min(...els.map(e => parseFloat(getComputedStyle(e).fontSize))) };
    });
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.min).toBeGreaterThanOrEqual(14);
  });
}

test('klavye odağı görünür ama çevreleyen halka yoktur', async ({ page, browserName }) => {
  await open(page, 'durum');
  await page.keyboard.press(tabKey(browserName));
  await expect(page.locator('html')).toHaveClass(/kbd/);
  for (let i = 0; i < 6; i++) {
    const f = await focusInfo(page);
    expect(f.tag, 'odak sayfada kayboldu').not.toBe('BODY');
    expect(f.on.outline).toBe('none');
    expect(f.on.ring, f.act + ' odakta çevre çizgisi aldı').toBe(f.off.ring);
    // Gösterge: alt çizgi ya da zemin tonu. Görünmez odak hatadır.
    expect(f.on.deco.includes('underline') || f.on.bg !== f.off.bg, f.act + ' odağı görünmüyor').toBe(true);
    await page.keyboard.press(tabKey(browserName));
  }
  // Fare ya da dokunma görünür odak modunu kapatır.
  await page.mouse.click(5, 5);
  await expect(page.locator('html')).not.toHaveClass(/kbd/);
});

test('acil durdur: oklar seçimi taşır, Escape kapatır, odak düğmeye döner', async ({ page }) => {
  await open(page, 'durum');
  await page.locator('[data-act="acil"]').focus();
  await page.keyboard.press('Enter');
  const dlg = page.locator('#dlg');
  await expect(dlg).toBeVisible();
  await expect(page.locator('#dlg [aria-checked="true"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#dlg [data-arg="all"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#dlg [data-arg="all"]')).toContainText(/Satılacak toplam [\d.,]+ USDT\. Tahmini komisyon/);
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(page.locator('[data-act="acil"]')).toBeFocused();
});

test('coin satışı: önizleme, emir, odak ve borsa yanıtı', async ({ page }) => {
  await open(page, 'coin/BTC');
  await page.getByRole('button', { name: 'Yarısını sat' }).click();
  await expect(page.locator('#dlg-title')).toContainText('yarısı satılsın mı');
  await expect(page.locator('#dlg')).toContainText('Tahmini komisyon');
  await page.getByRole('button', { name: 'Satış emrini gönder' }).click();
  await expect(page.locator('[data-toast]')).toContainText('Satış emri');
  await expect(page.getByRole('button', { name: 'Yarısını sat' })).toBeDisabled();
  // Satış düğmesi kapandı. Odak sayfada kaybolmaz, başlığa gider.
  await expect(page.locator('#h-ekran')).toBeFocused();
  if (!(await isWide(page))) await page.getByRole('link', { name: /Diğer/ }).first().click();
  await page.getByRole('link', { name: /Geçmiş/ }).first().click();
  await ordersTab(page);
  const order = ORDER_ROW(page);
  await expect(order).toContainText('Açık');
  await order.getByRole('button', { name: 'Tamamlandı' }).click();
  await expect(order.getByRole('button', { name: 'Tamamlandı' })).toHaveCount(0);
  await expect(order).toContainText('Tamamlandı');
  await expect(page.locator('#h-ekran')).toBeFocused();
});

test('üst sınır: azaltma hemen olur, artırma kurallara sorulur ve son onaya gider', async ({ page }) => {
  await open(page, 'coin/ETH');
  await page.locator('[data-act="lower"]').click();
  await expect(page.locator('[data-toast]')).toContainText('ETH üst sınırı yüzde 18 oldu.');
  await expect(page.locator('#ca-down')).toContainText('yüzde 16');
  await expect(page.locator('[data-act="lower"]')).toBeFocused();
  const raise = page.locator('[data-act="raise"]');
  await raise.click();
  await expect(page.locator('#dlg')).toContainText('Kurallar izin veriyor');
  await page.getByRole('button', { name: 'Vazgeç' }).click();
  await expect(raise).toBeFocused();
  await raise.click();
  await page.getByRole('button', { name: 'Son onaya gönder' }).click();
  await expect(page).toHaveURL(/#kararlar$/);
  await expect(page.locator('main')).toContainText('Ethereum üst sınırı');
});

test('üst sınırı sınırda olan coinde artırma kapalıdır', async ({ page }) => {
  await open(page, 'coin/BTC');
  await expect(page.locator('[data-act="raise"]')).toBeDisabled();
});

test('alımı dondurma: neden yazılır, odak yeni düğmeye geçer, sorun varken açılmaz', async ({ page }) => {
  await open(page, 'coin/SOL');
  await page.locator('[data-act="lock"]').click();
  await expect(page.locator('[data-toast]')).toContainText('donduruldu');
  await expect(page.locator('#ca-izin + p')).toContainText('Alımı siz dondurdunuz.');
  await expect(page.locator('[data-act="unlock"]')).toBeFocused();
  // Örnekte Freqtrade sorunu var. Riski artıran iş sorun çözülmeden yapılmaz.
  await page.locator('[data-act="unlock"]').click();
  await expect(page.locator('[data-toast]')).toContainText('Önce şu sorun çözülmeli');
});

test('yeni alımı açmak da sorun varken engellenir', async ({ page }) => {
  await open(page, 'durum');
  await page.locator('[data-act="acil"]').click();
  await page.locator('#dlg[open] [data-act="acil-ok"]').click();
  await page.getByRole('button', { name: 'Yeni alımı aç' }).click();
  await expect(page.locator('[data-toast]')).toContainText('Önce şu sorun çözülmeli');
});

test('IKA durunca yeniden başlatma sorusu Kararlar bölümüne gelir', async ({ page }) => {
  await open(page, 'durum');
  // "Hepsini sat" her coini satar ve IKA'yı durdurur.
  await page.locator('[data-act="acil"]').click();
  await page.locator('#dlg [data-arg="all"]').click();
  await page.locator('#dlg[open] [data-act="acil-ok"]').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await go(page, 'durum');
  const again = page.getByRole('button', { name: 'Yeniden başlatmayı iste' });
  await expect(again).toBeVisible();
  // Motor durmuşken "Motoru durdur" seçilemez. Nedeni yazılır.
  await page.locator('[data-act="acil"]').click();
  await expect(page.locator('#dlg [data-arg="engine"]')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('#dlg [data-arg="engine"]')).toContainText('IKA zaten durmuş');
  await page.getByRole('button', { name: 'Vazgeç' }).click();
  await again.click();
  await expect(page).toHaveURL(/#kararlar$/);
  await expect(page.locator('main')).toContainText('IKA yeniden başlatılsın mı?');
  // İkinci istek aynı soruyu ikinci kez eklemez.
  await go(page, 'durum');
  await page.getByRole('button', { name: 'Yeniden başlatmayı iste' }).click();
  await expect(page).toHaveURL(/#kararlar$/);
  await expect(page.locator('main').getByText('IKA yeniden başlatılsın mı?')).toHaveCount(1);
});

test('karar: süre dolmuş gibi denenir', async ({ page }) => {
  await open(page, 'kararlar');
  await page.locator('[data-act="timeout"]').first().click();
  await expect(page.locator('[data-toast]')).toContainText('Süre doldu');
  await expect(page.locator('#h-ekran')).toBeFocused();
});

test('ayarlar: değiştir, incele, kaydet; başlangıç değerleri forma gelir', async ({ page }) => {
  await open(page, 'ayarlar');
  await openAll(page);
  const inp = page.locator('#p-maxCoin');
  await inp.fill('24');
  await inp.press('Tab');
  await expect(page.locator('[data-savebar]')).toContainText('1 ayar değişti.');
  await page.getByRole('button', { name: 'Değişikliği incele' }).click();
  await expect(page.locator('#dlg-title')).toHaveText('Değişikliği inceleyin');
  // Sınırı düşürmek riski azaltır. Pencere etkiyi yazar ve düğme "Uygula" olur.
  await expect(page.locator('#dlg table')).toContainText('Riski azaltır.');
  await page.getByRole('button', { name: 'Uygula' }).click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('[data-savebar]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Başlangıç değerlerini forma yükle' }).click();
  await expect(page.locator('[data-toast]')).toContainText('Başlangıç değerleri');
  await expect(page.locator('#p-maxCoin')).toHaveValue('25');
  await expect(page.locator('[data-savebar]')).toContainText('1 ayar değişti.');
});

test('pencereli düzenleyici: düzey değişir ve kayıt son onaya gider', async ({ page }) => {
  await open(page, 'kural/K04');
  await page.getByRole('button', { name: 'Pencerede düzenle' }).click();
  await expect(page.locator('#dlg-title')).toContainText('K04');
  const radio = page.locator('#dlg [data-act="r-level"][aria-checked="true"]');
  await radio.focus();
  await page.keyboard.press('ArrowDown');
  await page.locator('#dlg [data-act="r-save"]').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('[data-toast]')).toContainText('son onayınızı bekliyor');
  await expect(page).toHaveURL(/#kararlar$/);
});

test('kural kopyası pencerede açılır', async ({ page }) => {
  await open(page, 'kural/K04');
  const copy = page.getByRole('button', { name: 'Kopyasını oluştur' });
  await copy.click();
  await expect(page.locator('#dlg-title')).toContainText('Yeni kural');
  await page.keyboard.press('Escape');
  await expect(copy).toBeFocused();
});

test('görsel editör: "Örnekte dene" akışın beş adımını gösterir', async ({ page }) => {
  await open(page, 'kural/K04');
  await page.getByRole('button', { name: 'Editörde düzenle' }).click();
  await expect(page.locator('.ed-ws')).toBeVisible();
  const handle = page.locator('.ed-sheet-handle');
  if (await handle.isVisible() && (await handle.getAttribute('aria-expanded')) === 'false') await handle.click();
  await page.locator('.ed-outline-item[data-id="akis"]').click();
  await expect(page.locator('.ed-flow > li')).toHaveCount(5);
  await expect(page.locator('.ed-flow-sum')).toContainText('Önce');
});

test('deneme: olay çalışır, kuralların sonucu görünür, örnek baştan başlar', async ({ page }) => {
  await open(page, 'deneme');
  await reveal(page, 'sim-0');
  await page.locator('[data-act="sim"]').first().click();
  await expect(page.locator('[data-toast]')).not.toBeEmpty();
  await expect(page.locator('#dn2')).toHaveText('Son olay');
  await expect(await reveal(page, 'iz')).toContainText(/seçildi\.|sağlanmadı\./);
  await page.getByRole('button', { name: 'Örneği baştan başlat' }).click();
  await expect(page.locator('[data-toast]')).toContainText('Örnek baştan başladı.');
  await expect(page.locator('main')).toContainText('Freqtrade sessiz.');
  await open(page, 'kararlar');
  await expect(page.getByRole('button', { name: /Bekleyen \(1\)/ })).toBeVisible();
});

test('geçmiş: kayıt süzülür ve dosya olarak indirilir', async ({ page }) => {
  await open(page, 'gecmis');
  const rows = page.locator(ROW);
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'IKA', exact: true }).click();
  await expect(rows).toHaveCount(1);
  // Telefonda kart cümle yazar. Tabloda "Yapan" sütunu tek söz yazar.
  await expect(rows.first()).toContainText(page.viewportSize().width >= 1024 ? 'IKA' : 'Bu işi IKA yaptı.');
  await page.getByRole('button', { name: 'Siz', exact: true }).click();
  await expect(page.locator('main')).toContainText('Bu süzgeçte kayıt yok.');
  await page.getByRole('button', { name: 'Hepsi', exact: true }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Kaydı tablo dosyası olarak indir' }).click()]);
  expect(dl.suggestedFilename()).toBe('ika-olaylar.csv');
  const body = require('node:fs').readFileSync(await dl.path(), 'utf8');
  expect(body.split('\r\n')[0]).toBe('\ufeffSıra;Saat;Kural;Olay;Yapan');
});

test('rehber: her karar düzeyindeki kural sayısı yazılır', async ({ page }) => {
  await open(page, 'rehber');
  await expect(await reveal(page, 'duzey')).toContainText(/Bu düzeyde \d+ açık kural var\./);
});

test('rehber: gerçek paraya geçiş isteği engellenir', async ({ page }) => {
  await open(page, 'rehber');
  await reveal(page, 'gecis');
  await page.getByRole('button', { name: 'Gerçek paraya geçişi iste' }).click();
  await expect(page.locator('[data-toast]')).toHaveText('Engel: bu istek kesin yasak.');
});

test('fare: satırın üstüne gelince zemin değişir', async ({ page, hasTouch }) => {
  test.skip(hasTouch, 'Dokunmatik profilde üstüne gelme yoktur');
  await open(page, 'coinler');
  const row = page.locator('main .u-cell-link, main .t-row').first();
  const before = await row.evaluate(e => getComputedStyle(e).backgroundColor);
  await row.hover();
  await expect.poll(() => row.evaluate(e => getComputedStyle(e).backgroundColor)).not.toBe(before);
});

test('denetim çalışır: odakta çevre çizgisi eklenirse test bunu yakalar', async ({ page, browserName }) => {
  await open(page, 'durum');
  await page.addStyleTag({ content: 'html.kbd :focus-visible { box-shadow: 0 0 0 3px red !important; }' });
  await page.keyboard.press(tabKey(browserName));
  const f = await focusInfo(page);
  expect(f.on.ring).not.toBe(f.off.ring);
});

/* ---------- Bugünkü panelden taşınan bilgiler ---------- */
test('durum: sistemin yedi parçası görünür, para Özet sayfasında ve dağılım Coinler sayfasındadır', async ({ page }) => {
  await open(page, 'ozet');
  await expect(page.locator('main')).toContainText('Açık işlemlerin olası kaybı');
  await go(page, 'coinler');
  const alloc = await reveal(page, 'dagilim');
  await expect(alloc.locator('.coin-symbol').first()).toBeVisible();
  await expect(alloc).toContainText('Nakit (USDT)');
  await expect(alloc).toContainText('Üst sınır');
  await go(page, 'durum');
  // Para ve olaylar bu sayfada yinelenmez. Sayfa okuru Özet sayfasına gönderir.
  await expect(page.locator('main .t-big')).toHaveCount(0);
  await expect(page.locator('main').getByRole('link', { name: 'Özet sayfasını aç' })).toHaveAttribute('href', '#ozet');
  const sysBox = await reveal(page, 'sistem');
  const sys = sysBox.locator('li');
  await expect(sys).toHaveCount(7);
  await expect(sysBox).toContainText('Fiyat verisi');
  // Örnekte Freqtrade yanıt vermiyor. Öteki parçalarda sorun yok.
  await expect(sys.first().locator('[role="img"]')).toHaveAttribute('aria-label', 'Sorun var');
  await expect(sys.nth(1).locator('[role="img"]')).toHaveAttribute('aria-label', 'Sorun yok');
  // Bekleyen kararın başlığı Durum ekranında yazılır.
  await expect(page.locator('section[aria-labelledby="d2"] h3').first()).toHaveText('Freqtrade yeniden başlatılsın mı?');
  await expect(page.locator('#d4')).toHaveCount(0);
});

test('kararlar: seçeneğin türü, karar saati ve güvenli seçenek yazılır', async ({ page }) => {
  await open(page, 'kararlar');
  const q = page.locator('main section.t-block').first();
  await expect(q).toContainText('“Bekle” seçeneği güvenlidir. “Yeniden başlat” seçeneği riski artırır.');
  await expect(q).toContainText(/Saat \d/);
  await expect(q.locator('.opt-not')).toHaveCount(0);
  await expect(q).toContainText('Süre dolarsa IKA');
  await page.locator('[data-act="timeout"]').first().click();
  await page.getByRole('button', { name: /^Verilen/ }).click();
  await expect(page.locator(ROW).first()).toContainText(/Kural K\d+\./);
});

test('coinler: her coinin simgesi, durumu, üst sınırı ve sayısı görünür', async ({ page }) => {
  await open(page, 'coinler');
  const rows = page.locator(ROW);
  const n = await rows.count();
  expect(n).toBeGreaterThan(3);
  await expect(rows.locator('.coin-symbol')).toHaveCount(n);
  await expect(page.locator('main')).toContainText(/coin var\. En çok \d+ coin olabilir\./);
  await expect(page.locator('main')).toContainText(/Üst sınır/);
  await expect(rows.first()).toContainText(/yüzde \d+/i);
  await open(page, 'coin/BTC');
  await expect(page.locator('h1 .coin-symbol, .t-coin-head .coin-symbol').first()).toBeVisible();
});

test('kurallar: liste olayı ve durumu söyler, kural sayfası olayı ve süreyi yazar', async ({ page }) => {
  await open(page, 'kurallar');
  await expect(page.locator('main')).toContainText(/Kural sürümü \d+\./);
  await expect(page.locator('main')).toContainText(/IKA ne yapar|Olay ve koşul/);
  await expect(page.locator(ROW).first()).toContainText(/K\d+/);
  await open(page, 'kural/K15');
  await expect(page.locator('main')).toContainText('Hangi olayda çalışır?');
  await expect(page.locator('main')).toContainText('Bu kural kilitlidir.');
  await open(page, 'kural/K12');
  await expect(page.locator('main')).toContainText('Karar süresi 240 dakika.');
});

test('kurallar tarayıcıda saklanır: değişiklik yeniden yüklemede kalır, baştan başlatınca silinir', async ({ page }) => {
  await open(page, 'kural/K04');
  const level = page.locator('section[aria-labelledby="k1"] p').first();
  const before = await level.innerText();
  await page.getByRole('button', { name: 'Pencerede düzenle' }).click();
  await page.locator('#dlg [data-act="r-level"][aria-checked="true"]').focus();
  await page.keyboard.press('ArrowUp');
  await page.locator('#dlg [data-act="r-save"]').click();
  await expect(page.locator('[data-toast]')).toContainText('hemen uygulandı');
  const after = await level.innerText();
  expect(after).not.toBe(before);
  await page.reload();
  await expect(level).toHaveText(after);
  await open(page, 'deneme');
  await page.getByRole('button', { name: 'Örneği baştan başlat' }).click();
  await open(page, 'kural/K04');
  await expect(level).toHaveText(before);
});

test('deneme: son olayda koşul ağacı ve şu anki değerler görünür', async ({ page }) => {
  await open(page, 'deneme');
  await (await reveal(page, 'sim-0')).locator('[data-act="sim"]').first().click();
  const iz = await reveal(page, 'iz');
  await expect(iz.locator('.tree').first()).toBeVisible();
  await expect(iz).toContainText('O an');
});

test('geçmiş: olay ve emir satırı kural ve emir kimliğini yazar', async ({ page }) => {
  await open(page, 'gecmis');
  await expect(page.locator(ROW).first()).toContainText(/Kural K\d+\./);
  await open(page, 'coin/BTC');
  await page.getByRole('button', { name: 'Yarısını sat' }).click();
  await page.getByRole('button', { name: 'Satış emrini gönder' }).click();
  await go(page, 'gecmis');
  await ordersTab(page);
  const first = ORDER_ROW(page);
  await expect(first).toContainText(await first.getAttribute('data-row'));
});

test('ayarlar: risk yönü, değişmeyen kurallar ve Freqtrade ayarları görünür', async ({ page }) => {
  await open(page, 'ayarlar');
  await openAll(page);
  await expect(page.locator('.hint').first()).toContainText('risk');
  await expect(await reveal(page, 'sabit')).toContainText('Kaldıraç kullanılmaz.');
  await expect(await reveal(page, 'freqtrade')).toContainText('max_open_trades');
});

test('iki sekme: öteki sekme kuralı değiştirince bu sekme kaydı bozmaz ve uyarır', async ({ page, context }) => {
  await open(page, 'kural/K04');
  const other = await context.newPage();
  await other.route(/binance\.vision/, r => r.abort()); await other.routeWebSocket(/binance\.vision/, ws => ws.close());
  await open(other, 'kural/K04');
  await other.getByRole('button', { name: 'Pencerede düzenle' }).click();
  await other.locator('#dlg [data-act="r-level"][aria-checked="true"]').focus();
  await other.keyboard.press('ArrowUp');
  await other.locator('#dlg [data-act="r-save"]').click();
  await expect(other.locator('[data-toast]')).toContainText('hemen uygulandı');
  await expect(page.locator('[data-toast]')).toContainText('başka bir sekmede değişti');
  const saved = await other.evaluate(() => localStorage.getItem('ika-panel-kurallar-v1'));
  // İlk sekme yeniden çizilince eski kuralları yazmaz.
  await go(page, 'kurallar');
  expect(await page.evaluate(() => localStorage.getItem('ika-panel-kurallar-v1'))).toBe(saved);
});

test('deneme: son kararın beş adımı, olay kimliği ve aynı olayı yeniden iletme', async ({ page }) => {
  await open(page, 'deneme');
  const steps = (await reveal(page, 'iz')).locator('ol.t-steps > li');
  await expect(steps).toHaveCount(5);
  await expect(steps.nth(0)).toContainText(' o an ');
  await expect(steps.nth(3)).toContainText('Siz karar verirsiniz.');
  await expect(steps.nth(4)).toContainText(/Olay kimliği O-\d+\./);
  await page.getByRole('button', { name: 'Aynı olayı yeniden ilet' }).click();
  await expect(page.locator('[data-toast]')).toContainText('Aynı olay tekrar geldi');
  await open(page, 'kararlar');
  await expect(page.getByRole('button', { name: /Bekleyen \(1\)/ })).toBeVisible();
});

test('durum: durma nedeni kaynağıyla yazılır', async ({ page }) => {
  await open(page, 'deneme');
  await reveal(page, 'sim-1');
  await page.getByRole('button', { name: /Günlük kayıp/ }).first().click();
  await go(page, 'durum');
  await expect(page.locator('main')).toContainText('Bu durdurmayı kayıp sınırı yaptı.');
});

test('kural sayfası: kuralın durumu yazılır, boş bağ bölümü çizilmez', async ({ page }) => {
  await open(page, 'kural/K04');
  await expect(page.locator('main .u-lead, main header').first()).toContainText('Kural açık.');
  // K04 başka kurala bağlı değildir. Bu yüzden bağ bölümü yoktur.
  await expect(page.locator('#k5')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('parça var');
});

/* ---------- Uyarlanan düzen: 320 önce, 1280 masaüstü ---------- */
const isWide = page => page.evaluate(() => matchMedia('(min-width: 64rem)').matches);

test('düzen: telefonda alt sekme ve kart listesi, masaüstünde yan menü ve tablo', async ({ page }) => {
  await open(page, 'coinler');
  if (await isWide(page)) {
    // Yan menü tek seviyedir. "Diğer" başlığı yoktur. Bütün sayfalar aynı sol kenardan başlar.
    await expect(page.locator('.t-tabs').getByRole('link', { name: 'Ayarlar' })).toBeVisible();
    await expect(page.locator('.t-tabs').getByRole('link', { name: 'Diğer' })).toHaveCount(0);
    expect(new Set(await page.locator('.t-tabs a.t-tab').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)))).size).toBe(1);
    await page.goto('/ika-panel.html#diger'); await expect(page).toHaveURL(/#ozet$/); await page.goto('/ika-panel.html#coinler'); await expect(page.locator('#h-ekran')).toHaveText('Coinler');
    await expect(page.locator('main table.data')).toHaveCount(1);
    await expect(page.locator('main .t-rows')).toHaveCount(0);
    await expect(page.locator('main table.data th[scope="col"]').first()).toHaveText('Coin ve değer');
  } else {
    await expect(page.locator('.t-tabs')).toHaveCSS('position', 'fixed');
    await expect(page.locator('.t-tabs').getByRole('link', { name: 'Ayarlar' })).toHaveCount(0);
    await expect(page.locator('main table.data')).toHaveCount(0);
    await expect(page.locator('main .t-rows')).toHaveCount(1);
    // Kartın iki parçası vardır. Ok işareti sağ parçadadır. Ayrı bir satıra düşmez.
    await expect(page.locator('main .t-row').first().locator('> *')).toHaveCount(2);
  }
});

test('düzen: masaüstünde durum ekranı iki sütun gösterir ve para göstergesi taşımaz', async ({ page }) => {
  await open(page, 'durum');
  const kpis = page.locator('main [data-kpi]');
  await expect(kpis).toHaveCount(0);
  if (!(await isWide(page))) return;
  const box = await page.locator('main .u-grid-main').boundingBox();
  const cols = await page.locator('main .u-grid-main > .u-col').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
  expect(cols.length).toBe(2);
  expect(cols[1]).toBeGreaterThan(box.x + 100);
  // Sistemin ayrıntıları masaüstünde kapalı bir grup değildir.
  await expect(page.locator('details[data-group="sistem"]')).toHaveCount(0);
  await expect(page.locator('section[data-group="sistem"]')).toContainText('Fiyat verisi');
});

test('düzen: ekran daralınca tablo listeye döner, durum korunur', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'gecmis');
  await page.getByRole('button', { name: 'IKA', exact: true }).click();
  await expect(page.locator('main table.data')).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.locator('main table.data')).toHaveCount(0);
  await expect(page.locator(ROW)).toHaveCount(1);
  // Süzgeç seçimi ekran değişince kaybolmaz.
  await expect(page.getByRole('button', { name: 'IKA', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('düzen: kırılma noktasının iki yanında doğru düzen çizilir', async ({ page }) => {
  for (const [w, wide] of [[1023, false], [1024, true], [1025, true]]) {
    await page.setViewportSize({ width: w, height: 800 });
    await open(page, 'coinler');
    await expect(page.locator('main table.data')).toHaveCount(wide ? 1 : 0);
    await expect(page.locator('.t-tabs').getByRole('link', { name: 'Ayarlar' })).toHaveCount(wide ? 1 : 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('düzen: ekran değişince yazılan ayar ve odak kaybolmaz', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'ayarlar');
  const input = page.locator('input[data-param]').first(), key = await input.getAttribute('data-param');
  await input.fill('7');
  await page.setViewportSize({ width: 320, height: 700 });
  const again = page.locator('input[data-param="' + key + '"]');
  await expect(again).toHaveValue('7');
  await expect(again).toBeFocused();
  await expect(page.locator('[data-savebar]')).toContainText('1 ayar değişti.');
  // Bağlantıdaki odak da korunur.
  await open(page, 'coinler');
  await page.locator('main [data-row="ETH"] a').focus();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('main [data-row="ETH"] a')).toBeFocused();
});

test('düzen: masaüstü emir tablosu emri vereni yazar, ayar bölümlerinin adı vardır', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'coin/BTC');
  await page.getByRole('button', { name: 'Yarısını sat' }).click();
  await page.getByRole('button', { name: 'Satış emrini gönder' }).click();
  await go(page, 'gecmis');
  await ordersTab(page);
  await expect(page.locator('main table.data thead').last()).toContainText('Veren');
  await expect(ORDER_ROW(page)).toContainText('Bu işi siz yaptınız.');
  await open(page, 'ayarlar');
  const ids = await page.locator('main section[data-group][aria-labelledby]').evaluateAll(els => els.map(e => e.getAttribute('aria-labelledby')));
  expect(ids.length).toBeGreaterThan(1);
  for (const id of ids) { expect(id).toMatch(/^[a-z0-9-]+$/); await expect(page.locator('#' + id)).toHaveCount(1); }
});

test('düzen: taşmayan tablo fazladan Tab durağı olmaz', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'kurallar');
  const wrap = page.locator('main [data-scroll-region]');
  const over = await wrap.evaluate(e => e.scrollWidth > e.clientWidth + 1);
  if (over) await expect(wrap).toHaveAttribute('tabindex', '0'); else await expect(wrap).not.toHaveAttribute('tabindex', /.*/);
});

// Eski panelden alınan özellikler. Liste: ika-ozellik-listesi.md.
test('eski panelden: coin listesi sonucu ve koruyucu satışı, coin sayfası mumların anlamını yazar', async ({ page }) => {
  await open(page, 'coinler');
  const main = page.locator('main');
  await expect(main).toContainText(/(Kâr|Zarar) yüzde/);
  await expect(main).toContainText('Koruyucu satış');
  if ((page.viewportSize().width) >= 1024) {
    await expect(page.locator('main thead')).toContainText('Açık işlemin sonucu');
  }
  await go(page, 'coin/BTC');
  await expect(main).toContainText('İçi boş mum');
  await expect(main).toContainText('İçi dolu mum');
});

test('eski panelden: kural listesi koşulu ve IKA\'nın işini yazar', async ({ page }) => {
  await open(page, 'kurallar');
  const row = page.locator(ROW, { hasText: 'K04' }).first();
  if (page.viewportSize().width >= 1024) {
    await expect(page.locator('main thead')).toContainText('Olay ve koşul');
    await expect(page.locator('main thead')).toContainText('IKA ne yapar');
    expect((await row.locator('td').nth(2).innerText()).length).toBeGreaterThan(3);
  } else {
    // Telefonda satır kısadır. Koşul kuralın sayfasındadır.
    await expect(row).toContainText('IKA ne yapar:');
    await expect(row).not.toContainText('Koşul:');
  }
});

test('eski panelden: deneme modu açıkken olay örneği değiştirmez', async ({ page }) => {
  await open(page, 'deneme');
  const sw = page.getByRole('switch', { name: 'Deneme modu' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(page.getByRole('switch', { name: 'Deneme modu' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'Deneme modu' })).toBeFocused();
  const before = await page.locator('[data-tabs]').innerText();
  await openAll(page);
  await page.locator('main [data-act="sim"]').first().click();
  await expect(page.locator('main')).toContainText('Deneme modunda çalıştı. Örnek değişmedi.');
  expect(await page.locator('[data-tabs]').innerText()).toBe(before);
});

test('eski panelden: kaydetme çubuğu hatalı alan sayısını yazar', async ({ page }) => {
  await open(page, 'ayarlar');
  const inputs = page.locator('main input[data-param]');
  await openAll(page);
  await inputs.nth(0).fill('bir'); await inputs.nth(0).press('Tab');
  await inputs.nth(1).fill('iki'); await inputs.nth(1).press('Tab');
  await expect(page.locator('[data-savebar]')).toContainText('2 alan hatalı.');
  await inputs.nth(0).fill('1'); await inputs.nth(0).press('Tab');
  await expect(page.locator('[data-savebar]')).toContainText('1 alan hatalı.');
});

test('inceleme: kurallar tablosu 1280 pikselde yana taşmaz', async ({ page }) => {
  test.skip(page.viewportSize().width < 1024, 'Tablo yalnız geniş ekranda çizilir.');
  await open(page, 'kurallar');
  const r = await page.locator('main .u-table').evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth }));
  expect(r.sw).toBeLessThanOrEqual(r.cw);
});

test('panel: sayfanın adı IKA panelidir ve taslak yazısı yoktur', async ({ page }) => {
  await open(page, 'durum');
  await expect(page).toHaveTitle(/IKA paneli$/);
  await expect(page.locator('body')).not.toContainText('Taslak.');
  await expect(page.locator('body')).not.toContainText('taslak');
});

test('eski panelden: durum sayfasında acil düğmeler doğrudan görünür', async ({ page }) => {
  await open(page, 'durum');
  await expect(page.getByRole('heading', { name: 'Acil işlemler' })).toBeVisible();
  await page.locator('main [data-act="acil-do"][data-arg="all"]').click();
  await expect(page.locator('dialog[open]')).toContainText('Hepsi satılsın ve IKA dursun mu?');
  await page.locator('dialog[open] [data-act="dlg-close"]').click();
  await page.locator('main [data-act="acil-do"][data-arg="entry"]').click();
  await expect(page.locator('main')).toContainText('Yeni alımı siz durdurdunuz.');
});

test('eski panelden: ayarlardan gerçek paraya geçiş konusuna gidilir', async ({ page }) => {
  await open(page, 'ayarlar');
  await openAll(page);
  await page.getByRole('link', { name: 'Geçiş kapılarını gör' }).click();
  await expect(page).toHaveURL(/#rehber$/);
  const g = page.locator('[data-group="gecis"]');
  // Telefonda konu açılır ve başlığı odak alır. Geniş ekranda konu zaten açıktır. Odak konunun başlığına gider.
  const wide = page.viewportSize().width >= 1024;
  if (!wide) await expect(g).toHaveAttribute('open', '');
  await expect(wide ? g.locator('h2') : g.locator('> summary')).toBeFocused();
  await expect(g).toContainText('Bütün denemeler geçilmeden gerçek paraya geçilmez.');
});

test('kural sayfası: sınır kullanan kural bugünkü değeri de gösterir', async ({ page }) => {
  await open(page, 'kural/K04');
  const o = page.locator('main [data-kural-olcu]');
  await expect(o).toContainText('Şu anki değer');
  await expect(o).toContainText(/%[0-9,]+ \/ %[0-9,]+/);
  await expect(page.locator('main')).toContainText('Kural K04.');
});

test('menü: alt sayfada üst bölüm vurgulu kalır', async ({ page }) => {
  await open(page, 'coin/BTC');
  const t = page.locator('.t-tab[href="#coinler"]');
  await expect(t).toHaveAttribute('aria-current', 'true');
  const renk = await page.evaluate(() => [getComputedStyle(document.querySelector('.t-tab[href="#coinler"]')).backgroundColor, getComputedStyle(document.querySelector('.t-tab[href="#kurallar"]')).backgroundColor]);
  expect(renk[0]).not.toBe(renk[1]);
});

test('simetri: karar rozeti tam dairedir ve sayı ortadadır', async ({ page }) => {
  await open(page, 'ozet');
  const m = await page.locator('.t-badge').first().evaluate(async b => {
    await document.fonts.ready;
    const r = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b);
    const t = g.getBoundingClientRect();
    return { w: r.width, h: r.height, dx: (t.left - r.left) - (r.right - t.right), dy: (t.top - r.top) - (r.bottom - t.bottom) };
  });
  expect(Math.abs(m.w - m.h)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(m.dx)).toBeLessThanOrEqual(1);
  expect(Math.abs(m.dy)).toBeLessThanOrEqual(1);
});

test('logo: logoya basınca Özet sayfası açılır', async ({ page }) => {
  await open(page, 'durum');
  await page.locator('.t-top a.brand').click();
  await expect(page.locator('#h-ekran')).toHaveText('Özet');
});

test('sayfa başı: geniş ekranda başlık ve açıklama aynı satırda başlar', async ({ page }) => {
  test.skip(page.viewportSize().width < 1024, 'yalnız geniş ekran');
  await open(page, 'ayarlar');
  const h = await page.locator('#h-ekran').boundingBox(), l = await page.locator('main .u-pagetop .u-lead').boundingBox();
  expect(l.x).toBeGreaterThan(h.x + h.width);
  expect(Math.abs(l.y - h.y)).toBeLessThan(16);
});

test('arama: üst şeritten kural bulunur ve Enter kuralın sayfasını açar', async ({ page }) => {
  await open(page, 'ozet');
  const ac = page.locator('.t-ara-ac'); if (await ac.isVisible()) await ac.click();
  const kutu = page.getByRole('combobox', { name: 'Panelde ara' });
  await kutu.fill('k04');
  await expect(page.getByRole('option').first()).toContainText('K04');
  await kutu.press('ArrowDown'); await kutu.press('Enter');
  await expect(page).toHaveURL(/#kural\/K04$/);
  await expect(page.getByRole('listbox', { name: 'Arama sonuçları' })).toBeHidden();
});

test('arama: sonuç yoksa liste bunu söyler ve Escape aramayı kapatır', async ({ page }) => {
  await open(page, 'ozet');
  const ac = page.locator('.t-ara-ac'); if (await ac.isVisible()) await ac.click();
  const kutu = page.getByRole('combobox', { name: 'Panelde ara' });
  await kutu.fill('zzzz');
  await expect(page.getByRole('option')).toHaveText('Sonuç yok.');
  await kutu.press('Escape');
  await expect(page.getByRole('listbox', { name: 'Arama sonuçları' })).toBeHidden();
});

test('işlem penceresi: satırlar eşit genişliktedir', async ({ page }) => {
  await open(page, 'coinler');
  await page.locator('main [data-act="coin-menu"]').first().click();
  const w = await page.locator('#dlg .btn').evaluateAll(els => [...new Set(els.map(e => Math.round(e.getBoundingClientRect().width)))]);
  expect(w.length).toBe(1);
});
