import type { CompositionBounds } from 'shared';

/**
 * Standard Remotion composition entry point parameters.
 */
export interface RemotionCompositionParams {
  id: string;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
}

/**
 * Converts CompositionBounds to Remotion-compatible composition parameters.
 */
export function boundsToRemotionParams(
  id: string,
  bounds: CompositionBounds,
  durationInFrames: number,
): RemotionCompositionParams {
  return {
    id,
    fps: 30,
    width: bounds.width,
    height: bounds.height,
    durationInFrames,
  };
}
