/* Bütün arayüz parçalarının ortak tabanı.
   Bileşen yalnız kendine verilen özelliklerden HTML üretir. Durumu değiştirmez.
   İşler "data-act" adıyla denetleyiciye gider. Böylece bileşen işi bilmez. */
import { part } from './html.js';
import { env } from './env.js';

export class Component {
  constructor(props = {}) { this.props = props; }
  /* Alt sınıf bu yöntemi yazar. Sonuç Html nesnesidir. */
  render() { throw new Error(this.constructor.name + ': render() yazılmadı.'); }
  /* Geniş ekranda farklı görünen bileşen bu bilgiyi okur. */
  get wide() { return env.wide; }
  toString() { return part(this.render()); }
}

/* Kısa yazım: ui.Kpi({...}) yerine new Kpi({...}) yazmak gerekmez. */
export const factory = Cls => props => new Cls(props);
