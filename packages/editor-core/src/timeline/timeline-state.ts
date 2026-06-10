import type { SceneComposition } from 'shared';
import type { PlayheadState, SelectionState, ViewportState, TrackVisibility } from '../types/timeline-types';

/**
 * Immutable timeline state representing the full editing session.
 * Every edit operation produces a new TimelineState.
 */
export interface TimelineState {
  /** The scene composition being edited. */
  composition: SceneComposition;

  /** Playhead position and playback state. */
  playhead: PlayheadState;

  /** Current selection. */
  selection: SelectionState;

  /** Viewport zoom and scroll. */
  viewport: ViewportState;

  /** Per-track visibility/lock state. */
  trackVisibility: Record<string, TrackVisibility>;

  /** Snap guides for the current frame. */
  snapGuides: Array<{ frame: number; label: string }>;

  /** Total duration of the timeline in frames. */
  durationInFrames: number;

  /** Frame rate (always 30, Remotion compatible). */
  fps: number;

  /** Version counter incremented on every change. */
  version: number;

  /** Whether there are unsaved changes. */
  isDirty: boolean;
}

/**
 * Creates the initial timeline state from a SceneComposition.
 */
export function createTimelineState(
  composition: SceneComposition,
): TimelineState {
  return {
    composition,
    playhead: { currentFrame: 0, isPlaying: false, playbackSpeed: 1 },
    selection: {
      type: 'none',
      selectedNodeIds: [],
      selectedClipIds: [],
      frameRange: null,
    },
    viewport: {
      zoom: 1,
      scrollX: 0,
      scrollY: 0,
      visibleFrameRange: null,
    },
    trackVisibility: {},
    snapGuides: [],
    durationInFrames: composition.durationInFrames,
    fps: 30,
    version: 1,
    isDirty: false,
  };
}

/**
 * Clones a TimelineState, optionally applying updates via the `updates` partial.
 * This is the standard way to produce new states immutably.
 */
export function updateTimelineState(
  state: TimelineState,
  updates: Partial<TimelineState>,
): TimelineState {
  return {
    ...state,
    ...updates,
    composition: updates.composition ?? state.composition,
    playhead: updates.playhead ? { ...state.playhead, ...updates.playhead } : state.playhead,
    selection: updates.selection ? { ...state.selection, ...updates.selection } : state.selection,
    viewport: updates.viewport ? { ...state.viewport, ...updates.viewport } : state.viewport,
    version: state.version + 1,
    isDirty: true,
  };
}
