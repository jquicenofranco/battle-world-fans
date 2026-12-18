// SPDX-License-Identifier: AGPL-3.0-or-later
// 3d-tiles-renderer 0.5.5 exporta estos plugins en tiempo de ejecución pero no publica sus tipos.
import type { ImageOverlay } from '3d-tiles-renderer/plugins';

declare module '3d-tiles-renderer/plugins' {
  export class TerrariumMeshPlugin {
    constructor(options?: {
      url?: string;
      tileDimension?: number;
      maxZoom?: number;
      heightScale?: number;
      overlay?: ImageOverlay | null;
      applyOverlayTexture?: boolean;
      unlit?: boolean;
      projection?: 'ellipsoid' | 'source' | string;
      endCaps?: boolean;
      useRecommendedSettings?: boolean;
    });
    heightScale: number;
    loadRootTileset(): Promise<unknown>;
    createChild(x: number, y: number, level: number): object | null;
  }
}
