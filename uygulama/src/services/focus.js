/* Klavye odağı.
   Görünür odak modu kapalı başlar. Yalnız Tab ve Shift+Tab bu modu açar.
   Fareyle ya da dokunarak işlem yapmak yalnız görsel modu kapatır. */
export function installFocusMode(doc = document) {
  doc.addEventListener('keydown', e => { if (e.key === 'Tab') doc.documentElement.classList.add('kbd'); }, true);
  ['pointerdown', 'touchstart'].forEach(t => doc.addEventListener(t, () => doc.documentElement.classList.remove('kbd'), { capture: true, passive: true }));
}

export const focusHead = () => { const h = document.getElementById('h-ekran'); if (h) h.focus({ preventScroll: true }); };

/* İşten sonra düğme değişir. Odak yerine gelen düğmeye gider. Düğme yoksa başlığa gider. */
export const focusIn = sel => { const b = document.querySelector(sel); if (b && !b.disabled) b.focus({ preventScroll: true }); else focusHead(); };
