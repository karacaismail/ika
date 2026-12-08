/* Aşağı çekince yenileme. Telefonda sayfa en üstteyken parmakla aşağı çekilir. Bırakınca sayfa yeniden yüklenir.
   Yeniden yükleme sitenin son sürümünü getirir. Panel açılınca veriyi de yeniden okur.
   Tarayıcının kendi çekme hareketi kapalıdır (uygulama.css, overscroll-behavior). Böylece sayfa iki kez yenilenmez.
   Pencere, kural editörü ya da kaydedilmemiş değişiklik açıkken hareket çalışmaz. Böylece yazılan şey kaybolmaz. */
export const PULL_MIN = 72, PULL_MAX = 120;

/* Hareketin hesabı. shift: göstergenin ineceği piksel. ready: bırakınca yenilenir. on: bu bir aşağı çekiştir. */
export function pullStep({ startY, y, x0, x }) {
  const dy = y - startY, dx = Math.abs(x - x0);
  if (dy <= 0 || dx > dy) return { shift: 0, ready: false, on: false };
  // Gösterge parmağın yarı hızında iner. Böylece çekiş bilerek yapılır.
  const shift = Math.min(PULL_MAX, Math.round(dy / 2));
  return { shift, ready: shift >= PULL_MIN, on: true };
}

const SKIP = 'dialog, input, textarea, select, [contenteditable], [data-reditor], .gr-mount, [data-ozet-grafik], [data-scroll-region], .t-tabs';
const BUSY = 'dialog[open], [data-reditor], .t-savebar, .savebar';
const TEXT = { pull: 'Yenilemek için aşağı çekin.', ready: 'Bırakın. Sayfa yenilenecek.', go: 'Sayfa yenileniyor.' };

export function installPullRefresh(doc = document, { reload = () => location.reload(), scrollTop = () => (doc.scrollingElement || doc.documentElement).scrollTop } = {}) {
  const el = doc.createElement('div'); el.className = 'pull'; el.setAttribute('role', 'status'); el.hidden = true; doc.body.appendChild(el);
  let g = null;
  const show = (st, shift) => {
    el.hidden = false; if (el.dataset.st !== st) { el.dataset.st = st; el.textContent = TEXT[st]; }
    el.style.setProperty('--pull-shift', shift + 'px'); el.classList.toggle('pull-drag', st !== 'go');
  };
  const hide = () => { el.classList.remove('pull-drag'); el.style.setProperty('--pull-shift', '0px'); el.dataset.st = ''; el.hidden = true; g = null; };
  doc.addEventListener('touchstart', e => {
    g = null;
    if (e.touches.length !== 1 || scrollTop() > 0 || doc.querySelector(BUSY) || (e.target.closest && e.target.closest(SKIP))) return;
    g = { startY: e.touches[0].clientY, x0: e.touches[0].clientX, ready: false };
  }, { passive: true });
  doc.addEventListener('touchmove', e => {
    if (!g) return;
    if (e.touches.length !== 1 || scrollTop() > 0) { hide(); return; }
    const p = pullStep({ startY: g.startY, x0: g.x0, y: e.touches[0].clientY, x: e.touches[0].clientX });
    g.ready = p.ready;
    if (!p.on) { el.hidden = true; return; }
    show(p.ready ? 'ready' : 'pull', p.shift);
  }, { passive: true });
  doc.addEventListener('touchend', () => {
    if (!g) return;
    if (!g.ready) { hide(); return; }
    g = null; show('go', PULL_MIN); reload();
  });
  doc.addEventListener('touchcancel', hide);
  return el;
}
