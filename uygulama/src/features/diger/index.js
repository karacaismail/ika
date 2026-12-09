/* Diğer modülü: daha az kullanılan altı sayfanın girişi.
   Telefonda bir listedir. Geniş ekranda bu sayfa yoktur, sayfalar yan menüdedir. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import * as ui from '../../ui/index.js';
import { OTHER_PAGES as PAGES } from './pages.js';

/* Geniş ekranda bu sayfa yoktur. Bütün sayfalar yan menüdedir. Adres yazılırsa "Özet" açılır. */
function view(ctx) {
  if (ctx.wide) { queueMicrotask(() => { if (location.hash === '#diger') location.replace('#ozet'); }); return ''; }
  return html`${ui.PageHeader({ title: 'Diğer' })}${ui.RowLinks({ items: PAGES.map(([k, t, sub]) => ({ key: k, href: '#' + k, title: t, sub })) })}`;
}

export class DigerFeature extends Feature {
  views() { return { diger: view }; }
}
