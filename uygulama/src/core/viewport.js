/* Ekranın kullanılabilir genişliği.
   Telefon önce gelir. Geniş düzen yalnız 64rem ve üstünde açılır. Bu, 1024 CSS px demektir.
   Cihaz adına ya da tarayıcı adına bakılmaz. Yalnız alanın genişliğine bakılır. */
import { env } from './env.js';

export const WIDE_QUERY = '(min-width: 64rem)';

export class Viewport {
  constructor(win = globalThis) {
    this.listeners = new Set();
    this.mq = win.matchMedia ? win.matchMedia(WIDE_QUERY) : null;
    env.wide = !!(this.mq && this.mq.matches);
    if (this.mq) this.mq.addEventListener('change', e => { env.wide = e.matches; this.listeners.forEach(f => f(env.wide)); });
  }
  get wide() { return env.wide; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}
