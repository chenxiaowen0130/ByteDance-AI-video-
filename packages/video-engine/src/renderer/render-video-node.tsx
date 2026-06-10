import React, { useMemo } from 'react';
import { Video } from 'remotion';
import type { VideoNode } from 'shared';
import { useRenderContext } from './render-context';
import { computeAnimatedTransform } from '../runtime/transform-runtime';
import { transformToCSS, mergeStyles, layerStyle } from '../utils/style-utils';
import { getEnabledEffects } from '../utils/tree-utils';
import { applyEffectsToStyle } from './render-effect-node';

interface Props {
  node: VideoNode;
  children: React.ReactNode;
}

/**
 * Renders a VideoNode as a Remotion <Video> element.
 * Supports trim, playback speed, loop, and effects.
 */
export const RenderVideoNode: React.FC<Props> = ({ node, children }) => {
  const { nodes, frame } = useRenderContext();

  const animatedStyle = useMemo(() => {
    const animatedTransform = computeAnimatedTransform(node.transform, node.animations, frame);
    const base = mergeStyles(
      layerStyle(node.zIndex, node.renderLayer),
      transformToCSS(animatedTransform),
    );

    // Apply effects
    const effects = getEnabledEffects(nodes, node.id);
    const effectStyles = effects.map((effectNode) => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy-load to avoid circular dep in Remotion renderer
      const { effectToCSS } = require('../runtime/effect-runtime');
      return effectToCSS(effectNode.effectConfig);
    });
    const mergedEffects = applyEffectsToStyle(effectStyles);

    return mergeStyles(base, mergedEffects);
  }, [node, nodes, frame]);

  if (node.visibility === 'hidden' || node.lockState === 'systemLocked') {
    return null;
  }

  return (
    <>
      <Video
        src={node.assetUrl}
        startFrom={node.trimStart}
        endAt={node.trimStart + node.trimDuration}
        playbackRate={node.playbackSpeed}
        loop={node.loop}
        style={animatedStyle}
      />
      {children}
    </>
  );
};
