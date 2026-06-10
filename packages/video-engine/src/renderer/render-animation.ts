import { useCurrentFrame } from 'remotion';
import type { AnimationTrack } from 'shared';
import { evaluateAnimationTrack } from '../runtime/animation-runtime';

/**
 * React hook that evaluates an animation track at the current Remotion frame.
 * Returns the animated value at the current frame.
 */
export function useTrackValue(track: AnimationTrack): number {
  const frame = useCurrentFrame();
  return evaluateAnimationTrack(track, frame);
}

/**
 * React hook that evaluates all animation tracks at the current Remotion frame.
 * Returns a map of property paths to their animated values.
 */
export function useAnimatedValues(
  tracks: AnimationTrack[],
): Record<string, number> {
  const frame = useCurrentFrame();
  const result: Record<string, number> = {};
  for (const track of tracks) {
    result[track.property] = evaluateAnimationTrack(track, frame);
  }
  return result;
}
