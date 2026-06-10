import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import type { SceneComposition } from 'shared';
import { RenderContextProvider } from './render-context';
import { RenderNode } from './render-node';
import { getRootNode } from '../utils/tree-utils';
import { mergeStyles, absoluteFillStyle } from '../utils/style-utils';

/**
 * Top-level Remotion composition component.
 * Receives a SceneComposition via inputProps and renders the full
 * composition tree as a Remotion React tree.
 *
 * This component is registered with registerRoot() and used by
 * renderMedia() to produce the final video.
 */
export const CompositionFromScene: React.FC<Record<string, unknown>> = (props) => {
  const composition = props.composition as SceneComposition;
  if (!composition) return null;
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  const contextValue = useMemo(
    () => ({
      nodes: composition.nodes as Record<string, import('shared').CompositionNode>,
      frame,
    }),
    [composition.nodes, frame],
  );

  const rootNode = getRootNode(composition);

  // Root container fills the composition bounds
  const containerStyle = useMemo(
    () =>
      mergeStyles(absoluteFillStyle(), {
        width,
        height,
        backgroundColor: '#000',
        overflow: 'hidden',
      }),
    [width, height],
  );

  return (
    <RenderContextProvider value={contextValue}>
      <AbsoluteFill style={containerStyle}>
        <RenderNode node={rootNode} />
      </AbsoluteFill>
    </RenderContextProvider>
  );
};
