// Web3 Icons modülü: her coinin ikonu var, renk token'dan gelir, ikon ekran okuyucuya gizlidir.
const test = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const vm = require('node:vm');
require('./engine.js'); const E = globalThis.IkaEngine;
const ctx = { esc: x => String(x) }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/icons-w3.js', 'utf8') + ';this.W3 = W3; this.w3 = w3; this.eventGlyph = eventGlyph; this.coinSymbol = coinSymbol;', ctx);

test('paneldeki her coinin ve USDT ile Binance ikonunun karşılığı var', () => {
  const ids = E.initialState().coins.map(c => c.id).concat(['ADA', 'USDT', 'binance']);
  for (const id of ids) assert.ok(ctx.W3[id], id + ' ikonu yok');
});
test('ikonlar sabit renk taşımaz, rengi çevreden alır', () => {
  for (const [k, v] of Object.entries(ctx.W3)) {
    const vals = [...v.matchAll(/\b(?:fill|stroke|stop-color|color)=["']([^"']*)["']/gi)].map(m => m[1]);
    for (const x of vals) assert.ok(['currentColor', 'none'].includes(x), k + ' sabit renk içeriyor: ' + x);
    assert.ok(!/style=/i.test(v), k + ' satır içi stil içeriyor');
    assert.ok(v.includes('currentColor'), k + ' currentColor kullanmıyor');
  }
});
test('ikon ekran okuyucuya gizlidir, bilinmeyen ikon boş döner', () => {
  const svg = ctx.w3('BTC', 'w3-sm');
  assert.ok(svg.startsWith('<svg') && svg.includes('aria-hidden="true"') && svg.includes('focusable="false"'));
  assert.ok(svg.includes('class="w3 w3-sm"'));
  assert.equal(ctx.w3('YOKCOIN'), '');
});
test('olay simgesi: coinli olay coin, borsa olayı Binance, USDT olayı USDT ikonunu alır', () => {
  assert.equal(ctx.eventGlyph('ENTRY_SIGNAL', { coin: 'SOL' }), 'SOL');
  assert.equal(ctx.eventGlyph('EXCH_DOWN', {}), 'binance');
  assert.equal(ctx.eventGlyph('USDT_DEPEG', {}), 'USDT');
  assert.equal(ctx.eventGlyph('DAY_LOSS', {}), null);
  assert.equal(ctx.eventGlyph('ENTRY_SIGNAL', { coin: 'YOK' }), null);
});

test('borsa olayında coinin ikonu yoksa Binance ikonu kullanılır', () => {
  assert.equal(ctx.eventGlyph('DELIST', { coin: 'YOK' }), 'binance');
});
test('coin simgesi: ikonlu coin, ikonsuz coin ve renk tokenı olmayan coin', () => {
  const a = ctx.coinSymbol('BTC');
  assert.ok(a.includes('<svg') && a.includes('var(--coin-btc)'));
  const b = ctx.coinSymbol('XRP', true);
  assert.ok(!b.includes('<svg'), 'ikonsuz coinde kısaltma yazılır');
  assert.ok(b.includes('coin-symbol-plain'), 'renk tokenı yoksa nötr daire kullanılır');
  assert.ok(b.includes('>XR<'), 'küçük dairede iki harf yazılır');
  const c = ctx.coinSymbol('USDT', true);
  assert.ok(c.includes('coin-symbol-cash') && c.includes('<svg'), 'USDT nakit dairesinde açık renk ikon');
});
