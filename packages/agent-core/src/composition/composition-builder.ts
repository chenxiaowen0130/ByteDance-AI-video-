import {
  createNodeId,
  type SceneComposition,
  type GroupNode,
  type VideoNode,
  type TextNode,
  type CompositionNode,
} from 'shared';

// ── Style presets ────────────────────────────────────────────

export type StylePreset = 'cinematic' | 'commercial' | 'documentary' | 'anime' | 'luxury' | 'tech';
export type LayoutPreset = 'centered' | 'split-screen' | 'hero' | 'caption-bottom' | 'kinetic-typography';

const STYLE_COLORS: Record<StylePreset, { primary: string; accent: string; bg: string }> = {
  cinematic: { primary: '#1a1a2e', accent: '#e94560', bg: '#000000' },
  commercial: { primary: '#0f3460', accent: '#f5c518', bg: '#ffffff' },
  documentary: { primary: '#2d3748', accent: '#cbd5e0', bg: '#f7fafc' },
  anime: { primary: '#ff6b6b', accent: '#48dbfb', bg: '#1a1a2e' },
  luxury: { primary: '#1a1a2e', accent: '#d4af37', bg: '#0a0a0a' },
  tech: { primary: '#0d1117', accent: '#58a6ff', bg: '#ffffff' },
};

// ── Layout engine ────────────────────────────────────────────

interface LayoutResult {
  videoBounds: { x: number; y: number; width: number; height: number };
  textPosition: { x: number; y: number };
  overlayPosition: { x: number; y: number };
  splitRatio: number;
}

function computeLayout(layout: LayoutPreset): LayoutResult {
  switch (layout) {
    case 'centered':
      return { videoBounds: { x: 0, y: 0, width: 1, height: 1 }, textPosition: { x: 0.5, y: 0.85 }, overlayPosition: { x: 0.5, y: 0.1 }, splitRatio: 1 };
    case 'split-screen':
      return { videoBounds: { x: 0, y: 0, width: 0.5, height: 1 }, textPosition: { x: 0.75, y: 0.5 }, overlayPosition: { x: 0.25, y: 0.1 }, splitRatio: 0.5 };
    case 'hero':
      return { videoBounds: { x: 0, y: 0, width: 1, height: 0.6 }, textPosition: { x: 0.5, y: 0.8 }, overlayPosition: { x: 0.5, y: 0.05 }, splitRatio: 0.6 };
    case 'caption-bottom':
      return { videoBounds: { x: 0, y: 0, width: 1, height: 0.75 }, textPosition: { x: 0.5, y: 0.9 }, overlayPosition: { x: 0.5, y: 0.05 }, splitRatio: 0.75 };
    case 'kinetic-typography':
      return { videoBounds: { x: 0, y: 0.3, width: 1, height: 0.7 }, textPosition: { x: 0.5, y: 0.15 }, overlayPosition: { x: 0.5, y: 0.85 }, splitRatio: 0.7 };
  }
}

// ── Node factory ─────────────────────────────────────────────

interface SceneInput {
  index: number;
  title: string;
  description: string;
  durationInFrames: number;
  promptText: string;
  cameraMotion: string;
  transition: string;
}

/**
 * Builds a full SceneComposition from a storyboard scene description.
 * Uses style/layout presets to generate the node tree.
 */
export function buildCompositionFromScene(
  scene: SceneInput,
  style: StylePreset = 'cinematic',
  layout: LayoutPreset = 'centered',
): SceneComposition {
  const colors = STYLE_COLORS[style];
  const layoutResult = computeLayout(layout);
  const compId = createNodeId();
  const rootId = createNodeId();
  const videoId = createNodeId();
  const textId = createNodeId();
  const nodes: Record<string, CompositionNode> = {};

  // Root group
  const root: GroupNode = {
    type: 'group', id: rootId, parentId: null, childrenIds: [videoId, textId],
    transform: { position: { x: 0, y: 0 }, scale: { x: 1, y: 1 }, rotation: 0, opacity: 1, anchorPoint: { x: 0.5, y: 0.5 }, skew: { x: 0, y: 0 }, crop: null },
    animations: [], visibility: 'visible', lockState: 'editable', zIndex: 0,
    renderLayer: 'content', blendMode: 'normal',
    label: `Scene ${scene.index + 1}: ${scene.title}`, flatten: false,
  };
  nodes[rootId] = root;

  // Video node (or solid background)
  const video: VideoNode = {
    type: 'video', id: videoId, parentId: rootId, childrenIds: [],
    transform: {
      position: { x: layoutResult.videoBounds.x, y: layoutResult.videoBounds.y },
      scale: { x: layoutResult.videoBounds.width, y: layoutResult.videoBounds.height },
      rotation: 0, opacity: 1, anchorPoint: { x: 0, y: 0 }, skew: { x: 0, y: 0 }, crop: null,
    },
    animations: [], visibility: 'visible', lockState: 'editable', zIndex: 0,
    renderLayer: 'content', blendMode: 'normal',
    assetUrl: '', trimStart: 0 as never, trimDuration: scene.durationInFrames as never,
    playbackSpeed: 1, loop: false,
  };
  nodes[videoId] = video;

  // Text node (title overlay)
  const text: TextNode = {
    type: 'text', id: textId, parentId: rootId, childrenIds: [],
    transform: {
      position: { x: layoutResult.textPosition.x, y: layoutResult.textPosition.y },
      scale: { x: 1, y: 1 }, rotation: 0, opacity: 1,
      anchorPoint: { x: 0.5, y: 0.5 }, skew: { x: 0, y: 0 }, crop: null,
    },
    animations: [
      {
        id: createNodeId() as never,
        property: 'transform.position.y',
        keyframes: [
          { frame: 0 as never, value: layoutResult.textPosition.y + 0.1, easing: null },
          { frame: 15 as never, value: layoutResult.textPosition.y, easing: null },
        ],
        interpolation: 'linear',
      },
    ],
    visibility: 'visible', lockState: 'editable', zIndex: 10,
    renderLayer: 'overlay', blendMode: 'normal',
    text: scene.title, fontFamily: 'Arial', fontSize: 36, fontWeight: 'bold',
    textAlign: 'center', color: colors.accent, letterSpacing: 2, lineHeight: 1.2, maxWidth: 0,
  };
  nodes[textId] = text;

  return {
    id: compId,
    rootNodeId: rootId,
    nodes,
    bounds: { width: 1920, height: 1080, aspectRatio: 16 / 9 },
    durationInFrames: scene.durationInFrames as never,
    fingerprint: {
      nodeHash: `scene-${scene.index}-${style}-${layout}`,
      graphHash: `scene-${scene.index}-${style}-${layout}-v1`,
      frameRange: { start: 0 as never, end: scene.durationInFrames as never },
    },
    updatedAt: Date.now(),
  } as unknown as SceneComposition;
}

/**
 * Builds multiple compositions from an array of scenes.
 */
export function buildCompositionsFromScenes(
  scenes: SceneInput[],
  style: StylePreset = 'cinematic',
  layout: LayoutPreset = 'centered',
): SceneComposition[] {
  return scenes.map((scene) => buildCompositionFromScene(scene, style, layout));
}
