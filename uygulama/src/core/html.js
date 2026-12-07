/* Güvenli HTML parçası.
   Şablona giren her değer önce kaçışlanır. Kaçışlanmayan parça yalnız Html nesnesidir.
   Bileşen de şablona girebilir. O zaman bileşenin render() sonucu kullanılır. */
export class Html {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = x => String(x).replace(/[&<>"']/g, c => MAP[c]);

/* Güvendiğimiz hazır HTML. Örnek: simge dosyasından gelen SVG. */
export const raw = text => new Html(String(text));

export function part(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Html) return v.text;
  if (Array.isArray(v)) return v.map(part).join('');
  if (typeof v.render === 'function') return part(v.render());
  return esc(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += part(values[i]) + strings[i + 1];
  return new Html(out);
}

/* Özellik değeri: false ya da null ise özellik hiç yazılmaz. */
export const attr = (name, value) => value == null || value === false ? '' : value === true ? raw(' ' + name) : raw(' ' + name + '="' + esc(value) + '"');
