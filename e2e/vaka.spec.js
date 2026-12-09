// "Vakalar" sayfası. Örnek veride üç örnek vaka vardır. İşler panelin belleğinde uygulanır.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/binance\.vision/, r => r.abort());
  await page.routeWebSocket(/binance\.vision/, ws => ws.close());
});
const open = async (page, hash = 'vakalar') => { await page.goto('/ika-panel.html#' + hash); await expect(page.locator('#h-ekran')).toBeVisible(); };
const kart = (page, ad) => page.locator('main section.u-vaka', { has: page.getByRole('heading', { name: ad }) });

test('vakalar: sayfa menüden açılır ve üç örnek vakayı gösterir', async ({ page }) => {
  // Geniş ekranda "Diğer" sayfası yoktur. Sayfa yan menüden açılır. Telefonda "Diğer" sayfasından açılır.
  if (page.viewportSize().width >= 1024) { await open(page, 'ozet'); await page.locator('.t-tabs').getByRole('link', { name: /Vakalar/ }).click(); }
  else { await open(page, 'diger'); await page.locator('main').getByRole('link', { name: /Vakalar/ }).click(); }
  await expect(page.locator('#h-ekran')).toHaveText('Vakalar');
  await expect(page.locator('main section.u-vaka')).toHaveCount(3);
  await expect(page.locator('main')).toContainText('Bu vakalar örnektir.');
  await expect(page.locator('main')).toContainText('Çalışma düzeni yalnız bilgidir.');
  // Her kartta tek ana düğme vardır.
  for (const s of await page.locator('main section.u-vaka').all()) await expect(s.locator('.btn-primary')).toHaveCount(1);
});

test('vakalar: sayfa yana taşmaz ve yazı 14 pikselden küçük olmaz', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => ({ tasma: document.documentElement.scrollWidth - innerWidth, kucuk: [...document.querySelectorAll('main *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && e.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(e).fontSize) < 14).length }));
  expect(r.tasma).toBeLessThanOrEqual(1); expect(r.kucuk).toBe(0);
});

test('vakalar: "Gördüm" düğmesi vakayı ilerletir ve sıradaki işi gösterir', async ({ page }) => {
  await open(page);
  const k = kart(page, 'Binance bağlantısı yok');
  await expect(k).toContainText('Vakaya henüz kimse bakmadı.');
  await k.getByRole('button', { name: 'Gördüm' }).click();
  await expect(k).toContainText('Vaka görüldü.');
  await expect(k.getByRole('button', { name: 'İşe başladım' })).toBeVisible();
  await expect(page.locator('[data-toast]')).toContainText('Vakayı gördünüz.');
});

test('vakalar: kontrol listesi bitmeden vaka doğrulanmaz, bitince doğrulanır', async ({ page }) => {
  await open(page);
  const k = kart(page, 'Tepeden düşüş sınırı');
  await expect(k.getByRole('button', { name: 'Baktım, evet' })).toHaveCount(5);
  await k.getByRole('button', { name: 'Sonucu doğruladım' }).click();
  const d = page.locator('#dlg');
  await expect(d.getByRole('heading', { name: 'Sonucu nasıl kontrol ettiniz?' })).toBeVisible();
  await d.getByLabel('Yaptığınız kontrol').fill('Binance sayfasına baktım.');
  await d.getByRole('button', { name: 'Sonucu doğruladım' }).click();
  await expect(d.locator('[data-dlgstatus]')).toContainText('Kontrol listesi bitmedi.');
  await d.getByRole('button', { name: 'Vazgeç' }).click();
  for (let i = 0; i < 5; i++) await k.getByRole('button', { name: 'Baktım, evet' }).first().click();
  await expect(k.getByRole('button', { name: 'Baktım, evet' })).toHaveCount(0);
  await k.getByRole('button', { name: 'Sonucu doğruladım' }).click();
  await d.getByLabel('Yaptığınız kontrol').fill('Binance sayfasına baktım.');
  await d.getByRole('button', { name: 'Sonucu doğruladım' }).click();
  await expect(d).toBeHidden();
  await expect(k).toContainText('Sonuç doğrulandı.');
  await expect(k.getByRole('button', { name: 'Vakayı kapat' })).toBeVisible();
});

test('vakalar: susturma süre ister, seçim klavyeyle yapılır ve yazı kaybolmaz', async ({ page }) => {
  await open(page);
  const k = kart(page, 'Binance bağlantısı yok'), d = page.locator('#dlg');
  await k.getByRole('button', { name: 'Başka bir iş' }).click();
  await d.getByRole('button', { name: 'Sustur', exact: true }).click();
  await expect(d.getByRole('radio')).toHaveCount(2);
  await d.getByRole('button', { name: 'Sustur', exact: true }).click();
  await expect(d.locator('[data-dlgstatus]')).toHaveText('Süreyi seçin.');
  // Hiçbir seçenek seçili değilken de grup Tab ile açılır. Ok seçimi taşır.
  await d.getByRole('radio').first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(d.getByRole('radio', { name: '1 gün' })).toHaveAttribute('aria-checked', 'true');
  await expect(d.getByRole('radio', { name: '1 gün' })).toBeFocused();
  await d.getByRole('button', { name: 'Sustur', exact: true }).click();
  await expect(d).toBeHidden();
  await k.getByText('Vakanın ayrıntıları').click();
  await expect(k).toContainText('Vaka susturuldu.');
  // Beklet penceresinde iki seçim ve yok. Kapatma penceresinde seçim ve yazı birlikte durur.
  const y = kart(page, 'Günlük kayıp sınıra yaklaşıyor');
  await y.getByRole('button', { name: 'Başka bir iş' }).click();
  await d.getByRole('button', { name: 'Not yaz' }).click();
  await d.getByLabel('Not').fill('Deneme notu.');
  await d.getByRole('button', { name: 'Not yaz' }).click();
  await expect(d).toBeHidden();
});

test('vakalar: pencere kapanınca odak pencereyi açan düğmeye döner', async ({ page }) => {
  await open(page);
  const k = kart(page, 'Binance bağlantısı yok'), b = k.getByRole('button', { name: 'Başka bir iş' });
  await b.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#dlg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(b).toBeFocused();
});

test('vakalar: kartın günlüğü yapılan işi tarihiyle gösterir', async ({ page }) => {
  await open(page);
  const k = kart(page, 'Binance bağlantısı yok');
  await k.getByText('Vakanın günlüğü').click();
  await expect(k.locator('.t-feed li')).toHaveCount(1);
  await expect(k.locator('.t-feed')).toContainText('IKA vakayı açtı.');
  // Tarih gün, ay adı, yıl ve gün adıyla yazılır.
  await expect(k.locator('.t-feed li .soft').first()).toHaveText(/^\d{1,2} \p{L}+ \d{4} \p{L}+ günü, saat \d\d\.\d\d$/u);
  await k.getByRole('button', { name: 'Gördüm' }).click();
  // Sayfa yeniden çizilince açık bölüm açık kalır. Yeni satır en üsttedir.
  await expect(k.locator('.t-feed li')).toHaveCount(2);
  await expect(k.locator('.t-feed li').first()).toContainText('Siz vakayı gördünüz.');
});

test('vakalar: kapanan vaka sonucuyla ve günlüğüyle okunur', async ({ page }) => {
  await open(page);
  const b = page.locator('main section', { has: page.getByRole('heading', { name: 'Kapanan vakalar' }) });
  await expect(b.locator('details')).toHaveCount(1);
  const s = b.locator('details').first();
  await expect(s.locator('summary')).toContainText('Alım emri tekrar tekrar gerçekleşmiyor, ETH,');
  // Satır klavyeyle açılır.
  await s.locator('summary').focus(); await page.keyboard.press('Enter');
  await expect(s).toContainText('Tam başarılı'); await expect(s).toContainText('Alım fiyatı piyasadan uzaktı.');
  await expect(s.locator('.t-feed li')).toHaveCount(6);
  await expect(s.locator('.t-feed li').first()).toContainText('Siz vakayı kapattınız.');
  // Yanlış alarmla kapanan vaka listeye geçer ve en üste gelir.
  const k = kart(page, 'Binance bağlantısı yok'), d = page.locator('#dlg');
  await k.getByRole('button', { name: 'Başka bir iş' }).click();
  await d.getByRole('button', { name: 'Yanlış alarm' }).click();
  await d.getByLabel('Neden').fill('Borsa çalışıyordu.');
  await d.getByRole('button', { name: 'Yanlış alarm' }).click();
  await expect(d).toBeHidden();
  await expect(page.locator('main section.u-vaka')).toHaveCount(2);
  await expect(b.locator('details')).toHaveCount(2);
  await expect(b.locator('details').first().locator('summary')).toContainText('Binance bağlantısı yok,');
  const r = await page.evaluate(() => ({ tasma: document.documentElement.scrollWidth - innerWidth, kucuk: [...document.querySelectorAll('main *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).length }));
  expect(r.tasma).toBeLessThanOrEqual(1); expect(r.kucuk).toBe(0);
});
