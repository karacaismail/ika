/* Denetim bileşenleri: düğme, düğme görünümlü bağlantı ve süzgeç düğmeleri.
   Düğme işi bilmez. Düğme yalnız iş adını (data-act) ve değerini (data-arg) taşır. */
import { Component, factory } from '../core/component.js';
import { html, attr } from '../core/html.js';

const VARIANT = { primary: ' btn-primary', quiet: ' btn-quiet', danger: ' btn-danger', 'danger-soft': ' btn-danger-soft', '': '' };

class ButtonC extends Component {
  render() {
    const { label, act, arg, variant = '', disabled, dialog, describedBy, autofocus, cls, ariaLabel } = this.props;
    return html`<button type="button" class="btn${VARIANT[variant]}${cls ? ' ' + cls : ''}"${attr('aria-label', ariaLabel)}${attr('data-act', act)}${attr('data-arg', arg)}${attr('aria-haspopup', dialog ? 'dialog' : null)}${attr('aria-describedby', describedBy)}${attr('disabled', !!disabled)}${attr('data-autofocus', !!autofocus)}>${label}</button>`;
  }
}

class LinkButtonC extends Component {
  render() {
    const { label, href, variant = '', act, arg } = this.props;
    return html`<a class="btn${VARIANT[variant]}" href="${href}"${attr('data-act', act)}${attr('data-arg', arg)}>${label}</a>`;
  }
}

/* Süzgeç düğmeleri. Seçili olan aria-pressed ile bildirilir. */
class SegmentedC extends Component {
  render() {
    const { act, items, current, label } = this.props;
    return html`<div class="seg" role="group" aria-label="${label}">${items.map(([k, t]) => html`<button type="button" data-act="${act}" data-arg="${k}" aria-pressed="${String(k === current)}">${t}</button>`)}</div>`;
  }
}

/* Tek seçimli liste. Oklar seçimi taşır. Seçilemeyen seçenek aria-disabled taşır. */
class ChoiceGroupC extends Component {
  render() {
    const { act, items, current, labelledBy } = this.props;
    return html`<div class="choices" role="radiogroup" aria-labelledby="${labelledBy}">${items.map(o => {
      const on = o.key === current;
      return html`<button type="button" class="choice" role="radio" aria-checked="${String(on)}" tabindex="${on ? 0 : -1}"${attr('aria-disabled', o.disabled ? 'true' : null)} data-act="${act}" data-arg="${o.key}"${attr('data-autofocus', on)}><span class="choice-title">${o.title}</span><span class="choice-text">${o.text}</span></button>`;
    })}</div>`;
  }
}

/* Açma kapama anahtarı. Durum aria-checked ile bildirilir. Anahtarın görünümü style.css içindedir. */
class SwitchC extends Component {
  render() {
    const { label, act, checked, describedBy, id } = this.props;
    return html`<button type="button" class="switch" role="switch" aria-checked="${String(!!checked)}" aria-labelledby="${id}-l"${attr('aria-describedby', describedBy)} data-act="${act}"><span class="switch-track"><span class="switch-thumb"></span></span><span id="${id}-l">${label}</span></button>`;
  }
}

export const Button = factory(ButtonC);
export const Switch = factory(SwitchC);
export const LinkButton = factory(LinkButtonC);
export const Segmented = factory(SegmentedC);
export const ChoiceGroup = factory(ChoiceGroupC);
