/* Sekme göstergesinin kayması.
   Sayfa her işte yeniden çizilir. Yeni çizimde gösterge doğrudan yeni yerinde doğar ve kayma görünmez.
   Bu dosya her sekme grubunun önceki sırasını tutar. Çizimden sonra göstergeyi önce eski yerine koyar, sonra yeni yerine bırakır.
   Böylece gösterge eski sekmeden yeni sekmeye kayar. Süre ve eğri merkezi hareket tokenlarından gelir. */
export function installTabs(app, doc = document) {
  const prev = new Map();
  app.hook('after', () => {
    doc.querySelectorAll('[data-tabs]').forEach(el => {
      const key = el.dataset.tabs, cur = el.style.getPropertyValue('--tab-i').trim(), old = prev.get(key);
      prev.set(key, cur);
      if (old === undefined || old === cur) return;
      el.style.setProperty('--tab-i', old);
      // Tarayıcı eski yeri bir kez çizer. Sonra yeni yer verilir ve geçiş başlar.
      el.getBoundingClientRect();
      el.style.setProperty('--tab-i', cur);
    });
  });
}
