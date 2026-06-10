import React, { useMemo } from 'react';
import type { GroupNode } from 'shared';
import { useRenderContext } from './render-context';
import { computeAnimatedTransform } from '../runtime/transform-runtime';
import { transformToCSS } from '../utils/style-utils';
import { getEnabledEffects } from '../utils/tree-utils';
import { applyEffectsToStyle } from './render-effect-node';
import { layerStyle, mergeStyles, absoluteFillStyle } from '../utils/style-utils';

interface Props {
  node: GroupNode;
  children: React.ReactNode;
}

/**
 * Renders a GroupNode as a container <div>.
 * Group nodes are the structural backbone of the composition tree.
 */
export const RenderGroupNode: React.FC<Props> = ({ node, children }) => {
  const { nodes, frame } = useRenderContext();

  const style = useMemo(() => {
    const animatedTransform = computeAnimatedTransform(node.transform, node.animations, frame);
    const base = mergeStyles(
      absoluteFillStyle(),
      layerStyle(node.zIndex, node.renderLayer),
      transformToCSS(animatedTransform),
    );

    // Apply effects from child EffectNodes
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

  return <div style={style}>{children}</div>;
};
