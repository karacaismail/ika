// Canlı bağlantı: panel Freqtrade'e bağlanır ve gerçek veriyi okur. Sunucu burada sahtedir.
import { test, expect } from '@playwright/test';

const NOW = Date.now();
const DATA = () => ({
  show_config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', strategy: 'IkaStrateji', version: '2026.11', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(Date.now() / 1000) - 3 },
  balance: { stake: 'USDT', total: 1200, total_bot: 100, currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }, { currency: 'BTC', free: 0.0006, bot_owned: 0.0006 }] },
  status: [{ trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', quote_currency: 'USDT', is_open: true, amount: 0.0006, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
    orders: [{ order_id: 's1', amount: 0.0006, filled: 0, cost: 54.6, ft_order_side: 'stoploss', is_open: true, order_timestamp: NOW }] }],
  whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] },
  locks: { lock_count: 0, locks: [] },
  profit: { current_drawdown: 0.031 },
  daily: { data: [{ abs_profit: -1.2, rel_profit: -0.012, trade_count: 2 }] },
});
// Deneme değerleri. Gerçek bir hesaba ait değildir.
const USER = 'deneme', PASS = 'deneme-parola';

async function mock(page, opt = {}) {
  const state = { down: false, calls: [], sent: [], over: {} };
  // Sahte sunucu bütün sekmelere hizmet eder. Böylece iki sekme aynı sunucuyu görür.
  const ctx = page.context();
  await ctx.route(/binance\.vision/, r => r.abort());
  await ctx.routeWebSocket(/binance\.vision/, ws => ws.close());
  await ctx.route('**/api/v1/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname.replace('/api/v1/', '');
    state.calls.push(req.method() + ' ' + path);
    if (state.down) return route.abort();
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === 'token/login') return req.headers().authorization === 'Basic ' + Buffer.from(USER + ':' + PASS).toString('base64') ? json(200, { access_token: 'A', refresh_token: 'R' }) : json(401, { detail: 'Unauthorized' });
    if (path === 'token/refresh') return json(200, { access_token: 'A' });
    const d = { ...DATA(), ...(opt.data || {}), ...state.over };
    // Komutlar sahte sunucunun durumunu değiştirir. Panel sonucu sunucudan okur.
    if (req.method() !== 'GET') {
      state.sent.push({ m: req.method(), path, body: req.postDataJSON ? (() => { try { return req.postDataJSON(); } catch (e) { return null; } })() : null });
      if (opt.reject && opt.reject.includes(path)) return json(502, { error: 'sahte sunucu reddetti' });
      const cfg = st => { state.over.show_config = { ...d.show_config, state: st }; };
      if (path === 'pause') cfg('paused'); else if (path === 'stop') cfg('stopped'); else if (path === 'start') cfg('running');
      else if (path === 'forceexit') state.over.status = [];
      else if (path === 'locks') state.over.locks = { locks: [{ id: 3, active: true, pair: 'ETH/USDT', reason: 'IKA paneli' }] };
      else if (path === 'locks/3') state.over.locks = { locks: [] };
      else if (path === 'blacklist' && req.method() === 'POST') state.over.blacklist = { blacklist: [...((d.blacklist || {}).blacklist || []), ...state.sent.at(-1).body.blacklist] };
      else if (path === 'blacklist') { const gone = new URL(req.url()).searchParams.getAll('pairs_to_delete'); state.over.blacklist = { blacklist: ((d.blacklist || {}).blacklist || []).filter(x => !gone.includes(x)) }; }
      else if (path === 'reload_config') cfg('running');
      else return json(404, {});
      return json(200, { status: 'ok' });
    }
    return path in d ? json(200, d[path]) : json(404, {});
  });
  await ctx.addInitScript(() => { globalThis.IKA_POLL_MS = 400; });
  return state;
}
const open = async (page, hash) => { await page.goto('/ika-panel.html#' + hash); await expect(page.locator('#h-ekran')).toBeVisible(); };
const connect = async (page, pass = PASS) => {
  await open(page, 'baglanti');
  await page.getByLabel('Sunucu adresi').fill(new URL(page.url()).origin);
  await page.getByLabel('Kullanıcı adı').fill(USER);
  await page.getByLabel('Parola').fill(pass);
  await page.getByRole('button', { name: 'Bağlan', exact: true }).click();
};

test('canlı: panel bağlanır ve IKA\'nın gerçek parasını gösterir', async ({ page }) => {
  await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı. İşlemler gerçek parayla yapılır.');
  await expect(page.locator('main')).toContainText('Bağlantı kuruldu.');
  await expect(page.locator('#h-ekran')).toBeFocused();
  // Parola hiçbir yerde saklanmaz.
  expect(await page.evaluate(p => JSON.stringify({ ...localStorage, ...sessionStorage }).includes(p), PASS)).toBe(false);
  await open(page, 'coinler');
  await expect(page.locator('main [data-row="BTC"]')).toContainText('60 USDT');
  await expect(page.locator('main [data-row="ETH"]')).toBeVisible();
  await expect(page.locator('main [data-row="SOL"]')).toHaveCount(0);
  // Para "Özet" sayfasındadır. "Durum" sayfası sistemin sağlığını gösterir.
  await open(page, 'ozet');
  await expect(page.locator('main')).toContainText('1.000');
  await open(page, 'durum');
  await expect(page.locator('main')).not.toContainText('Freqtrade sessiz');
});

test('canlı: yanlış parola hatayı alanın yanında söyler', async ({ page }) => {
  await mock(page);
  await connect(page, 'yanlis');
  const err = page.locator('main [role="alert"]');
  await expect(err).toContainText('Kullanıcı adı ya da parola yanlış.');
  await expect(page.locator('[data-mode]')).toContainText('Örnek veriyle çalışır.');
  await expect(page.getByLabel('Sunucu adresi')).toHaveValue(new URL(page.url()).origin);
  await expect(page.getByLabel('Parola')).toHaveValue('');
});

test('canlı: Enter tuşu formu gönderir', async ({ page }) => {
  await mock(page);
  await open(page, 'baglanti');
  await page.getByLabel('Sunucu adresi').fill(new URL(page.url()).origin);
  await page.getByLabel('Kullanıcı adı').fill(USER);
  await page.getByLabel('Parola').fill(PASS);
  await page.getByLabel('Parola').press('Enter');
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
});

const lower = async (page, wide) => {
  { await page.locator('main [data-row="BTC"] [data-act="coin-menu"]').click(); await page.waitForTimeout(600); await page.locator('#dlg[open] [data-act="lower"]').click(); }
};

test('canlı: geçersiz kural kaydı reddedilir, hiçbir şey değişmez ve istek gitmez', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  const out = await page.evaluate(() => { const E = globalThis.IkaEngine, s = globalThis.IkaPanel.state, v = s.rulesVersion; const r = E.submitRule(s, { custom: true, id: 'K99', remove: true }); return { ok: r.ok, same: s.rulesVersion === v, queue: s.queue.length }; });
  expect(out).toEqual({ ok: false, same: true, queue: 0 });
  expect(st.sent.length).toBe(0);
});

test('canlı: coin sınırı azalır, satış gerekmiyorsa hiçbir istek gitmez', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coinler');
  await lower(page, page.viewportSize().width >= 1024);
  await expect(page.locator('[data-toast].show')).toContainText('BTC üst sınırı yüzde 23 oldu.');
  await expect(page.locator('main [data-row="BTC"]')).toContainText('23');
  expect(st.sent.length).toBe(0);
});

test('canlı: coin sınırı azalınca pay sınırı aşıyorsa panel onay ister ve yalnız fazlayı satar', async ({ page }) => {
  const d = DATA(); d.status[0].amount = 0.003;
  const st = await mock(page, { data: { status: d.status } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coinler');
  await lower(page, page.viewportSize().width >= 1024);
  await expect(page.locator('#dlg[open]')).toContainText('gerçek satış emri gönderir');
  await expect(page.locator('#dlg[open] [data-act="dlg-close"]')).toBeFocused();
  expect(st.sent.length).toBe(0);
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="lower-go"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('BTC üst sınırı yüzde 23 oldu. Fazla kısım için satış emri gönderildi.');
  expect(st.sent.length).toBe(1);
  expect(st.sent[0].path).toBe('forceexit');
  expect(st.sent[0].body.amount).toBeGreaterThan(0);
  expect(st.sent[0].body.amount).toBeLessThan(0.003);
});

test('canlı: günlük kayıp sınırı bugünkü kaybın altına indirilince IKA yeni alımı durdurur', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'ayarlar');
  const box = page.locator('#p-dayLoss');
  if (!(await box.isVisible())) await page.locator('main [data-act="focus-param"][data-arg="dayLoss"], main summary').filter({ hasText: /Kayıp sınırları|Günlük kayıp/ }).first().click();
  await box.fill('1'); await box.blur();
  await page.locator('[data-act="draft-review"]').first().click();
  await expect(page.locator('#dlg[open]')).toContainText('Bu ayarlar panelin kendi kaydıdır.');
  await page.locator('#dlg[open] [data-act="draft-save"]').click();
  await expect.poll(() => st.sent.map(x => x.m + ' ' + x.path)).toEqual(['POST pause']);
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('Ayar sürümü');
  await expect(page.locator('main')).toContainText('Kural K04 seçildi');
});

test('canlı: azaltılan coin sınırı ve olay kaydı sayfa yenilenince geri gelir', async ({ page }) => {
  await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coinler');
  await lower(page, page.viewportSize().width >= 1024);
  await expect(page.locator('[data-toast].show')).toContainText('BTC üst sınırı yüzde 23 oldu.');
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('ika-canli-kayit-v1:' + location.origin) || '{}').caps || {}).BTC)).toBe(23);
  await page.reload();
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await expect(page.locator('main [data-row="BTC"]')).toContainText('23');
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('BTC üst sınırı yüzde 23 oldu.');
  // Kayıtta parola ya da oturum anahtarı yoktur.
  expect(await page.evaluate(() => localStorage.getItem('ika-canli-kayit-v1:' + location.origin))).not.toMatch(/refresh|deneme-parola/);
});

test('canlı: yedek dosyası iner ve onaydan sonra geri yüklenir', async ({ page }) => {
  await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  const wide = page.viewportSize().width >= 1024;
  await open(page, 'coinler');
  await lower(page, wide);
  await expect(page.locator('[data-toast].show')).toContainText('yüzde 23 oldu.');
  await open(page, 'baglanti');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Yedek dosyasını indir' }).click()]);
  const file = await dl.path(), fs = await import('node:fs');
  const text = fs.readFileSync(file, 'utf8');
  expect(JSON.parse(text).live.caps.BTC).toBe(23);
  expect(text).not.toMatch(/deneme-parola|refresh_token/);
  // Sınır yeniden azalır. Sonra yedek geri yüklenir.
  await open(page, 'coinler');
  await lower(page, wide);
  await expect(page.locator('[data-toast].show')).toContainText('yüzde 21 oldu.');
  await open(page, 'baglanti');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Yedek dosyasından geri yükle' }).click()]);
  await fc.setFiles({ name: 'ika-yedek.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.locator('#dlg[open]')).toContainText('Yedek geri yüklensin mi?');
  await expect(page.locator('#dlg[open]')).toContainText('BTC yüzde 23');
  await expect(page.locator('#dlg[open]')).toContainText('BTC üst sınırı: yüzde 21 yerine yüzde 23.');
  await expect(page.locator('#dlg[open] [data-act="dlg-close"]')).toBeFocused();
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="yedek-onay"]').click();
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coinler');
  await expect(page.locator('main [data-row="BTC"]')).toContainText('23');
});

test('canlı: bozuk yedek dosyası yüklenmez', async ({ page }) => {
  await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Yedek dosyasından geri yükle' }).click()]);
  await fc.setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"kind":"baska"}') });
  await expect(page.locator('[data-toast].show')).toContainText('Bu dosya bir IKA yedeği değil.');
  await expect(page.locator('#dlg[open]')).toHaveCount(0);
});

test('canlı: sayfa yenilenince bağlantı geri gelir, "Bağlantıyı kes" örneğe döner', async ({ page }) => {
  await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.reload();
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'baglanti');
  await page.getByRole('button', { name: 'Bağlantıyı kes' }).click();
  await expect(page.locator('[data-mode]')).toContainText('Örnek veriyle çalışır.');
  await expect(page.getByLabel('Sunucu adresi')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('ika-canli-baglanti-v1'))).toBeNull();
  await open(page, 'coinler');
  await expect(page.locator('main [data-row="SOL"]')).toBeVisible();
});

test('canlı: sunucu susarsa panel eski veriyi "sorun yok" diye göstermez', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  st.down = true;
  await expect(page.locator('[data-mode]')).toContainText('Sunucuya ulaşılamıyor.');
  await expect(page.locator('main')).toContainText(/Yanıt vermiyor/);
  st.down = false;
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
});

test('canlı: veri değişince ekran kendiliğinden yenilenir ve odak yerinde kalır', async ({ page }) => {
  const d = DATA(); let rate = 100000;
  await mock(page, { data: { get status() { const x = DATA().status; x[0].current_rate = rate; return x; } } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coinler');
  const link = page.locator('main [data-row="BTC"] a').first();
  await link.focus();
  rate = 110000;
  await expect(page.locator('main [data-row="BTC"]')).toContainText('66 USDT');
  await expect(page.locator('main [data-row="BTC"] a').first()).toBeFocused();
  expect(d).toBeTruthy();
});

test('canlı: bağlantı sayfası 320 pikselde yana taşmaz ve yazılar en az 14 pikseldir', async ({ page }) => {
  await mock(page);
  await open(page, 'baglanti');
  const m = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 14).length }));
  expect(m.over).toBeLessThanOrEqual(0); expect(m.small).toBe(0);
  await expect(page.getByLabel('Parola')).toHaveAttribute('type', 'password');
});

// Bağımsız incelemenin bulguları. Her test bir bulgunun geri gelmesini yakalar.
test('canlı: üst çubuktaki "Durdur" yeni alımı gerçekten durdurur', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.locator('[data-act="acil"]').first().click();
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="acil-ok"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Yeni alım durdu.');
  expect(st.sent.map(x => x.m + ' ' + x.path)).toEqual(['POST pause']);
  await open(page, 'durum');
  await expect(page.locator('main')).toContainText('Freqtrade yeni alım yapmıyor.');
  await page.locator('main [data-act="resume"]').click();
  // Riski artıran iş önce onay ister. Odak "Vazgeç" düğmesinde başlar.
  await expect(page.locator('#dlg[open]')).toContainText('gerçek parayla');
  await expect(page.locator('#dlg[open] [data-act="dlg-close"]')).toBeFocused();
  expect(st.sent.length).toBe(1);
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="canli-onay"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Freqtrade çalışıyor.');
  expect(st.sent.at(-1).path).toBe('start');
  await expect(page.locator('main [data-act="resume"]')).toHaveCount(0);
});

test('canlı: satış onaydan sonra yalnız o işlemi satar', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coin/BTC');
  // Pencere açılır açılmaz gelen onay sayılmaz. İki tıklama aynı anda gider. Böylece test bilgisayarın hızına bağlı kalmaz.
  await page.locator('main [data-act="sell"][data-arg="BTC:half"]').click();
  await expect(page.locator('#dlg[open]')).toContainText('gerçek parayla');
  await expect(page.locator('#dlg[open] [data-act="dlg-close"]')).toBeFocused();
  await page.locator('#dlg[open] [data-act="dlg-close"]').click();
  await expect(page.locator('#dlg[open]')).toHaveCount(0);
  await page.evaluate(() => {
    document.querySelector('main [data-act="sell"][data-arg="BTC:half"]').click();
    document.querySelector('#dlg[open] [data-act="sell-go"]').click();
  });
  await expect(page.locator('#dlg[open]')).toContainText('gerçek parayla');
  await page.waitForTimeout(600);
  expect(st.sent.length).toBe(0);
  await page.locator('#dlg[open] [data-act="sell-go"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Satış emri gönderildi.');
  expect(st.sent).toEqual([{ m: 'POST', path: 'forceexit', body: { tradeid: '7', amount: 0.0003 } }]);
  await expect(page.locator('#dlg[open]')).toHaveCount(0);
});

test('canlı: "Hepsini sat ve durdur" önce onay ister, sonra iki komut gönderir', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  await page.locator('main [data-act="acil-do"][data-arg="all"]').click();
  expect(st.sent.length).toBe(0);
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="acil-go"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Satış emirleri gönderildi.');
  expect(st.sent.map(x => x.path)).toEqual(['pause', 'forceexit']);
  expect(st.sent[1].body).toEqual({ tradeid: '7' });
});

test('canlı: sunucu satışı reddederse panel "gönderildi" demez', async ({ page }) => {
  const st = await mock(page, { reject: ['forceexit'] });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coin/BTC');
  await page.locator('main [data-act="sell"][data-arg="BTC:full"]').click();
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="sell-go"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Sunucu kabul etmedi: BTC satışı.');
  await expect(page.locator('[data-toast].show')).not.toContainText('gönderildi');
  await expect(page.locator('main')).toContainText('İşlem açık.');
});

test('canlı: dondurma kilidi koyar, yeniden açma kilidi siler', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coin/ETH');
  await page.locator('main [data-act="lock"][data-arg="ETH"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('ETH için alım donduruldu.');
  expect(st.sent[0].body[0].pair).toBe('ETH/USDT');
  await expect(page.locator('main')).toContainText('Alımı siz dondurdunuz.');
  await page.locator('main [data-act="unlock"][data-arg="ETH"]').click();
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="canli-onay"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('ETH için alım yeniden açıldı.');
  expect(st.sent.at(-1)).toMatchObject({ m: 'DELETE', path: 'locks/3' });
});

test('canlı: ayar kaydı sahte satış emri üretmez', async ({ page }) => {
  await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  const out = await page.evaluate(() => { const E = globalThis.IkaEngine, s = globalThis.IkaPanel.state; const n = s.orders.length; const r = E.submitDraft(s, { ...s.params, maxCoin: 5 }); return { ok: r.ok, msg: r.msg, same: s.orders.length === n }; });
  expect(out.ok).toBe(false); expect(out.msg).toContain('Canlı bağlantıda'); expect(out.same).toBe(true);
});

test('canlı: koruyucu emri borsada olmayan işlem korunuyor diye gösterilmez', async ({ page }) => {
  const d = DATA(); d.status[0].orders = [];
  await mock(page, { data: { status: d.status } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coinler');
  await expect(page.locator('main [data-row="BTC"]')).toContainText('borsada görünmüyor');
  await expect(page.locator('main')).not.toContainText('Açık işlemin koruyucu satış emri borsadadır.');
  await open(page, 'coin/BTC');
  await expect(page.locator('main')).not.toContainText('örnek veridir');
});

test('canlı: sanal işlem yapan sunucu "gerçek para" diye gösterilmez', async ({ page }) => {
  const d = DATA(); d.show_config.dry_run = true;
  await mock(page, { data: { show_config: d.show_config } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Freqtrade sanal işlem yapıyor.');
  await expect(page.locator('[data-mode]')).not.toContainText('gerçek parayla');
});

test('canlı: spot olmayan sunucuya panel bağlanmaz', async ({ page }) => {
  const d = DATA(); d.show_config.trading_mode = 'futures';
  await mock(page, { data: { show_config: d.show_config } });
  await connect(page);
  await expect(page.locator('[data-bg-err]')).toContainText('spot işlem yapmıyor');
  await expect(page.locator('[data-mode]')).toContainText('Örnek veriyle çalışır.');
  expect(await page.evaluate(() => localStorage.getItem('ika-canli-baglanti-v1'))).toBeNull();
});

test('canlı: coin listesi boşken "Fiyat" sayfası paneli durdurmaz', async ({ page }) => {
  await mock(page, { data: { whitelist: { whitelist: [] }, status: [] } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'fiyat');
  await expect(page.locator('main')).toContainText('Listede coin yok.');
  await open(page, 'durum');
  await expect(page.locator('#h-ekran')).toBeVisible();
});

test('canlı: açık ağdaki şifresiz adrese parola gönderilmez', async ({ page }) => {
  const st = await mock(page);
  await open(page, 'baglanti');
  await page.getByLabel('Sunucu adresi').fill('http://ornek.com:8080');
  await page.getByLabel('Kullanıcı adı').fill(USER);
  await page.getByLabel('Parola').fill(PASS);
  await page.getByRole('button', { name: 'Bağlan', exact: true }).click();
  await expect(page.locator('[data-bg-err]')).toContainText('şifresiz ve açık ağda');
  expect(st.calls.length).toBe(0);
});

test('canlı: veri yenilenirken yazılan değer silinmez', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'ayarlar');
  // Sayfa yeniden yüklenince panel yeniden bağlanır ve ekranı bir kez daha çizer. Test o çizimi bekler.
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  const input = page.locator('main input[data-param]').first();
  await input.scrollIntoViewIfNeeded();
  if (!(await input.isVisible())) { await page.locator('main details[data-group] summary').first().click(); }
  await input.fill('1,'); 
  st.down = true;
  await page.waitForTimeout(1300);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('1,');
});

// İkinci incelemenin bulguları.
test('canlı: örnek veriyle açılan pencere panel canlıya geçince satış göndermez', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  // Sayfa yenilenir. İlk okuma gecikir. Okur o sırada örnek veriyi görür.
  let release; const hold = new Promise(r => { release = r; });
  await page.route('**/api/v1/show_config', async route => { await hold; route.fallback(); });
  await page.reload();
  await expect(page.locator('[data-mode]')).not.toContainText('Canlı bağlantı.');
  await page.locator('[data-act="acil"]').first().click();
  await page.locator('#dlg[open] [data-act="acil-pick"][data-arg="all"]').click();
  await page.waitForTimeout(600);
  release();
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await expect(page.locator('#dlg[open]')).toHaveCount(0);
  expect(st.sent.length).toBe(0);
});

test('canlı: zaman aşımında panel "gönderilemedi" demez, "bilinmiyor" der', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coin/ETH');
  await page.route('**/api/v1/locks', route => (route.request().method() === 'POST' ? route.abort() : route.fallback()));
  await page.locator('main [data-act="lock"][data-arg="ETH"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Sonucu bilinmiyor: ETH alımını dondurma.');
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('İş tamamlanmadı.');
  await expect(page.locator('main')).toContainText('Bu liste panelin bu tarayıcıda sakladığı son 300 olayı gösterir.');
});

test('canlı: durdurmadan sonra Freqtrade yeniden çalışırsa panel bunu söyler', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  await page.locator('main [data-act="acil-do"][data-arg="entry"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Yeni alım durdu.');
  // Sunucu yeniden başlar ve alım kendiliğinden açılır.
  st.over.show_config = { ...DATA().show_config, state: 'running' };
  await expect(page.locator('main')).toContainText('Yeni alımı siz durdurmuştunuz ama Freqtrade yeniden alım yapıyor.');
});

// Gerçek olaylar: panel iki okuma arasındaki farkı olay olarak söyler.
test('canlı: koruyucu emir kaybolunca panel bunu duyurur ve kayda yazar', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  const d = DATA(); d.status[0].orders = [];
  st.over.status = d.status;
  await expect(page.locator('[data-toast].show')).toContainText('BTC koruyucu satış emri borsada görünmüyor.');
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('BTC koruyucu satış emri borsada görünmüyor.');
  await expect(page.locator('main')).toContainText(page.viewportSize().width >= 1024 ? 'Olay' : 'Bu kayıt bir olaydır.');
});

test('canlı: işlem kapanınca olay kayda yazılır ama ekranda uyarı çıkmaz', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'gecmis');
  st.over.status = [];
  await expect(page.locator('main')).toContainText('BTC işlemi kapandı.');
  await expect(page.locator('[data-toast].show')).toHaveCount(0);
});

// Kurallar gerçek olaylarla çalışır: olay, koşul ve iş.
test('canlı: günlük kayıp sınırı geçince IKA yeni alımı kendisi durdurur', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  st.over.daily = { data: [{ rel_profit: -0.05 }] };
  await expect(page.locator('[data-toast].show')).toContainText('Kural K04 çalıştı. Gönderilen iş: yeni alımı durdurma.');
  expect(st.sent.map(x => x.m + ' ' + x.path)).toEqual(['POST pause']);
  await expect(page.locator('main')).toContainText('Freqtrade yeni alım yapmıyor.');
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('Kural K04 seçildi: Günlük kayıp sınırı.');
  await expect(page.locator('main')).toContainText(page.viewportSize().width >= 1024 ? 'IKA' : 'Bu işi IKA yaptı.');
  // Olay yalnız bir kez işlenir. Sonraki okumalar yeni komut göndermez.
  await page.waitForTimeout(1200);
  expect(st.sent.length).toBe(1);
});

test('canlı: soran kural kararı "Durum" sayfasına getirir ve cevap tek tıkla verilir', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  st.over.health = { last_process_ts: Math.floor(Date.now() / 1000) - 3600 };
  await expect(page.locator('main')).toContainText('Freqtrade yeniden başlatılsın mı?');
  expect(st.sent.length).toBe(0);
  await page.locator('main [data-act="karar"]').filter({ hasText: 'Bekle' }).first().click();
  await expect(page.locator('main [data-act="karar"]')).toHaveCount(0);
  // Verilen karar olay kaydına yazılır.
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('Kararınız: Bekle.');
  expect(st.sent.length).toBe(0);
});

test('canlı: pay sınırı aşılınca panel fazla kısmı kendi başına satar', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  // Panel nöbetçiyi aradı ve bulamadı. Satışı panel kendisi gönderir.
  await page.waitForTimeout(800);
  const d = DATA(); d.status[0].amount = 0.006;
  st.over.status = d.status;
  await expect(page.locator('[data-toast].show')).toContainText('Gönderilen iş: BTC kısmi satışı');
  await page.waitForTimeout(1200);
  // Satış bir kez gider ve karar kartı açılmaz.
  expect(st.sent.length).toBe(1);
  expect(st.sent[0].path).toBe('forceexit');
  expect(st.sent[0].body.tradeid).toBe('7');
  expect(st.sent[0].body.amount).toBeGreaterThan(0);
  expect(st.sent[0].body.amount).toBeLessThan(0.006);
  await expect(page.locator('main [data-act="karar"]')).toHaveCount(0);
});

test('canlı: iki sekme açıkken IKA aynı işi iki kez göndermez', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  const other = await page.context().newPage();
  await open(other, 'durum');
  await expect(other.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  st.over.daily = { data: [{ rel_profit: -0.05 }] };
  await expect(page.locator('main')).toContainText('Freqtrade yeni alım yapmıyor.');
  await expect(other.locator('main')).toContainText('Freqtrade yeni alım yapmıyor.');
  await page.waitForTimeout(1500);
  expect(st.sent.map(x => x.m + ' ' + x.path)).toEqual(['POST pause']);
});

test('canlı: Freqtrade yeniden başlarsa ve sınır hâlâ aşılmışsa IKA alımı yeniden durdurur', async ({ page }) => {
  const st = await mock(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  st.over.daily = { data: [{ rel_profit: -0.05 }] };
  await expect(page.locator('main')).toContainText('Freqtrade yeni alım yapmıyor.');
  expect(st.sent.length).toBe(1);
  // Sunucu yeniden başladı. Freqtrade durdurmayı unuttu.
  st.over.show_config = { ...DATA().show_config, state: 'running' };
  await expect(page.locator('[data-toast].show')).toContainText('IKA yeni alımı yeniden durdurdu.');
  expect(st.sent.map(x => x.m + ' ' + x.path)).toEqual(['POST pause', 'POST pause']);
  await page.waitForTimeout(1200);
  expect(st.sent.length).toBe(2);
});

test('canlı: bağlantı sayfası IKA\'nın kendi başına ne yaptığını söyler', async ({ page }) => {
  await mock(page);
  await connect(page);
  await expect(page.locator('main')).toContainText('Panel kuralın satışını size sormadan gönderir.');
  await expect(page.locator('main')).toContainText('Kurallar yalnız bu panel açıkken çalışır.');
});

/* Sahte nöbetçi. Nöbetçi sunucuda 7/24 çalışan programdır. */
async function nobetci(page, ilk = {}) {
  const nb = { imza: '', put: [], kayit: [{ at: NOW, who: 'IKA', text: 'Kural K03 için iş gönderildi: yeni alımı durdurma.' }], ...ilk };
  await page.context().route('**/ika/**', async route => {
    const req = route.request(), yol = new URL(req.url()).pathname;
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.headers().authorization !== 'Bearer A') return json(401, { error: 'Oturum geçerli değil.' });
    if (req.method() === 'PUT' && yol === '/ika/coin') { const p = req.postDataJSON(); (nb.coin = nb.coin || []).push(p); if (p.karar === 'onayla') { nb.onayli = [...(nb.onayli || []), p.coin]; if (nb.dis) nb.dis.aday = null; } if (p.karar === 'cikar') nb.onayli = (nb.onayli || []).filter(c => c !== p.coin); return json(200, { ok: true }); }
    // Sahte nöbetçi vaka işini kaydeder. "gor" işi kartı "görüldü" aşamasına taşır. Öbür işi reddeder.
    if (req.method() === 'PUT' && yol === '/ika/vaka') {
      const p = req.postDataJSON(); (nb.vakaIs = nb.vakaIs || []).push(p);
      const k = nb.vaka && nb.vaka.kartlar.find(x => x.id === p.id);
      if (!k || p.eylem !== 'gor' || k.asama !== 'yeni') return json(400, { error: 'Vaka zaten görüldü.' });
      k.asama = 'goruldu'; return json(200, { ok: true });
    }
    if (req.method() === 'PUT' && yol === '/ika/kayit') { const p = req.postDataJSON(); nb.put.push(p); nb.imza = 'sunucu-' + nb.put.length; nb.son = p; return json(200, { ok: true, imza: nb.imza }); }
    if (yol === '/ika/durum') return json(200, { v: 1, okuma: 'ok', sonOkuma: NOW, imza: nb.imza, kuralSurumu: 1, ayarSurumu: 1, sanal: true, bekleyen: 0, dis: nb.dis ? { ...nb.dis, at: Date.now() } : null, onayli: nb.onayli || [], kanit: nb.kanit || null, bildirim: nb.bildirim || { acik: false, son: 0, hata: false }, kayit: nb.kayit, ...(nb.vaka ? { vaka: nb.vaka } : {}) });
    return json(404, {});
  });
  return nb;
}

test('canlı: nöbetçi varsa panel kurallarını gönderir ve nöbetçinin durumunu gösterir', async ({ page }) => {
  await mock(page);
  const nb = await nobetci(page);
  await connect(page);
  const main = page.locator('main');
  await expect(main).toContainText('Nöbetçi çalışıyor ve Freqtrade\'i okuyor.');
  await expect(main).toContainText('Kurallar panel kapalıyken de çalışır.');
  await expect(main).not.toContainText('Kurallar yalnız bu panel açıkken çalışır.');
  await expect(main).toContainText('Kural K03 için iş gönderildi: yeni alımı durdurma.');
  // Nöbetçide kayıt yoktu. Panel kaydı bir kez gönderdi.
  expect(nb.put.length).toBe(1);
  expect(nb.put[0].rules.v).toBe(1);
  expect(nb.put[0].live.params.dayLoss).toBe(2);
  expect(JSON.stringify(nb.put[0])).not.toContain('deneme-parola');
});

test('canlı: nöbetçide başka kayıt varsa panel kaydı ezmez, düğmeyle sorar', async ({ page }) => {
  await mock(page);
  const nb = await nobetci(page, { imza: 'baska-cihaz' });
  await connect(page);
  const main = page.locator('main');
  await expect(main).toContainText('Nöbetçideki kurallar bu tarayıcıdaki kurallardan farklı.');
  await page.waitForTimeout(900);
  expect(nb.put.length).toBe(0);
  await page.getByRole('button', { name: 'Bu tarayıcıdaki kuralları nöbetçiye gönder' }).click();
  await expect(page.locator('[data-toast].show')).toContainText('Kurallar nöbetçiye gönderildi.');
  expect(nb.put.length).toBe(1);
});

test('canlı: nöbetçinin hatası Freqtrade bağlantısını kapatmaz', async ({ page }) => {
  await mock(page);
  await page.context().route('**/ika/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
  await connect(page);
  await expect(page.locator('main')).toContainText('Panel sunucuda nöbetçi bulamadı.');
  await page.waitForTimeout(900);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
});

test('canlı: panel bağlanırken gördüğü sorunda kendi başına satış yapmaz, önce sorar', async ({ page }) => {
  const d = DATA(); d.status[0].amount = 0.006;
  const st = await mock(page, { data: { status: d.status } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  await expect(page.locator('main')).toContainText('Pay sınırı aşıldı: IKA bu işi yapsın mı?');
  await page.waitForTimeout(900);
  expect(st.sent.length).toBe(0);
  await page.locator('main [data-act="karar"]').filter({ hasText: 'Evet, yap' }).first().click();
  await expect(page.locator('[data-toast].show')).toContainText('Gönderilen iş: BTC kısmi satışı');
  expect(st.sent.length).toBe(1);
  expect(st.sent[0].body.amount).toBeLessThan(0.006);
});

// Koşullu düğme kapısı: canlıda çalışmayan düğme ekranda durmaz.
const PAGES = ['ozet', 'durum', 'vakalar', 'kararlar', 'coinler', 'coin/BTC', 'coin/ETH', 'fiyat', 'gecmis', 'kurallar', 'deneme', 'rehber', 'ayarlar', 'diger', 'baglanti'];
test('canlı: hiçbir sayfada çalışmayan düğme yoktur', async ({ page }) => {
  const { LIVE_ALLOWED, LIVE_COMMANDS } = await import('../uygulama/src/domain/live.js');
  await mock(page); await connect(page);
  await expect(page.getByText('Canlı bağlantı.')).toBeVisible();
  const bad = [];
  for (const h of PAGES) {
    await page.evaluate(x => { location.hash = x; }, h);
    // Geniş ekranda "Diğer" sayfası yoktur. Adres "Özet" sayfasına döner.
    await expect(page).toHaveURL(new RegExp('#' + (h === 'diger' && page.viewportSize().width >= 1024 ? 'ozet' : h) + '$'));
    await page.waitForTimeout(150);
    const acts = await page.locator('main [data-act]:not([disabled])').evaluateAll(els => [...new Set(els.map(e => e.dataset.act))]);
    for (const a of acts) if (!LIVE_ALLOWED.has(a) && !LIVE_COMMANDS.has(a)) bad.push(h + ': ' + a);
  }
  expect(bad, 'canlıda çalışmayan düğmeler: ' + bad.join(', ')).toEqual([]);
});

test('canlı: "Şimdi yapılacak iş" kartı iş yokken bunu söyler ve düğme göstermez', async ({ page }) => {
  await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  const card = page.locator('main section[aria-labelledby="d0"]');
  await expect(card).toContainText('Şu an yapılacak iş yok.');
  await expect(card.locator('button, a')).toHaveCount(0);
});

test('canlı: kart korumasız işlemi gösterir ve tek tıkla coin sayfasını açar', async ({ page }) => {
  await mock(page, { data: { status: [{ ...DATA().status[0], orders: [] }] } }); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  const card = page.locator('main section[aria-labelledby="d0"]');
  await expect(card).toContainText('BTC işleminin koruyucu satış emri borsada görünmüyor.');
  await card.getByRole('link', { name: 'BTC sayfasını aç' }).click();
  await expect(page).toHaveURL(/#coin\/BTC$/);
});

test('canlı: Freqtrade yeniden alım yaparsa kart tek tıkla alımı durdurur', async ({ page }) => {
  const st = await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  await page.locator('main [data-act="acil-do"][data-arg="entry"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Yeni alım durdu.');
  st.over.show_config = { ...DATA().show_config, state: 'running' };
  const card = page.locator('main section[aria-labelledby="d0"]');
  await expect(card).toContainText('Freqtrade yeniden alım yapıyor.');
  const n = st.sent.length;
  await card.locator('[data-act="acil-do"][data-arg="entry"]').click();
  await expect.poll(() => st.sent.slice(n).map(x => x.path)).toContain('pause');
});

test('canlı: kural pencerede kapatılınca son onay ister, onaydan sonra kapanır ve sunucuya istek gitmez', async ({ page }) => {
  const wide = page.viewportSize().width >= 1024;
  const st = await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'kurallar');
  await expect(page.locator('main')).toContainText('Riski artıran değişiklik son onayınızı ister.');
  { await page.locator('main [data-row="K04"] [data-act="rule-menu"]').click(); await page.locator('#dlg[open] [data-act="rule-dialog"]').click(); }
  await page.locator('#dlg[open] [data-act="r-enabled"]').click();
  await page.locator('#dlg[open] [data-act="r-save"]').click();
  await expect(page).toHaveURL(/#kararlar$/);
  await page.locator('main [data-act="karar"]').filter({ hasText: 'Son onay' }).click();
  await open(page, 'kurallar');
  await expect(page.locator('main [data-row="K04"]')).toContainText('Kural kapalı.');
  expect(st.sent.length, 'kural kaydı sunucuya istek göndermez').toBe(0);
  // Kural sayfa yenilenince geri gelir.
  await page.reload();
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'kurallar');
  await expect(page.locator('main [data-row="K04"]')).toContainText('Kural kapalı.');
});

test('canlı: eski editör adresi kural sayfasını ve editörü açar', async ({ page }) => {
  await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'editor/K04');
  await expect(page).toHaveURL(/#kural\/K04$/);
  await expect(page.locator('dialog.ed-ws[open]')).toBeVisible();
});

// Sonuçlar: kapanan işlemler ve kâr zarar işlem sunucusundan okunur.
const CLOSED = (id, pair, abs, ratio, reason) => ({ trade_id: id, pair, base_currency: pair.split('/')[0], is_open: false, close_profit_abs: abs, close_profit: ratio, close_timestamp: NOW - id * 60000, exit_reason: reason });
const RESULT = { profit: { current_drawdown: 0.031, profit_closed_coin: 7.5, closed_trade_count: 2, winning_trades: 1, losing_trades: 1 },
  trades: { trades: [CLOSED(1, 'ETH/USDT', -4.5, -0.045, 'stop_loss'), CLOSED(2, 'BTC/USDT', 12, 0.12, 'roi')] },
  performance: [{ pair: 'BTC/USDT', profit_abs: 12, count: 1 }, { pair: 'ETH/USDT', profit_abs: -4.5, count: 1 }] };
test('canlı: toplam kâr zarar "Durum" sayfasında, kapanan işlemler "Geçmiş" sayfasında görünür', async ({ page }) => {
  const wide = page.viewportSize().width >= 1024;
  await mock(page, { data: RESULT }); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  const sec = page.locator('main section[aria-labelledby="d7"]');
  await expect(sec).toContainText('Kapanan işlemlerin toplamı 7,5 USDT kâr.');
  await expect(sec).toContainText('2 işlem kapandı. 1 işlem kârla, 1 işlem zararla kapandı.');
  if (!wide) await sec.locator('[data-group="coin-sonuc"] > summary').click();
  await expect(sec.locator('[data-group="coin-sonuc"]')).toContainText('Toplam 4,5 USDT zarar.');
  await sec.getByRole('link', { name: 'Kapanan işlemleri gör' }).click();
  await expect(page).toHaveURL(/#gecmis$/);
  await expect(page.locator('main')).toContainText('Koruyucu satış çalıştı.');
  await expect(page.locator('main')).toContainText('12 USDT kâr. Yüzde 12.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('canlı: sunucu sonuç vermezse panel sıfır yazmaz, "okunamadı" der', async ({ page }) => {
  await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'durum');
  await expect(page.locator('main section[aria-labelledby="d7"]')).toContainText('Toplam kâr ve zarar okunamadı.');
  await expect(page.locator('main section[aria-labelledby="d7"]')).toContainText('Coin başına sonuç okunamadı.');
});

// Kalan Freqtrade işleri.
test('canlı: coin kara listeye tek tıkla girer, listeden çıkarmak onay ister', async ({ page }) => {
  const st = await mock(page, { data: { blacklist: { blacklist: [] } } }); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coin/ETH');
  await page.locator('main [data-act="kara-al"][data-arg="ETH"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('ETH kara listeye alındı.');
  expect(st.sent.at(-1)).toMatchObject({ m: 'POST', path: 'blacklist', body: { blacklist: ['ETH/USDT'] } });
  await open(page, 'coinler');
  const sec = page.locator('main section[aria-labelledby="cl2"]');
  await expect(sec).toContainText('ETH/USDT');
  await sec.locator('[data-act="kara-cikar"]').click();
  await expect(page.locator('#dlg[open]')).toContainText('Bu iş riski artırır.');
  await expect(page.locator('#dlg[open] [data-act="dlg-close"]')).toBeFocused();
  expect(st.sent.filter(x => x.m === 'DELETE').length).toBe(0);
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="canli-onay"]').click();
  await expect(sec).toContainText('Kara listede coin yok.');
  expect(st.sent.at(-1)).toMatchObject({ m: 'DELETE', path: 'blacklist' });
});

test('canlı: Freqtrade\'in koyduğu kilit nedeniyle görünür ve açma düğmesi yoktur', async ({ page }) => {
  const end = new Date(2026, 11, 8, 10, 30, 0).getTime();
  await mock(page, { data: { locks: { locks: [{ id: 9, active: true, pair: '*', reason: 'MaxDrawdown', lock_end_timestamp: end }] } } }); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'coinler');
  const sec = page.locator('main section[aria-labelledby="cl2"]');
  await expect(sec).toContainText('Bütün coinler');
  await expect(sec).toContainText('Neden: MaxDrawdown.');
  await expect(sec).toContainText('Kilit 8 Aralık 10:30 saatinde biter.');
  await expect(sec).toContainText('Kara liste okunamadı.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('canlı: "Ayarı yeniden okut" önce onay ister, sonra tek istek gönderir', async ({ page }) => {
  const st = await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.locator('main [data-act="ayar-okut"]').click();
  await expect(page.locator('#dlg[open]')).toContainText('Yeni alım yeniden açılabilir.');
  expect(st.sent.length).toBe(0);
  await page.waitForTimeout(600);
  await page.locator('#dlg[open] [data-act="canli-onay"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Freqtrade ayarını yeniden okuyor.');
  expect(st.sent.map(x => x.path)).toEqual(['reload_config']);
});

test('canlı: sunucu kara liste isteğini cevabın içinde reddederse panel "alındı" demez', async ({ page }) => {
  const st = await mock(page, { data: { blacklist: { blacklist: [] } } }); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.context().route('**/api/v1/blacklist', async r => r.request().method() === 'POST' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ blacklist: [], errors: { 'ETH/USDT': { error_msg: 'Pair ETH/USDT is not a valid wildcard.' } } }) }) : r.fallback());
  await open(page, 'coin/ETH');
  await page.locator('main [data-act="kara-al"][data-arg="ETH"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Sunucu kabul etmedi');
  expect(st.sent.length).toBe(0);
});

test('canlı kayıt varken "Örneği baştan başlat" kuralları sormadan silmez', async ({ page }) => {
  const wide = page.viewportSize().width >= 1024;
  await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  // Canlıda bir kural kapatılır ve onaylanır.
  await open(page, 'kurallar');
  { await page.locator('main [data-row="K04"] [data-act="rule-menu"]').click(); await page.locator('#dlg[open] [data-act="rule-dialog"]').click(); }
  await page.locator('#dlg[open] [data-act="r-enabled"]').click();
  await page.locator('#dlg[open] [data-act="r-save"]').click();
  await page.locator('main [data-act="karar"]').filter({ hasText: 'Son onay' }).click();
  await open(page, 'baglanti');
  // Panel bir iş gönderirken bağlantıyı kesmez. Yavaş makinede iş sürebilir. Bu yüzden deneme yinelenir.
  await expect(async () => {
    await page.locator('main [data-act="baglanti-kes"]').click();
    await expect(page.locator('[data-mode]')).not.toContainText('Canlı bağlantı.', { timeout: 1000 });
  }).toPass();
  await open(page, 'deneme');
  await page.locator('main [data-act="reset-demo"]').click();
  await expect(page.locator('#dlg[open]')).toContainText('Kurallar da silinsin mi?');
  await expect(page.locator('#dlg[open] [data-act="dlg-close"]')).toBeFocused();
  await page.locator('#dlg[open] [data-act="reset-demo"][data-arg="koru"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('Kurallarınız duruyor.');
  await open(page, 'kurallar');
  await expect(page.locator('main [data-row="K04"]')).toContainText('Kural kapalı.');
});

test('canlı: nöbetçi çalışıyorsa panel satışı nöbetçiye bırakır', async ({ page }) => {
  const st = await mock(page);
  await nobetci(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await expect(page.locator('main')).toContainText('Nöbetçi çalışıyor ve Freqtrade\'i okuyor.');
  await expect(page.locator('main')).toContainText('Panel açıkken de satışı nöbetçi gönderir.');
  await open(page, 'durum');
  const d = DATA(); d.status[0].amount = 0.006;
  st.over.status = d.status;
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('Bu satışı sunucudaki nöbetçi gönderir');
  expect(st.sent.length).toBe(0);
  await expect(page.locator('main [data-act="karar"]')).toHaveCount(0);
});

test('canlı: nöbetçinin dış gözü USDT düşüşünü görünce panel alımı durdurur ve sorar', async ({ page }) => {
  test.setTimeout(90000);
  const st = await mock(page);
  const nb = await nobetci(page, { dis: { exchUp: true, exchDownMin: 0, usdt: 1, delist: [] } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await expect(page.locator('main')).toContainText('Nöbetçi çalışıyor ve Freqtrade\'i okuyor.');
  await expect(page.locator('main')).toContainText('USDT fiyatı');
  nb.dis.usdt = 0.97;
  await open(page, 'durum');
  // Panel nöbetçiyi 30 saniyede bir yoklar.
  await expect(page.locator('main')).toContainText('USDT değer kaybediyor. Ne yapılsın?', { timeout: 45000 });
  expect(st.sent.map(x => x.m + ' ' + x.path)).toEqual(['POST pause']);
});

test('canlı: nöbetçinin bulduğu coin adayı panelde görünür, panel coini kendi başına eklemez', async ({ page }) => {
  const st = await mock(page);
  const nb = await nobetci(page, { dis: { exchUp: true, exchDownMin: 0, usdt: 1, delist: [], aday: { coin: 'SOL', ageDays: 1900, spreadPct: 0.02 } } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await expect(page.locator('main')).toContainText('Yeni coin adayı');
  await expect(page.locator('main')).toContainText('SOL. Kararınız "Kararlar" bölümünde bekler.');
  await open(page, 'gecmis');
  await expect(page.locator('main')).toContainText('Yeni coin adayı: SOL.');
  expect(st.sent.length).toBe(0);
  expect(nb.coin || []).toEqual([]);
});

test('canlı: onayla eklenen coin bağlantı sayfasında görünür ve düğmeyle çıkar', async ({ page }) => {
  await mock(page);
  const nb = await nobetci(page, { onayli: ['SOL'] });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await expect(page.locator('main')).toContainText('Onayınızla eklenen coinler');
  await page.locator('main [data-act="nobet-coin-cikar"]').click();
  await expect(page.locator('[data-toast].show')).toContainText('SOL listeden çıkarıldı.');
  expect(nb.coin).toEqual([{ coin: 'SOL', karar: 'cikar' }]);
  await expect(page.locator('main')).not.toContainText('Onayınızla eklenen coinler');
});

test('canlı: bağlantı sayfası alım kuralının geçmiş denemesini açıkça söyler', async ({ page }) => {
  await mock(page);
  const kanit = { v: 1, at: NOW, from: Date.UTC(2023, 1, 1), to: Date.UTC(2026, 11, 1), pairs: ['BTC/USDT', 'ETH/USDT'], trades: 78, wins: 50, losses: 28, avgPct: -0.22, totalUsdt: -3.33, stakeUsdt: 20, startUsdt: 1000, marketPct: 79.92, ddPct: 1.54, stopN: 17, stopUsdt: -27.5 };
  await nobetci(page, { kanit });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'baglanti');
  const b = page.locator('main');
  await expect(b.locator('[data-kanit="kotu"]')).toHaveText('Alım kuralı geçmiş denemede kazandırmadı.');
  await expect(b).toContainText('Kural bu sürede 78 alım yaptı.');
  await expect(b).toContainText('yüzde 79,92 kazanç');
  await expect(b).toContainText('Geçmiş sonuç geleceği göstermez.');
});

test('canlı: geçmiş deneme yoksa bağlantı sayfası bunu söyler', async ({ page }) => {
  await mock(page);
  await nobetci(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'baglanti');
  await expect(page.locator('main [data-kanit="yok"]')).toHaveText('Geçmiş deneme henüz yapılmadı.');
});

test('canlı: bağlantı sayfası telefon bildiriminin durumunu söyler', async ({ page }) => {
  await mock(page);
  const nb = await nobetci(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'baglanti');
  await expect(page.locator('main')).toContainText('Kapalı. Bildirimi sunucudaki "bildirim.sh" betiği açar.');
  nb.bildirim = { acik: true, son: 0, hata: false };
  await page.reload(); await open(page, 'baglanti');
  await expect(page.locator('main')).toContainText('Açık. Nöbetçi henüz mesaj göndermedi.');
});

// "Özet" sayfası: panel açılınca gelen ilk sayfa.
const KANIT = { v: 1, at: NOW, from: Date.UTC(2023, 1, 1), to: Date.UTC(2026, 11, 1), pairs: ['BTC/USDT', 'ETH/USDT'], trades: 78, wins: 50, losses: 28, avgPct: -0.22, totalUsdt: -3.33, stakeUsdt: 20, startUsdt: 1000, marketPct: 79.92, ddPct: 1.54, stopN: 17, stopUsdt: -27.5 };
const olcu = page => page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 14).length }));

test('özet: panel adres boşken "Özet" sayfasını açar ve örnek veriyi açıkça söyler', async ({ page }) => {
  await page.goto('/ika-panel.html');
  await expect(page.locator('#h-ekran')).toHaveText('Özet');
  const b = page.locator('main');
  await expect(b.locator('[data-mod="ornek"]')).toContainText('Örnek veri. Panel borsaya bağlı değil.');
  // Telefonda parçalar bu sırayla alt alta durur. Geniş ekranda son dört parça iki sütuna dizilir.
  const basliklar = await b.locator('h2').allTextContents();
  expect(basliklar.slice(0, 3)).toEqual(page.viewportSize().width < 1024 ? ['Veri ve mod', 'Paranız', 'Şimdi yapılacak iş'] : ['Veri ve mod', 'Paranız', 'Coinler ve dönem']);
  // Bugünün sonucu toplam paranın hemen altında işaretli sayıdır.
  await expect(b.locator('#o3').locator('xpath=ancestor::section').locator('[data-bugun-kisa]')).toContainText('USDT');
  expect([...basliklar].sort()).toEqual(['Alım kuralının sonucu', 'Coinler ve dönem', 'Paranız', 'Siz yokken olanlar', 'Sınırlar', 'Veri ve mod', 'Şimdi yapılacak iş'].sort());
  if (page.viewportSize().width < 1024) expect(basliklar).toEqual(['Veri ve mod', 'Paranız', 'Şimdi yapılacak iş', 'Siz yokken olanlar', 'Coinler ve dönem', 'Sınırlar', 'Alım kuralının sonucu']);
  await expect(b).not.toContainText('Sistemin ayrıntıları');
  const m = await olcu(page); expect(m.over).toBeLessThanOrEqual(0); expect(m.small).toBe(0);
  // "Durum" sayfası silinmedi. Sayfanın altındaki bağlantı onu açar.
  await b.getByRole('link', { name: 'Durum sayfasını aç' }).last().click();
  await expect(page.locator('#h-ekran')).toHaveText('Durum');
});

test('ikili seçenek: kural editöründe "Kural açık mı?" bir anahtardır ve klavyeyle değişir', async ({ page }) => {
  await page.goto('/ika-panel.html#editor/K04');
  const ed = page.locator('dialog.ed-ws[open]');
  await expect(ed).toBeVisible();
  // Telefonda ayarlar alttaki kapalı bölmededir. Bölme önce açılır.
  if (page.viewportSize().width < 1024) await ed.getByRole('button', { name: /Kuralın ayarları/ }).click();
  const sw = ed.getByRole('switch', { name: 'Kural açık mı?' });
  await expect(sw).toBeVisible();
  await expect(sw).toHaveAttribute('aria-checked', 'true'); await expect(sw).toContainText('Açık');
  // Eski iki düğme yoktur.
  await expect(ed.getByRole('button', { name: 'Kapalı', exact: true })).toHaveCount(0);
  await sw.focus(); await page.keyboard.press('Space');
  await expect(sw).toHaveAttribute('aria-checked', 'false'); await expect(sw).toContainText('Kapalı');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect((await sw.boundingBox()).height).toBeGreaterThanOrEqual(44);
});

test('ikili seçenek: hızlı kuralda "Evet" ve "Hayır" değeri bir anahtardır', async ({ page }) => {
  await page.goto('/ika-panel.html#editor/yeni');
  const b = page.locator('main');
  await expect(b.getByRole('heading', { name: 'Hızlı kural ekle' })).toBeVisible();
  // Evet ya da hayır değeri alan bir bilgi seçilir. Örnek: "Binance bağlantısı var".
  await b.getByRole('combobox', { name: 'Hangi bilgiye baksın?' }).click();
  await page.getByRole('option', { name: /bağlantısı var|portföyde|çalışıyor|İşlemi IKA yaptı|Açık işlem var|açıkladı|değişiklik var/ }).first().click();
  const sw = b.getByRole('switch', { name: 'Değer' });
  await expect(sw).toHaveAttribute('aria-checked', 'true'); await expect(sw).toContainText('Evet');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false'); await expect(sw).toContainText('Hayır');
});

/* Parmak hareketini taklit eder. İki motor da bu olayı kabul eder. */
const dokun = (page, tip, x, y, hedef = 'main') => page.evaluate(([tip, x, y, hedef]) => {
  const e = new Event(tip, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'touches', { value: tip === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
  document.querySelector(hedef).dispatchEvent(e);
}, [tip, x, y, hedef]);

test('çek yenile: sayfa en üstteyken aşağı çekip bırakınca sayfa yeniden yüklenir', async ({ page }) => {
  await page.goto('/ika-panel.html');
  await expect(page.locator('#h-ekran')).toHaveText('Özet');
  await page.evaluate(() => { window.__eski = true; });
  const g = page.locator('.pull');
  // Az çekiş yenilemez. Gösterge ne yapılacağını söyler.
  await dokun(page, 'touchstart', 100, 100); await dokun(page, 'touchmove', 100, 160);
  await expect(g).toHaveText('Yenilemek için aşağı çekin.');
  await dokun(page, 'touchend', 100, 160);
  await expect(g).toBeHidden();
  expect(await page.evaluate(() => window.__eski)).toBe(true);
  // Sayfa aşağı kaymışken çekiş yenilemez.
  await page.evaluate(() => window.scrollTo(0, 300));
  await dokun(page, 'touchstart', 100, 100); await dokun(page, 'touchmove', 100, 400); await dokun(page, 'touchend', 100, 400);
  expect(await page.evaluate(() => window.__eski)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  // Eşik geçilince gösterge değişir. Bırakınca sayfa yeniden yüklenir.
  await dokun(page, 'touchstart', 100, 100); await dokun(page, 'touchmove', 100, 300);
  await expect(g).toHaveText('Bırakın. Sayfa yenilenecek.');
  expect(parseFloat(await g.evaluate(e => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(14);
  // Sayfa yenilenirken eski sayfanın betiği kesilir. Bu yüzden bırakma adımının hatası yok sayılır.
  await Promise.all([page.waitForEvent('load'), dokun(page, 'touchend', 100, 300).catch(() => {})]);
  expect(await page.evaluate(() => window.__eski)).toBe(undefined);
  await expect(page.locator('#h-ekran')).toHaveText('Özet');
});

test('çek yenile: pencere açıkken çekiş sayfayı yenilemez', async ({ page }) => {
  await page.goto('/ika-panel.html');
  await page.evaluate(() => { window.__eski = true; });
  await page.getByRole('button', { name: 'Acil durdur' }).first().click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await dokun(page, 'touchstart', 100, 100, 'body'); await dokun(page, 'touchmove', 100, 400, 'body'); await dokun(page, 'touchend', 100, 400, 'body');
  await expect(page.locator('.pull')).toBeHidden();
  expect(await page.evaluate(() => window.__eski)).toBe(true);
});

test('özet: dönem ve görünüm seçilir, grafik çizilir, olay akışı ayrı görünür', async ({ page }) => {
  await page.goto('/ika-panel.html');
  const b = page.locator('main'), donem = b.getByRole('tablist', { name: 'Dönemi seç' }), gorunum = b.getByRole('tablist', { name: 'Görünümü seç' });
  await expect(donem.getByRole('tab', { name: 'Bugün' })).toHaveAttribute('aria-selected', 'true');
  await expect(b.locator('[data-bugun]')).toContainText('Bugün kapanan 2 işlemin sonucu');
  // Fare: dönem değişince toplam ve coin satırları değişir.
  await donem.getByRole('tab', { name: 'Hafta' }).click();
  await expect(donem.getByRole('tab', { name: 'Hafta' })).toHaveAttribute('aria-selected', 'true');
  await expect(b.locator('[data-bugun]')).toContainText('Son 7 günde kapanan 8 işlemin sonucu');
  await expect(b.locator('[data-islemler="liste"]')).toContainText('Bu dönemde kapanan');
  // Klavye: görünüm Enter tuşuyla değişir ve odak düğmede kalır.
  await gorunum.getByRole('tab', { name: 'Kutu' }).focus(); await page.keyboard.press('Enter');
  await expect(b.locator('[data-islemler="kutu"]')).toBeVisible();
  await expect(gorunum.getByRole('tab', { name: 'Kutu' })).toBeFocused();
  let m = await olcu(page); expect(m.over).toBeLessThanOrEqual(0); expect(m.small).toBe(0);
  // Grafik paketi yalnız "Grafik" görünümünde yüklenir.
  expect(await page.evaluate(() => !!globalThis.IkaGrafik)).toBe(false);
  await gorunum.getByRole('tab', { name: 'Grafik' }).click();
  await expect.poll(() => page.evaluate(() => (globalThis.IkaGrafik ? globalThis.IkaGrafik.cubuk.state.bars : 0))).toBe(7);
  await expect(b.locator('[data-ozet-grafik] canvas').first()).toBeVisible();
  await expect(b.locator('[data-grafik-yazi]')).toContainText('En iyi gün');
  await donem.getByRole('tab', { name: '28 gün' }).click();
  await expect.poll(() => page.evaluate(() => globalThis.IkaGrafik.cubuk.state.bars)).toBe(28);
  m = await olcu(page); expect(m.over).toBeLessThanOrEqual(0); expect(m.small).toBe(0);
  // Tek günle grafik çizilmez. Sayfa nedenini söyler.
  await donem.getByRole('tab', { name: 'Bugün' }).click();
  await expect(b.locator('[data-grafik-yazi]')).toContainText('Bugün tek gündür.');
  await expect(b.locator('[data-ozet-grafik]')).toHaveCount(0);
  // Olay akışı kart listesi değildir. Yüzeyi öbür parçalardan farklıdır.
  const renk = await page.evaluate(() => [getComputedStyle(document.querySelector('.u-akis')).backgroundColor, getComputedStyle(document.querySelector('#o3').closest('section')).backgroundColor]);
  expect(renk[0]).not.toBe(renk[1]);
});

test('özet: sekmelerde gösterge seçili sekmenin altına kayar, oklar seçimi taşır', async ({ page }) => {
  await page.goto('/ika-panel.html');
  const b = page.locator('main'), donem = b.getByRole('tablist', { name: 'Dönemi seç' }), ind = donem.locator('.tabs-ind');
  const hizali = async ad => { const [g, s] = await Promise.all([ind.boundingBox(), donem.getByRole('tab', { name: ad }).boundingBox()]); return Math.abs(g.x - s.x) < 2 && Math.abs(g.width - s.width) < 2; };
  await expect.poll(() => hizali('Bugün')).toBe(true);
  // Dört sekme tek satırda durur ve dokunma alanı en az 44 pikseldir.
  const kutular = await donem.getByRole('tab').evaluateAll(l => l.map(e => e.getBoundingClientRect()).map(r => [Math.round(r.top), r.height]));
  expect(new Set(kutular.map(k => k[0])).size).toBe(1); expect(Math.min(...kutular.map(k => k[1]))).toBeGreaterThanOrEqual(44);
  // Fare: gösterge yeni sekmeye kayar. Geçiş süresi sıfır değildir.
  await donem.getByRole('tab', { name: '14 gün' }).click();
  expect(parseFloat(await ind.evaluate(e => getComputedStyle(e).transitionDuration))).toBeGreaterThan(0);
  await expect.poll(() => hizali('14 gün')).toBe(true);
  await expect(donem.getByRole('tab', { name: '14 gün' })).toHaveAttribute('aria-selected', 'true');
  // Klavye: sağ ok bir sonraki sekmeyi seçer ve odak o sekmeye geçer. Tab tuşu yalnız seçili sekmede durur.
  await donem.getByRole('tab', { name: '14 gün' }).focus(); await page.keyboard.press('ArrowRight');
  await expect(donem.getByRole('tab', { name: '28 gün' })).toHaveAttribute('aria-selected', 'true');
  await expect(donem.getByRole('tab', { name: '28 gün' })).toBeFocused();
  await expect.poll(() => hizali('28 gün')).toBe(true);
  await page.keyboard.press('Home');
  await expect(donem.getByRole('tab', { name: 'Bugün' })).toBeFocused();
  expect(await donem.locator('[role="tab"][tabindex="0"]').count()).toBe(1);
  const m = await olcu(page); expect(m.over).toBeLessThanOrEqual(0); expect(m.small).toBe(0);
});

test('özet: canlı bağlantıda mod, nöbetçi, para ve kuralın sonucu ilk sayfada görünür', async ({ page }) => {
  await mock(page);
  await nobetci(page, { kanit: KANIT, bildirim: { acik: true, son: 0, hata: false } });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'ozet');
  const b = page.locator('main');
  // Sahte sunucu gerçek parayla çalışır. Sayfa bunu açıkça yazar.
  await expect(b.locator('[data-mod="gercek"]')).toContainText('Gerçek para. Emirler gerçek parayla gider.');
  await expect(b).toContainText('Nöbetçi çalışıyor.');
  await expect(b.locator('[data-bugun]')).toHaveText('Bugün kapanan 2 işlemin sonucu 1,2 USDT zarar.');
  await expect(b).toContainText('Açık işlemler bu sayıya girmez.');
  await expect(b).toContainText('Bu kayıtları sunucudaki nöbetçi yazdı.');
  await expect(b).toContainText('Kural K03 için iş gönderildi: yeni alımı durdurma.');
  await expect(b.locator('[data-kanit-ozet="kotu"]')).toHaveText('Alım kuralı geçmiş denemede kazandırmadı.');
  // Bildirim açık. Bu yüzden bildirim uyarısı görünmez.
  await expect(b).not.toContainText('Telefon bildirimi');
  const m = await olcu(page); expect(m.over).toBeLessThanOrEqual(0); expect(m.small).toBe(0);
});

test('özet: telefon bildirimi kapalıysa ve nöbetçi yoksa sayfa bunu söyler', async ({ page }) => {
  await mock(page);
  await nobetci(page);
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await open(page, 'ozet');
  await expect(page.locator('main [data-uyari]')).toContainText('Telefon bildirimi kapalı.');
  // Uyarılar durum satırlarıyla aynı işaret sütununda durur. Noktalı liste kullanılmaz.
  await expect(page.locator('main [data-uyari] li .t-mark').first()).toBeVisible();
  expect(await page.locator('main ul.t-list[data-uyari]').count()).toBe(0);
});

test('özet: alt menüdeki ilk sekme "Özet" sayfasıdır ve klavyeyle açılır', async ({ page }) => {
  await page.goto('/ika-panel.html#kararlar');
  await expect(page.locator('#h-ekran')).toBeVisible();
  const sekme = page.locator('a.t-tab[href="#ozet"]');
  await expect(sekme).toContainText('Özet');
  await sekme.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#h-ekran')).toHaveText('Özet');
  await expect(sekme).toHaveAttribute('aria-current', 'page');
});

/* Vakalar sayfası canlı bağlantıda nöbetçinin kartlarını gösterir. */
const VAKA = () => ({ hata: '', kayit: 'sqlite', ozet: { mod: 'kisitli', acik: 1, sizde: 0, dogrulanacak: 0, enOnemli: null },
  kartlar: [{ id: 'v1', tur: 'K03', baslik: 'Binance bağlantısı yok', oncelik: 'P2', satirlar: ['Bu bir sorundur.', 'Vakaya henüz kimse bakmadı. Sıra Binance\'te.'], asama: 'yeni', ciddiyet: 'sorun', sira: 'borsa', coin: null, acildi: NOW, son: null, metin: 'Binance yanıt vermiyor.', sustu: false, kontrol: {} }] });

test('canlı: vaka düğmesi işi nöbetçiye gönderir ve kart ilerler', async ({ page }) => {
  await mock(page);
  const nb = await nobetci(page, { vaka: VAKA() });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.evaluate(() => { location.hash = 'vakalar'; });
  const k = page.locator('main section.u-vaka');
  await expect(k).toHaveCount(1);
  await expect(page.locator('main')).toContainText('1 açık vaka var. Şu an sıra sizde değil.');
  await expect(page.locator('main')).not.toContainText('Bu vakalar örnektir.');
  await k.getByRole('button', { name: 'Gördüm' }).click();
  await expect(page.locator('[data-toast]')).toContainText('Vakayı gördünüz.');
  expect(nb.vakaIs).toEqual([{ id: 'v1', eylem: 'gor', veri: {} }]);
  await expect(k.getByRole('button', { name: 'İşe başladım' })).toBeVisible();
  // Nöbetçinin reddi okunur.
  await k.getByRole('button', { name: 'İşe başladım' }).click();
  await expect(page.locator('[data-toast]')).toContainText('Vaka zaten görüldü.');
  // Canlıda çalışmayan düğme yoktur.
  const { LIVE_ALLOWED, LIVE_COMMANDS } = await import('../uygulama/src/domain/live.js');
  const acts = await page.locator('main [data-act]:not([disabled])').evaluateAll(els => [...new Set(els.map(e => e.dataset.act))]);
  expect(acts.filter(a => !LIVE_ALLOWED.has(a) && !LIVE_COMMANDS.has(a))).toEqual([]);
});

test('canlı: kapanan vakalar ve günlük nöbetçiden okunur', async ({ page }) => {
  await mock(page);
  const v = VAKA();
  v.kartlar[0].gunluk = [{ at: NOW, yazi: 'IKA vakayı açtı.' }]; v.kartlar[0].eski = 0;
  v.kapananlar = [{ id: 'v0', tur: 'K10', baslik: 'Alım emri tekrar tekrar gerçekleşmiyor', coin: 'ETH', ciddiyet: 'uyari', acildi: NOW - 3600000, kapandi: NOW - 60000, sonuc: 'yanlis-alarm', ders: 'Emir gerçekleşti.',
    gunluk: [{ at: NOW - 60000, yazi: 'Siz vakayı yanlış alarm diye kapattınız. Nedeni şudur: Emir gerçekleşti.' }, { at: NOW - 3600000, yazi: 'IKA vakayı açtı.' }], eski: 0 }];
  v.kapaliEski = 3;
  await nobetci(page, { vaka: v });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.evaluate(() => { location.hash = 'vakalar'; });
  const k = page.locator('main section.u-vaka');
  await expect(k).toHaveCount(1);
  await k.getByText('Vakanın günlüğü').click();
  await expect(k.locator('.t-feed')).toContainText('IKA vakayı açtı.');
  const b = page.locator('main section', { has: page.getByRole('heading', { name: 'Kapanan vakalar' }) });
  await expect(b.locator('details')).toHaveCount(1);
  await b.locator('summary').click();
  await expect(b).toContainText('Yanlış alarm'); await expect(b).toContainText('Emir gerçekleşti.');
  await expect(b.locator('.t-feed li')).toHaveCount(2);
  await expect(b).toContainText('Daha eski 3 kapanan vaka burada gösterilmez.');
});

test('canlı: eski nöbetçi kapanan vakaları göndermezse sayfa bunu söyler', async ({ page }) => {
  await mock(page);
  await nobetci(page, { vaka: VAKA() });
  await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.evaluate(() => { location.hash = 'vakalar'; });
  await expect(page.locator('main section.u-vaka')).toHaveCount(1);
  await expect(page.locator('main')).toContainText('Sunucudaki nöbetçi günlüğü ve kapanan vakaları göndermiyor.');
  await expect(page.locator('main section.u-vaka')).not.toContainText('Vakanın günlüğü');
});

test('canlı: nöbetçi yoksa vakalar sayfası bunu söyler', async ({ page }) => {
  await mock(page); await connect(page);
  await expect(page.locator('[data-mode]')).toContainText('Canlı bağlantı.');
  await page.evaluate(() => { location.hash = 'vakalar'; });
  await expect(page.locator('main')).toContainText('Sunucuda nöbetçi yok. Vakaları nöbetçi tutar.');
  await expect(page.locator('main section.u-vaka')).toHaveCount(0);
});
