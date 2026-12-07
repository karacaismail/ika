#!/usr/bin/env node
// IKA renk denetimi. Kullanım: node renk-denetimi.mjs ika-panel.html
// Betik renk stratejisini denetler. Kural bozulursa çıkış kodu 1 olur.
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? new URL('./ika-panel.html', import.meta.url).pathname;
const html = readFileSync(file, 'utf8');
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
  .map((m) => m[1]).join('\n')
  .replace(/@font-face\s*{[^}]*}/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const errors = [];
const fail = (msg) => errors.push(msg);

// ---- Renk çevirisi: hex -> OKLCH ----
function hexToOklch(hex) {
  const n = hex.replace('#', '');
  const v = n.length === 3 ? n.split('').map((c) => c + c).join('') : n;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
  return { L, C, H };
}

// ---- Tokenları oku ----
const rootBlock = css.match(/:root\s*{([\s\S]*?)}/)?.[1] ?? '';
const tokens = Object.fromEntries(
  [...rootBlock.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
);

const ACTION = /^--color-(action|on-action|focus|disabled|field)/;
const STATE = /^--color-(success|warning|danger|on-danger|info|human|on-human)/;

// Kural 1: Eylem ve durum renkleri kahve ton aralığına girmez.
// Kural 2: Sarı yalnız açık tonda olur. Koyu sarı haki ve kahveye döner.
for (const [name, value] of Object.entries(tokens)) {
  if (!(ACTION.test(name) || STATE.test(name))) continue;
  if (!/^#[0-9a-f]{3,6}$/i.test(value)) { fail(`${name}: değer hex olmalı (${value}).`); continue; }
  const { L, C, H } = hexToOklch(value);
  if (C < 0.03) continue; // renksiz gri ve çok koyu ya da açık yazı rengi
  if (H >= 35 && H <= 85) fail(`${name} ${value}: ton ${H.toFixed(0)}. Kahve aralığında (35-85).`);
  if (H > 85 && H <= 115 && L < 0.85) fail(`${name} ${value}: sarı ama açıklık ${L.toFixed(2)}. En az 0,85 olmalı.`);
}

// Kural 3: Tıklanan öğenin zemini ve yazısı iskelet ya da veri rengi olamaz.
const rules = [...css.replace(/:root\s*{[\s\S]*?}/, '').matchAll(/([^{}]+){([^{}]*)}/g)]
  .map((m) => ({ sel: m[1].trim(), body: m[2] }));
const CONTROL = /\.btn\b|\.tab\b|\.coin-head|\.cs-btn|\.choice\b|\.seg\b|select|input|\[role="?(switch|checkbox|radio|option|combobox)/;
const STRUCTURE_VAR = /var\(--(color-(bg|surface|surface-raised|line|brand|on-data)|coin-[\w-]+)\)/;
for (const { sel, body } of rules) {
  if (!CONTROL.test(sel) || /\bhtml\.kbd\b/.test(sel)) continue;
  for (const prop of ['background', 'background-color', 'color']) {
    const m = body.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`));
    if (m && STRUCTURE_VAR.test(m[1])) fail(`"${sel}" ${prop}: iskelet rengi kullanıyor. Eylem ya da durum rengi olmalı.`);
  }
}

// Kural 4: Durum rengi geniş alanın zemini olamaz.
// İzinli olanlar: küçük gösterge, rozet, sayaç, dolgu çubuğu ve tehlike düğmesi.
const STATE_BG_ALLOWED = /\.led-|\.badge\b|\.count\b|\.meter(\.is-bad)? span|\.btn-danger|\.pill \.dot/;
for (const { sel, body } of rules) {
  const m = body.match(/(?:^|;|\s)background(?:-color)?\s*:\s*([^;]+)/);
  if (!m) continue;
  if (/var\(--color-(success|warning|danger|info|human)\)/.test(m[1]) && !STATE_BG_ALLOWED.test(sel)) {
    fail(`"${sel}": durum rengi zemin olarak kullanılmış.`);
  }
}

// Kural 5: Tokenlar dışında sabit renk yazılmaz.
const outside = css.replace(/:root\s*{[\s\S]*?}/, '');
const literals = outside.match(/#[0-9a-f]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)|light-dark\(/gi) ?? [];
const allowedLiterals = literals.filter((x) => !/CanvasText/.test(x));
if (allowedLiterals.length) fail(`Token dışında sabit renk var: ${allowedLiterals.join(', ')}`);

// Kural 6: Kod içinde sabit renk yazılmaz.
const js = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const jsColors = js.match(/#[0-9a-f]{6}\b|\b(?:rgb|hsl)a?\(/gi) ?? [];
if (jsColors.length) fail(`Betikte sabit renk var: ${jsColors.join(', ')}`);

// Kural 7: İkon rengi çevreden gelir. Marka renkli ikon kullanılmaz.
// SVG dolgu, çizgi ve renk değeri yalnız currentColor, none, inherit ya da transparent olabilir.
// Değer tırnakla ya da JS içinde kaçışlı tırnakla yazılabilir. Satır içi stilde de aynı kural geçerlidir.
const OK_VALUE = /^(?:currentColor|none|inherit|transparent)$/i;
const attrColors = [...html.matchAll(/\b(?:fill|stroke|stop-color|flood-color|lighting-color)=\\?["']\s*([^"'\\]+?)\s*\\?["']/gi)]
  .map((m) => m[1]).filter((v) => !OK_VALUE.test(v));
const styleColors = [...html.matchAll(/\bstyle=\\?["']([^"'\\]*)/gi)]
  .flatMap((m) => [...m[1].matchAll(/\b(?:fill|stroke|stop-color|color|background(?:-color)?)\s*:\s*([^;]+)/gi)].map((x) => x[1].trim()))
  .filter((v) => !OK_VALUE.test(v) && !/^var\(--[\w-]*/.test(v));
const svgColors = [...new Set([...attrColors, ...styleColors])];
if (svgColors.length) fail(`İkonda ya da satır içi stilde sabit renk var: ${svgColors.join(', ')}. Rengi currentColor ya da token ile verin.`);

// Kural 8: Coin simgesi coin rengindeki dairede durur. İkon ile daire arasında en az 3:1 kontrast olmalı.
function lum(hex) {
  const n = hex.replace('#', ''), v = n.length === 3 ? n.split('').map((c) => c + c).join('') : n;
  const [r, g, b] = [0, 2, 4].map((i) => { const c = parseInt(v.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hexOf = (k) => { const v = tokens[k]; return v && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null; };
const pairs = Object.keys(tokens).filter((k) => /^--coin-/.test(k)).map((k) => [k, k === '--coin-cash' ? '--color-ink' : '--color-on-data']);
if (!/\.coin-symbol-cash\s*{[^}]*\bcolor:\s*var\(--color-ink\)/.test(css)) fail('Nakit dairesindeki ikon açık renk olmalı: ".coin-symbol-cash" içinde "color: var(--color-ink)" yok.');
for (const [bg, fg] of pairs) {
  const b = hexOf(bg), f = hexOf(fg);
  if (!b || !f) { fail(`${bg} ya da ${fg} hex değil. Kontrast ölçülemedi.`); continue; }
  const r = ratio(b, f);
  if (r < 3) fail(`${bg} dairesi ile ${fg} ikonu arasında kontrast ${r.toFixed(2)}:1. En az 3:1 olmalı.`);
}

if (errors.length) {
  console.error(`Renk denetimi BAŞARISIZ. ${errors.length} sorun var:`);
  for (const e of errors) console.error('- ' + e);
  process.exit(1);
}
console.log(`Renk denetimi geçti. ${Object.keys(tokens).length} token ve ${rules.length} kural denetlendi.`);
