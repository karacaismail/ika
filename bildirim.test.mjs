/* Telefon bildirimi. Nöbetçi mesajı Telegram'a yalnız gönderir. Nöbetçi Telegram'dan komut okumaz. */
import test from 'node:test';
import assert from 'node:assert/strict';
import './engine.js';
import { Bildirim } from './nobetci/bildirim.js';
import { Nobetci } from './nobetci/cekirdek.js';

const TOKEN = '123456789:ornek_ANAHTAR-0123456789abcdefghij', CHAT = '-10042';
function sahteTelegram(st = {}) {
  st.istek = [];
  return async (url, opt) => {
    st.istek.push({ url, opt, body: JSON.parse(opt.body) });
    if (st.hata) throw new Error('ağ yok');
    return { ok: !st.red, status: st.red ? 401 : 200, json: async () => ({ ok: !st.red }) };
  };
}

test('bildirim: anahtar yoksa kapalıdır ve hiçbir istek göndermez', async () => {
  const st = {}, b = new Bildirim({ fetchFn: sahteTelegram(st) });
  assert.equal(b.acik, false);
  b.ekle('Deneme'); await b.bosalt();
  assert.deepEqual(st.istek, []);
  assert.deepEqual(b.durum(), { acik: false, son: 0, hata: false });
  // Bozuk anahtar da kapalı sayılır.
  assert.equal(new Bildirim({ token: 'bozuk anahtar', chat: CHAT }).acik, false);
  assert.equal(new Bildirim({ token: TOKEN, chat: 'x y' }).acik, false);
});

test('bildirim: mesajı yalnız Telegram\'ın gönderme adresine yollar', async () => {
  let now = 1e12; const st = {}, b = new Bildirim({ fetchFn: sahteTelegram(st), now: () => now, token: TOKEN, chat: CHAT });
  b.ekle('BTC koruyucu satışla kapandı.'); await b.bosalt();
  assert.equal(st.istek.length, 1);
  assert.equal(st.istek[0].url, 'https://api.telegram.org/bot' + TOKEN + '/sendMessage');
  assert.equal(st.istek[0].opt.method, 'POST');
  assert.deepEqual(st.istek[0].body, { chat_id: CHAT, text: 'IKA: BTC koruyucu satışla kapandı.', disable_web_page_preview: true });
  assert.deepEqual(b.durum(), { acik: true, son: now, hata: false });
});

test('bildirim: aynı mesajı 10 dakika içinde yinelemez, saatte en çok 20 mesaj gönderir', async () => {
  let now = 1e12; const st = {}, b = new Bildirim({ fetchFn: sahteTelegram(st), now: () => now, token: TOKEN, chat: CHAT });
  b.ekle('Aynı'); b.ekle('Aynı'); await b.bosalt();
  assert.equal(st.istek.length, 1);
  now += 11 * 60000; b.ekle('Aynı'); await b.bosalt();
  assert.equal(st.istek.length, 2);
  for (let i = 0; i < 40; i++) b.ekle('Mesaj ' + i);
  await b.bosalt();
  // 20 sınırı dolunca bir uyarı gider, kalan mesajlar gönderilmez.
  assert.equal(st.istek.length, 21);
  assert.match(st.istek[20].body.text, /Bildirim sınırı doldu/);
  now += 3600001; b.ekle('Yeni saat'); await b.bosalt();
  assert.match(st.istek.at(-1).body.text, /Yeni saat/);
});

test('bildirim: ağ hatası nöbeti durdurmaz ve durumda görünür', async () => {
  const st = { hata: true }, b = new Bildirim({ fetchFn: sahteTelegram(st), token: TOKEN, chat: CHAT });
  b.ekle('Deneme'); await b.bosalt();
  assert.equal(b.durum().hata, true);
  st.hata = false; st.red = true; b.ekle('Deneme iki'); await b.bosalt();
  assert.equal(b.durum().hata, true);
  // Hata metni anahtarı taşımaz.
  assert.equal(JSON.stringify(b.durum()).includes(TOKEN), false);
  // Uzun mesaj kısalır.
  st.red = false; b.ekle('x'.repeat(2000)); await b.bosalt();
  assert.ok(st.istek.at(-1).body.text.length <= 600);
});

test('nöbetçi: olayı ve kuralın işini bildirir, sizin işinizi bildirmez', () => {
  const liste = [], n = new Nobetci({ E: globalThis.IkaEngine, client: {}, bildir: { ekle: t => liste.push(t), durum: () => ({ acik: true, son: 5, hata: false }) } });
  n.not('BTC koruyucu satışla kapandı.', 'Olay');
  n.not('Kural K03 için iş gönderildi.', 'IKA');
  n.not('Freqtrade okunamıyor.');
  n.not('SOL coinini listeye eklediniz.', 'Siz');
  assert.deepEqual(liste, ['BTC koruyucu satışla kapandı.', 'Kural K03 için iş gönderildi.', 'Freqtrade okunamıyor.']);
  assert.deepEqual(n.durum().bildirim, { acik: true, son: 5, hata: false });
  assert.deepEqual(new Nobetci({ E: globalThis.IkaEngine, client: {} }).durum().bildirim, { acik: false, son: 0, hata: false });
});
