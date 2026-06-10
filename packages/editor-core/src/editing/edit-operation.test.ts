import { describe, it, expect } from 'vitest';
import { applyEditOperation, applyEditTransaction } from './edit-operation';
import type { EditOperation } from '../types/operation-types';
import type { SceneComposition, CompositionNode } from 'shared';

/** Helper to access nodes by plain string id (avoids branded-key TS error in tests) */
const getNode = (nodes: SceneComposition['nodes'], id: string) =>
  (nodes as Record<string, CompositionNode | undefined>)[id];

// ── Test fixtures ───────────────────────────────────────────────

function makeComposition(): SceneComposition {
  const rootNode: CompositionNode = {
    id: 'root',
    type: 'group',
    visibility: 'visible',
    lockState: 'editable',
    childrenIds: ['text-1', 'img-1', 'video-1'],
    parentId: null,
    zIndex: 0,
    renderLayer: 'content',
    animations: {},
    label: 'Root',
  } as unknown as CompositionNode;

  const textNode: CompositionNode = {
    id: 'text-1',
    type: 'text',
    visibility: 'visible',
    lockState: 'editable',
    childrenIds: [],
    parentId: 'root',
    zIndex: 1,
    renderLayer: 'overlay',
    animations: {},
    text: 'Hello World',
    fontFamily: 'Arial',
    fontSize: 32,
    color: '#FFFFFF',
    fontWeight: 'bold',
    letterSpacing: 0,
  } as unknown as CompositionNode;

  const imageNode: CompositionNode = {
    id: 'img-1',
    type: 'image',
    visibility: 'visible',
    lockState: 'editable',
    childrenIds: [],
    parentId: 'root',
    zIndex: 0,
    renderLayer: 'content',
    animations: {},
    assetUrl: '/test/image.png',
    fit: 'cover',
  } as unknown as CompositionNode;

  const videoNode: CompositionNode = {
    id: 'video-1',
    type: 'video',
    visibility: 'visible',
    lockState: 'editable',
    childrenIds: [],
    parentId: 'root',
    zIndex: 0,
    renderLayer: 'content',
    animations: {},
    assetUrl: '/test/video.mp4',
    startFrame: 0,
    durationInFrames: 90,
    trimStart: 0,
    trimDuration: 90,
    playbackSpeed: 1,
  } as unknown as CompositionNode;

  return {
    id: 'comp-1' as never,
    rootNodeId: 'root' as never,
    nodes: {
      'root': rootNode,
      'text-1': textNode,
      'img-1': imageNode,
      'video-1': videoNode,
    } as Record<string, CompositionNode>,
    bounds: { width: 1080, height: 1920, aspectRatio: 1080 / 1920, safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, responsiveLayoutHint: 'fill' } as SceneComposition['bounds'],
    durationInFrames: 90 as never,
    fingerprint: {
      nodeHash: 'abc123',
      graphHash: 'def456',
      frameRange: { start: 0 as never, end: 90 as never },
    },
    updatedAt: Date.now() as never,
  };
}

// ── Tests ───────────────────────────────────────────────────────

describe('applyEditOperation', () => {
  describe('updateText', () => {
    it('should update text content', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'updateText',
        payload: { nodeId: 'text-1', text: 'Updated Text' },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('applied');
      expect(result.changedNodeIds).toContain('text-1');
      const textNode = getNode(result.composition.nodes, 'text-1') as Record<string, unknown>;
      expect(textNode.text).toBe('Updated Text');
    });

    it('should return noop when node not found', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'updateText',
        payload: { nodeId: 'nonexistent', text: 'Nope' },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('noop');
      expect(result.error).toContain('not found');
    });

    it('should return error when node is not text type', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'updateText',
        payload: { nodeId: 'img-1', text: 'Bad' },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('error');
      expect(result.error).toContain('expected "text"');
    });
  });

  describe('deleteNode', () => {
    it('should delete a node and its children', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'deleteNode',
        payload: { nodeId: 'text-1' },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('applied');
      expect(getNode(result.composition.nodes, 'text-1')).toBeUndefined();
      const root = getNode(result.composition.nodes, 'root') as Record<string, unknown>;
      expect((root.childrenIds as string[])).not.toContain('text-1');
    });

    it('should return noop when node not found', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'deleteNode',
        payload: { nodeId: 'nonexistent' },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('noop');
    });
  });

  describe('splitClip', () => {
    it('should split a clip into two halves', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'splitClip',
        payload: { nodeId: 'video-1', splitFrame: 45 },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('applied');
      const original = getNode(result.composition.nodes, 'video-1') as Record<string, unknown>;
      const split = getNode(result.composition.nodes, 'video-1-split');
      expect(original.durationInFrames).toBe(45);
      expect(split).toBeDefined();
    });

    it('should return noop when split is outside clip bounds', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'splitClip',
        payload: { nodeId: 'video-1', splitFrame: 999 },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('noop');
    });

    it('should return error when node is not splittable', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'splitClip',
        payload: { nodeId: 'text-1', splitFrame: 10 },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('error');
    });
  });

  describe('duplicateNode', () => {
    it('should duplicate a node', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'duplicateNode',
        payload: { nodeId: 'text-1' },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('applied');
      expect(getNode(result.composition.nodes, 'text-1-copy')).toBeDefined();
      const root = getNode(result.composition.nodes, 'root') as Record<string, unknown>;
      expect((root.childrenIds as string[])).toContain('text-1-copy');
    });
  });

  describe('trimClip', () => {
    it('should return error for negative duration', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'trimClip',
        payload: { nodeId: 'video-1', newStartFrame: 0, newDuration: -5 },
      };

      const result = applyEditOperation(comp, op);

      expect(result.status).toBe('error');
    });
  });

  describe('fingerprint recomputation', () => {
    it('should update fingerprint after modification', () => {
      const comp = makeComposition();
      const op: EditOperation = {
        type: 'updateText',
        payload: { nodeId: 'text-1', text: 'Changed' },
      };

      const result = applyEditOperation(comp, op);

      const fp = (result.composition as Record<string, unknown>).fingerprint as Record<string, unknown>;
      expect(fp).toBeDefined();
      // Fingerprint should have changed from the original
      expect(fp.graphHash).toBeDefined();
      expect(fp.graphHash).not.toBe('def456');
    });
  });
});

describe('applyEditTransaction', () => {
  it('should apply multiple operations atomically', () => {
    const comp = makeComposition();
    const ops: EditOperation[] = [
      { type: 'updateText', payload: { nodeId: 'text-1', text: 'First' } },
      { type: 'duplicateNode', payload: { nodeId: 'img-1' } },
    ];

    const result = applyEditTransaction(comp, ops);

    expect(result.status).toBe('applied');
    const textNode = getNode(result.composition.nodes, 'text-1') as Record<string, unknown>;
    expect(textNode.text).toBe('First');
    expect(getNode(result.composition.nodes, 'img-1-copy')).toBeDefined();
  });

  it('should revert all changes on error', () => {
    const comp = makeComposition();
    const ops: EditOperation[] = [
      { type: 'updateText', payload: { nodeId: 'text-1', text: 'Will Revert' } },
      { type: 'updateText', payload: { nodeId: 'img-1', text: 'Bad!' } }, // This will error
    ];

    const result = applyEditTransaction(comp, ops);

    expect(result.status).toBe('error');
    expect(result.error).toContain('Transaction aborted');
    // Composition should be reverted to original
    const textNode = getNode(result.composition.nodes, 'text-1') as Record<string, unknown>;
    expect(textNode.text).toBe('Hello World');
  });

  it('should return noop when all operations are noop', () => {
    const comp = makeComposition();
    const ops: EditOperation[] = [
      { type: 'deleteNode', payload: { nodeId: 'nonexistent-1' } },
      { type: 'deleteNode', payload: { nodeId: 'nonexistent-2' } },
    ];

    const result = applyEditTransaction(comp, ops);

    expect(result.status).toBe('noop');
    expect(result.changedNodeIds).toHaveLength(0);
  });
});
