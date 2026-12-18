// SPDX-License-Identifier: AGPL-3.0-or-later
// Avistamientos: cuándo salta uno, a quién le toca y cuánto dura. Sin motor ni DOM: se prueba con
// un reloj simulado.
export type Where = 'azotea' | 'tejado' | 'calle' | 'parque';
/** Sin slug = gobernante sin ficha propia: solo se muestra su nombre. */
export interface Cast {
  name: string;
  slug?: string;
}
export interface Sight extends Cast {
  city: string;
  where: Where;
  /** Segundos que quedan para encontrarlo. */
  left: number;
  phase: 'buscando' | 'encontrado' | 'escapo';
}
/** Segundos. first/next: espera al azar antes del primero y entre uno y el siguiente. */
export const T = {
  first: [20, 45],
  next: [90, 180],
  limit: 60,
  found: 20,
  missed: 6,
  retry: 10,
} as const;

export class SightClock {
  sight: Sight | null = null;
  private wait: number;
  private linger = 0;
  private seen = new Set<string>();

  constructor(
    /** Personajes por ciudad (slug del dominio). */
    private cast: Record<string, Cast[]>,
    private rnd: () => number = Math.random,
    first?: number,
  ) {
    this.wait = first ?? this.span(T.first);
  }
  private span([a, b]: readonly [number, number]) {
    return a + (b - a) * this.rnd();
  }
  /** Los que faltan por encontrar; si ya se encontró a todos, vuelven a salir. */
  pool(city: string) {
    const all = this.cast[city] ?? [];
    const fresh = all.filter((c) => !this.seen.has(c.name));
    return fresh.length ? fresh : all;
  }
  /** Avanza dt s. city: ciudad con edificios a la vista (o null). blocked: recorrido, demo, intro o capa apagada. */
  tick(dt: number, city: string | null, blocked = false): 'spawn' | 'expire' | 'cancel' | null {
    const s = this.sight;
    if (s && blocked) {
      this.sight = null;
      return 'cancel';
    }
    if (s?.phase === 'buscando') {
      s.left -= dt;
      if (s.left > 0) return null;
      s.left = 0;
      s.phase = 'escapo';
      this.linger = T.missed;
      return 'expire';
    }
    if (s) {
      this.linger -= dt;
      if (this.linger <= 0) this.sight = null;
      return null;
    }
    // el tiempo solo corre explorando una ciudad con personajes
    if (blocked || !city || !this.pool(city).length) return null;
    this.wait -= dt;
    return this.wait <= 0 ? 'spawn' : null;
  }
  /** Tras 'spawn': con sitio empieza el minuto; sin sitio (where null) se reintenta a los 10 s. */
  start(city: string, where: Where | null) {
    this.wait = where ? this.span(T.next) : T.retry;
    if (!where) return;
    const p = this.pool(city);
    const who = p[Math.floor(this.rnd() * p.length)] as Cast;
    this.sight = { ...who, city, where, left: T.limit, phase: 'buscando' };
  }
  found() {
    if (this.sight?.phase !== 'buscando') return;
    this.sight.phase = 'encontrado';
    this.seen.add(this.sight.name);
    this.linger = T.found;
  }
  /** Cerrar el aviso. Devuelve true si había que retirar la silueta; el siguiente tardará el triple. */
  dismiss() {
    const active = this.sight?.phase === 'buscando';
    if (active) this.wait *= 3;
    this.sight = null;
    return active;
  }
}
