/* Nöbetçinin küçük HTTP sunucusu. Panel bu sunucuya kurallarını gönderir ve nöbetçinin durumunu okur.
   Her istek Freqtrade'in oturum anahtarını taşır. Sunucu anahtarı Freqtrade'e sorar. Ayrı bir parola yoktur.
   Sunucu yalnız panelin site adresinden gelen tarayıcı isteğine izin verir. */
import http from 'node:http';

const BODY_MAX = 600000;

/* "dogrula" anahtarı denetler ve doğru ya da yanlış der. "origin" panelin site adresidir. */
export function httpSunucu({ nobetci, dogrula, origin }) {
  return http.createServer(async (req, res) => {
    const cors = req.headers.origin === origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    const yaz = (kod, govde) => { res.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors }); res.end(JSON.stringify(govde)); };
    try {
      // Tailscale yolu "/ika" ile başlatabilir. İki biçim de kabul edilir.
      const yol = new URL(req.url, 'http://x').pathname.replace(/^\/ika(?=\/)/, '');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' }); res.end(); return;
      }
      const m = /^Bearer (.{10,4000})$/.exec(req.headers.authorization || '');
      if (!m || !await dogrula(m[1])) return yaz(401, { error: 'Oturum geçerli değil.' });
      if (req.method === 'GET' && yol === '/durum') return yaz(200, nobetci.durum());
      if (req.method === 'PUT' && (yol === '/kayit' || yol === '/coin' || yol === '/vaka')) {
        let metin = '';
        for await (const parca of req) { metin += parca; if (metin.length > BODY_MAX) return yaz(413, { error: 'Kayıt çok büyük.' }); }
        let paket = null; try { paket = JSON.parse(metin); } catch (e) { paket = null; }
        // "/coin" yeni coin için kararınızı taşır: onayla, reddet ya da çıkar.
        // "/vaka" bir vaka için yaptığınız işi taşır: görme, doğrulama, kapatma ve benzeri.
        if (yol === '/vaka') { const v = paket && typeof paket === 'object' ? nobetci.vakaEylem(paket.id, paket.eylem, paket.veri) : { ok: false, msg: 'İş okunamadı.' }; return yaz(v.ok ? 200 : 400, v.ok ? v : { error: v.msg }); }
        const r = yol === '/coin' ? (paket && typeof paket === 'object' ? nobetci.coinKarar(paket.coin, paket.karar) : { ok: false, msg: 'Karar okunamadı.' }) : nobetci.kayitAl(paket);
        return yaz(r.ok ? 200 : 400, r.ok ? r : { error: r.msg });
      }
      return yaz(404, { error: 'Bu adres yok.' });
    } catch (e) { try { yaz(500, { error: 'Nöbetçi isteği işleyemedi.' }); } catch (x) { /* cevap zaten gitti */ } }
  });
}

/* Anahtarı Freqtrade'e sorar. Doğru anahtar kısa süre hatırlanır. Böylece her istek Freqtrade'e gitmez. */
export function ftDogrula(base, fetchFn = (...a) => globalThis.fetch(...a), now = () => Date.now()) {
  const iyi = new Map();
  return async anahtar => {
    const t = now();
    if (iyi.get(anahtar) > t) return true;
    try {
      const r = await fetchFn(base + '/api/v1/version', { headers: { Authorization: 'Bearer ' + anahtar }, signal: AbortSignal.timeout(5000) });
      if (!r.ok) return false;
      if (iyi.size > 50) iyi.clear();
      iyi.set(anahtar, t + 30000); return true;
    } catch (e) { return false; }
  };
}
