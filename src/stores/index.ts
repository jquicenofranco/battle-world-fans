// SPDX-License-Identifier: AGPL-3.0-or-later
// Estado compartido UI ↔ motor (specs/architecture.md §3).
import { atom, map } from 'nanostores';
import type { CameraView } from '../engine/camera/math';
import type { Globe } from '../engine/Globe';

export type LayerId =
  'fronteras' | 'etiquetas' | 'nubes' | 'vida' | 'escudo' | 'noche' | 'minimapa' | 'avistamientos';
export type Quality = 'alto' | 'medio' | 'bajo' | 'minimo' | 'auto';
export type EngineStatus = 'loading' | 'ready' | 'unsupported' | 'error';

export const $camera = atom<CameraView | null>(null);
export const $selection = atom<string | null>(null);
export const $hover = atom<string | null>(null);
export const $layers = map<Record<LayerId, boolean>>({
  fronteras: true,
  etiquetas: true,
  nubes: true,
  vida: true,
  escudo: true,
  noche: true,
  minimapa: true,
  avistamientos: true,
});
export const $quality = atom<{ profile: Quality; applied: Exclude<Quality, 'auto'>; fps: number }>({
  profile: 'auto',
  applied: 'alto',
  fps: 0,
});
export const $engineStatus = atom<EngineStatus>('loading');
export const $spoilers = atom<boolean>(false);
export const $tour = atom<string | null>(null);
export const $caption = atom<string | null>(null);
/** Paso actual del demo interactivo (null = apagado). */
export const $demo = atom<number | null>(null);
/** Motor iniciado, para islas que mueven la cámara fuera de GlobeApp (demo). */
export const $globe = atom<Globe | null>(null);
/** ATM-012: hora en el meridiano 0 (0–24) y velocidad del ciclo (0 = en pausa, 1 = 10 min por día). */
export const $time = atom<{ hour: number; speed: number }>({ hour: 10.7, speed: 1 });
