import { createNodeId } from 'shared';
import type { GroupNode, VideoNode, TextNode, ShapeNode } from 'shared';

/**
 * Node factory — creates typed CompositionNode instances.
 * All IDs are generated via crypto.randomUUID().
 */

export function createGroupNode(overrides?: Partial<GroupNode>): GroupNode {
  const id = createNodeId();
  return {
    type: 'group', id, parentId: null, childrenIds: [],
    transform: { position: { x: 0, y: 0 }, scale: { x: 1, y: 1 }, rotation: 0, opacity: 1, anchorPoint: { x: 0.5, y: 0.5 }, skew: { x: 0, y: 0 }, crop: null },
    animations: [], visibility: 'visible', lockState: 'editable', zIndex: 0,
    renderLayer: 'content', blendMode: 'normal',
    label: 'Group', flatten: false,
    ...overrides,
  };
}

export function createVideoNode(overrides?: Partial<VideoNode>): VideoNode {
  const id = createNodeId();
  return {
    type: 'video', id, parentId: null, childrenIds: [],
    transform: { position: { x: 0, y: 0 }, scale: { x: 1, y: 1 }, rotation: 0, opacity: 1, anchorPoint: { x: 0.5, y: 0.5 }, skew: { x: 0, y: 0 }, crop: null },
    animations: [], visibility: 'visible', lockState: 'editable', zIndex: 0,
    renderLayer: 'content', blendMode: 'normal',
    assetUrl: '', trimStart: 0 as never, trimDuration: 90 as never,
    playbackSpeed: 1, loop: false,
    ...overrides,
  };
}

export function createTextNode(overrides?: Partial<TextNode>): TextNode {
  const id = createNodeId();
  return {
    type: 'text', id, parentId: null, childrenIds: [],
    transform: { position: { x: 0.5, y: 0.85 }, scale: { x: 1, y: 1 }, rotation: 0, opacity: 1, anchorPoint: { x: 0.5, y: 0.5 }, skew: { x: 0, y: 0 }, crop: null },
    animations: [], visibility: 'visible', lockState: 'editable', zIndex: 10,
    renderLayer: 'overlay', blendMode: 'normal',
    text: 'Title', fontFamily: 'Arial', fontSize: 36, fontWeight: 'bold',
    textAlign: 'center', color: '#FFFFFF', letterSpacing: 2, lineHeight: 1.2, maxWidth: 0,
    ...overrides,
  };
}

export function createShapeNode(overrides?: Partial<ShapeNode>): ShapeNode {
  const id = createNodeId();
  return {
    type: 'shape', id, parentId: null, childrenIds: [],
    transform: { position: { x: 0.5, y: 0.5 }, scale: { x: 0.5, y: 0.5 }, rotation: 0, opacity: 0.5, anchorPoint: { x: 0.5, y: 0.5 }, skew: { x: 0, y: 0 }, crop: null },
    animations: [], visibility: 'visible', lockState: 'editable', zIndex: 5,
    renderLayer: 'overlay', blendMode: 'normal',
    shapeType: 'rect', fill: '#FFFFFF', stroke: null, strokeWidth: 1, borderRadius: 0,
    ...overrides,
  };
}
