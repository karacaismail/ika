/* IKA görsel kural editörü. React Flow çizer, ELK yerleşimi hesaplar.
   Durumu yalnız motor değiştirir. Editör taslak tutar ve motora "submitRule" ile gönderir. */
import React, { useState, useEffect, useMemo, useCallback, useRef, useId, useSyncExternalStore, createContext, useContext } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { ReactFlow, ReactFlowProvider, Handle, Position, Background, useNodesState, useReactFlow, useNodesInitialized, useViewportStore } from '@xyflow/react';
import ELK from 'elkjs/lib/elk.bundled.js';
import * as RS from '@radix-ui/react-select';
import * as T from './tree.js';
import * as DR from './draft.js';
import * as A from './akis.js';

const E = globalThis.IkaEngine;
const panel = () => globalThis.IkaPanel;
const st = () => panel().state;
const elk = new ELK();
const CONNECT_MIN_ZOOM = 0.75;
/* Editör içi bağlam: düğümdeki "+" düğmesi ve açılır listenin yeri */
const EdCtx = createContext({ addSub: null, portal: null });
const FarCtx = createContext(false);   // uzak görünümde bağlantı kurulmaz
/* Geniş ekranda panel hep açıktır. Dar ekranda panel alttan açılan çekmecedir. */
function useWide() {
  const q = '(min-width: 64rem)';
  return useSyncExternalStore(f => { const m = matchMedia(q); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => matchMedia(q).matches);
}

/* ---------- Panelden gelen yenileme ---------- */
let ver = 0; const subs = new Set();
const bump = () => { ver++; subs.forEach(f => f()); };
const useVersion = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => ver);
let openRequest = null;   // panelden "Editörde aç" isteği
// Editörü açan sayfa neyin görüneceğini seçer. Bugünkü panel hepsini gösterir. Yeni düzen taslağı listeyi kendisi gösterir.
const hostOpts = { flow: false, quickAdd: true, table: true, focusFallback: 'h-editor', ownMsg: true, portal: false, focusFor: null };
// Editör penceresi sayfa yeniden çizilince taşınabilecek bir kabın içinde olabilir. Taşınan pencere kipini kaybeder.
// Bu yüzden istenirse pencere hiç taşınmayan ayrı bir kaba çizilir.
let portalNode = null;
const portalTarget = () => { if (!portalNode) { portalNode = document.createElement('div'); portalNode.className = 'ed-portal'; document.body.appendChild(portalNode); } return portalNode; };
const store = () => { try { return globalThis.localStorage; } catch (e) { return null; } };
const baseJson = d => JSON.stringify(engineDraft(d));
// Saklı taslak varsa ve açılan kuraldan farklıysa editör taslağı geri getirmeyi önerir.
function draftOffer(start) {
  const rec = DR.readDraft(store(), DR.draftKey(start));
  if (!rec) return null;
  // Taslaktan yalnız düzenlenebilen alanlar alınır. Kimlik ve tür açılan kuraldan gelir.
  const r = rec.d;
  if (String(r.id) !== String(start.id) || !!r.custom !== !!start.custom || !!r.isNew !== !!start.isNew) return null;
  if (start.custom && !Object.hasOwn(E.ACTION_CATALOG, r.act)) return null;
  const d = { ...start, model: r.model, name: typeof r.name === 'string' ? r.name.slice(0, E.NAME_MAX) : start.name, level: r.level, enabled: r.enabled !== false };
  if (start.custom) Object.assign(d, { act: r.act, coin: r.coin ?? null, timeoutAct: r.timeoutAct ?? null, timeoutMin: r.timeoutMin ?? null });
  let draftJson; try { draftJson = baseJson(d); } catch (e) { return null; }
  const cur = baseJson(start);
  if (draftJson === cur) return null;
  return { d, changed: !start.isNew && rec.base !== cur };
}

/* ---------- Hareket: süre token'dan gelir, azaltılmış harekette 0 olur ---------- */
function motionMs() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  const v = getComputedStyle(document.documentElement).getPropertyValue('--motion-duration').trim();
  return parseFloat(v) * (v.endsWith('ms') ? 1 : 1000) || 0;
}

/* ---------- Yardımcılar ---------- */
const levelName = lv => (E.LEVELS[lv] || { name: '?' }).name;
const evName = ev => E.EVENTS[ev] || ev;
const engineLeaf = n => n.k === 'ref' ? { ref: n.ref } : { field: n.field, op: n.cmp, value: n.value };
const partText = (s, n) => (n.not ? 'DEĞİL: ' : '') + (n.k === 'group' ? (n.op === 'all' ? 'VE grubu: hepsi sağlanmalı' : 'VEYA grubu: biri yeter') : E.leafText(engineLeaf(n), s.params, s));
function defaultLeaf(ev) {
  const own = (E.EVENT_FACTS[ev] || [])[0];
  const field = own || 'dayLossPct';
  const bool = (E.FACTS[field] || [])[1] === 'bool';
  return E.F(field, E.OPS_FOR(field)[0], bool ? true : 1);
}
function draftFromRule(s, id) {
  const r = E.ruleById(id, s);
  if (!r || r.locked) return null;
  const ev = r.events[0];
  const tree = JSON.parse(JSON.stringify(E.ruleUserTree(s, r, ev) || E.ALL()));
  const d = { id: r.id, custom: !!r.custom, isNew: false, name: r.name, event: ev, level: E.effLevel(s, r), enabled: E.ruleEnabled(s, r), model: T.fromEngine(tree), st: s, ver: s.rulesVersion };
  if (r.custom) Object.assign(d, { act: r.act, coin: r.coin || null, timeoutAct: r.timeoutAct || null, timeoutMin: r.timeoutMin || null, orig: { timeoutAct: r.timeoutAct || null, timeoutMin: r.timeoutMin || null } });
  return d;
}
function newDraft(f) {
  return { id: 'X', custom: true, isNew: true, name: f.name || '', event: f.event, level: f.level, enabled: true, act: f.act, coin: f.coin || null,
    timeoutAct: f.timeoutAct || null, timeoutMin: f.timeoutMin ?? null, st: panel().state, model: T.fromEngine(f.tree || defaultLeaf(f.event)) };
}
function engineDraft(d) {
  const tree = T.toEngine(d.model);
  if (!d.custom) return { id: d.id, tree, level: d.level, enabled: d.enabled };
  const o = { custom: true, isNew: d.isNew, id: d.id, name: d.name, events: [d.event], tree, level: d.level, act: d.act, coin: d.coin || null, enabled: d.enabled };
  // 6. Bekleme ayarı yalnız "Size sorar" düzeyinde geçerlidir. Başka düzeyde kayıtlı değer korunur. Görünmeyen ayar riski değiştirmez.
  const to = d.level === 2 || !d.orig ? d : d.orig;
  if (to.timeoutAct) o.timeoutAct = to.timeoutAct;
  if (to.timeoutMin !== null && to.timeoutMin !== undefined) o.timeoutMin = to.timeoutMin;
  return o;
}
const isUp = act => !!(E.ACTION_CATALOG[act] && E.ACTION_CATALOG[act].risk === 'up');
const levelsFor = (s, d) => d.custom ? E.ACTION_CATALOG[d.act].levels : E.allowedLevels(E.ruleById(d.id, s));
const coinOptions = s => [['*', 'Olaydaki coin']].concat(E.activeCoins(s).map(c => [c.id, c.name + ' (' + c.id + ')']));
function timeoutInfo(s, d) {
  if (!d.custom) { const r = E.ruleById(d.id, s); return d.level === 2 ? { text: 'Süre dolunca güvenli seçenek kalır: ' + (r.safe || 'İş yapılmaz.') } : null; }
  if (d.level !== 2) return null;
  const act = isUp(d.act) ? 'skip' : (d.timeoutAct || 'run');
  return { act, min: d.timeoutMin || s.params.tGeneric };
}

/* ---------- Açılır liste (Radix): işletim sisteminin listesi kullanılmaz ---------- */
function Pick({ label, value, options, onChange, disabled, hint }) {
  const id = useId();
  const { portal } = useContext(EdCtx);
  const cur = options.find(o => String(o[0]) === String(value));
  return (
    <div className="field ed-field">
      <span className="field-label" id={id + 'l'}>{label}</span>
      <RS.Root value={cur ? String(cur[0]) : ''} onValueChange={v => onChange(options.find(o => String(o[0]) === v)[0])} disabled={disabled}>
        <RS.Trigger className="cs-btn" aria-labelledby={id + 'l'} aria-describedby={hint ? id + 'h' : undefined}>
          <RS.Value placeholder="Seçin">{cur ? cur[1] : 'Seçin'}</RS.Value>
          <RS.Icon className="cs-caret" aria-hidden="true">▾</RS.Icon>
        </RS.Trigger>
        <RS.Portal container={portal || undefined}>
          <RS.Content className="rs-content" position="popper" sideOffset={4} collisionPadding={8}>
            <RS.Viewport>
              {options.map(([v, t]) => <RS.Item key={String(v)} value={String(v)} className="rs-item"><RS.ItemText>{t}</RS.ItemText></RS.Item>)}
            </RS.Viewport>
          </RS.Content>
        </RS.Portal>
      </RS.Root>
      {hint ? <span className="small soft" id={id + 'h'}>{hint}</span> : null}
    </div>
  );
}
function Num({ label, value, onChange, min, max, step, hint }) {
  const id = useId();
  const [raw, setRaw] = useState(value == null ? '' : String(value).replace('.', ','));
  useEffect(() => { setRaw(r => { const n = Number(r.replace(',', '.')); if (r.trim() !== '' && n === value) return r; if (value == null || !Number.isFinite(value)) return r.trim() === '' || !Number.isFinite(n) ? r : ''; return String(value).replace('.', ','); }); }, [value]);
  return (
    <div className="field ed-field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <input id={id} className="input" inputMode="decimal" value={raw} aria-describedby={hint ? id + 'h' : undefined}
        onChange={e => { setRaw(e.target.value); const n = Number(e.target.value.replace(',', '.')); onChange(e.target.value.trim() === '' || !Number.isFinite(n) ? NaN : n); }} min={min} max={max} step={step} />
      {hint ? <span className="small soft" id={id + 'h'}>{hint}</span> : null}
    </div>
  );
}
function Seg({ label, value, options, onChange }) {
  const id = useId();
  return (
    <div className="field ed-field">
      <span className="field-label" id={id}>{label}</span>
      <div className="seg" role="group" aria-labelledby={id}>
        {options.map(([v, t]) => <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{t}</button>)}
      </div>
    </div>
  );
}

/* İkili seçenek anahtardır. Durum yazıyla da görünür: "on" açıkken, "off" kapalıyken yazar. */
function Sw({ label, checked, on, off, onChange, disabled }) {
  const id = useId();
  return (
    <div className="field ed-field">
      <span className="field-label" id={id}>{label}</span>
      <button type="button" className="switch" role="switch" aria-checked={checked === true} aria-labelledby={id} disabled={disabled} onClick={() => onChange(checked !== true)}>
        <span className="switch-track"><span className="switch-thumb"></span></span><span aria-hidden="true">{checked === true ? on : off}</span>
      </button>
    </div>
  );
}

/* ---------- Simgeler: renk çevreden gelir ---------- */
const ICONS = {
  event: <path d="M11 2.5L4.5 11H10l-1 6.5L15.5 9H10z" />,
  core: <><rect x="4.5" y="9" width="11" height="8" rx="1.5" /><path d="M7 9V6.5a3 3 0 016 0V9" /></>,
  group: <><circle cx="10" cy="4" r="1.8" /><circle cx="5" cy="16" r="1.8" /><circle cx="15" cy="16" r="1.8" /><path d="M10 5.8v3.7M5 14.2v-3.4c0-.7.6-1.3 1.3-1.3h7.4c.7 0 1.3.6 1.3 1.3v3.4" /></>,
  leaf: <><path d="M3.5 6h13M3.5 14h13" /><circle cx="7.5" cy="6" r="1.8" /><circle cx="12.5" cy="14" r="1.8" /></>,
  ref: <><path d="M8.5 11.5a3 3 0 004.2 0l2.6-2.6a3 3 0 00-4.2-4.2l-1 1" /><path d="M11.5 8.5a3 3 0 00-4.2 0l-2.6 2.6a3 3 0 004.2 4.2l1-1" /></>,
  owner: <><circle cx="10" cy="6.5" r="3" /><path d="M4 17a6 6 0 0112 0" /></>,
  ika: <><rect x="4" y="6" width="12" height="9" rx="2" /><path d="M10 3v3M7.5 10.5h.01M12.5 10.5h.01" /></>,
  act: <path d="M6.5 4.5v11l9-5.5z" />,
  timeout: <><circle cx="10" cy="10.5" r="6.5" /><path d="M10 7v3.5l2.5 1.5M8 2.5h4" /></>,
  plus: <path d="M10 4v12M4 10h12" />,
  minus: <path d="M4 10h12" />,
  fit: <path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4" />,
  undo: <path d="M7.5 4.5L3.5 8.5l4 4M4 8.5h7.5a4.5 4.5 0 010 9H9" />,
  layout: <><rect x="7" y="2.5" width="6" height="4" rx="1" /><rect x="2.5" y="13.5" width="6" height="4" rx="1" /><rect x="11.5" y="13.5" width="6" height="4" rx="1" /><path d="M10 6.5v3.5M5.5 13.5V12a2 2 0 012-2h5a2 2 0 012 2v1.5" /></>,
  back: <path d="M12.5 4l-6 6 6 6" />,
  close: <path d="M5 5l10 10M15 5L5 15" />,
  trash: <path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11" />,
  up: <path d="M10 15.5v-11M5.5 9L10 4.5 14.5 9" />,
  down: <path d="M10 4.5v11M5.5 11l4.5 4.5 4.5-4.5" />,
  not: <><circle cx="10" cy="10" r="6.5" /><path d="M5.5 14.5l9-9" /></>,
  wrap: <><rect x="2.5" y="2.5" width="15" height="15" rx="2.5" /><rect x="6.5" y="8" width="7" height="5" rx="1" /></>,
  sub: <><rect x="3" y="3" width="8" height="5" rx="1" /><path d="M7 8v6.5c0 .6.4 1 1 1h2.5M13.5 13v5M11 15.5h5" /></>,
  ungroup: <><rect x="2.5" y="2.5" width="6" height="6" rx="1" /><rect x="11.5" y="11.5" width="6" height="6" rx="1" /><path d="M11.5 5.5h4v4M8.5 14.5h-4v-4" /></>,
  chevron: <path d="M5 12.5l5-5 5 5" />,
};
const Ic = ({ k }) => <svg className="ed-ic" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{ICONS[k]}</svg>;

/* ---------- Akış düğümleri ---------- */
function H({ type, pos, live }) {
  const far = useContext(FarCtx);
  return <Handle type={type} position={pos} isConnectable={!!live && !far} className={live ? 'ed-handle is-live' : 'ed-handle'} />;
}
function NodeCard({ id, data, kind, icon, label, children, top = true, bottom = true, topLive, bottomLive, addable, extra }) {
  const ctx = useContext(EdCtx);
  return (
    <div className={'ed-node ed-k-' + kind + (data.sel ? ' is-sel' : '') + (data.not ? ' is-not' : '')}>
      {top ? <H type="target" pos={Position.Top} live={topLive} /> : null}
      <div className="ed-node-head">
        <span className="ed-tile"><Ic k={icon} /></span>
        <span className="ed-node-kind">{label}</span>
        {data.not ? <span className="ed-chip ed-chip-not">DEĞİL</span> : null}
        {extra}
      </div>
      <div className="ed-node-text">{children}</div>
      {bottom ? <H type="source" pos={Position.Bottom} live={bottomLive} /> : null}
      {addable && data.sel && ctx.addSub ? <button type="button" className="ed-node-add nodrag nopan" onClick={e => { e.stopPropagation(); ctx.addSub(id); }}>
        <Ic k="plus" /><span className="sr-only">Alt koşul ekle</span></button> : null}
    </div>
  );
}
/* VE ya da VEYA grubu bir kavşaktır. Kart değil, yuvarlak bir kutudur. */
function GateCard({ id, data }) {
  const ctx = useContext(EdCtx), all = data.op === 'all';
  return (
    <div className={'ed-node ed-gate' + (data.sel ? ' is-sel' : '') + (data.not ? ' is-not' : '')}>
      <H type="target" pos={Position.Top} live={!data.isRoot} />
      <span className="ed-gate-op">{all ? 'VE' : 'VEYA'}</span>
      <span className="ed-gate-text">
        <span className="ed-gate-kind">{data.isRoot ? 'Ana koşul' : 'Grup'}<span className="ed-chip">{data.count} parça</span>{data.not ? <span className="ed-chip ed-chip-not">DEĞİL</span> : null}</span>
        <span>{all ? 'Hepsi sağlanmalı.' : 'Biri yeter.'}</span>
      </span>
      <H type="source" pos={Position.Bottom} live />
      {data.sel && ctx.addSub ? <button type="button" className="ed-node-add nodrag nopan" onClick={e => { e.stopPropagation(); ctx.addSub(id); }}>
        <Ic k="plus" /><span className="sr-only">Alt koşul ekle</span></button> : null}
    </div>
  );
}
const NODE_TYPES = {
  event: ({ id, data }) => <NodeCard id={id} data={data} kind="event" icon="event" label="Olay gelince" top={false}>{evName(data.event)}</NodeCard>,
  core: ({ id, data }) => <NodeCard id={id} data={data} kind="core" icon="core" label="Temel koşullar">{data.core.length + ' kilitli koşul her zaman denetlenir.'}</NodeCard>,
  group: ({ id, data }) => <GateCard id={id} data={data} />,
  leaf: ({ id, data }) => <NodeCard id={id} data={data} kind="leaf" icon="leaf" label="Koşul" topLive addable>{data.text}</NodeCard>,
  ref: ({ id, data }) => <NodeCard id={id} data={data} kind="ref" icon="ref" label="Bağlı kural" topLive addable>{data.text}</NodeCard>,
  owner: ({ id, data }) => <NodeCard id={id} data={data} kind={data.level === 0 || data.level === 1 ? 'ika' : 'human'} icon={data.level === 0 || data.level === 1 ? 'ika' : 'owner'} label="Karar sahibi">{levelName(data.level)}</NodeCard>,
  act: ({ id, data }) => <NodeCard id={id} data={data} kind="act" icon="act" label="IKA'nın yapacağı iş" bottom={!!data.hasNext}>{data.label}</NodeCard>,
  timeout: ({ id, data }) => <NodeCard id={id} data={data} kind="human" icon="timeout" label="Yanıt gelmezse" bottom={false}>{data.text}</NodeCard>,
};
const TREE_TYPES = new Set(['group', 'leaf', 'ref']);

/* ---------- ELK yerleşimi: yukarıdan aşağı ---------- */
async function layoutNodes(nodes, edges) {
  const g = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': 'DOWN', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '64', 'elk.spacing.nodeNode': '36', 'elk.layered.spacing.edgeNodeBetweenLayers': '24',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF', 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children: nodes.map(n => ({ id: n.id, width: (n.measured && n.measured.width) || 272, height: (n.measured && n.measured.height) || 96 })),
    edges: edges.map(e => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  });
  return Object.fromEntries(g.children.map(c => [c.id, { x: c.x, y: c.y }]));
}
const READ_ZOOM = 1;
const FIT = { padding: 0.18, maxZoom: 1, minZoom: 0.35 };

function Canvas({ d, s, sel, setSel, apply, toast, sheet }) {
  const rf = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges] = useState([]);
  const inited = useNodesInitialized();
  const [laid, setLaid] = useState(0);
  const pending = useRef(0), fitNext = useRef(true), fitNow = useRef(false), pos = useRef({}), selRef = useRef(sel);
  const info = useMemo(() => {
    const r = d.custom ? null : E.ruleById(d.id, s);
    const core = d.custom ? E.ruleCore({ custom: true, act: d.act }) : E.ruleCore(r);
    const actLabel = d.custom ? E.ACTION_CATALOG[d.act].label + (E.ACTION_CATALOG[d.act].coin ? ' (' + (d.coin === '*' ? 'olaydaki coin' : d.coin || 'coin seçilmedi') + ')' : '') : r.action;
    const to = timeoutInfo(s, d);
    return { event: d.event, core, owner: d.level, act: actLabel, timeout: to ? { text: to.text || (to.act === 'run' ? to.min + ' dakika sonra IKA işi yapar.' : to.min + ' dakika sonra iş yapılmaz.') } : null };
  }, [d, s]);
  const graph = useMemo(() => T.buildGraph(d.model, info), [d.model, info]);

  useEffect(() => {
    setNodes(graph.nodes.map(n => ({
      id: n.id, type: n.type, position: pos.current[n.id] || pos.current[n.data.parent] || { x: 0, y: 0 },
      draggable: TREE_TYPES.has(n.type) && !n.data.isRoot,
      data: { ...n.data, sel: selRef.current === n.id, hasNext: n.type === 'act' && !!info.timeout, ...(n.type === 'leaf' || n.type === 'ref' ? { text: partText(s, n.data) } : {}) },
    })));
    setEdges(graph.edges.map(e => ({ id: e.id, source: e.source, target: e.target, type: 'smoothstep', pathOptions: { borderRadius: 14 }, className: 'ed-edge ed-edge-' + e.kind, selectable: false, focusable: false })));
    pending.current++;
  }, [graph, s, setNodes, info.timeout]);
  // Seçim yalnız görünümü değiştirir. Yerleşim yeniden hesaplanmaz. Böylece dokunarak bağlarken kutular yer değiştirmez.
  useEffect(() => { selRef.current = sel; setNodes(cur => cur.map(n => (n.id === sel) === !!n.data.sel ? n : { ...n, data: { ...n.data, sel: n.id === sel } })); }, [sel, setNodes]);

  const runLayout = useCallback(async (fit) => {
    const ns = rf.getNodes();
    if (!ns.length) return;
    const p = await layoutNodes(ns, rf.getEdges());
    pos.current = p;
    if (fit) fitNow.current = true;
    setNodes(cur => cur.map(n => p[n.id] ? { ...n, position: p[n.id] } : n));
    setLaid(x => x + 1);
  }, [rf, setNodes]);
  useEffect(() => {
    if (!inited || !pending.current) return;
    pending.current = 0;
    runLayout(fitNext.current); fitNext.current = false;
  }, [inited, nodes, runLayout]);
  useEffect(() => { fitNext.current = true; }, [d.id, d.isNew]);
  // Dar ekranda alttaki panel kutuyu örtebilir. Seçilen kutu panelin üstündeki alana kaydırılır.
  useEffect(() => {
    if (!sel) return;
    const t = setTimeout(() => {
      const el = document.querySelector('.ed-ws .react-flow__node[data-id="' + sel + '"]'), stage = document.querySelector('.ed-ws .ed-stage'), panel = document.querySelector('.ed-ws .ed-panel');
      if (!el || !stage || !panel) return;
      const r = el.getBoundingClientRect(), st = stage.getBoundingClientRect(), pr = panel.getBoundingClientRect();
      // Panel açılırken kayıyor olabilir. Bu yüzden panelin son konumu hesaplanır.
      const side = getComputedStyle(panel).position !== 'absolute', open = panel.classList.contains('is-open');
      const bottom = side ? st.bottom : open ? st.bottom - panel.offsetHeight : Math.min(st.bottom, pr.top);
      const top = st.top + 8, room = bottom - top;
      const okY = r.top >= top && r.bottom <= bottom - 8, okX = r.left >= st.left + 8 && r.right <= (side ? pr.left : st.right) - 8;
      if (okY && okX) return;
      const vp = rf.getViewport(), right = side ? pr.left : st.right;
      const y = okY ? vp.y : vp.y + (top + Math.max(8, (room - r.height) / 2) - r.top);
      const x = okX ? vp.x : vp.x + ((st.left + right) / 2 - (r.left + r.right) / 2);
      rf.setViewport({ ...vp, x, y }, { duration: motionMs() });
    }, motionMs() + 40);
    return () => clearTimeout(t);
  }, [sel, rf, laid, sheet]);
  // Sığdırma, yeni konumlar çizildikten sonra yapılır.
  useEffect(() => { if (!fitNow.current) return; fitNow.current = false; requestAnimationFrame(async () => {
    // Bütün akış sığınca yazı küçülüyorsa akış gerçek boyutta açılır. Olay kutusu en üstte görünür.
    await rf.fitView({ ...FIT, duration: 0 });
    if (rf.getZoom() >= READ_ZOOM) return;
    const first = rf.getInternalNode('ev'), stage = document.querySelector('.ed-ws .ed-stage');
    if (!first || !stage) return;
    const w = first.measured.width || 272, p = first.internals.positionAbsolute, b = rf.getNodesBounds(rf.getNodes());
    const cx = b.width * READ_ZOOM <= stage.clientWidth - 48 ? b.x + b.width / 2 : p.x + w / 2;
    rf.setViewport({ x: stage.clientWidth / 2 - cx * READ_ZOOM, y: 24 - p.y * READ_ZOOM, zoom: READ_ZOOM });
  }); }, [nodes, rf]);

  const isValidConnection = useCallback(c => TREE_TYPES.has((rf.getNode(c.target) || {}).type) && T.validTargets(d.model, c.target).includes(c.source), [d.model, rf]);
  const onConnect = useCallback(c => {
    const r = T.moveUnder(d.model, c.target, c.source);
    if (r.ok) { apply(r.model, c.target); toast('Parça yeni grubun altına taşındı.'); } else toast(r.error);
  }, [d.model, apply, toast]);
  const onNodeDragStop = useCallback((ev, node) => {
    const targets = T.validTargets(d.model, node.id);
    // Bırakma noktası imlecin ya da parmağın olduğu yerdir. Nokta bir grubun içindeyse parça o gruba geçer.
    const pt = ev && ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev;
    const at = pt && Number.isFinite(pt.clientX) ? rf.screenToFlowPosition({ x: pt.clientX, y: pt.clientY }) : null;
    const inside = id => { const n = rf.getInternalNode(id); if (!n || !at) return false; const p = n.internals.positionAbsolute, w = n.measured.width || 0, h = n.measured.height || 0;
      return at.x >= p.x && at.x <= p.x + w && at.y >= p.y && at.y <= p.y + h; };
    let hit = targets.filter(inside).map(id => ({ id }));
    if (!hit.length) hit = rf.getIntersectingNodes(node).filter(n => targets.includes(n.id));
    if (hit.length) {
      const g = hit.sort((a, b) => T.depthOf(d.model.root, b.id) - T.depthOf(d.model.root, a.id))[0];
      const r = T.moveUnder(d.model, node.id, g.id);
      if (r.ok) { apply(r.model, node.id); toast('Parça bırakılan grubun altına taşındı.'); return; }
      toast(r.error);
    } else toast('Bırakılan yerde uygun grup yok. Parça eski yerine döndü.');
    setNodes(cur => cur.map(n => n.id === node.id && pos.current[n.id] ? { ...n, position: pos.current[n.id] } : n));
  }, [d.model, rf, apply, toast, setNodes]);

  // Uzak görünümde bağlantı noktaları üst üste biner. Yakınlık yüzde 75'in altındaysa bağlantı kurulmaz.
  // Dokunma alanı yakınlığa göre büyür. Böylece ekranda hep en az bir parmak genişliğinde kalır.
  const zoom = useViewportStore(x => Math.round(x.transform[2] * 20) / 20);
  const far = zoom < CONNECT_MIN_ZOOM;
  return (
    <FarCtx.Provider value={far}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={NODE_TYPES} onNodesChange={onNodesChange}
      className={far ? 'is-far' : undefined} style={{ '--ed-zoom': zoom }}
      onNodeClick={(e, n) => setSel(n.id)} onPaneClick={() => setSel(null)} onConnect={onConnect} isValidConnection={isValidConnection}
      onNodeDragStop={onNodeDragStop} connectOnClick elementsSelectable={false} nodesFocusable={false} edgesFocusable={false}
      zoomOnScroll zoomOnPinch zoomOnDoubleClick={false} panOnDrag
      minZoom={0.25} maxZoom={2} proOptions={{ hideAttribution: true }} aria-label="Kural akışı"
      ariaLabelConfig={{ 'node.a11yDescription.default': 'Kutuyu seçmek için dokunun. Klavyede "Kuralın ayarları" panelindeki listeyi kullanın.' }}>
      <Background variant="dots" gap={24} size={2} />
    </ReactFlow>
    </FarCtx.Provider>
  );
}

/* ---------- Yüzen denetim çubuğu ---------- */
function Tool({ icon, label, text, onClick, disabled, pressed, className }) {
  return (
    <button type="button" className={'ed-tool' + (className ? ' ' + className : '')} onClick={onClick} disabled={disabled} title={label}
      aria-label={text ? undefined : label} aria-pressed={pressed === undefined ? undefined : pressed}>
      <Ic k={icon} />{text ? <span className="ed-tool-text">{text}</span> : null}
    </button>
  );
}
function Toolbar({ off, undo, canUndo }) {
  const rf = useReactFlow();
  const ms = () => ({ duration: motionMs() });
  return (
    <div className="ed-tools" role="group" aria-label="Akış denetimleri" inert={off ? true : undefined}>
      <div className="ed-tool-group">
        <Tool icon="minus" label="Küçült" onClick={() => rf.zoomOut(ms())} />
        <Tool icon="plus" label="Büyüt" onClick={() => rf.zoomIn(ms())} />
        <Tool icon="fit" label="Bütün akışı ekrana sığdır" text="Sığdır" onClick={() => rf.fitView({ ...FIT, ...ms() })} />
      </div>
      <div className="ed-tool-group">
        <Tool icon="undo" label="Geri al" text="Geri al" onClick={undo} disabled={!canUndo} />
      </div>
    </div>
  );
}

/* Klavye ve ekran okuyucu için parça listesi. Akıştaki her parça burada da seçilir. */
function Outline({ m, s, sel, setSel }) {
  const item = n => (
    <li key={n.id}>
      <button type="button" className="ed-outline-item" data-id={n.id} aria-current={sel === n.id ? 'true' : undefined} onClick={() => setSel(n.id)}>
        <Ic k={n.k === 'group' ? 'group' : n.k === 'ref' ? 'ref' : 'leaf'} /><span>{partText(s, n)}</span></button>
      {n.k === 'group' && n.kids.length ? <ul>{n.kids.map(item)}</ul> : null}
    </li>
  );
  return <ul className="ed-outline">{item(m.root)}</ul>;
}

/* Panel başlığı: seçili kutunun türü ve kapatma düğmesi */
function PanelHead({ icon, kind, title, onClose }) {
  return (
    <div className={'ed-panel-head ed-k-' + kind}>
      <span className="ed-tile"><Ic k={icon} /></span>
      <h3 id="ed-insp-h" tabIndex={-1}>{title}</h3>
      {onClose ? <button type="button" className="ed-icon-btn" onClick={onClose} aria-label="Seçimi kaldır"><Ic k="close" /></button> : null}
    </div>
  );
}
const Act = ({ icon, children, onClick, danger, pressed }) => (
  <button type="button" className={'ed-act' + (danger ? ' ed-act-danger' : '')} onClick={onClick} aria-pressed={pressed === undefined ? undefined : pressed}><Ic k={icon} /><span>{children}</span></button>
);

/* Kuralı bir örnek olayda dener. Akışın beş adımı editörün içinde görünür.
   Örnek durumun kopyasında çalışır. Kaydetmeden gerçek kural değişmez. */
function FlowTry({ d, s, onClose }) {
  const ed = useMemo(() => engineDraft(d), [d]);
  const events = d.custom ? [d.event] : ((E.ruleById(d.id, s) || {}).events || [d.event]);
  // Motor durumu yerinde değiştirir. Bu yüzden örnekler sürüm sayılarıyla ve panelin yenilemesiyle yeniden hesaplanır.
  const v = useVersion();
  const examples = useMemo(() => A.examplesFor(s, events), [s, s.rulesVersion, s.paramsVersion, v, events.join()]);
  const [key, setKey] = useState(null);
  const ex = examples.find(x => x.key === key) || examples[0];
  const t = useMemo(() => ex ? A.tryDraft(s, ex.res, ed) : null, [ex, ed, s]);
  const id = A.draftId(s, d);
  const c = t && t.after ? A.compare(t.before, t.after, id) : null;
  return (
    <section className="ed-insp" aria-labelledby="ed-insp-h">
      <PanelHead icon="act" kind="event" title="Örnekte dene" onClose={onClose} />
      <p className="small soft">Kural bir örnek olayda çalışır. Gerçek durum değişmez. Kaydetmeden gerçek kural da değişmez.</p>
      <p className="sr-only" aria-live="polite">{!t ? '' : t.errors.length ? 'Deneme yapılamadı. Önce hataları düzeltin.' : c.summary}</p>
      {!examples.length ? <p>Bu olay için hazır örnek yok.</p> : <>
        <Pick label="Örnek olay" value={ex.key} options={examples.map(x => [x.key, x.label])} onChange={setKey} />
        {t.errors.length ? <div className="ed-state"><p className="ed-state-h ed-bad">Önce şunları düzeltin. Sonra deneme sonucu görünür.</p><ul>{t.errors.map(e => <li key={e}>{e}</li>)}</ul></div> : <>
          <div className="ed-flow-sum">
            <h4 className="ed-act-title">Değişiklik bu örnekte ne yapar?</h4>
            <p>{c.summary}</p>
            <ul className="ed-flow-cmp" role="list">{c.rows.map(r => <li key={r.label}>
              <span className="small soft">{r.label}</span>
              <span>Önce: {r.before}</span><span>Sonra: {r.after}</span>
              {r.changed ? <span className="tag tag-warn">Değişir</span> : null}
            </li>)}</ul>
          </div>
          <h4 className="ed-act-title">Değişiklikten sonra akış</h4>
          <ol className="ed-flow" role="list">{A.steps(t.after, id).map((st, i) => <li key={st.title}>
            <h5>{(i + 1) + '. ' + st.title}</h5>
            {st.lines.map((l, j) => <p key={j}>{l}</p>)}
            {st.rules ? <ul className="ed-flow-rules" role="list">{st.rules.map(r => <li key={r.id} className={r.mine ? 'is-mine' : undefined}>
              <span>{r.text}{r.mine ? ' Bu, düzenlediğiniz kuraldır.' : ''}</span>
              {r.why.length ? <ul>{r.why.map(w => <li key={w}>Sağlanmayan koşul şudur: {w}</li>)}</ul> : null}
            </li>)}</ul> : null}
          </li>)}</ol>
        </>}
      </>}
    </section>
  );
}

function Inspector({ d, s, sel, setSel, apply, patch, toast, summary }) {
  const m = d.model, n = sel && T.findNode(m.root, sel);
  const run = (r, msg, keepFocus) => { if (!r.ok) { toast(r.error); return; } apply(r.model, r.focus); if (msg) toast(msg);
    if (keepFocus) requestAnimationFrame(() => requestAnimationFrame(() => { const b = document.getElementById('ed-insp-h'); if (b) b.focus(); })); };
  const deselect = () => setSel(null);
  if (sel === 'akis') return <FlowTry d={d} s={s} onClose={deselect} />;
  if (sel === 'ev') {
    return <section className="ed-insp" aria-labelledby="ed-insp-h"><PanelHead icon="event" kind="event" title="Olay" onClose={deselect} />
      {d.custom ? <Pick label="Kural hangi olayda çalışsın?" value={d.event} options={E.CUSTOM_EVENTS.map(e => [e, evName(e)])} onChange={v => patch({ event: v })}
        hint="Olay değişince bazı bilgiler gelmeyebilir. Kuralın adının altındaki durum yazısı bunu söyler." />
        : <p>Hazır kuralın olayı değişmez. Olay: {evName(d.event)}.</p>}</section>;
  }
  if (sel === 'core') {
    const core = d.custom ? E.ruleCore({ custom: true, act: d.act }) : E.ruleCore(E.ruleById(d.id, s));
    return <section className="ed-insp" aria-labelledby="ed-insp-h"><PanelHead icon="core" kind="core" title="Temel koşullar" onClose={deselect} />
      <p>Bu koşullar kilitlidir. Kural düzenlenince de denetlenir.</p><ul className="ed-core-list">{core.map((c, i) => <li key={i}>{E.leafText(c, s.params, s)}</li>)}</ul></section>;
  }
  if (sel === 'owner' || sel === 'act' || sel === 'timeout') {
    const lv = levelsFor(s, d), to = timeoutInfo(s, d);
    return <section className="ed-insp" aria-labelledby="ed-insp-h"><PanelHead icon="owner" kind="human" title="Karar ve iş" onClose={deselect} />
      <Pick label="Karar sahibi" value={d.level} options={lv.map(l => [l, levelName(l)])} onChange={v => patch({ level: v })} hint={(E.LEVELS[d.level] || {}).text} />
      {d.custom ? <Pick label="IKA'nın yapacağı iş" value={d.act} options={Object.entries(E.ACTION_CATALOG).map(([k, c]) => [k, c.label])} onChange={v => {
        const c = E.ACTION_CATALOG[v]; patch({ act: v, level: c.levels.includes(d.level) ? d.level : c.levels.includes(1) ? 1 : c.levels[0], coin: c.coin ? (d.coin || '*') : null, timeoutAct: c.risk === 'up' ? 'skip' : isUp(d.act) ? (d.orig ? d.orig.timeoutAct : null) : d.timeoutAct });
      }} /> : <div className="ed-field"><span className="field-label">IKA'nın yapacağı iş</span><p>{E.ruleById(d.id, s).action}</p></div>}
      {d.custom && E.ACTION_CATALOG[d.act].coin ? <Pick label="Hangi coin?" value={d.coin || '*'} options={coinOptions(s)} onChange={v => patch({ coin: v })} /> : null}
      {d.custom && d.level === 2 ? <>
        <Sw label="Yanıt gelmezse iş yapılsın mı?" checked={!isUp(d.act) && to.act === 'run'} on="İş yapılır" off="İş yapılmaz" disabled={isUp(d.act)} onChange={v => patch({ timeoutAct: v ? 'run' : 'skip' })} />
        <Num label="Bekleme süresi (dakika)" value={d.timeoutMin ?? s.params.tGeneric} onChange={v => patch({ timeoutMin: v })} hint="1 ile 1440 dakika arasında bir tam sayı yazın." />
        {isUp(d.act) ? <p className="small soft">Bu iş riski artırır. Yanıt gelmezse iş yapılmaz.</p> : null}
      </> : d.custom ? <p className="small soft">"Yanıt gelmezse" seçeneği yalnız "Size sorar" düzeyinde çıkar.</p> : to ? <p className="small soft">{to.text}</p> : null}
    </section>;
  }
  if (!n) return summary;
  const parent = T.parentOf(m.root, n.id), targets = T.validTargets(m, n.id);
  const facts = E.factsForEvent(d.event).concat(n.k === 'leaf' && !E.factsForEvent(d.event).includes(n.field) ? [n.field] : []);
  const others = E.allRules(s).filter(r => r.id !== d.id).sort((a, b) => (b.events.includes(d.event) ? 1 : 0) - (a.events.includes(d.event) ? 1 : 0)).map(r => [r.id, r.id + ': ' + r.name]);
  const kind = n.k === 'group' ? 'group' : n.k === 'ref' ? 'ref' : 'leaf';
  return (
    <section className="ed-insp" aria-labelledby="ed-insp-h">
      <PanelHead icon={kind} kind={kind} title={n.k === 'group' ? (parent ? 'Grup' : 'Ana koşul') : n.k === 'ref' ? 'Bağlı kural' : 'Koşul'} onClose={deselect} />
      {n.k === 'group' ? <Seg label="Grup nasıl karar versin?" value={n.op} options={[['all', 'VE: hepsi sağlanmalı'], ['any', 'VEYA: biri yeter']]} onChange={v => run(T.setOp(m, n.id, v))} /> : null}
      {n.k === 'leaf' ? <>
        <Pick label="Hangi bilgiye baksın?" value={n.field} options={facts.map(f => [f, (E.FACTS[f] || [f])[0]])} onChange={f => {
          const bool = (E.FACTS[f] || [])[1] === 'bool'; const ops = E.OPS_FOR(f);
          run(T.updateLeaf(m, n.id, { field: f, op: ops.includes(n.cmp) ? n.cmp : ops[0], value: bool ? (typeof n.value === 'boolean' ? n.value : true) : typeof n.value === 'number' ? n.value : (n.value && typeof n.value === 'object' && (E.PARAM_BY_KEY[n.value.param] || {}).unit === (E.FACTS[f] || [])[1]) ? n.value : 1 }));
        }} />
        {(E.FACTS[n.field] || [])[1] === 'bool'
          ? <Sw label="Değer" checked={n.value} on="Evet" off="Hayır" onChange={v => run(T.updateLeaf(m, n.id, { value: v }))} />
          : <div className="ed-pair">
            <Pick label="Karşılaştırma" value={n.cmp} options={E.OPS_FOR(n.field).map(o => [o, E.OPS[o] + ' ' + ({ gte: 'en az', gt: 'büyük', lte: 'en çok', lt: 'küçük', eq: 'eşit' })[o]])} onChange={v => run(T.updateLeaf(m, n.id, { op: v }))} />
            {n.value && typeof n.value === 'object'
              ? <div className="ed-field"><span className="field-label">Değer</span><p>Ayardan gelir: {(E.PARAM_BY_KEY[n.value.param] || { label: n.value.param }).label}.</p>
                <button type="button" className="btn btn-quiet" onClick={() => run(T.updateLeaf(m, n.id, { value: s.params[n.value.param] ?? 1 }))}>Sabit sayıya çevir</button></div>
              : <Num label={'Değer (' + ((E.FACTS[n.field] || [])[1] || '') + ')'} value={n.value} onChange={v => run(T.updateLeaf(m, n.id, { value: v }))} />}
          </div>}
      </> : null}
      {n.k === 'ref' ? <Pick label="Hangi kurala bağlansın?" value={n.ref} options={others} onChange={v => run(T.updateLeaf(m, n.id, { ref: v }))}
        hint="Bağlı kuralın koşulu sağlanırsa bu parça da sağlanır." /> : null}
      <div className="ed-acts">
        <Act icon="sub" onClick={() => run(T.addSub(m, n.id, T.newLeaf(defaultLeaf(d.event))), 'Alt koşul eklendi.')}>Alt koşul ekle</Act>
        {parent ? <Act icon="trash" danger onClick={() => run(T.remove(m, n.id), 'Parça silindi.', true)}>Sil</Act> : null}
      </div>
      <details className="ed-more" key={n.id}>
        <summary><Ic k="chevron" />Diğer işlemler</summary>
        <div className="ed-acts">
          {n.k === 'group' ? <Act icon="group" onClick={() => run(T.addSub(m, n.id, T.newGroup('any')), 'Alt grup eklendi.')}>Alt grup</Act> : null}
          <Act icon="wrap" onClick={() => run(T.wrapParent(m, n.id, 'all'), 'Üst koşul eklendi. Parça yeni bir VE grubunun içinde.')}>Üst koşul</Act>
          {n.k === 'group' && others.length ? <Act icon="ref" onClick={() => run(T.addSub(m, n.id, T.newRef(others[0][0])), 'Kural bağlantısı eklendi. Bağlanacak kuralı seçin.')}>Kural bağla</Act> : null}
          <Act icon="not" pressed={!!n.not} onClick={() => run(T.toggleNot(m, n.id))}>DEĞİL</Act>
          {parent ? <Act icon="up" onClick={() => run(T.moveStep(m, n.id, -1))}>Yukarı al</Act> : null}
          {parent ? <Act icon="down" onClick={() => run(T.moveStep(m, n.id, 1))}>Aşağı al</Act> : null}
          {n.k === 'group' && parent ? <Act icon="ungroup" onClick={() => run(T.ungroup(m, n.id), 'Grup çözüldü. Parçalar üstteki gruba geçti.', true)}>Grubu çöz</Act> : null}
        </div>
        {parent && targets.length ? <Pick label="Başka bir grubun altına taşı" value="" options={targets.map(id => [id, partText(s, T.findNode(m.root, id))])}
          onChange={id => run(T.moveUnder(m, n.id, id), 'Parça taşındı.')}
          hint="Kutuyu çizimde bir grubun üstüne sürükleyerek de taşıyabilirsiniz." /> : null}
      </details>
    </section>
  );
}

/* Kaydetme durumu: hata, risk ve çelişki */
function useSaveState(d, s, base) {
  const ed = useMemo(() => engineDraft(d), [d]);
  const errors = useMemo(() => [...new Set(d.isNew ? E.validateRule(s, ed) : E.checkRuleDraft(s, ed))], [d, s, ed]);
  const risk = errors.length ? null : E.ruleChangeRisk(s, ed);
  const changed = d.isNew || JSON.stringify(engineDraft(base || d)) !== JSON.stringify(ed);
  const conflicts = errors.length ? [] : E.ruleConflicts(s, ed);
  const canSave = !errors.length && changed && risk !== 'none';
  const status = errors.length ? { kind: 'bad', text: errors.length + ' sorun var' }
    : !changed || risk === 'none' ? { kind: 'ok', text: 'Değişiklik yok' }
    : risk === 'up' ? { kind: 'human', text: 'Onay gerekir' } : { kind: 'wait', text: 'Kaydedilmedi' };
  return { ed, errors, risk, changed, conflicts, canSave, status };
}

function Summary({ d, s, st, patch, onReset, onRemove, setSel }) {
  const nameId = useId();
  return (
    <section className="ed-insp" aria-labelledby="ed-insp-h">
      <PanelHead icon="leaf" kind="group" title="Kural" />
      {d.custom ? <div className="ed-field"><label className="field-label" htmlFor={nameId}>Kuralın adı</label>
        <input id={nameId} className="input" maxLength={E.NAME_MAX} value={d.name} onChange={e => patch({ name: e.target.value })} /></div> : null}
      {!d.custom ? <Sw label="Kural açık mı?" checked={d.enabled} on="Açık" off="Kapalı" onChange={v => patch({ enabled: v })} /> : null}
      <div className="ed-state" aria-live="polite">
        {st.errors.length ? <><p className="ed-state-h ed-bad">Kaydetmeden önce şunları düzeltin:</p><ul>{st.errors.map(e => <li key={e}>{e}</li>)}</ul></>
          : !st.changed || st.risk === 'none' ? <p className="soft">Kuralda kaydedilmemiş değişiklik yok.</p>
          : <p>{st.risk === 'up' ? 'Bu değişiklik riski artırabilir. Kaydedince son onayınıza gider.' : 'Bu değişiklik riski artırmaz. Kaydedince hemen uygulanır.'}</p>}
        {st.conflicts.length ? <p className="ed-bad">Bu kural {st.conflicts.join(', ')} ile çelişir. İki kuralın önceliği aynı, karar sahibi farklı. Çelişkide hiçbir kural çalışmaz.</p> : null}
      </div>
      <div className="ed-act-block">
        <h4 className="ed-act-title">Kuralın parçaları</h4>
        <ul className="ed-outline">
          <li><button type="button" className="ed-outline-item" data-id="ev" onClick={() => setSel('ev')}><Ic k="event" /><span>Olay: {evName(d.event)}</span></button></li>
        </ul>
        <Outline m={d.model} s={s} sel={null} setSel={setSel} />
        <ul className="ed-outline">
          <li><button type="button" className="ed-outline-item" data-id="owner" onClick={() => setSel('owner')}><Ic k="owner" /><span>Karar ve iş</span></button></li>
        </ul>
      </div>
      {hostOpts.flow ? <div className="ed-act-block">
        <h4 className="ed-act-title">Kuralı dene</h4>
        <p className="small soft">Kuralın bir örnek olayda nasıl karar verdiğini adım adım görün.</p>
        <ul className="ed-outline">
          <li><button type="button" className="ed-outline-item" data-id="akis" onClick={() => setSel('akis')}><Ic k="act" /><span>Örnekte dene</span></button></li>
        </ul>
      </div> : null}
      <div className="btn-row">
        {st.changed && !d.isNew ? <button type="button" className="btn" onClick={onReset}>Değişiklikleri geri al</button> : null}
        {d.custom && !d.isNew ? <button type="button" className="btn btn-danger-soft" onClick={onRemove}>Kuralı sil</button> : null}
      </div>
    </section>
  );
}

function Editor({ start, s, toast, msg, onClose }) {
  const [hist, setHist] = useState({ past: [], cur: start, future: [] });
  const [sel, setSelRaw] = useState(null);
  const [sheet, setSheet] = useState(false);
  const [ask, setAsk] = useState(false);
  const [offer, setOffer] = useState(() => draftOffer(start));
  const base = useRef(start), dlg = useRef(null), lastSel = useRef(null);
  const [portal, setPortal] = useState(null);
  const d = hist.cur;
  // Seçim değişince paneldeki düğme kaybolabilir. O zaman odak panel başlığına geçer.
  const keepFocus = useCallback(() => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = dlg.current; if (!el || !el.open || el.contains(document.activeElement) && document.activeElement !== el) return;
    const back = lastSel.current && document.querySelector('.ed-outline-item[data-id="' + lastSel.current + '"]');
    const h = back || document.getElementById('ed-insp-h') || document.getElementById('ed-title'); if (h) h.focus({ preventScroll: true });
  })), []);
  // Seçim kalkınca odak listedeki aynı satıra döner. Karar ve iş kutuları "owner" satırına döner.
  const setSel = useCallback(id => { setSelRaw(prev => { lastSel.current = id ? null : (['act', 'timeout'].includes(prev) ? 'owner' : prev); return id; }); if (id) setSheet(true); keepFocus(); }, [keepFocus]);
  useEffect(() => { base.current = start; setHist({ past: [], cur: start, future: [] }); setSelRaw(null); setAsk(false); setOffer(draftOffer(start)); }, [start]);
  const apply = useCallback((model, focus) => { setHist(h => ({ past: h.past.concat([h.cur]).slice(-50), cur: { ...h.cur, model }, future: [] })); if (focus) setSel(focus); }, [setSel]);
  const patch = useCallback(p => setHist(h => ({ past: h.past.concat([h.cur]).slice(-50), cur: { ...h.cur, ...p }, future: [] })), []);
  const undo = useCallback(() => setHist(h => h.past.length ? { past: h.past.slice(0, -1), cur: h.past[h.past.length - 1], future: [h.cur].concat(h.future) } : h), []);
  const redo = useCallback(() => setHist(h => h.future.length ? { past: h.past.concat([h.cur]), cur: h.future[0], future: h.future.slice(1) } : h), []);
  const st = useSaveState(d, s, d.isNew ? null : base.current);
  const dirty = st.changed && (d.isNew || st.risk !== 'none' || st.errors.length > 0);
  const dRef = useRef(d); dRef.current = d;
  // Kaydedilmemiş değişiklik taslak olarak saklanır. Değişiklik kalmazsa taslak silinir.
  // Taslak önerisi açıkken hiçbir şey yazılmaz. Böylece eski taslak siz karar vermeden silinmez.
  useEffect(() => {
    // Taslak yalnız açık kuralın kendi sürümüne yazılır. Kural değişirken eski düzenleme yeni sürümün üstüne yazılmaz.
    if (offer || d.ver !== base.current.ver || d.id !== base.current.id) return;
    const k = DR.draftKey(base.current), b = baseJson(base.current);
    if (baseJson(d) !== b) DR.writeDraft(store(), k, DR.pack(d, b)); else DR.dropDraft(store(), k);
  }, [d, offer]);
  const titleFocus = () => requestAnimationFrame(() => { const h = document.getElementById('ed-title'); if (h) h.focus({ preventScroll: true }); });
  // Taslak açılırken o anki düzenleme geri alma geçmişine girer. "Geri al" ile geri gelir.
  const openDraft = () => { const od = offer.d; setHist(h => ({ past: h.past.concat([h.cur]).slice(-50), cur: od, future: [] })); setOffer(null); setSelRaw(null); toast('Taslak açıldı.'); titleFocus(); };
  const dropOffer = () => { DR.dropDraft(store(), DR.draftKey(base.current)); setOffer(null); toast('Taslak silindi.'); titleFocus(); };
  const addSub = useCallback(id => {
    const r = T.addSub(dRef.current.model, id, T.newLeaf(defaultLeaf(dRef.current.event)));
    if (!r.ok) { toast(r.error); return; }
    apply(r.model, r.focus); toast('Alt koşul eklendi.');
  }, [toast, apply]);
  const wide = useWide();

  // Tam ekran çalışma alanı: tarayıcının kendi kipli penceresi. Odak içeride kalır.
  useEffect(() => {
    const el = dlg.current; setPortal(el);
    if (!el.open) el.showModal();
    document.documentElement.classList.add('ed-open');
    const h = document.getElementById('ed-title'); if (h) h.focus({ preventScroll: true });
    return () => { document.documentElement.classList.remove('ed-open'); el.dataset.closing = '1'; if (el.open) el.close(); };
  }, []);
  useEffect(() => {
    const el = dlg.current;
    const k = e => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      e.preventDefault(); e.shiftKey ? redo() : undo();
    };
    el.addEventListener('keydown', k); return () => el.removeEventListener('keydown', k);
  }, [undo, redo]);
  const tryClose = () => { if (dirty) setAsk(true); else onClose(null); };
  const backBtn = useRef(null), panelRef = useRef(null);
  const dismissAsk = () => { setAsk(false); requestAnimationFrame(() => backBtn.current && backBtn.current.focus()); };
  // Tarayıcı Escape ya da geri hareketiyle pencereyi iptal edilemez biçimde kapatabilir.
  // Değişiklik varsa pencere yeniden açılır ve soru gösterilir. Yoksa editör düzgün kapanır.
  const onNativeClose = () => {
    const el = dlg.current; if (!el || el.dataset.closing) return;
    if (dirty) { el.showModal(); setAsk(true); } else onClose(null);
  };
  // Geniş ekrandan dar ekrana geçişte odak paneldeyse panel açık kalır.
  useEffect(() => { if (!wide && panelRef.current && panelRef.current.contains(document.activeElement)) setSheet(true); }, [wide]);
  const save = () => {
    const r = E.submitRule(s, st.ed);
    toast(r.queued ? 'Değişiklik son onayınızı bekliyor. "Kararlar" bölümünden onaylayın.' : r.msg);
    if (r.ok) { DR.dropDraft(store(), DR.draftKey(base.current)); panel().render(); onClose(r.queued ? (d.isNew ? null : d.id) : r.id, true); }
  };
  const remove = () => {
    const r = E.submitRule(s, { custom: true, id: d.id, remove: true });
    toast(r.queued ? 'Silme son onayınızı bekliyor. "Kararlar" bölümünden onaylayın.' : r.msg);
    if (r.ok) { DR.dropDraft(store(), DR.draftKey(base.current)); panel().render(); onClose(null); }
  };
  const reset = () => { setHist({ past: [], cur: base.current, future: [] }); setSelRaw(null); };
  const summary = <Summary d={d} s={s} st={st} patch={patch} onReset={reset} onRemove={remove} setSel={setSel} />;
  return (
    <dialog ref={dlg} className="ed-ws" aria-labelledby="ed-title" onCancel={e => { e.preventDefault(); if (ask) dismissAsk(); else if (sheet && !wide) { setSheet(false); requestAnimationFrame(() => { const h = document.querySelector('.ed-sheet-handle'); if (h) h.focus(); }); } else tryClose(); }} onClose={onNativeClose}>
      <EdCtx.Provider value={{ addSub, portal }}>
        <header className="ed-top">
          <button type="button" ref={backBtn} className="ed-icon-btn" onClick={tryClose} aria-label="Editörü kapat ve kurallara dön"><Ic k="back" /></button>
          <div className="ed-top-title">
            <h2 id="ed-title" tabIndex={-1}>{d.isNew ? 'Yeni kural' : d.id + ': ' + d.name}</h2>
            <p className={'ed-status ed-status-' + st.status.kind}><span className="ed-dot" aria-hidden="true" />{st.status.text}</p>
          </div>
          <button type="button" className="btn btn-primary ed-save" onClick={save} disabled={!st.canSave}>{st.risk === 'up' ? 'Onaya gönder' : 'Kaydet'}</button>
        </header>
        {ask ? <div className="ed-ask" role="region" aria-labelledby="ed-ask-t">
          <p id="ed-ask-t">Kaydedilmemiş değişiklik var. Editörü kapatırsanız değişiklik silinir.</p>
          <div className="btn-row"><button type="button" className="btn" onClick={dismissAsk} autoFocus>Düzenlemeye dön</button>
            <button type="button" className="btn btn-danger-soft" onClick={() => { if (!offer) DR.dropDraft(store(), DR.draftKey(base.current)); onClose(null); }}>Kapat ve sil</button></div>
        </div> : offer ? <div className="ed-ask" role="region" aria-labelledby="ed-offer-t">
          <p id="ed-offer-t">{d.isNew ? 'Yarım kalmış bir yeni kural taslağı var.' : 'Bu kuralın kaydedilmemiş bir taslağı var.'}{offer.changed ? ' Kural bu taslaktan sonra değişti. Taslağı açarsanız o değişikliğin üstüne yazılır.' : ''}</p>
          <div className="btn-row"><button type="button" className="btn btn-primary" onClick={openDraft}>Taslağı aç</button>
            <button type="button" className="btn" onClick={dropOffer}>Taslağı sil</button></div>
        </div> : null}
        <div className="ed-body">
          <div className={'ed-stage' + (sel ? ' has-sel' : '')}>
            <Canvas d={d} s={s} sel={sel} setSel={setSel} apply={apply} toast={toast} sheet={sheet} />
            <Toolbar off={sheet && !wide} undo={undo} canUndo={!!hist.past.length} />
            {msg ? <p className="ed-toast" aria-hidden="true">{msg}</p> : null}
          </div>
          <aside ref={panelRef} className={'ed-panel' + (sheet ? ' is-open' : '')} aria-label="Ayarlar">
            <button type="button" className="ed-sheet-handle" aria-controls="ed-panel-body" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>
              <span className="ed-grab" aria-hidden="true" /><span>{sheet ? 'Paneli kapat' : sel ? 'Seçili kutunun ayarları' : 'Kuralın ayarları'}</span><Ic k="chevron" /></button>
            <div className="ed-panel-body" id="ed-panel-body" inert={!sheet && !wide ? true : undefined}>
              <Inspector d={d} s={s} sel={sel} setSel={setSel} apply={apply} patch={patch} toast={toast} summary={summary} />
            </div>
          </aside>
        </div>
        <p className="sr-only" role="status" aria-live="polite">{msg}</p>
      </EdCtx.Provider>
    </dialog>
  );
}

/* ---------- Kural tablosu ---------- */
function RuleTable({ s, onOpen }) {
  const rows = E.allRules(s);
  return (
    <section className="card" aria-labelledby="ed-list-h">
      <div className="card-head"><h2 id="ed-list-h">Kurallar</h2><p className="small soft">Kilitli kurallar güvenlik içindir. Bu kurallar değiştirilemez.</p></div>
      <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="ed-list-h">
        <table className="data ed-table">
          <thead><tr><th scope="col">Kural</th><th scope="col">Olay</th><th scope="col" className="r">Parça</th><th scope="col">Karar sahibi</th><th scope="col">Yanıt gelmezse</th><th scope="col">Bağlantı</th><th scope="col">Durum</th><th scope="col"><span className="sr-only">İşlem</span></th></tr></thead>
          <tbody>{rows.map(r => {
            const lv = E.effLevel(s, r), links = E.ruleLinks(s, r.id), tree = E.ruleUserTree(s, r, r.events[0]) || E.ALL();
            const to = lv !== 2 ? 'Soru yok' : r.custom ? ((isUp(r.act) || r.timeoutAct === 'skip') ? 'İş yapılmaz' : 'İş yapılır') + ', ' + (r.timeoutMin || s.params.tGeneric) + ' dakika' : (r.safe || 'Güvenli seçenek');
            const link = [links.uses.length ? 'Kullanır: ' + links.uses.join(', ') : '', links.usedBy.length ? 'Kullanan: ' + links.usedBy.join(', ') : ''].filter(Boolean).join('. ') || 'Yok';
            return <tr key={r.id}>
              <th scope="row"><span className="ed-rule-id">{r.id}</span> {r.name}{r.locked ? <> <span className="tag">Kilitli</span></> : null}{r.custom ? <> <span className="tag tag-human">Sizin</span></> : null}</th>
              <td>{r.events.map(evName).join(', ')}</td><td className="r">{E.treeParts(tree)}</td><td>{levelName(lv)}</td><td>{to}</td><td>{link}</td>
              <td>{E.ruleEnabled(s, r) ? 'Açık' : 'Kapalı'}</td>
              <td>{r.locked ? <span className="small soft">Değişmez</span> : <button type="button" className="btn" onClick={() => onOpen(r.id)}>Editörde aç<span className="sr-only"> {r.id}</span></button>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------- Hızlı kural formu ---------- */
function QuickAdd({ s, onOpenDraft, toast }) {
  const [f, setF] = useState({ name: '', event: 'DAY_LOSS', act: 'stop_entry', level: 1, coin: null, timeoutAct: 'run', timeoutMin: null, field: null, op: null, value: null });
  const set = p => setF(x => ({ ...x, ...p }));
  const leaf = f.field ? E.F(f.field, f.op, f.value) : defaultLeaf(f.event);
  const bool = (E.FACTS[leaf.field] || [])[1] === 'bool';
  const cat = E.ACTION_CATALOG[f.act];
  const draft = () => newDraft({ ...f, tree: leaf, timeoutAct: f.level === 2 ? (cat.risk === 'up' ? 'skip' : f.timeoutAct) : null, timeoutMin: f.level === 2 ? f.timeoutMin : null });
  const add = () => {
    const d = engineDraft(draft());
    const r = E.submitRule(s, d);
    if (!r.ok) { toast(r.msg); return; }
    toast(r.queued ? 'Yeni kural son onayınızı bekliyor. "Kararlar" bölümünden onaylayın.' : 'Kural ' + r.id + ' eklendi.');
    // Ad boşalınca "Kuralı ekle" düğmesi kapanır ve odak kaybolur. Odak ad alanına geçer. Okur yeni bir kural yazabilir.
    set({ name: '' }); panel().render();
    requestAnimationFrame(() => { const n = document.getElementById('ed-q-name'); if (n) n.focus(); });
  };
  const errs = E.validateRule(s, engineDraft(draft()));
  return (
    <section className="card" aria-labelledby="ed-quick-h">
      <div className="card-head"><h2 id="ed-quick-h">Hızlı kural ekle</h2><p className="small soft">Tek koşullu bir kural yazın. Sonra isterseniz editörde alt koşul ekleyin.</p></div>
      <div className="ed-form">
        <div className="field ed-field"><label className="field-label" htmlFor="ed-q-name">Kuralın adı</label>
          <input id="ed-q-name" className="input" maxLength={E.NAME_MAX} value={f.name} onChange={e => set({ name: e.target.value })} placeholder="Örnek: Kayıpta yeni alımı durdur" /></div>
        <Pick label="Hangi olayda çalışsın?" value={f.event} options={E.CUSTOM_EVENTS.map(e => [e, evName(e)])} onChange={v => set({ event: v, field: null, op: null, value: null })} />
        <Pick label="Hangi bilgiye baksın?" value={leaf.field} options={E.factsForEvent(f.event).map(x => [x, (E.FACTS[x] || [x])[0]])} onChange={v => {
          const b = (E.FACTS[v] || [])[1] === 'bool'; set({ field: v, op: E.OPS_FOR(v)[0], value: b ? true : 1 }); }} />
        {bool ? <Sw label="Değer" checked={leaf.value} on="Evet" off="Hayır" onChange={v => set({ field: leaf.field, op: 'eq', value: v })} />
          : <>
            <Pick label="Karşılaştırma" value={leaf.op} options={E.OPS_FOR(leaf.field).map(o => [o, E.OPS[o]])} onChange={v => set({ field: leaf.field, op: v, value: leaf.value })} />
            <Num label={'Değer (' + ((E.FACTS[leaf.field] || [])[1] || '') + ')'} value={typeof leaf.value === 'number' ? leaf.value : 1} onChange={v => set({ field: leaf.field, op: leaf.op, value: v })} />
          </>}
        <Pick label="IKA'nın yapacağı iş" value={f.act} options={Object.entries(E.ACTION_CATALOG).map(([k, c]) => [k, c.label])} onChange={v => {
          const c = E.ACTION_CATALOG[v]; set({ act: v, level: c.levels.includes(f.level) ? f.level : c.levels.includes(1) ? 1 : c.levels[0], coin: c.coin ? (f.coin || '*') : null }); }} />
        {cat.coin ? <Pick label="Hangi coin?" value={f.coin || '*'} options={coinOptions(s)} onChange={v => set({ coin: v })} /> : null}
        <Pick label="Karar sahibi" value={f.level} options={cat.levels.map(l => [l, levelName(l)])} onChange={v => set({ level: v })} hint={(E.LEVELS[f.level] || {}).text} />
        {f.level === 2 ? <>
          <Sw label="Yanıt gelmezse iş yapılsın mı?" checked={cat.risk !== 'up' && f.timeoutAct === 'run'} on="İş yapılır" off="İş yapılmaz" disabled={cat.risk === 'up'} onChange={v => set({ timeoutAct: v ? 'run' : 'skip' })} />
          <Num label="Bekleme süresi (dakika)" value={f.timeoutMin || s.params.tGeneric} onChange={v => set({ timeoutMin: v })} hint="1 ile 1440 dakika arasında bir tam sayı yazın." />
        </> : null}
      </div>
      {errs.length ? <div className="note-box" aria-live="polite"><ul>{errs.map(e => <li key={e}>{e}</li>)}</ul></div> : null}
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => onOpenDraft(draft())}>Editörde aç</button>
        <button type="button" className="btn btn-primary" onClick={add} disabled={!!errs.length}>Kuralı ekle</button>
      </div>
    </section>
  );
}

/* ---------- Bölüm ---------- */
function App() {
  useVersion();
  const s = st();
  const [start, setStart] = useState(null);
  const [msg, setMsg] = useState('');
  const timer = useRef(0), opener = useRef(null);
  // Bildirim 6 saniye görünür. Ekran okuyucu metni hemen okur.
  const toast = useCallback(t => { setMsg(''); clearTimeout(timer.current); requestAnimationFrame(() => setMsg(t)); timer.current = setTimeout(() => setMsg(''), 6000); }, []);
  const remember = () => { const a = document.activeElement; if (a && a !== document.body && !a.closest('.ed-ws')) opener.current = a; };
  const open = useCallback(id => { const d = draftFromRule(st(), id); if (d) { remember(); setStart(d); } }, []);
  useEffect(() => { if (openRequest) { const id = openRequest; openRequest = null; open(id); } });
  // Editör kapalıyken bildirimi sayfa gösterebilir. Böylece bildirim sayfanın kendi yerinde çıkar.
  useEffect(() => { if (msg && !start && !hostOpts.ownMsg) panel().toast(msg); }, [msg, start]);
  useEffect(() => {
    // Veri kaynağı değiştiyse açık editör kapanır. Örnekte başlayan düzenleme canlı kurala yazılmaz.
    if (start && !!start.st.live !== !!st().live) { setStart(null); toast('Veri kaynağı değişti. Editör kapandı.'); return; }
    if (!start || start.isNew) { if (start && start.st !== st()) setStart(null); return; }
    const cur = st();
    if (start.st === cur && start.ver === cur.rulesVersion) return;
    const d = E.ruleById(start.id, cur) ? draftFromRule(cur, start.id) : null;
    setStart(d);
    const kept = !!DR.readDraft(store(), DR.draftKey(start));
    toast(d ? 'Kural ' + start.id + ' değişti. Editör kuralın güncel hâlini açtı.' + (kept ? ' Kaydedilmemiş değişiklikleriniz taslak olarak saklandı.' : '') : 'Kural ' + start.id + ' artık yok. Editör kapandı.');
  });
  // Kaydedince editör açık kalır ve kuralın kayıtlı hâlini gösterir. Kapatınca odak açan düğmeye döner.
  const close = id => {
    if (id && E.ruleById(id, st())) { open(id); return; }
    const rid = start && start.id;
    setStart(null);
    // Açan düğme görünmüyorsa odak aynı kuralın tablo düğmesine, o da yoksa bölüm başlığına geçer.
    requestAnimationFrame(() => {
      const seen = el => el && document.contains(el) && el.getClientRects().length;
      let b = opener.current;
      if (!seen(b) && hostOpts.focusFor) b = hostOpts.focusFor(rid);
      if (!seen(b)) b = [...document.querySelectorAll('.ed-table button')].find(x => rid && x.textContent.trim().endsWith(' ' + rid)) || null;
      if (!seen(b)) { b = document.getElementById(hostOpts.focusFallback); if (b) b.setAttribute('tabindex', '-1'); }
      if (b) b.focus();
    });
  };
  return (
    <>
      {!start && hostOpts.ownMsg ? <p className="sr-only" role="status" aria-live="polite">{msg}</p> : null}
      {msg && !start && hostOpts.ownMsg ? <p className="note-box ed-msg" aria-hidden="true">{msg}</p> : null}
      {start ? (hostOpts.portal
        ? createPortal(<ReactFlowProvider><Editor start={start} s={s} toast={toast} msg={msg} onClose={close} /></ReactFlowProvider>, portalTarget())
        : <ReactFlowProvider><Editor start={start} s={s} toast={toast} msg={msg} onClose={close} /></ReactFlowProvider>) : null}
      {hostOpts.quickAdd ? <QuickAdd s={s} toast={toast} onOpenDraft={d => { remember(); setStart(d); }} /> : null}
      {hostOpts.table ? <RuleTable s={s} onOpen={open} /> : null}
    </>
  );
}

let root = null;
globalThis.IkaEditor = {
  mount(el) { if (!root) { root = createRoot(el); root.render(<App />); } },
  refresh: bump,
  open(id) { openRequest = id; bump(); },
  configure(o) { Object.assign(hostOpts, o); bump(); },
};
