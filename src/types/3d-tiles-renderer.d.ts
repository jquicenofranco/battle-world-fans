// SPDX-License-Identifier: AGPL-3.0-or-later
// 3d-tiles-renderer 0.5.5 exporta GeneratedSurfacePlugin en tiempo de ejecución pero no publica su tipo.
import type { ImageOverlay } from '3d-tiles-renderer/plugins';

declare module '3d-tiles-renderer/plugins' {
  export class GeneratedSurfacePlugin {
    constructor(options?: {
      overlay?: ImageOverlay | null;
      projection?: 'ellipsoid' | 'source' | string;
      endCaps?: boolean;
      center?: boolean;
      useRecommendedSettings?: boolean;
      applyOverlayTexture?: boolean;
    });
  }
}
