import type { SceneComposition } from 'shared';

/**
 * View model for the preview player.
 */
export interface PreviewVM {
  composition: SceneComposition | null;
  width: number;
  height: number;
  durationInFrames: number;
  fps: number;
}

/**
 * Adapts a SceneComposition for the preview player.
 */
export function compositionToPreviewVM(composition: SceneComposition | null): PreviewVM {
  if (!composition) {
    return { composition: null, width: 1920, height: 1080, durationInFrames: 270, fps: 30 };
  }
  return {
    composition,
    width: composition.bounds?.width ?? 1920,
    height: composition.bounds?.height ?? 1080,
    durationInFrames: composition.durationInFrames,
    fps: 30,
  };
}
