import type { SceneComposition } from 'shared';
import type { TimelineEngine } from 'editor-core';

export type PreviewSyncState = 'synced' | 'pending' | 'out-of-sync';

/**
 * Preview Sync Runtime — bridges TimelineEngine changes to the Remotion Preview.
 * Uses a version counter to detect when the composition has changed,
 * avoiding unnecessary re-renders.
 */
export class PreviewSync {
  private engine: TimelineEngine | null = null;
  private lastCompositionVersion = 0;
  private state: PreviewSyncState = 'synced';
  private listeners = new Set<(composition: SceneComposition) => void>();

  bind(engine: TimelineEngine): void {
    this.engine = engine;
    this.lastCompositionVersion = engine.state.version;
  }

  unbind(): void {
    this.engine = null;
  }

  /** Returns the current composition (always from engine — single source of truth). */
  get composition(): SceneComposition | null {
    return this.engine?.composition ?? null;
  }

  /** Returns the sync state. */
  get syncState(): PreviewSyncState {
    return this.state;
  }

  /**
   * Checks if the composition has changed since last sync.
   * If so, notifies listeners with the new composition.
   */
  sync(): void {
    if (!this.engine) return;
    const currentVersion = this.engine.state.version;
    if (currentVersion !== this.lastCompositionVersion) {
      this.lastCompositionVersion = currentVersion;
      this.state = 'pending';
      this.notify();
      this.state = 'synced';
    }
  }

  /**
   * Subscribes to composition changes. Returns unsubscribe function.
   */
  subscribe(listener: (composition: SceneComposition) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const composition = this.composition;
    if (!composition) return;
    for (const listener of this.listeners) {
      try { listener(composition); } catch { /* swallow */ }
    }
  }
}

export const previewSync = new PreviewSync();
