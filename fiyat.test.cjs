// "Fiyat" bölümü: grafik dosyası yalnız bu bölüm açılınca yüklenir. Bölümden çıkınca bağlantı kapanır.
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs');
const ui = fs.readFileSync(__dirname + '/ui.js', 'utf8');
const shell = fs.readFileSync(__dirname + '/shell.html', 'utf8');
const css = fs.readFileSync(__dirname + '/grafik.css', 'utf8');

test('menüde "Fiyat" bölümü var', () => {
  assert.match(ui, /\['coinler', 'Coinler'\], \['fiyat', 'Fiyat'\]/);
  assert.match(ui, /fiyat: viewFiyat/);
  assert.match(shell, /data-view="fiyat" aria-labelledby="h-fiyat"/);
});
test('grafik dosyası yalnız bölüm açılınca yüklenir', () => {
  assert.match(ui, /sc\.src = 'ika-grafik\.js'/);
  assert.match(ui, /if \(k === 'fiyat'\) ensureGrafik\(\);/);
  assert.doesNotMatch(shell, /ika-grafik\.js/);
});
test('bölümden çıkınca grafik durur', () => {
  assert.match(ui, /globalThis\.IkaGrafik\.pause\(\)/);
});
test('grafik dosyası yoksa açık bir uyarı çıkar', () => {
  assert.match(ui, /"ika-grafik\.js" dosyası bulunamadı/);
  assert.match(ui, /'grafik-retry'/);
});
test('ekran canlı verinin örnek veriden ayrı olduğunu söyler', () => {
  assert.match(ui, /Panelin kuralları ve coin değerleri hâlâ örnek veriyle çalışır\./);
});
test('lisansın istediği atıf ekranda yazar', () => {
  assert.match(ui, /TradingView Lightweight Charts™/);
  assert.match(ui, /https:\/\/www\.tradingview\.com\//);
});
test('grafik stili yalnız token kullanır', () => {
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  assert.doesNotMatch(css, /outline\s*:/);
});
