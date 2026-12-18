// SPDX-License-Identifier: AGPL-3.0-or-later
// Calidad automática (ATM-042): decide cuándo bajar o subir a partir de los intervalos entre frames.
// Sin three: se prueba con un reloj simulado.
/** 'drop': va a menos de la mitad de lo debido; ceder resolución no basta, hay que bajar de perfil. */
export type Verdict = 'down' | 'drop' | 'up' | null;
const WINDOW_MS = 2000;

/** Periodo de la pantalla en ms, medido antes de arrancar el motor (con él dibujando no se distingue
 *  un navegador limitado a 30 FPS —ahorro de batería— de una GPU que no da más). */
export function measurePeriod(frames = 20): Promise<number> {
  return new Promise((resolve) => {
    const dts: number[] = [];
    let last = 0;
    const step = (now: number) => {
      if (last) dts.push(now - last);
      last = now;
      if (dts.length < frames) requestAnimationFrame(step);
      else resolve(dts.sort((x, y) => x - y)[Math.floor(frames * 0.3)] ?? 16.7); // percentil 30: ignora la hidratación
    };
    requestAnimationFrame(step);
    setTimeout(() => resolve(16.7), 1000); // pestaña en segundo plano: no hay frames y el motor no debe esperar
  });
}

export class FrameGovernor {
  private period: number;
  private sum = 0;
  private clamped = 0;
  private n = 0;
  private bad = 0;
  private good = 0;
  private holdUntil = 0;
  private upAfter = 3; // ventanas holgadas para subir; se dobla si la subida no aguantó
  private lastUp = -1e9;
  /** FPS de la última ventana, para la interfaz. */
  fps = 0;

  /** `period`: ms por frame de la pantalla. No se persiguen 120 FPS ni se castiga a quien va a 30. */
  constructor(period = 16.7) {
    this.period = Math.min(33.4, Math.max(16.6, period));
  }

  /** Tras cambiar de calidad hay recompilación y recarga: no se juzga durante `ms`. */
  hold(now: number, ms = 3000) {
    this.holdUntil = now + ms;
    this.sum = this.clamped = this.n = 0;
  }

  /** `dt` y `now` en ms. `moving`: con la cámara quieta se dibuja a 30 FPS a propósito y no se juzga. */
  push(dt: number, now: number, moving: boolean): Verdict {
    if (dt <= 0 || !moving || now < this.holdUntil) return null;
    this.sum += dt;
    this.clamped += Math.min(dt, this.period * 3); // un pico de carga cuenta como 3 frames, no como 15
    this.n++;
    if (this.sum < WINDOW_MS) return null;
    const ratio = this.clamped / this.n / this.period;
    this.fps = Math.round((1000 * this.n) / this.sum);
    this.sum = this.clamped = this.n = 0;
    if (ratio > 1.3) {
      this.good = 0;
      if (++this.bad < 2) return null; // 2 ventanas = 4 s sostenidos
      this.bad = 0;
      if (now - this.lastUp < 30_000) this.upAfter = Math.min(this.upAfter * 2, 48);
      return ratio > 2 ? 'drop' : 'down';
    }
    this.bad = 0;
    if (ratio > 1.1) {
      this.good = 0; // zona muerta: ni tan mal para bajar ni tan bien para subir
      return null;
    }
    if (++this.good < this.upAfter) return null;
    this.good = 0;
    this.lastUp = now;
    return 'up';
  }
}
