// Bağımsız incelemenin bulduğu hatalar. Her test bir hatanın geri gelmesini yakalar.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/binance\.vision/, r => r.abort());
  await page.routeWebSocket(/binance\.vision/, ws => ws.close());
});

const open = async (page, hash) => { await page.goto('/ika-panel.html#' + hash); await expect(page.locator('#h-ekran')).toBeVisible(); };
const isWide = page => page.viewportSize().width >= 1024;
const DLG = '#dlg[open]';
const row = id => 'main [data-row="' + id + '"]';

test('telefonda "Editörde aç" işi "İşlemler" penceresini kapatır', async ({ page }) => {
  test.skip(isWide(page), 'Geniş ekranda "İşlemler" penceresi yoktur.');
  await open(page, 'kurallar');
  await page.locator(row('K04') + ' [data-act="rule-menu"]').click();
  await page.locator(DLG + ' [data-act="edit-visual"]').click();
  await expect(page.locator('dialog.ed-ws[open]')).toBeVisible();
  await expect(page.locator(DLG)).toHaveCount(0);
});

test('editör dosyası yoksa "Editörde aç" hatayı gösterir', async ({ page }) => {
  await page.route(/ika-editor\.js/, r => r.abort());
  await open(page, 'kurallar');
  if (isWide(page)) await page.locator(row('K04') + ' [data-act="edit-visual"]').click();
  else { await page.locator(row('K04') + ' [data-act="rule-menu"]').click(); await page.locator(DLG + ' [data-act="edit-visual"]').click(); }
  await expect(page.locator(DLG)).toHaveCount(0);
  await expect(page.locator('main [role="alert"]').getByText('Editör açılamadı.')).toBeVisible();
  // Dosya bozukken ikinci basış da sessiz kalmaz.
  if (isWide(page)) await page.locator(row('K04') + ' [data-act="edit-visual"]').click();
  else { await page.locator(row('K04') + ' [data-act="rule-menu"]').click(); await page.locator(DLG + ' [data-act="edit-visual"]').click(); }
  await expect(page.locator('[data-toast].show')).toContainText('Editör açılamadı');
});

test('düzey kartı listeyi süzer ve "Bütün düzeyleri göster" süzgeci kaldırır', async ({ page }) => {
  await open(page, 'kurallar');
  const rows = page.locator('main [data-row]'), all = await rows.count();
  const group = page.locator('main details[data-group="duzey"] > summary');
  if (!isWide(page)) await group.click();
  const card = page.locator('main [data-act="rule-level"]').first();
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  expect(await rows.count()).toBeLessThan(all);
  // Telefonda grup kapanır. Odak yine de kaybolmaz.
  if (!isWide(page)) await group.click();
  await page.locator('main [data-act="rule-level-clear"]').click();
  await expect(rows).toHaveCount(all);
  expect(await page.evaluate(() => document.activeElement && document.activeElement !== document.body && document.activeElement.getClientRects().length > 0)).toBe(true);
});

test('"Sınırı azalt" satış doğuracaksa önce onay ister', async ({ page }) => {
  await open(page, 'coinler');
  // ETH sınırı payın hemen üstüne çekilir. Bir adım azaltmak fazlalık doğurur.
  const before = await page.evaluate(() => {
    const s = IkaPanel.state, c = s.coins.find(x => x.id === 'ETH'), total = s.cash + s.coins.reduce((a, x) => a + x.value, 0);
    c.cap = Math.ceil(c.value / total * 100); IkaPanel.render(); return c.cap;
  });
  if (isWide(page)) await page.locator(row('ETH') + ' [data-act="lower"]').click();
  else { await page.locator(row('ETH') + ' [data-act="coin-menu"]').click(); await page.locator(DLG + ' [data-act="lower"]').click(); }
  const go = page.locator(DLG + ' [data-act="lower-go"]');
  await expect(go).toBeVisible();
  await expect(page.locator(DLG)).toContainText('satış emri');
  expect(await page.evaluate(() => IkaPanel.state.coins.find(x => x.id === 'ETH').cap)).toBe(before);
  await go.click();
  await expect(page.locator(DLG)).toHaveCount(0);
  await expect(page.locator('[data-toast].show')).toContainText('satış emri');
  expect(await page.evaluate(() => IkaPanel.state.coins.find(x => x.id === 'ETH').cap)).toBeLessThan(before);
});

test('seçili düzey kartı klavye odağında okunur kalır', async ({ page }) => {
  test.skip(!isWide(page), 'Renk kuralı iki ekranda aynıdır. Geniş ekranda denenir.');
  await open(page, 'kurallar');
  await page.keyboard.press('Tab');
  const card = page.locator('main [data-act="rule-level"]').first();
  await card.focus(); await page.keyboard.press('Enter');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(card).toBeFocused();
  const colors = await card.evaluate(el => [el, ...el.querySelectorAll('span')].map(x => getComputedStyle(x).color));
  expect(new Set(colors).size, colors.join(' | ')).toBe(1);
});

test('telefonda "İşlemler" düğmesinin adı satırı söyler', async ({ page }) => {
  test.skip(isWide(page), 'Geniş ekranda "İşlemler" düğmesi yoktur.');
  await open(page, 'kurallar');
  await expect(page.locator(row('K04') + ' [data-act="rule-menu"]')).toHaveAccessibleName(/^İşlemler.*K04/);
  await open(page, 'coinler');
  await expect(page.locator(row('BTC') + ' [data-act="coin-menu"]')).toHaveAccessibleName(/^İşlemler.*BTC/);
});

test('Durum sayfasındaki karar kartı süreyi ve güvenli seçeneği yazar', async ({ page }) => {
  await open(page, 'durum');
  await expect(page.locator('main section[aria-labelledby="d2"] .u-pending > li').first()).toContainText(/Karar süresi|Bu kararın süresi yok/);
});
