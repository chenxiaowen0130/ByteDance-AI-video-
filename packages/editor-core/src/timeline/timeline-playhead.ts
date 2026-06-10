import type { TimelineState } from './timeline-state';

/**
 * Manages playhead position and playback state.
 */
export class TimelinePlayhead {
  /**
   * Moves the playhead to a specific frame.
   */
  static goToFrame(state: TimelineState, frame: number): TimelineState {
    const clampedFrame = Math.max(0, Math.min(frame, state.durationInFrames - 1));
    return {
      ...state,
      playhead: { ...state.playhead, currentFrame: clampedFrame },
      version: state.version + 1,
    };
  }

  /**
   * Steps the playhead forward by a given number of frames.
   */
  static stepForward(state: TimelineState, frames = 1): TimelineState {
    const newFrame = state.playhead.currentFrame + frames;
    return TimelinePlayhead.goToFrame(state, newFrame);
  }

  /**
   * Steps the playhead backward by a given number of frames.
   */
  static stepBackward(state: TimelineState, frames = 1): TimelineState {
    const newFrame = state.playhead.currentFrame - frames;
    return TimelinePlayhead.goToFrame(state, newFrame);
  }

  /**
   * Advances the playhead by the given number of frames (used in playback loop).
   */
  static advance(state: TimelineState): TimelineState {
    if (!state.playhead.isPlaying) return state;
    const newFrame = state.playhead.currentFrame + state.playhead.playbackSpeed;
    // Loop back to start when reaching the end
    const wrappedFrame =
      newFrame >= state.durationInFrames ? 0 : newFrame;
    return TimelinePlayhead.goToFrame(state, wrappedFrame);
  }

  /**
   * Toggles playback on/off.
   */
  static togglePlay(state: TimelineState): TimelineState {
    return {
      ...state,
      playhead: { ...state.playhead, isPlaying: !state.playhead.isPlaying },
      version: state.version + 1,
    };
  }

  /**
   * Sets playback speed.
   */
  static setSpeed(state: TimelineState, speed: number): TimelineState {
    return {
      ...state,
      playhead: { ...state.playhead, playbackSpeed: Math.max(0.1, speed) },
      version: state.version + 1,
    };
  }
}
