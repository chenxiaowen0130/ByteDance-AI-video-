import type { SceneComposition, CompositionNode } from 'shared';
import type { TimelineState } from '../timeline/timeline-state';

/**
 * Preview Runtime — generates frame-level preview information
 * for the current editing state.
 *
 * This is headless: it computes what would be rendered at a given
 * frame without actually invoking the Remotion render pipeline.
 */
export class PreviewRuntime {
  /**
   * Returns the list of nodes visible at a given frame.
   * Used for scrub preview and frame-accurate inspection.
   */
  getNodesAtFrame(
    composition: SceneComposition,
    frame: number,
  ): CompositionNode[] {
    const visible: CompositionNode[] = [];

    for (const node of Object.values(composition.nodes)) {
      if (!node) continue;
      if (node.visibility === 'hidden' || node.lockState === 'systemLocked') continue;

      // Check if node is active at this frame (for nodes with timeline info)
      if ('startFrame' in node && 'durationInFrames' in node) {
        const start = (node as Record<string, unknown>).startFrame as number;
        const duration = (node as Record<string, unknown>).durationInFrames as number;
        if (frame < start || frame >= start + duration) continue;
      }

      visible.push(node);
    }

    return visible;
  }

  /**
   * Returns preview metadata for a specific frame.
   */
  getFramePreview(
    state: TimelineState,
    frame: number,
  ): {
    frame: number;
    visibleNodes: CompositionNode[];
    activeEffects: string[];
    compositionDuration: number;
  } {
    const visibleNodes = this.getNodesAtFrame(state.composition, frame);

    // Collect active effect descriptions
    const activeEffects: string[] = [];
    for (const node of visibleNodes) {
      if (node.type === 'effect' && 'enabled' in node && node.enabled) {
        activeEffects.push(JSON.stringify((node as Record<string, unknown>).effectConfig));
      }
    }

    return {
      frame,
      visibleNodes,
      activeEffects,
      compositionDuration: state.durationInFrames,
    };
  }

  /**
   * Estimates the resolution for a preview render based on quality setting.
   */
  getPreviewResolution(
    quality: 'low' | 'medium' | 'high',
    bounds: { width: number; height: number },
  ): { width: number; height: number } {
    const scales = { low: 0.25, medium: 0.5, high: 1 };
    const scale = scales[quality];
    return {
      width: Math.round(bounds.width * scale),
      height: Math.round(bounds.height * scale),
    };
  }
}
