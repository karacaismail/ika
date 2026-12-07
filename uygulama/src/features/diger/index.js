/* Diğer modülü: daha az kullanılan altı sayfanın girişi.
   Telefonda bir listedir. Geniş ekranda altı sayfa yan menüde de görünür. Bu sayfa kısa açıklamalı kartlar gösterir. */
import { Feature } from '../../core/registry.js';
import { html } from '../../core/html.js';
import * as ui from '../../ui/index.js';
import { OTHER_PAGES as PAGES } from './pages.js';

function view(ctx) {
  const list = ui.RowLinks({ items: PAGES.map(([k, t, sub]) => ({ key: k, href: '#' + k, title: ctx.wide ? html`${ui.icon(k)} ${t}` : t, sub })) });
  return html`${ui.PageHeader({ title: 'Diğer' })}${ctx.wide ? html`<div class="u-tiles">${list}</div>` : list}`;
}

export class DigerFeature extends Feature {
  views() { return { diger: view }; }
}
