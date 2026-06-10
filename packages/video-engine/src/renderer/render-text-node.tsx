import React, { useMemo } from 'react';
import type { TextNode } from 'shared';
import { useRenderContext } from './render-context';
import { computeAnimatedTransform } from '../runtime/transform-runtime';
import { transformToCSS, mergeStyles, layerStyle } from '../utils/style-utils';
import { getEnabledEffects } from '../utils/tree-utils';
import { applyEffectsToStyle } from './render-effect-node';

interface Props {
  node: TextNode;
  children: React.ReactNode;
}

/**
 * Renders a TextNode as a styled <span>.
 * Supports font family, size, weight, color, alignment, letter spacing,
 * line height, and text wrapping via maxWidth.
 */
export const RenderTextNode: React.FC<Props> = ({ node, children }) => {
  const { nodes, frame } = useRenderContext();

  const style = useMemo(() => {
    const animatedTransform = computeAnimatedTransform(node.transform, node.animations, frame);
    const base = mergeStyles(
      layerStyle(node.zIndex, node.renderLayer),
      transformToCSS(animatedTransform),
      {
        display: 'flex',
        alignItems: 'center',
        justifyContent: node.textAlign === 'center' ? 'center' : 'flex-start',
      },
    );

    // Text-specific styles
    const textStyles: Record<string, string | number> = {
      fontFamily: node.fontFamily,
      fontSize: node.fontSize,
      fontWeight: node.fontWeight,
      color: node.color,
      textAlign: node.textAlign,
      letterSpacing: node.letterSpacing,
      lineHeight: node.lineHeight,
      margin: 0,
      padding: 0,
    };

    if (node.maxWidth > 0) {
      textStyles.maxWidth = node.maxWidth;
    }

    const merged = mergeStyles(base, textStyles);

    // Apply effects
    const effects = getEnabledEffects(nodes, node.id);
    const effectStyles = effects.map((effectNode) => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy-load to avoid circular dep in Remotion renderer
      const { effectToCSS } = require('../runtime/effect-runtime');
      return effectToCSS(effectNode.effectConfig);
    });
    const mergedEffects = applyEffectsToStyle(effectStyles);

    return mergeStyles(merged, mergedEffects);
  }, [node, nodes, frame]);

  if (node.visibility === 'hidden' || node.lockState === 'systemLocked') {
    return null;
  }

  return (
    <>
      <span style={style}>{node.text}</span>
      {children}
    </>
  );
};
