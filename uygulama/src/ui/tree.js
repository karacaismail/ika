/* Koşul ağacı. Her koşulun yanında o anki değer ve sonuç yazar. */
import { Component, factory } from '../core/component.js';
import { html } from '../core/html.js';
import { ResultChip } from './status.js';

const OP_LONG = { all: 'Hepsi sağlanmalı', any: 'En az biri sağlanmalı', not: 'Şu sağlanmamalı' };

class ConditionTreeC extends Component {
  render() {
    const { node, facts, params, state, when = 'Şu an', root = true } = this.props, E = globalThis.IkaEngine;
    const cls = 'tree' + (root ? ' tree-root' : '');
    if (node.all || node.any || node.not) {
      const kids = node.all || node.any || [node.not], op = node.all ? 'all' : node.any ? 'any' : 'not';
      return html`<ul class="${cls}"><li><span class="leaf"><span class="op">${OP_LONG[op]}</span>${ResultChip({ value: E.cond(node, facts, params) })}</span>${kids.map(k => ConditionTree({ node: k, facts, params, state, when, root: false }))}</li></ul>`;
    }
    return html`<ul class="${cls}"><li><span class="leaf"><span>${E.leafText(node, params, state)}</span>${node.field ? html`<span class="soft">${when} ${E.factValue(node.field, facts[node.field])}.</span>` : ''}${ResultChip({ value: E.cond(node, facts, params) })}</span></li></ul>`;
  }
}
export const ConditionTree = factory(ConditionTreeC);
