/* Vaka veri tabanı. Vakalar, günlük ve katalog sunucuda bir SQLite dosyasında durur.
   Günlük tablosuna yalnız satır eklenir. Satır değiştirilemez ve silinemez. Bunu veri tabanının kendisi engeller.
   Katalog da tablo olarak yazılır. Böylece dosya tek başına okunabilir.
   SQLite açılamazsa kayıt düz bir dosyaya yazılır. Veri tabanının hatası nöbeti durdurmaz. */
import * as K from '../uygulama/src/domain/vaka-katalog.js';
import { yeniDb } from '../uygulama/src/domain/vaka-motor.js';
import { exportDb, importDb, vakaOku, satirOku } from '../uygulama/src/domain/vaka-depo.js';

export const SEMA_SURUM = 1;
const SEMA = `
CREATE TABLE IF NOT EXISTS sema (ad TEXT PRIMARY KEY, deger TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS boyut (boyut TEXT NOT NULL, anahtar TEXT NOT NULL, sira INTEGER NOT NULL, ad TEXT NOT NULL, PRIMARY KEY (boyut, anahtar));
CREATE TABLE IF NOT EXISTS tur (id TEXT PRIMARY KEY, ad TEXT NOT NULL, ciddiyet TEXT NOT NULL, acele TEXT NOT NULL, geri TEXT NOT NULL, sira TEXT NOT NULL,
  kat TEXT NOT NULL, mod TEXT NOT NULL, taraf TEXT NOT NULL, vaka_acar INTEGER NOT NULL, dogrula TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS vaka (id TEXT PRIMARY KEY, tur TEXT NOT NULL, anahtar TEXT NOT NULL, asama TEXT NOT NULL, ciddiyet TEXT NOT NULL, acele TEXT NOT NULL,
  yon TEXT NOT NULL, guven TEXT NOT NULL, sira TEXT NOT NULL, coin TEXT, acildi INTEGER NOT NULL, degisti INTEGER NOT NULL, son INTEGER, kapandi INTEGER, sonuc TEXT, veri TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS vaka_asama ON vaka (asama);
CREATE INDEX IF NOT EXISTS vaka_anahtar ON vaka (anahtar, kapandi);
CREATE TABLE IF NOT EXISTS gunluk (n INTEGER PRIMARY KEY, at INTEGER NOT NULL, vaka TEXT NOT NULL, eylem TEXT NOT NULL, kim TEXT NOT NULL, veri TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS gunluk_vaka ON gunluk (vaka, n);
CREATE TABLE IF NOT EXISTS kalp (kaynak TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS gunluk_degismez BEFORE UPDATE ON gunluk BEGIN SELECT RAISE(ABORT, 'Günlük satırı değiştirilemez.'); END;
CREATE TRIGGER IF NOT EXISTS gunluk_silinmez BEFORE DELETE ON gunluk BEGIN SELECT RAISE(ABORT, 'Günlük satırı silinemez.'); END;
CREATE VIEW IF NOT EXISTS acik_vaka AS SELECT v.id, v.tur, t.ad, v.asama, v.ciddiyet, v.acele, v.yon, v.sira, v.coin, v.acildi, v.son FROM vaka v JOIN tur t ON t.id = v.tur WHERE v.asama <> 'kapandi';
CREATE VIEW IF NOT EXISTS sira_sizde AS SELECT * FROM acik_vaka WHERE sira = 'siz' AND asama NOT IN ('yapildi', 'dogrulandi');
`;
const KAPALI_OKU = 300, GUNLUK_OKU = 3000;

/* Düz dosya kaydı. SQLite yokken kullanılır. "oku" metni verir, "yaz" metni saklar. */
export function vakaDosya({ oku = () => null, yaz = () => {} } = {}) {
  return {
    tur: 'dosya',
    yukle() { let d = null; try { d = JSON.parse(oku() || 'null'); } catch (e) { d = null; } return importDb(d); },
    kaydet(db) { yaz(JSON.stringify(exportDb(db))); db.kirli = []; },
    say() { return { vaka: null, gunluk: null, tur: null }; },
    kapat() {},
  };
}

/* Veri tabanını açar. "sqlite" verilmezse Node'un kendi SQLite modülü denenir. "sqlite: null" SQLite'ı kapatır. */
export async function vakaDb(yol, { sqlite, dosya } = {}) {
  let mod = sqlite;
  if (mod === undefined) { try { mod = await import('node:sqlite'); } catch (e) { mod = null; } }
  if (!mod || !mod.DatabaseSync) return vakaDosya(dosya);
  // Açılışın her adımı korunur. Bir adım hata verirse kayıt düz dosyaya düşer ve nöbet başlar.
  let d = null, vakaYaz, satirYaz, kalpYaz, semaYaz, tek, tx, sonN;
  try {
  d = new mod.DatabaseSync(yol); d.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 2000;'); d.exec(SEMA);

  tx = fn => { d.exec('BEGIN IMMEDIATE'); try { fn(); d.exec('COMMIT'); } catch (e) { try { d.exec('ROLLBACK'); } catch (x) { /* işlem zaten kapandı */ } throw e; } };
  // Katalog her açılışta tabloya yazılır. Böylece tablo koddaki tanımla aynı kalır.
  tx(() => {
    d.prepare('INSERT INTO sema (ad, deger) VALUES (?, ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger').run('surum', String(SEMA_SURUM));
    d.exec('DELETE FROM boyut');
    const b = d.prepare('INSERT INTO boyut (boyut, anahtar, sira, ad) VALUES (?, ?, ?, ?)');
    for (const [boyut, liste] of Object.entries({ ciddiyet: K.CIDDIYET, acele: K.ACELE, yon: K.YON, guven: K.GUVEN, geri: K.GERI, sira: K.SIRA, asama: K.ASAMA, sonuc: K.SONUC, mod: K.MOD, kat: K.KAT, bekle: K.BEKLE, siklik: K.SIKLIK }))
      liste.forEach((x, i) => b.run(boyut, x, i, K.AD[boyut][x]));
    const t = d.prepare('INSERT INTO tur (id, ad, ciddiyet, acele, geri, sira, kat, mod, taraf, vaka_acar, dogrula) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET ad = excluded.ad, ciddiyet = excluded.ciddiyet, acele = excluded.acele, geri = excluded.geri, sira = excluded.sira, kat = excluded.kat, mod = excluded.mod, taraf = excluded.taraf, vaka_acar = excluded.vaka_acar, dogrula = excluded.dogrula');
    for (const [id, x] of Object.entries(K.TURLER)) t.run(id, x.ad, x.ciddiyet, x.acele, x.geri, x.sira, x.kat, x.mod, x.taraf || 'kotu', x.vaka === false ? 0 : 1, x.dogrula || '');
  });

  vakaYaz = d.prepare('INSERT INTO vaka (id, tur, anahtar, asama, ciddiyet, acele, yon, guven, sira, coin, acildi, degisti, son, kapandi, sonuc, veri) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
    'ON CONFLICT(id) DO UPDATE SET asama = excluded.asama, ciddiyet = excluded.ciddiyet, acele = excluded.acele, yon = excluded.yon, guven = excluded.guven, sira = excluded.sira, degisti = excluded.degisti, son = excluded.son, kapandi = excluded.kapandi, sonuc = excluded.sonuc, veri = excluded.veri');
  satirYaz = d.prepare('INSERT OR IGNORE INTO gunluk (n, at, vaka, eylem, kim, veri) VALUES (?, ?, ?, ?, ?, ?)');
  kalpYaz = d.prepare('INSERT INTO kalp (kaynak, at) VALUES (?, ?) ON CONFLICT(kaynak) DO UPDATE SET at = excluded.at');
  semaYaz = d.prepare('INSERT INTO sema (ad, deger) VALUES (?, ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger');
  tek = sql => Number(Object.values(d.prepare(sql).get())[0]) || 0;
  sonN = tek('SELECT COALESCE(MAX(n), 0) FROM gunluk');
  } catch (e) { try { if (d) d.close(); } catch (x) { /* zaten kapalı */ } return vakaDosya(dosya); }

  return {
    tur: 'sqlite',
    /* Açık vakalar, son kapalı vakalar ve günlüğün sonu belleğe okunur. Her satır yeniden denetlenir. */
    yukle() {
      const db = yeniDb(), coz = x => { try { return JSON.parse(x); } catch (e) { return null; } };
      const satirlar = [...d.prepare("SELECT veri FROM vaka WHERE asama <> 'kapandi' ORDER BY acildi DESC").all(),
        ...d.prepare("SELECT veri FROM vaka WHERE asama = 'kapandi' ORDER BY kapandi DESC LIMIT ?").all(KAPALI_OKU)];
      db.vakalar = satirlar.map(r => vakaOku(coz(r.veri))).filter(Boolean);
      db.gunluk = d.prepare('SELECT n, at, vaka, eylem, kim, veri FROM gunluk ORDER BY n DESC LIMIT ?').all(GUNLUK_OKU)
        .map(r => satirOku({ n: Number(r.n), at: Number(r.at), vaka: r.vaka, eylem: r.eylem, kim: r.kim, veri: coz(r.veri) })).filter(Boolean);
      for (const r of d.prepare('SELECT kaynak, at FROM kalp').all()) db.kalp[r.kaynak] = Number(r.at);
      const seq = d.prepare("SELECT deger FROM sema WHERE ad = 'seq'").get();
      db.seq = Math.max(Number(seq && seq.deger) || 0, tek("SELECT COALESCE(MAX(CAST(SUBSTR(id, 2) AS INTEGER)), 0) FROM vaka"));
      db.n = sonN;
      return db;
    },
    /* Değişen vakalar ve yeni günlük satırları tek bir işlemde yazılır. */
    kaydet(db) {
      const degisen = db.vakalar.filter(v => db.kirli.includes(v.id)), yeni = db.gunluk.filter(g => g.n > sonN);
      tx(() => {
        for (const v of degisen) vakaYaz.run(v.id, v.tur, v.anahtar, v.asama, v.ciddiyet, v.acele, v.yon, v.guven, v.sira, v.coin, v.acildi, v.degisti, v.son, v.kapandi, v.sonuc, JSON.stringify(v));
        for (const g of yeni) satirYaz.run(g.n, g.at, g.vaka, g.eylem, g.kim, JSON.stringify(g.veri || {}));
        for (const [k, at] of Object.entries(db.kalp)) kalpYaz.run(k, at);
        semaYaz.run('seq', String(db.seq));
      });
      sonN = Math.max(sonN, db.n); db.kirli = [];
    },
    say() { return { vaka: tek('SELECT COUNT(*) FROM vaka'), gunluk: tek('SELECT COUNT(*) FROM gunluk'), tur: tek('SELECT COUNT(*) FROM tur') }; },
    /* Yalnız testte ve elle incelemede kullanılır. */
    ham(sql) { return d.exec(sql); },
    kapat() { try { d.close(); } catch (e) { /* zaten kapalı */ } },
  };
}
