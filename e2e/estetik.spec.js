// Estetik kapısı: görünüş kuralları koşula bağlanır ve her sayfada ölçülür.
// Kural bozulursa test düşer. Böylece kusuru göz değil, kapı yakalar.
// Her kuralın bir adı vardır. Hata satırı kuralın adını ve bozan parçayı yazar.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/binance\.vision/, r => r.abort());
  await page.routeWebSocket(/binance\.vision/, ws => ws.close());
});

const open = async (page, hash) => { await page.goto('/ika-panel.html#' + hash); await expect(page.locator('#h-ekran')).toBeVisible(); };
const SAYFALAR = ['ozet', 'kararlar', 'coinler', 'coin/BTC', 'kurallar', 'kural/K01', 'durum', 'vakalar', 'fiyat', 'gecmis', 'ayarlar', 'deneme', 'rehber', 'baglanti', 'diger'];

/* Sayfada çalışır. Bozulan kuralların listesini döndürür. */
function denetle() {
  const out = [], wide = innerWidth >= 1024, rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const gorunur = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('.sr-only, [hidden], details:not([open]) > :not(summary)'); };
  const ad = el => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '') + ' "' + (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) + '"');
  const boz = (kural, el, not) => out.push(kural + ': ' + (el ? ad(el) : '') + (not ? ' (' + not + ')' : ''));
  const kok = document.querySelector('#dlg[open]') || document.body, main = document.querySelector('main');
  const hepsi = sel => [...kok.querySelectorAll(sel)].filter(gorunur);

  // K1. Sayfa yana taşmaz.
  if (document.documentElement.scrollWidth > innerWidth + 1) boz('K1 yana taşma', null, document.documentElement.scrollWidth + ' > ' + innerWidth);

  // K2. Yazı dikey dizilmez. K12. Yazı 14 pikselden küçük olmaz.
  for (const el of hepsi('main *, .t-top *, #dlg[open] *')) {
    const t = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); if (!t) continue;
    const s = getComputedStyle(el), fs = parseFloat(s.fontSize), r = el.getBoundingClientRect();
    if (fs < 14) boz('K12 küçük yazı', el, fs + ' px');
    if (t.length >= 6 && !/\s/.test(t.slice(0, 6)) && r.width < fs * 1.6 && s.display !== 'inline') boz('K2 dikey yazı', el, Math.round(r.width) + ' px');
  }

  // K3. Aynı gruptaki düğmeler aynı boydadır. Alt alta duran düğmeler aynı genişliktedir.
  for (const g of hepsi('.btn-row, .u-menu, .t-opts, .u-sim, .seg, .tabs, .u-row-acts')) {
    const b = [...g.querySelectorAll('.btn, [role="tab"], .seg > button')].filter(gorunur).map(x => x.getBoundingClientRect()); if (b.length < 2) continue;
    const h = b.map(r => Math.round(r.height)), w = b.map(r => Math.round(r.width)), x = b.map(r => Math.round(r.left));
    if (Math.max(...h) - Math.min(...h) > 1) boz('K3 düğme boyu eşit değil', g, h.join(','));
    const altAlta = new Set(x).size === 1 && new Set(b.map(r => Math.round(r.top))).size === b.length;
    if (altAlta && Math.max(...w) - Math.min(...w) > 1) boz('K3 düğme genişliği eşit değil', g, w.join(','));
  }

  // K4. Geniş ekranda düğme satır boyunca uzamaz. K13. Düğme en az 44 piksel yüksektir.
  for (const b of hepsi('main .btn, #dlg[open] .btn')) {
    const r = b.getBoundingClientRect();
    if (wide && !b.closest('#dlg') && r.width > 26 * rem) boz('K4 uzamış düğme', b, Math.round(r.width) + ' px');
    if (r.height < 43.5) boz('K13 alçak düğme', b, Math.round(r.height) + ' px');
  }

  // K5. Son satırın altında çizgi olmaz.
  for (const tr of hepsi('table.data tbody tr:last-child')) for (const c of tr.children) if (parseFloat(getComputedStyle(c).borderBottomWidth) > 0) { boz('K5 son satırda çizgi', tr); break; }
  for (const l of hepsi('.u-saglik, .u-terms, .u-alloc, .fields')) { const s = [...l.children].filter(gorunur).pop(); if (s && parseFloat(getComputedStyle(s).borderBottomWidth) > 0) boz('K5 son satırda çizgi', s); }

  // K6. Kutunun sol ve sağ iç boşluğu eşittir. K10. Boş kutu çizilmez. K9. Bir kutuda en çok bir ana düğme olur.
  for (const k of hepsi('main .t-block')) {
    const s = getComputedStyle(k);
    if (s.paddingLeft !== s.paddingRight) boz('K6 iç boşluk simetrik değil', k, s.paddingLeft + ' / ' + s.paddingRight);
    if ((k.textContent || '').trim().length < 3) boz('K10 boş kutu', k);
    if ([...k.querySelectorAll('.btn-primary')].filter(gorunur).length > 1) boz('K9 birden çok ana düğme', k);
  }

  // K7. Sayfanın parçaları aynı sol kenardan başlar.
  if (main && kok === document.body) {
    const sol = [...main.children].filter(gorunur).filter(e => getComputedStyle(e).position !== 'sticky' && !e.matches('.t-back, .t-savebar')).map(e => [Math.round(e.getBoundingClientRect().left), e]);
    const taban = Math.min(...sol.map(x => x[0]));
    for (const [x, e] of sol) if (x - taban > 1) boz('K7 sol kenar hizasız', e, x + ' px, taban ' + taban + ' px');
  }

  // K8. Sayfa başı sıkışıktır. İlk içerik ekranın üst yarısına sığar.
  const bas = document.querySelector('main .u-pagetop');
  if (bas && kok === document.body) { const h = bas.getBoundingClientRect().height, sinir = wide ? 4.5 * rem : 11 * rem; if (h > sinir) boz('K8 sayfa başı uzun', bas, Math.round(h) + ' px, sınır ' + sinir + ' px'); }

  // K11. Geniş ekranda iki sütun dengelidir. Kısa sütunun altında büyük boşluk kalmaz.
  if (wide) for (const g of hepsi('main .u-grid')) {
    const c = [...g.children].filter(e => e.matches('.u-col')).filter(gorunur); if (c.length !== 2) continue;
    const h = c.map(e => [...e.children].filter(gorunur).reduce((m, x) => Math.max(m, x.getBoundingClientRect().bottom), 0) - e.getBoundingClientRect().top);
    const fark = Math.abs(h[0] - h[1]);
    if (fark > Math.max(22 * rem, .6 * Math.max(...h))) boz('K11 sütunlar dengesiz', g, Math.round(h[0]) + ' / ' + Math.round(h[1]) + ' px');
  }

  // K14. Menü penceresindeki satırlar aynı zemini taşır.
  for (const m of hepsi('#dlg[open] .u-menu, #dlg[open] .u-row-acts')) { const z = new Set([...m.querySelectorAll('.btn')].filter(gorunur).map(b => getComputedStyle(b).backgroundColor)); if (z.size > 1) boz('K14 menü satırları farklı zeminde', m, [...z].join(' | ')); }
  // K15. Karar kartı sadedir. Düğmenin altında ayrı not durmaz. Art arda ikiden çok küçük soluk satır olmaz.
  for (const k of hepsi('main .u-ask, main .u-karar, main .u-vaka')) {
    for (const li of [...k.querySelectorAll('.t-opts > li')].filter(gorunur)) { const b = li.querySelector('.btn'); if (b && li.getBoundingClientRect().height - b.getBoundingClientRect().height > 1) boz('K15 düğmenin altında not', li); }
    let art = 0;
    for (const el of [...k.querySelectorAll('p, span')].filter(gorunur)) {
      if (el.closest('.btn, .t-facts')) art = 0; else if (el.matches('.small.soft')) { art += 1; if (art > 2) { boz('K15 art arda küçük satır', el); break; } } else if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) art = 0;
    }
  }
  // K19. Zeminsiz bağlantının yazısı kutunun sol kenarından başlar. İç boşluk yazıyı içeri kaydırmaz.
  for (const b of hepsi('main a.btn-quiet')) if (parseFloat(getComputedStyle(b).paddingLeft) > 0) boz('K19 içeri kaymış bağlantı', b, getComputedStyle(b).paddingLeft);
  // K20. Menü penceresinde satırlar aynı renkte yazılır. Yalnız kapalı satır soluktur.
  for (const m of hepsi('#dlg[open] .u-menu, #dlg[open] .u-row-acts')) { const z = new Set([...m.querySelectorAll('.btn:not(:disabled):not([aria-disabled="true"])')].filter(gorunur).map(b => getComputedStyle(b).color)); if (z.size > 1) boz('K20 menü satırları farklı renkte', m, [...z].join(' / ')); }
  // K21. Karar düzeyinin adı renk taşımaz. Bütün düzey adları aynı renktedir.
  { const z = new Set(hepsi('main .level').map(e => getComputedStyle(e).color)); if (z.size > 1) boz('K21 düzey adları renkli', null, [...z].join(' / ')); }
  // K22. Geniş ekranda sayfa başlığının düğmesi satırın sağ ucundadır. Başlığa yapışmaz.
  if (innerWidth >= 1024) for (const d of hepsi('main .u-pagehead > .btn')) { const t = d.closest('.u-pagetop').getBoundingClientRect(), r = d.getBoundingClientRect(); if (Math.abs(t.right - r.right) > 2) boz('K22 başlık düğmesi sağda değil', d, Math.round(t.right - r.right) + ' px'); }
  // K23. Karar düzeyi kartlarının adları aynı renktedir.
  { const z = new Set(hepsi('main .u-level-ad').map(e => getComputedStyle(e).color)); if (z.size > 1) boz('K23 düzey kartı adları renkli', null, [...z].join(' / ')); }
  // K16. İşaretli liste ile noktalı liste alt alta durmaz. İki liste aynı işaret sütununu kullanır.
  for (const l of hepsi('main ul.t-health')) for (const k of [l.previousElementSibling, l.nextElementSibling]) if (k && k.matches('ul.t-list') && gorunur(k)) boz('K16 karışık liste', k);
  // K17. Durum listesinde satır adları aynı sol kenardan başlar. Bazı satırlara eklenen küçük simge adı kaydırır.
  for (const l of hepsi('main ul.t-health')) {
    const x = [...l.children].filter(gorunur).map(li => { const w = document.createTreeWalker(li, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); return Math.round(r.getBoundingClientRect().left); } return null; }).filter(v => v != null);
    if (x.length > 1 && Math.max(...x) - Math.min(...x) > 1) boz('K17 satır adları hizasız', l, x.join(','));
  }
  // K18. Adım adım anlatımda adım başlığı açıklamadan büyüktür. Adımın yazıları başlıkla aynı sol kenardan başlar.
  // İşaretli liste maddesi en çok 1,25 rem içeride durur. İşaret, başlığın sol kenarından dışarı taşmaz.
  for (const li of hepsi('main .t-steps > li')) {
    const h = li.querySelector(':scope > h3'); if (!h) continue;
    const hx = h.getBoundingClientRect().left, hf = parseFloat(getComputedStyle(h).fontSize);
    const p = li.querySelector(':scope > p'); if (p && parseFloat(getComputedStyle(p).fontSize) >= hf) boz('K18 adım başlığı açıklamayla aynı boyda', h, hf + ' px');
    for (const el of [...li.querySelectorAll('p, li, span')].filter(gorunur)) {
      if (el.closest('.btn') || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const isaretli = el.matches('li') && getComputedStyle(el).listStyleType !== 'none';
      const fark = el.getBoundingClientRect().left - hx;
      if (el.parentElement.matches('.leaf') && el.previousElementSibling) continue;
      if (isaretli ? (fark < .9 * rem || fark > 1.25 * rem + 1) : Math.abs(fark) > 1) { boz('K18 adımda girinti', el, Math.round(fark) + ' px'); break; }
    }
  }
  return out;
}

for (const sayfa of SAYFALAR) {
  test('estetik kapısı: ' + sayfa, async ({ page }) => {
    await open(page, sayfa);
    expect(await page.evaluate(denetle), 'başlangıç durumu').toEqual([]);
  });
}

// Durum değişince kurallar yine geçerlidir. Örneğin bekleyen karar verilince sayfa yeniden dizilir.
test('estetik kapısı: karar verildikten sonra Durum, Özet ve Kararlar', async ({ page }) => {
  await open(page, 'durum');
  await page.locator('main section[aria-labelledby="d2"] [data-act="karar"]').first().click();
  for (const s of ['durum', 'ozet', 'kararlar']) { await open(page, s); expect(await page.evaluate(denetle), s).toEqual([]); }
});

test('estetik kapısı: açık gruplar', async ({ page }) => {
  for (const s of ['ayarlar', 'rehber', 'durum', 'coinler', 'kurallar']) {
    await open(page, s);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
    expect(await page.evaluate(denetle), s).toEqual([]);
  }
});

test('estetik kapısı: işlem pencereleri', async ({ page }) => {
  await open(page, 'coinler');
  await page.locator('main [data-act="coin-menu"]').first().click();
  await expect(page.locator('#dlg[open]')).toBeVisible();
  expect(await page.evaluate(denetle), 'coin penceresi').toEqual([]);
  await page.keyboard.press('Escape'); await expect(page.locator('#dlg[open]')).toBeHidden();
  await open(page, 'kurallar');
  await page.locator('main [data-act="rule-menu"]').first().click();
  await expect(page.locator('#dlg[open]')).toBeVisible();
  expect(await page.evaluate(denetle), 'kural penceresi').toEqual([]);
});

// Kapının kendisi de denenir. Sayfa bilerek bozulur. Kapı her bozukluğu adıyla yakalamalıdır.
test('estetik kapısı: bilerek bozulan sayfayı yakalar', async ({ page }) => {
  await open(page, 'durum');
  await page.evaluate(() => {
    const k = document.querySelector('main .t-block');
    k.insertAdjacentHTML('beforeend', '<p style="width:10px;display:block">Dikeyyazıdenemesi</p><p style="font-size:12px">Küçük yazı</p><div class="btn-row" style="display:grid;justify-items:start"><button class="btn">Kısa</button><button class="btn">Çok daha uzun bir düğme</button></div><table class="data"><tbody><tr><td style="border-bottom:1px solid red">Son satır</td></tr></tbody></table>');
    k.style.paddingLeft = '40px';
    document.querySelector('main').insertAdjacentHTML('beforeend', '<section class="t-block"></section>');
  });
  const r = (await page.evaluate(denetle)).join('\n');
  for (const k of ['K2 dikey yazı', 'K12 küçük yazı', 'K3 düğme genişliği', 'K5 son satırda çizgi', 'K6 iç boşluk', 'K10 boş kutu']) expect(r).toContain(k);
});
