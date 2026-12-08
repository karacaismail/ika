/* Yerleşim bileşenleri: sayfa başlığı, bölüm, ızgara, açılır grup, not kutusu, düğme sırası.
   Telefon önce gelir. Geniş ekranda aynı bileşen daha çok bilgiyi aynı anda gösterir. */
import { Component, factory } from '../core/component.js';
import { html, attr } from '../core/html.js';
import { icon } from './icons.js';

/* Sayfanın tek h1 başlığı. Ekran değişince odak bu başlığa gider. */
class PageHeaderC extends Component {
  render() {
    const { title, back, lead, aside } = this.props;
    return html`${back ? html`<a class="btn btn-quiet t-back" href="#${back[0]}">${icon('geri')}${back[1]}</a>` : ''}
<div class="u-pagetop"><div class="u-pagehead"><h1 id="h-ekran" tabindex="-1">${title}</h1>${aside || ''}</div>${lead ? html`<div class="u-lead">${lead}</div>` : ''}</div>`;
  }
}

/* Ayrı içerik bloğu. Başlık her zaman vardır. Başlığın kimliği bölümü adlandırır. */
class SectionC extends Component {
  render() {
    const { id, title, body, cls, group, aside } = this.props;
    return html`<section class="t-block${cls ? ' ' + cls : ''}"${attr('aria-labelledby', title ? id : null)}${attr('data-group', group)}>${title ? html`<div class="u-head"><h2 id="${id}">${title}</h2>${aside || ''}</div>` : ''}${body}</section>`;
  }
}

/* Izgara. Telefonda tek sütundur. Geniş ekranda sütun sayısı "kind" ile seçilir.
   main: geniş sol, dar sağ. half: iki eşit sütun. auto: sığdığı kadar sütun. */
class GridC extends Component {
  render() {
    const { kind = 'main', items } = this.props;
    return html`<div class="u-grid u-grid-${kind}">${items.map(x => Array.isArray(x) ? html`<div class="u-col">${x}</div>` : x)}</div>`;
  }
}

/* Açılır grup. Telefonda kapalı başlar. Okur yalnız merak ettiğini açar.
   "wideOpen" verilirse geniş ekranda grup açık bir bölüm olur. Böylece masaüstünde bilgi gizlenmez. */
class DisclosureC extends Component {
  render() {
    const { group, title, body, wideOpen, open, id: given } = this.props;
    if (wideOpen && this.wide) {
      // Grup adında boşluk olabilir. Kimlik yalnız harf, rakam ve tire taşır.
      const id = given || 'g-' + String(group).toLocaleLowerCase('tr').normalize('NFD').replace(/[^a-z0-9]+/g, '-');
      return html`<section class="t-block" data-group="${group}" aria-labelledby="${id}"><div class="u-head"><h2 id="${id}" tabindex="-1">${title}</h2></div>${body}</section>`;
    }
    return html`<details class="t-group" data-group="${group}"${attr('open', !!open)}><summary>${title}${icon('asagi')}</summary><div class="t-group-body">${body}</div></details>`;
  }
}

class NoteBoxC extends Component {
  render() {
    const { body, role } = this.props;
    return html`<div class="note-box"${attr('role', role)}>${body}</div>`;
  }
}

class ButtonRowC extends Component {
  render() {
    const { items, label } = this.props;
    const list = items.filter(Boolean);
    return list.length ? html`<div class="btn-row"${attr('role', label ? 'group' : null)}${attr('aria-label', label)}>${list}</div>` : '';
  }
}

export const PageHeader = factory(PageHeaderC);
export const Section = factory(SectionC);
export const Grid = factory(GridC);
export const Disclosure = factory(DisclosureC);
export const NoteBox = factory(NoteBoxC);
export const ButtonRow = factory(ButtonRowC);
