// "Vakalar" sayfası. Örnek veride üç örnek vaka vardır. İşler panelin belleğinde uygulanır.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/binance\.vision/, r => r.abort());
  await page.routeWebSocket(/binance\.vision/, ws => ws.close());
});
const open = async (page, hash = 'vakalar') => { await page.goto('/ika-panel.html#' + hash); await expect(page.locator('#h-ekran')).toBeVisible(); };
const kart = (page, ad) => page.locator('main section.u-vaka', { has: page.getByRole('heading', { name: ad }) });

test('vakalar: sayfa menüden açılır ve üç örnek vakayı gösterir', async ({ page }) => {
  await open(page, 'diger');
  await page.locator('main').getByRole('link', { name: /Vakalar/ }).click();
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
