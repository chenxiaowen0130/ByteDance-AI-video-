import type { SceneComposition, CompositionNode, AnimationTrack } from 'shared';
import { createNodeId } from 'shared';

/**
 * Animation generator — creates frame-based animation tracks for composition nodes.
 * Used by the composition builder to add motion/keyframe animations to generated scenes.
 */

export function createFadeInAnimation(durationInFrames: number): AnimationTrack {
  return {
    id: createNodeId() as never,
    property: 'transform.opacity',
    keyframes: [
      { frame: 0 as never, value: 0, easing: null },
      { frame: Math.min(durationInFrames, 15) as never, value: 1, easing: null },
    ],
    interpolation: 'linear',
  };
}

export function createSlideInAnimation(direction: 'left' | 'right' | 'top' | 'bottom', durationInFrames: number): AnimationTrack {
  const offset = 100;
  const startPos: Record<string, { x: number; y: number }> = {
    left: { x: -offset / 1920, y: 0 },
    right: { x: offset / 1920, y: 0 },
    top: { x: 0, y: -offset / 1080 },
    bottom: { x: 0, y: offset / 1080 },
  };
  const pos = startPos[direction];

  return {
    id: createNodeId() as never,
    property: 'transform.position.x',
    keyframes: [
      { frame: 0 as never, value: pos.x, easing: null },
      { frame: Math.min(durationInFrames, 20) as never, value: 0, easing: null },
    ],
    interpolation: 'bezier',
  };
}

/**
 * Applies animation tracks to all top-level visual nodes in a composition.
 */
export function applyDefaultAnimations(composition: SceneComposition): SceneComposition {
  const updatedNodes: Record<string, CompositionNode> = { ...composition.nodes as Record<string, CompositionNode> };
  const root = composition.nodes[composition.rootNodeId];
  if (!root) return composition;

  for (const childId of root.childrenIds) {
    const node = (updatedNodes as Record<string, CompositionNode | undefined>)[childId];
    if (!node || node.type === 'effect') continue;
    const duration = 'durationInFrames' in (node as Record<string, unknown>)
      ? ((node as Record<string, unknown>).durationInFrames as number) ?? 90
      : 90;
    const fadeIn = createFadeInAnimation(duration);
    node.animations = [fadeIn];
  }

  return { ...composition, nodes: updatedNodes };
}
