import type { TimelineEngine } from 'editor-core';

/**
 * Playback Runtime — manages the playback loop and frame synchronization.
 * Bridges TimelineEngine state to the Remotion Player.
 */
export class PlaybackRuntime {
  private engine: TimelineEngine | null = null;
  private frameListeners = new Set<(frame: number) => void>();
  private playListeners = new Set<(playing: boolean) => void>();
  private intervalId: ReturnType<typeof setInterval> | null = null;

  /** Current frame from engine (single source of truth). */
  get currentFrame(): number {
    return this.engine?.state.playhead.currentFrame ?? 0;
  }

  get isPlaying(): boolean {
    return this.engine?.state.playhead.isPlaying ?? false;
  }

  get durationInFrames(): number {
    return this.engine?.state.durationInFrames ?? 270;
  }

  bind(engine: TimelineEngine): void {
    this.engine = engine;
    this.notifyFrame();
  }

  unbind(): void {
    this.stop();
    this.engine = null;
  }

  seek(frame: number): void {
    this.engine?.goToFrame(frame);
    this.notifyFrame();
  }

  play(): void {
    if (!this.engine || this.isPlaying) return;
    this.engine.togglePlay();
    this.startLoop();
    this.notifyPlay(true);
  }

  pause(): void {
    if (!this.engine || !this.isPlaying) return;
    this.engine.togglePlay();
    this.stopLoop();
    this.notifyPlay(false);
  }

  togglePlay(): void {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  stepForward(frames = 1): void {
    this.engine?.stepForward(frames);
    this.notifyFrame();
  }

  stepBackward(frames = 1): void {
    this.engine?.stepBackward(frames);
    this.notifyFrame();
  }

  onFrame(listener: (frame: number) => void): () => void {
    this.frameListeners.add(listener);
    return () => this.frameListeners.delete(listener);
  }

  onPlay(listener: (playing: boolean) => void): () => void {
    this.playListeners.add(listener);
    return () => this.playListeners.delete(listener);
  }

  private startLoop(): void {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => {
      if (!this.engine?.state.playhead.isPlaying) {
        this.stopLoop();
        this.notifyPlay(false);
        return;
      }
      this.engine.advancePlayhead();
      this.notifyFrame();
    }, 1000 / 30);
  }

  private stopLoop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private notifyFrame(): void {
    const frame = this.currentFrame;
    for (const listener of this.frameListeners) {
      try { listener(frame); } catch { /* swallow */ }
    }
  }

  private notifyPlay(playing: boolean): void {
    for (const listener of this.playListeners) {
      try { listener(playing); } catch { /* swallow */ }
    }
  }

  stop(): void {
    this.stopLoop();
    this.frameListeners.clear();
    this.playListeners.clear();
  }
}

export const playbackRuntime = new PlaybackRuntime();
