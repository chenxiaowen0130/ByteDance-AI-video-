import React, { useMemo } from 'react';
import { Img } from 'remotion';
import type { ImageNode } from 'shared';
import { useRenderContext } from './render-context';
import { computeAnimatedTransform } from '../runtime/transform-runtime';
import { transformToCSS, mergeStyles, layerStyle } from '../utils/style-utils';
import { getEnabledEffects } from '../utils/tree-utils';
import { applyEffectsToStyle } from './render-effect-node';

interface Props {
  node: ImageNode;
  children: React.ReactNode;
}

/**
 * Renders an ImageNode as a Remotion <Img> element.
 * Supports fit mode (fill, contain, cover, none).
 */
export const RenderImageNode: React.FC<Props> = ({ node, children }) => {
  const { nodes, frame } = useRenderContext();

  const style = useMemo(() => {
    const animatedTransform = computeAnimatedTransform(node.transform, node.animations, frame);
    const base = mergeStyles(
      layerStyle(node.zIndex, node.renderLayer),
      transformToCSS(animatedTransform),
    );

    // Object-fit mapping
    const fitMap: Record<string, string> = {
      fill: 'fill',
      contain: 'contain',
      cover: 'cover',
      none: 'none',
    };
    base.objectFit = fitMap[node.fit] || 'contain';

    // Effects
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
      <Img src={node.assetUrl} style={style} />
      {children}
    </>
  );
};
