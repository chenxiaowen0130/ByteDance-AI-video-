import type { TimelineEngine } from 'editor-core';

/** Minimal interface for controlling a Remotion Player imperatively. */
interface PlayerController {
  seekTo(frame: number): void;
  play(): void;
  pause(): void;
  isPlaying(): boolean;
}

/**
 * Frame Sync Runtime — single source of truth for playback state.
 *
 * Bridges the TimelineEngine to UI components and to the Remotion Player.
 * When a PlayerController is bound (via bindPlayer), seek / play / pause
 * delegate to the real Remotion Player; otherwise falls back to the engine's
 * interval-based simulation.
 */
export class FrameSync {
  private engine: TimelineEngine | null = null;
  private listeners = new Set<() => void>();
  private intervalId: ReturnType<typeof setInterval> | null = null;

  /** Ref-like holder for the Remotion PlayerRef, set from PreviewPlayer. */
  private playerRef: { current: PlayerController | null } | null = null;
  /** Frame reported by the Remotion Player (overrides engine frame). */
  private _playerFrame: number | null = null;

  // ── Engine binding ──────────────────────────────────────────────

  bind(engine: TimelineEngine): void {
    this.engine = engine;
    this._playerFrame = null;
    this.notify();
  }

  unbind(): void {
    this.stopPlayback();
    this.engine = null;
    this._playerFrame = null;
  }

  // ── Player binding ──────────────────────────────────────────────

  /** Attach a Remotion PlayerRef so that seek/play/pause delegate to it. */
  bindPlayer(ref: { current: PlayerController | null } | null): void {
    this.playerRef = ref;
  }

  /**
   * Called by the Remotion Player's onFrameUpdate callback.
   * Keeps the engine and listeners in sync without bouncing back.
   */
  onPlayerFrame(frame: number): void {
    this._playerFrame = frame;
    this.engine?.goToFrame(frame);
    this.notify();
  }

  // ── Accessors ───────────────────────────────────────────────────

  /** Current frame — player frame overrides engine frame when available. */
  get currentFrame(): number {
    if (this._playerFrame !== null) return this._playerFrame;
    return this.engine?.state.playhead.currentFrame ?? 0;
  }

  get isPlaying(): boolean {
    if (this.playerRef?.current) return this.playerRef.current.isPlaying();
    return this.engine?.state.playhead.isPlaying ?? false;
  }

  get durationInFrames(): number {
    return this.engine?.state.durationInFrames ?? 270;
  }

  // ── Controls ────────────────────────────────────────────────────

  seek(frame: number): void {
    this._playerFrame = frame;
    this.engine?.goToFrame(frame);
    this.playerRef?.current?.seekTo(frame);
    this.notify();
  }

  togglePlay(): void {
    const player = this.playerRef?.current;
    if (player) {
      if (player.isPlaying()) {
        player.pause();
      } else {
        player.play();
      }
    } else {
      // Fallback: interval simulation when no real Player is bound
      if (!this.engine) return;
      if (this.isPlaying) {
        this.stopPlayback();
      } else {
        this.startPlayback();
      }
      this.engine.togglePlay();
    }
    this.notify();
  }

  stepForward(frames = 1): void {
    const next = Math.min(this.currentFrame + frames, this.durationInFrames - 1);
    this.seek(next);
  }

  stepBackward(frames = 1): void {
    const prev = Math.max(this.currentFrame - frames, 0);
    this.seek(prev);
  }

  // ── Subscription ────────────────────────────────────────────────

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try { listener(); } catch { /* swallow */ }
    }
  }

  // ── Internal playback loop (used only when no Player is bound) ──

  private startPlayback(): void {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => {
      if (!this.engine?.state.playhead.isPlaying) {
        this.stopPlayback();
        return;
      }
      this.engine.advancePlayhead();
      this._playerFrame = null;
      this.notify();
    }, 1000 / 30);
  }

  private stopPlayback(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  dispose(): void {
    this.stopPlayback();
    this.listeners.clear();
    this.engine = null;
    this.playerRef = null;
  }
}

/** Singleton instance for the studio. */
export const frameSync = new FrameSync();
