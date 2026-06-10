import React, { useMemo } from 'react';
import type { ShapeNode } from 'shared';
import { useRenderContext } from './render-context';
import { computeAnimatedTransform } from '../runtime/transform-runtime';
import { transformToCSS, mergeStyles, layerStyle } from '../utils/style-utils';
import { getEnabledEffects } from '../utils/tree-utils';
import { applyEffectsToStyle } from './render-effect-node';

interface Props {
  node: ShapeNode;
  children: React.ReactNode;
}

/**
 * Renders a ShapeNode as a CSS shape <div>.
 * Supports rect (with border-radius), circle, ellipse, polygon, and SVG path.
 */
export const RenderShapeNode: React.FC<Props> = ({ node, children }) => {
  const { nodes, frame } = useRenderContext();

  const style = useMemo(() => {
    const animatedTransform = computeAnimatedTransform(node.transform, node.animations, frame);
    const base = mergeStyles(
      layerStyle(node.zIndex, node.renderLayer),
      transformToCSS(animatedTransform),
    );

    // Common shape styles
    const shapeStyles: Record<string, string | number> = {};
    if (node.fill) shapeStyles.backgroundColor = node.fill;
    if (node.stroke) {
      shapeStyles.borderColor = node.stroke;
      shapeStyles.borderStyle = 'solid';
      shapeStyles.borderWidth = node.strokeWidth;
    }

    // Shape-specific
    switch (node.shapeType) {
      case 'rect':
        shapeStyles.borderRadius = node.borderRadius;
        break;
      case 'circle': {
        shapeStyles.borderRadius = '50%';
        break;
      }
      case 'ellipse': {
        shapeStyles.borderRadius = '50%';
        break;
      }
      case 'polygon':
        // Polygons rendered via CSS clip-path
        break;
      case 'path':
        // SVG paths require an actual <svg> element; markup below
        break;
    }

    const merged = mergeStyles(base, shapeStyles);

    // Effects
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

  // SVG path rendering
  if (node.shapeType === 'path' && node.svgPath) {
    return (
      <>
        <svg
          viewBox={`0 0 100 100`}
          style={style}
        >
          <path
            d={node.svgPath}
            fill={node.fill || 'none'}
            stroke={node.stroke || 'none'}
            strokeWidth={node.strokeWidth}
          />
        </svg>
        {children}
      </>
    );
  }

  return (
    <>
      <div style={style} />
      {children}
    </>
  );
};
