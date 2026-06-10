import { interpolate, spring as remotionSpring, Easing } from 'remotion';
import type { AnimationTrack } from 'shared';

/**
 * Evaluates a single animation track at the current frame.
 * Returns the animated value.
 *
 * Supports:
 *  - linear interpolation between keyframes
 *  - bezier easing per keyframe
 *  - spring physics (interpolation: 'spring')
 *  - hold (step) keyframes
 */
export function evaluateAnimationTrack(
  track: AnimationTrack,
  frame: number,
): number {
  const kfs = track.keyframes;
  if (kfs.length === 0) return 0;
  if (kfs.length === 1) return kfs[0].value;
  if (frame <= kfs[0].frame) return kfs[0].value;
  if (frame >= kfs[kfs.length - 1].frame) return kfs[kfs.length - 1].value;

  // Find the two keyframes surrounding the current frame
  let startIdx = 0;
  for (let i = 0; i < kfs.length - 1; i++) {
    if (frame >= kfs[i].frame && frame < kfs[i + 1].frame) {
      startIdx = i;
      break;
    }
  }

  const a = kfs[startIdx];
  const b = kfs[startIdx + 1];

  const inputRange = a.frame;
  const outputRange = b.frame;

  if (outputRange - inputRange === 0) return a.value;

  const progress = (frame - inputRange) / (outputRange - inputRange);

  switch (track.interpolation) {
    case 'spring': {
      // Normalize progress to 0-1 range, then apply spring
      const springResult = remotionSpring({
        frame: progress * 100,
        fps: 100,
        config: {
          damping: 10,
          mass: 1,
          stiffness: 100,
        },
      });
      return a.value + (b.value - a.value) * springResult;
    }

    case 'hold': {
      return a.value;
    }

    case 'bezier': {
      // Use per-keyframe easing if available
      const easingFn = b.easing
        ? Easing.bezier(
            b.easing.controlPoint1.x,
            b.easing.controlPoint1.y,
            b.easing.controlPoint2.x,
            b.easing.controlPoint2.y,
          )
        : Easing.bezier(0.42, 0, 0.58, 1); // default ease-in-out
      const easedProgress = easingFn(progress);
      return a.value + (b.value - a.value) * easedProgress;
    }

    case 'linear':
    default: {
      return interpolate(progress, [0, 1], [a.value, b.value]);
    }
  }
}

/**
 * Evaluates all animation tracks for a node at the current frame.
 * Returns an object mapping property paths to their animated values.
 *
 * Example:
 *   { "transform.position.x": 100, "transform.opacity": 0.5 }
 */
export function evaluateAllTracks(
  tracks: AnimationTrack[],
  frame: number,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const track of tracks) {
    result[track.property] = evaluateAnimationTrack(track, frame);
  }
  return result;
}

/**
 * Applies animated values to a base value by following property paths.
 * Currently returns the max of base and animated for numeric properties.
 *
 * @param baseValue - the static value from the node's transform/props
 * @param animatedValues - the animated property map from evaluateAllTracks
 * @param propertyPrefix - the prefix to match (e.g. "transform.opacity")
 */
export function applyAnimation(
  baseValue: number,
  animatedValues: Record<string, number>,
  propertyPrefix: string,
): number {
  if (propertyPrefix in animatedValues) {
    return animatedValues[propertyPrefix];
  }
  return baseValue;
}
