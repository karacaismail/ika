/* Durum bileşenleri. Renk tek başına bilgi taşımaz. Her işaretin yanında yazı vardır.
   Durum rengi yalnız çizgide ve yazıdadır. Zemin olmaz. */
import { Component, factory } from '../core/component.js';
import { html, raw } from '../core/html.js';

const W = () => globalThis.IkaW3;
const STATE_PATH = { ok: '<path d="m6 10.5 2.5 2.5L14 7.5"/>', warn: '<path d="M10 6v5M10 14h.01"/>', bad: '<path d="m7 7 6 6M13 7l-6 6"/>', na: '<path d="M7 10h6"/>' };

class StateMarkC extends Component {
  render() {
    const { state, word } = this.props;
    return html`<svg class="t-mark is-${state}" viewBox="0 0 20 20" role="img" aria-label="${word}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5" stroke-width="1.6"/>${raw(STATE_PATH[state])}</svg>`;
  }
}

/* IKA'nın çalışma durumu. */
class BotPillC extends Component {
  render() {
    const b = this.props.bot;
    if (b === 'running') return html`<span class="pill pill-run"><span class="dot"></span>Alım açık</span>`;
    if (b === 'stopentry') return html`<span class="pill tag-warn"><span class="dot"></span>Yeni alım kapalı</span>`;
    return html`<span class="pill pill-stop"><span class="dot"></span>IKA durdu</span>`;
  }
}

/* Coinin simgesi ve adı yan yana durur. Simge yalnız süstür. Ekran okuyucu adı okur.
   "text" güvenli HTML de olabilir. Örnek: kalın başlık. */
class CoinNameC extends Component {
  render() {
    const { id, text, small = true } = this.props;
    return html`<span class="coin-cell${small ? ' coin-cell-sm' : ''}">${raw(W().coinSymbol(id, small))}<span>${text}</span></span>`;
  }
}
class CoinSymbolC extends Component {
  render() { return raw(W().coinSymbol(this.props.id, !!this.props.small)); }
}

/* Karar düzeyinin etiketi. Renk yalnız yazıdadır. */
class LevelTagC extends Component {
  render() {
    const { level, text } = this.props;
    return html`<span class="level lv${level}">${text}</span>`;
  }
}

class ResultChipC extends Component {
  render() {
    const v = this.props.value;
    return v === true ? html`<span class="res res-yes">Sağlandı</span>` : v === false ? html`<span class="res res-no">Sağlanmadı</span>` : html`<span class="res res-unk">Bilinmiyor</span>`;
  }
}

/* Kısa ve büyük cevap cümlesi. Örnek: "Her şey yolunda." */
class AnswerC extends Component {
  render() {
    const { tone, text } = this.props;
    return html`<p class="t-answer${tone ? ' is-' + tone : ''}">${text}</p>`;
  }
}

/* Sonuç rozeti. Ok yönü ve renk birlikte kazancı ya da zararı gösterir. Yön yalnız renge bırakılmaz.
   Görünen yazı kısadır. "full" verilirse ekran okuyucu tam cümleyi okur. */
class DeltaC extends Component {
  render() {
    const { gain, text, full } = this.props, k = gain === true ? 'gain' : gain === false ? 'loss' : 'flat';
    return html`<span class="d-chip is-${k}"><span aria-hidden="true">${k === 'gain' ? '▲' : k === 'loss' ? '▼' : '•'} ${text}</span><span class="sr-only">${full || text}</span></span>`;
  }
}
export const Delta = factory(DeltaC);
export const StateMark = factory(StateMarkC);
export const BotPill = factory(BotPillC);
export const CoinName = factory(CoinNameC);
export const CoinSymbol = factory(CoinSymbolC);
export const LevelTag = factory(LevelTagC);
export const ResultChip = factory(ResultChipC);
export const Answer = factory(AnswerC);
export const glyph = (k, cls) => raw(W().w3(k, cls));
