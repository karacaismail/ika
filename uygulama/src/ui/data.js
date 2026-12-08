/* Veri bileşenleri: gösterge kartı, ölçü, bilgi listesi, veri tablosu, satır listesi, olay akışı, dağılım çubuğu.
   Veri tablosu ekrana uyar. Geniş ekranda tablo olur. Telefonda her satır ayrı bir kart olur.
   İki görünüm aynı anda sayfaya konmaz. Yalnız ekrana uyan görünüm çizilir. */
import { Component, factory } from '../core/component.js';
import { html, attr } from '../core/html.js';
import { nf, nf1, pct } from '../core/format.js';
import { icon } from './icons.js';

/* Ölçü çubuğu. Dolgu durum rengi taşımaz. Sınır dolunca altında yazı çıkar. */
class MeterC extends Component {
  render() {
    const { value, limit } = this.props;
    const w = Math.min(100, pct(value, limit));
    return html`<div class="meter${value >= limit ? ' is-bad' : ''}" role="img" aria-label="Sınırın yüzde ${nf(w)} kısmı doldu"><span style="width:${w}%"></span></div>`;
  }
}

/* Sınırı olan ölçü: ad, değer, çubuk ve açıklama. */
class MeasureC extends Component {
  render() {
    const { label, value, limit, unit = '', note, money } = this.props, near = limit > 0 && value < limit && value / limit >= 0.8;
    return html`<div class="t-measure${near ? ' is-near' : ''}"><div class="t-measure-top"><span>${label}</span><strong>${unit}${nf1(value)} / ${unit}${nf1(limit)}</strong></div>${Meter({ value, limit })}${value >= limit ? html`<p class="t-answer is-bad">Sınır doldu.</p>` : near ? html`<p class="t-answer is-warn">Sınıra yakın.</p>` : ''}${money ? html`<p class="small">${money}</p>` : ''}${note ? html`<p class="small soft">${note}</p>` : ''}</div>`;
  }
}

/* Gösterge kartı. Büyük değer, birim ve isteğe bağlı ölçü. */
class KpiC extends Component {
  render() {
    const { label, value, unit, note, measure, id } = this.props;
    return html`<div class="kpi u-kpi"${attr('data-kpi', id)}><span class="kpi-label">${label}</span><span class="kpi-value">${value}${unit ? html`<span class="unit">${unit}</span>` : ''}</span>${measure ? Meter(measure) : ''}${measure && measure.value >= measure.limit ? html`<p class="t-answer is-bad">Sınır doldu.</p>` : ''}${note ? html`<span class="small soft">${note}</span>` : ''}</div>`;
  }
}
class KpiGridC extends Component {
  render() {
    const { items, label } = this.props;
    return html`<div class="kpis u-kpis" role="group" aria-label="${label}">${items.map(Kpi)}</div>`;
  }
}

/* Ad ve değer listesi. Her satırda ad küçük yazılır, değer altında durur. */
class FactListC extends Component {
  render() {
    const { items, cls } = this.props;
    return html`<ul class="t-facts${cls ? ' ' + cls : ''}">${items.filter(Boolean).map(([k, v, note]) => html`<li><span class="k">${k}</span><span>${v}</span>${note ? html`<span class="small soft">${note}</span>` : ''}</li>`)}</ul>`;
  }
}

/* Uyarlanan veri tablosu.
   columns: [{ label, cell(row), align: 'r' }]. card(row): telefondaki kartın içi. href(row): satırın bağlantısı.
   actions(row): telefonda kartın altındaki iş düğmeleri. Düğme bağlantının içine konmaz.
   Her satır "data-row" taşır. Testler ve odak dönüşü satırı bu adla bulur. */
/* Sütunun sınıfı: hizalama (align) ve en az genişlik (size). size "name" ya da "text" olur.
   Tablo sığmazsa sütun daralmaz. Tablo kendi alanında yana kayar. */
const colClass = c => [c.align, c.size && 'u-w-' + c.size].filter(Boolean).join(' ') || null;

class DataTableC extends Component {
  render() {
    const { caption, columns, rows, card, href, actions, rowKey = r => r.id, empty = 'Kayıt yok.', rowHeader = 0 } = this.props;
    if (!rows.length) return html`<p class="u-empty">${empty}</p>`;
    if (this.wide) {
      // Kaydırma alanı yalnız tablo taşınca odak alır. Bunu çizimden sonra denetleyici ayarlar. Bakın: core/app.js.
      // Her satırın bir başlık hücresi vardır. Ekran okuyucu hücreyi bu başlıkla okur.
      const cell = (c, i, r) => i !== rowHeader ? html`<td${attr('class', colClass(c))}>${c.cell(r)}</td>`
        : html`<th scope="row"${attr('class', colClass(c))}>${href ? html`<a class="u-cell-link" href="${href(r)}">${c.cell(r)}</a>` : c.cell(r)}</th>`;
      return html`<div class="table-wrap u-table" data-scroll-region><table class="data"><caption class="sr-only">${caption}</caption><thead><tr>${columns.map(c => html`<th scope="col"${attr('class', colClass(c))}>${c.label}</th>`)}</tr></thead><tbody>${rows.map(r => html`<tr data-row="${rowKey(r)}">${columns.map((c, i) => cell(c, i, r))}</tr>`)}</tbody></table></div>`;
    }
    return html`<ul class="t-rows" aria-label="${caption}">${rows.map(r => href
      ? html`<li data-row="${rowKey(r)}"><a class="t-row" href="${href(r)}">${card(r)}</a>${actions ? actions(r) : ''}</li>`
      : html`<li class="t-block" data-row="${rowKey(r)}">${card(r)}</li>`)}</ul>`;
  }
}

/* Bağlantı satırları: her satır tek bir dokunma alanıdır. */
class RowLinksC extends Component {
  render() {
    const { items, label } = this.props;
    return html`<ul class="t-rows"${attr('aria-label', label)}>${items.map(x => html`<li data-row="${x.key || x.href}"><a class="t-row" href="${x.href}"><span class="t-row-main"><span class="t-row-title">${x.title}</span>${x.sub ? html`<span class="t-row-sub">${x.sub}</span>` : ''}</span><span class="t-row-side">${x.side || ''}${icon('ileri')}</span></a></li>`)}</ul>`;
  }
}
/* Bağlantılı kartın iki parçası: sol ana bilgi, sağ sayı ve ok. Ok, satırın açıldığını gösterir. */
export const rowCard = (title, sub, side) => html`<span class="t-row-main"><span class="t-row-title">${title}</span>${sub ? html`<span class="t-row-sub">${sub}</span>` : ''}</span><span class="t-row-side">${side || ''}${icon('ileri')}</span>`;

/* Kısa olay akışı: saat ve yapan önce, olay sonra. */
class FeedC extends Component {
  render() {
    const { items, empty = 'Henüz olay yok.' } = this.props;
    return items.length ? html`<ul class="t-feed">${items.map(e => html`<li><span class="small soft">${e.meta}</span><span>${e.text}</span></li>`)}</ul>` : html`<p>${empty}</p>`;
  }
}

/* Paranın dağılımı. Renk iskelet ailesindendir. Ayrıntı her zaman yazıyla da verilir. */
class AllocationBarC extends Component {
  render() {
    // Renk adı yalnız harf ve rakamdır. Bilinmeyen coin iskelet tonunu alır.
    const key = id => { const k = id === 'USDT' ? 'cash' : String(id).toLowerCase(); return /^[a-z0-9]+$/.test(k) ? k : 'yok'; };
    return html`<div class="alloc-bar" role="img" aria-label="Paranın dağılımı. Ayrıntı yazıyla da verilir.">${this.props.items.map(a => html`<span style="flex-basis:${a.share}%;background:var(--coin-${key(a.id)}, var(--color-surface-raised))"></span>`)}</div>`;
  }
}

/* Sıralı adımlar. Her adımın başlığı ve cümleleri vardır. */
class StepsC extends Component {
  render() {
    return html`<ol class="t-steps">${this.props.items.map((x, i) => html`<li><h3>${i + 1}. ${x.title}</h3>${x.body}</li>`)}</ol>`;
  }
}

export const Meter = factory(MeterC);
export const Measure = factory(MeasureC);
export const Kpi = factory(KpiC);
export const KpiGrid = factory(KpiGridC);
export const FactList = factory(FactListC);
export const DataTable = factory(DataTableC);
export const RowLinks = factory(RowLinksC);
export const Feed = factory(FeedC);
export const AllocationBar = factory(AllocationBarC);
export const Steps = factory(StepsC);
