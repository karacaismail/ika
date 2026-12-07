/* Kural sözlüğü. Arka uç bu sözlüğü uygular.
   Sözlük elle yazılmaz. Motordan üretilir. Böylece motor ile sözlük hep aynı kalır.
   Kullanım: node sozluk.cjs <çıktı dosyası> */
require('./engine.js'); const E = globalThis.IkaEngine;

function buildDictionary() {
  const s = E.initialState();
  const factEvents = k => Object.keys(E.EVENTS).filter(ev => E.factsForEvent(ev).includes(k));
  return {
    surum: 1,
    aciklama: 'IKA kural sözlüğü. Olay gelir. Kurallar değerlere bakar. Karar düzeyi işi kimin yapacağını söyler.',
    bilinmeyenDeger: 'Gelmeyen değer "Bilinmiyor" sayılır. Risk alan olaylarda bilinmeyen değer yeni riski engeller.',
    olaylar: Object.entries(E.EVENTS).map(([key, ad]) => ({
      key, ad, riskAlir: E.RISK_EVENTS.includes(key), kendiKuralinizda: E.CUSTOM_EVENTS.includes(key),
      ozelDegerler: E.EVENT_FACTS[key] || [],
    })),
    degerler: Object.entries(E.FACTS).map(([key, [ad, birim]]) => ({
      key, ad, birim: birim === 'bool' ? 'evet-hayir' : birim,
      herOlayda: E.BASE_FACTS.includes(key), olaylar: E.BASE_FACTS.includes(key) ? [] : factEvents(key),
    })),
    isler: Object.entries(E.ACTION_CATALOG).map(([key, c]) => ({ key, ad: c.label, risk: c.risk, coinGerekir: !!c.coin, duzeyler: c.levels })),
    duzeyler: E.LEVEL_ORDER.map(k => ({ key: String(k), ad: E.LEVELS[k].name, anlam: E.LEVELS[k].text })),
    ayarlar: E.PARAMS.map(p => ({ key: p.key, ad: p.label, grup: p.group, birim: p.unit, varsayilan: p.def, enAz: p.min, enCok: p.max, risk: p.risk })),
    karsilastirmalar: Object.entries(E.OPS).map(([key, isaret]) => ({ key, isaret })),
    sinirlar: {
      kosulDerinligi: E.TREE_MAX_DEPTH, kosulParcasi: E.TREE_MAX_PARTS, kuralAdi: E.NAME_MAX,
      kurallar: [
        'Her parçanın alanları kesindir. Grup yalnız "all" ya da "any" taşır. Koşul yalnız "field", "op" ve "value" taşır.',
        'Ayara bağlı değerde ayarın birimi, bilginin birimiyle aynı olmalıdır.',
        'Coin isteyen işte coin portföyde olmalıdır ya da "*" seçilmelidir.',
        'Kuralın adı en çok ' + E.NAME_MAX + ' karakter olabilir.',
      ],
    },
    hazirKurallar: E.allRules(s).map(r => ({ id: r.id, ad: r.name, olaylar: r.events, duzey: String(r.level), kilitli: !!r.locked })),
  };
}
module.exports = { buildDictionary };
if (require.main === module) {
  const out = process.argv[2];
  const json = JSON.stringify(buildDictionary(), null, 2) + '\n';
  if (out) require('node:fs').writeFileSync(out, json); else process.stdout.write(json);
}
