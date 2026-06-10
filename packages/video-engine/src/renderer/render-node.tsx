import React from 'react';
import type { CompositionNode } from 'shared';
import { RenderGroupNode } from './render-group-node';
import { RenderVideoNode } from './render-video-node';
import { RenderImageNode } from './render-image-node';
import { RenderTextNode } from './render-text-node';
import { RenderShapeNode } from './render-shape-node';
import { RenderAudioNode } from './render-audio-node';
import { useRenderContext } from './render-context';
import { getChildNodes } from '../utils/tree-utils';

/**
 * Recursively renders a CompositionNode into a React/Remotion component.
 * Dispatches to the correct renderer based on node.type.
 *
 * This is the core of the Composition → Remotion React tree mapping.
 */
export const RenderNode: React.FC<{
  node: CompositionNode;
}> = ({ node }) => {
  const { nodes } = useRenderContext();

  // Render children (all non-effect, non-mask children are rendered here)
  // Effect and Mask children are handled by their parent renderers
  const renderChildren = () => {
    const children = getChildNodes(nodes, node).filter(
      (child) => child.type !== 'effect' && child.type !== 'mask',
    );
    if (children.length === 0) return null;
    return (
      <>
        {children.map((child) => (
          <RenderNode key={child.id} node={child} />
        ))}
      </>
    );
  };

  switch (node.type) {
    case 'group':
      return <RenderGroupNode node={node}>{renderChildren()}</RenderGroupNode>;

    case 'video':
      return <RenderVideoNode node={node}>{renderChildren()}</RenderVideoNode>;

    case 'image':
      return <RenderImageNode node={node}>{renderChildren()}</RenderImageNode>;

    case 'text':
      return <RenderTextNode node={node}>{renderChildren()}</RenderTextNode>;

    case 'shape':
      return <RenderShapeNode node={node}>{renderChildren()}</RenderShapeNode>;

    case 'audio':
      return <RenderAudioNode node={node} />;

    case 'effect':
      // Effects are rendered by the parent node (via applyEffects)
      return null;

    case 'mask':
      // Masks are rendered by the parent node (via applyMask)
      return null;

    default:
      return null;
  }
};
