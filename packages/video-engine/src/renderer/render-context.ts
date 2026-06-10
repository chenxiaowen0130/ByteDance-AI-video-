import { createContext, useContext } from 'react';
import type { CompositionNode } from 'shared';

export interface RenderContextValue {
  /** Flat nodes map from the SceneComposition. */
  nodes: Record<string, CompositionNode>;
  /** Current frame number being rendered. */
  frame: number;
}

const RenderContext = createContext<RenderContextValue | null>(null);

export const RenderContextProvider = RenderContext.Provider;

export function useRenderContext(): RenderContextValue {
  const ctx = useContext(RenderContext);
  if (!ctx) {
    throw new Error('useRenderContext must be used inside a RenderContextProvider');
  }
  return ctx;
}
