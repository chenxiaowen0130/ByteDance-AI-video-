/**
 * UndoRedoHistory — Characterization Tests (v19a)
 *
 * These tests document the EXACT current behavior of UndoRedoHistory,
 * including reference-mutation risks. They do NOT change implementation.
 * Each test captures what the code ACTUALLY does, not what it should do.
 */
import { describe, it, expect } from 'vitest';
import { UndoRedoHistory } from '../history/undo-redo';
import type { TimelineState } from '../timeline/timeline-state';
import { createTimelineState, updateTimelineState } from '../timeline/timeline-state';
import type { SceneComposition } from 'shared';

function makeComposition(): SceneComposition {
  return {
    id: 'comp-1',
    name: 'Test',
    nodes: {},
    durationInFrames: 90,
    fps: 30,
    fingerprint: { nodeHash: '', graphHash: '', frameRange: { start: 0, end: 0 } },
    version: 1,
    createdAt: 0,
    updatedAt: 0,
  } as unknown as SceneComposition;
}

function makeState(overrides?: Partial<TimelineState>): TimelineState {
  const base = createTimelineState(makeComposition());
  if (overrides) {
    return { ...base, ...overrides };
  }
  return base;
}

// ═══════════════════════════════════════════════════════════════
// Stack Semantics
// ═══════════════════════════════════════════════════════════════

describe('UndoRedoHistory — stack semantics', () => {
  it('initial state: canUndo/canRedo are false', () => {
    const h = new UndoRedoHistory();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.undoCount).toBe(0);
    expect(h.redoCount).toBe(0);
  });

  it('push enables undo, clears redo', () => {
    const h = new UndoRedoHistory();
    const s = makeState();
    h.push(s);
    expect(h.canUndo).toBe(true);
    expect(h.canRedo).toBe(false);
    expect(h.undoCount).toBe(1);
  });

  it('multiple pushes grow undo stack', () => {
    const h = new UndoRedoHistory();
    h.push(makeState());
    h.push(makeState());
    h.push(makeState());
    expect(h.undoCount).toBe(3);
  });

  it('undo with empty stack returns null', () => {
    const h = new UndoRedoHistory();
    expect(h.undo(makeState())).toBeNull();
  });

  it('redo with empty stack returns null', () => {
    const h = new UndoRedoHistory();
    expect(h.redo(makeState())).toBeNull();
  });

  it('undo returns previous state, pushes current to redo', () => {
    const h = new UndoRedoHistory();
    const s1 = makeState({ version: 1 } as Partial<TimelineState>);
    const s2 = makeState({ version: 2 } as Partial<TimelineState>);

    h.push(s1);
    const restored = h.undo(s2);

    expect(restored).toBe(s1); // exact reference
    expect(h.canRedo).toBe(true);
    expect(h.redoCount).toBe(1);
  });

  it('redo returns next state, pushes current to undo', () => {
    const h = new UndoRedoHistory();
    const s1 = makeState({ version: 1 } as Partial<TimelineState>);
    const s2 = makeState({ version: 2 } as Partial<TimelineState>);

    h.push(s1);
    h.undo(s2);
    const redone = h.redo(s1);

    expect(redone).toBe(s2); // exact reference
    expect(h.canUndo).toBe(true);
  });

  it('push after undo clears redo stack', () => {
    const h = new UndoRedoHistory();
    const s1 = makeState({ version: 1 } as Partial<TimelineState>);
    const s2 = makeState({ version: 2 } as Partial<TimelineState>);
    const s3 = makeState({ version: 3 } as Partial<TimelineState>);

    h.push(s1);
    h.push(s2);
    h.undo(s3);     // redo stack now has s3
    expect(h.redoCount).toBe(1);

    h.push(s1);     // push clears redo
    expect(h.redoCount).toBe(0);
  });

  it('reset clears both stacks', () => {
    const h = new UndoRedoHistory();
    h.push(makeState());
    h.push(makeState());
    h.reset();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.undoCount).toBe(0);
    expect(h.redoCount).toBe(0);
  });

  it('max size trims oldest entries', () => {
    const h = new UndoRedoHistory(3);
    const states = Array.from({ length: 5 }, (_, i) => makeState({ version: i + 1 } as Partial<TimelineState>));

    for (const s of states) h.push(s);

    // Only last 3 remain
    expect(h.undoCount).toBe(3);

    // Undo should get the 4th pushed (index 3), not the 1st
    const current = makeState({ version: 99 } as Partial<TimelineState>);
    const restored = h.undo(current);
    expect(restored).toBe(states[4]); // last pushed
  });
});

// ═══════════════════════════════════════════════════════════════
// Reference Semantics
// ═══════════════════════════════════════════════════════════════

describe('UndoRedoHistory — reference semantics', () => {
  it('push stores exact reference (not a clone)', () => {
    const h = new UndoRedoHistory();
    const s = makeState();
    h.push(s);

    // Mutate the external reference — does it affect stored state?
    (s as unknown as Record<string, unknown>).version = 999;

    const restored = h.undo(makeState());
    expect(restored).toBe(s);                    // same object
    expect(restored!.version).toBe(999);          // mutation visible in history!
  });

  it('undo stores caller currentState as exact reference on redo stack', () => {
    const h = new UndoRedoHistory();
    const s1 = makeState();
    const s2 = makeState();

    h.push(s1);
    h.undo(s2);

    // s2 should now be on redo stack
    const redone = h.redo(makeState());
    expect(redone).toBe(s2); // exact reference

    // Mutate s2 — mutation is visible through the stored reference
    (s2 as unknown as Record<string, unknown>).version = 999;
    expect(redone!.version).toBe(999); // same object, mutation visible
  });

  it('duplicate references allowed — same object can appear multiple times', () => {
    const h = new UndoRedoHistory();
    const s = makeState();

    h.push(s);
    h.push(s); // same reference pushed twice

    expect(h.undoCount).toBe(2);
    const r1 = h.undo(makeState());
    expect(r1).toBe(s);
  });

  it('structurally equal but reference-distinct states are treated as distinct', () => {
    const h = new UndoRedoHistory();
    const sA = makeState({ version: 1 } as Partial<TimelineState>);
    const sB = makeState({ version: 1 } as Partial<TimelineState>); // same shape, different object

    h.push(sA);
    h.push(sB);

    const r1 = h.undo(makeState());
    expect(r1).toBe(sB); // last pushed
    expect(r1).not.toBe(sA);
  });
});

// ═══════════════════════════════════════════════════════════════
// TimelineEngine Integration Semantics
// ═══════════════════════════════════════════════════════════════

describe('UndoRedoHistory — TimelineEngine integration', () => {
  it('edit → undo → redo restores state (simulated)', () => {
    const h = new UndoRedoHistory();

    // Simulate TimelineEngine.apply() pattern
    const preEdit = makeState({ version: 1 } as Partial<TimelineState>);
    h.push(preEdit);
    const postEdit = { ...preEdit, version: 2, isDirty: true };

    // Undo
    const restored = h.undo(postEdit);
    expect(restored).toBe(preEdit);
    expect(restored!.version).toBe(1); // or whatever it was when pushed

    // Redo
    const redone = h.redo(restored!);
    expect(redone).toBe(postEdit);
    expect(redone!.version).toBe(2);
  });

  it('push-after-undo creates new branch (simulated)', () => {
    const h = new UndoRedoHistory();
    const s1 = makeState({ version: 1 });
    const s2 = makeState({ version: 2 });

    h.push(s1);
    h.push(s2);

    // Undo to s1 — s2 is returned, s3 (current) goes to redo
    const s3 = makeState({ version: 3 });
    const restored = h.undo(s3);
    expect(restored).toBe(s2); // last pushed is s2

    // Push new state (new branch) — should clear redo (which held s3)
    const s4 = makeState({ version: 4 });
    h.push(s4);

    // Redo should not be available anymore
    expect(h.canRedo).toBe(false);
    // Undo should get s4
    const undone = h.undo(makeState());
    expect(undone).toBe(s4);
  });

  it('history is per-instance — two engines have independent histories', () => {
    const h1 = new UndoRedoHistory();
    const h2 = new UndoRedoHistory();

    h1.push(makeState({ version: 1 } as Partial<TimelineState>));
    expect(h1.canUndo).toBe(true);
    expect(h2.canUndo).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// TimelineState Structural Sharing (Risk Characterization)
// ═══════════════════════════════════════════════════════════════

describe('TimelineState — structural sharing risks', () => {
  it('updateTimelineState shares trackVisibility reference', () => {
    const s1 = makeState();
    s1.trackVisibility = { 'track-1': { isVisible: true, isLocked: false, isSolo: false } };

    const s2 = updateTimelineState(s1, { version: 99 });

    // trackVisibility was NOT explicitly spread — is it a shared reference?
    expect(s2.trackVisibility).toBe(s1.trackVisibility); // SAME REFERENCE

    // Mutating s2.trackVisibility would affect s1.trackVisibility
    s2.trackVisibility['track-1']!.isVisible = false;
    expect(s1.trackVisibility['track-1']!.isVisible).toBe(false); // CORRUPTED
  });

  it('updateTimelineState shares snapGuides reference', () => {
    const s1 = makeState();
    s1.snapGuides = [{ frame: 10, label: 'snap' }];

    const s2 = updateTimelineState(s1, { version: 99 });

    expect(s2.snapGuides).toBe(s1.snapGuides); // SAME REFERENCE

    s2.snapGuides.push({ frame: 20, label: 'new' });
    expect(s1.snapGuides.length).toBe(2); // CORRUPTED
  });

  it('updateTimelineState shares playhead reference when NOT updated', () => {
    const s1 = makeState();
    const s2 = updateTimelineState(s1, {}); // no playhead update
    // When updates.playhead is falsy, the ORIGINAL reference is kept
    expect(s2.playhead).toBe(s1.playhead);
  });

  it('updateTimelineState creates new playhead reference when updated', () => {
    const s1 = makeState();
    const s2 = updateTimelineState(s1, { playhead: { currentFrame: 5, isPlaying: true, playbackSpeed: 1 } });
    expect(s2.playhead).not.toBe(s1.playhead); // NEW reference (spread with updates)
  });

  it('updateTimelineState shares selection reference when NOT updated', () => {
    const s1 = makeState();
    const s2 = updateTimelineState(s1, {});
    expect(s2.selection).toBe(s1.selection); // shared when not updated
  });
});
