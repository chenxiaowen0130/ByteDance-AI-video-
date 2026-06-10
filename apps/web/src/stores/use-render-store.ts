/**
 * useRenderStore — standalone render job state extracted from studio-store.
 *
 * Components that only need render status (preview-player, export-panel)
 * can import from here instead of the full studio-store.
 */

import { create } from 'zustand';
import type { SceneComposition } from 'shared';
import { renderSession, type RenderSessionState } from '../runtime/render-session';

export type RenderJobStatus = 'idle' | 'queued' | 'running' | 'completed' | 'failed';

export interface RenderState {
  renderJobId: string | null;
  renderJobProgress: number;
  renderJobStatus: RenderJobStatus;
  renderOutputUrl: string | null;
  renderState: RenderSessionState;
}

export interface RenderActions {
  /** Submit a full render job to the server and track progress via SSE */
  startServerRender: (
    composition: SceneComposition,
    projectId: string,
    options?: {
      scriptId?: string;
      outputFormat?: string;
      outputResolution?: string;
    },
  ) => Promise<string | null>;
  /** Submit a partial render for a specific storyboard scene */
  startPartialRender: (
    composition: SceneComposition,
    projectId: string,
    options?: {
      scriptId?: string;
      sceneIndex?: number;
    },
  ) => Promise<string | null>;
  /** Reset render state to idle */
  resetRender: () => void;
}

export const useRenderStore = create<RenderState & RenderActions>((set, _get) => ({
  renderJobId: null,
  renderJobProgress: 0,
  renderJobStatus: 'idle',
  renderOutputUrl: null,
  renderState: renderSession.snapshot,

  startServerRender: async (composition, projectId, options) => {
    set({ renderJobStatus: 'queued', renderJobProgress: 0, renderOutputUrl: null });

    const unsub = renderSession.subscribe(() => {
      const snap = renderSession.snapshot;
      set({
        renderState: snap,
        renderJobProgress: snap.progress,
        renderJobStatus:
          snap.status === 'completed' ? 'completed' :
          snap.status === 'failed' ? 'failed' :
          snap.status === 'idle' ? 'idle' :
          'running',
        renderOutputUrl: snap.outputPath,
      });
    });

    try {
      const outputPath = await renderSession.renderOnServer(
        composition,
        projectId,
        options?.scriptId,
        options,
      );
      set({ renderOutputUrl: outputPath, renderJobStatus: 'completed' });
      return outputPath;
    } catch (err) {
      console.error('[useRenderStore] startServerRender failed:', err);
      set({ renderJobStatus: 'failed' });
      return null;
    } finally {
      unsub();
      set({ renderState: renderSession.snapshot });
    }
  },

  startPartialRender: async (composition, projectId, options) => {
    set({ renderJobStatus: 'queued', renderJobProgress: 0, renderOutputUrl: null });

    const unsub = renderSession.subscribe(() => {
      const snap = renderSession.snapshot;
      set({
        renderState: snap,
        renderJobProgress: snap.progress,
        renderJobStatus:
          snap.status === 'completed' ? 'completed' :
          snap.status === 'failed' ? 'failed' :
          snap.status === 'idle' ? 'idle' :
          'running',
        renderOutputUrl: snap.outputPath,
      });
    });

    try {
      const outputPath = await renderSession.renderPartialOnServer(
        composition,
        projectId,
        {
          scriptId: options?.scriptId,
          sceneIndex: options?.sceneIndex,
        },
      );
      set({ renderOutputUrl: outputPath, renderJobStatus: 'completed' });
      return outputPath;
    } catch (err) {
      console.error('[useRenderStore] startPartialRender failed:', err);
      set({ renderJobStatus: 'failed' });
      return null;
    } finally {
      unsub();
      set({ renderState: renderSession.snapshot });
    }
  },

  resetRender: () => {
    set({
      renderJobId: null,
      renderJobProgress: 0,
      renderJobStatus: 'idle',
      renderOutputUrl: null,
    });
  },
}));
