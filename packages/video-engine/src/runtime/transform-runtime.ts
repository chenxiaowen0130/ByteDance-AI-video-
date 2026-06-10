import type { Transform, AnimationTrack } from 'shared';
import { evaluateAllTracks, applyAnimation } from './animation-runtime';
import { transformToCSS } from '../utils/style-utils';

export { transformToCSS };

export { transformToCSS as baseTransformToCSS };

/**
 * Computes the animated transform for a given frame.
 * Takes the base transform and applies animation tracks on top.
 *
 * Animation tracks use dot-notation property paths:
 *   "transform.position.x" → overrides transform.position.x
 *   "transform.opacity"   → overrides transform.opacity
 *   "transform.scale.x"   → overrides transform.scale.x
 */
export function computeAnimatedTransform(
  base: Transform,
  animations: AnimationTrack[],
  frame: number,
): Transform {
  const anim = evaluateAllTracks(animations, frame);

  // Apply animations to each transform field using dot-notation paths
  const result: Transform = {
    position: {
      x: applyAnimation(base.position.x, anim, 'transform.position.x'),
      y: applyAnimation(base.position.y, anim, 'transform.position.y'),
    },
    scale: {
      x: applyAnimation(base.scale.x, anim, 'transform.scale.x'),
      y: applyAnimation(base.scale.y, anim, 'transform.scale.y'),
    },
    rotation: applyAnimation(base.rotation, anim, 'transform.rotation'),
    opacity: applyAnimation(base.opacity, anim, 'transform.opacity'),
    anchorPoint: base.anchorPoint,
    skew: {
      x: applyAnimation(base.skew.x, anim, 'transform.skew.x'),
      y: applyAnimation(base.skew.y, anim, 'transform.skew.y'),
    },
    crop: base.crop,
  };

  return result;
}

/**
 * Converts a (possibly animated) transform to a CSS style object for a given frame.
 */
export function transformToAnimatedCSS(
  base: Transform,
  animations: AnimationTrack[],
  frame: number,
): Record<string, string | number> {
  const animated = computeAnimatedTransform(base, animations, frame);
  return transformToCSS(animated);
}
