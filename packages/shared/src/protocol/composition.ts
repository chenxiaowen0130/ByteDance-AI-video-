import { z } from 'zod';
import {
  NodeIdSchema, AnimationIdSchema,
  createNodeId,
} from './composition-id';
import { FrameNumberSchema, DurationInFramesSchema, TimestampMsSchema } from './time';

// ═══════════════════════════════════════════════════════════════
// Composition Layer v1
// ═══════════════════════════════════════════════════════════════
//
// A tree-based media composition protocol designed for:
//  - Remotion-compatible deterministic render
//  - Partial render at node/subtree granularity
//  - Timeline editing with frame-accurate keyframes
//  - Scene-level regenerate with subtree targeting
//
// Architecture:
//
//   SceneComposition
//    └── rootNodeId → CompositionNode (tree root)
//         ├── GroupNode
//         │    ├── VideoNode
//         │    ├── TextNode
//         │    ├── ShapeNode
//         │    ├── MaskNode
//         │    │    └── EffectNode
//         │    └── AudioNode
//         └── ImageNode
//              └── EffectNode
//
// Each node has:
//  - Deterministic render fingerprint (cache key)
//  - Animation tracks (frame-based, Remotion compatible)
//  - Effect stack via child EffectNodes
//  - Partial render support via subtree selection


// ═══════════════════════════════════════════════════════════════
// 1. Enums & Constants
// ═══════════════════════════════════════════════════════════════

export const BlendModeSchema = z.enum([
  'normal',
  'multiply',
  'screen',
  'overlay',
  'lighten',
  'darken',
  'softLight',
  'hardLight',
]);
export type BlendMode = z.infer<typeof BlendModeSchema>;

export const RenderLayerSchema = z.enum([
  'background',
  'content',
  'overlay',
  'subtitle',
  'ui',
  'effect',
  'debug',
]);
export type RenderLayer = z.infer<typeof RenderLayerSchema>;

export const NodeVisibilitySchema = z.enum(['visible', 'hidden', 'solo']);
export type NodeVisibility = z.infer<typeof NodeVisibilitySchema>;

export const NodeLockStateSchema = z.enum(['editable', 'locked', 'systemLocked']);
export type NodeLockState = z.infer<typeof NodeLockStateSchema>;

export const InterpolationTypeSchema = z.enum(['linear', 'bezier', 'spring', 'hold']);
export type InterpolationType = z.infer<typeof InterpolationTypeSchema>;

export const ShapeTypeSchema = z.enum(['rect', 'circle', 'ellipse', 'polygon', 'path']);
export type ShapeType = z.infer<typeof ShapeTypeSchema>;

export const MaskTypeSchema = z.enum(['alpha', 'shape', 'image', 'inverted']);
export type MaskType = z.infer<typeof MaskTypeSchema>;


// ═══════════════════════════════════════════════════════════════
// 2. Transform
// ═══════════════════════════════════════════════════════════════

export const Vec2DSchema = z.object({
  x: z.number(),
  y: z.number(),
});
export type Vec2D = z.infer<typeof Vec2DSchema>;

export const Scale2DSchema = z.object({
  x: z.number().default(1),
  y: z.number().default(1),
});
export type Scale2D = z.infer<typeof Scale2DSchema>;



export const CropRectSchema = z.object({
  top: z.number().nonnegative().default(0),
  right: z.number().nonnegative().default(0),
  bottom: z.number().nonnegative().default(0),
  left: z.number().nonnegative().default(0),
});
export type CropRect = z.infer<typeof CropRectSchema>;

export const TransformSchema = z.object({
  position: Vec2DSchema.default({ x: 0, y: 0 }),
  scale: Scale2DSchema.default({ x: 1, y: 1 }),
  /** Rotation in degrees (0-360). */
  rotation: z.number().default(0),
  /** Opacity from 0 (fully transparent) to 1 (fully opaque). */
  opacity: z.number().min(0).max(1).default(1),
  /** Anchor point for scale/rotation (normalized 0-1 from top-left). */
  anchorPoint: Vec2DSchema.default({ x: 0.5, y: 0.5 }),
  /** Skew in degrees on each axis. */
  skew: Vec2DSchema.default({ x: 0, y: 0 }),
  /** Optional crop rectangle. null = no crop. */
  crop: CropRectSchema.nullable().default(null),
});
export type Transform = z.infer<typeof TransformSchema>;


// ═══════════════════════════════════════════════════════════════
// 3. Animation System (frame-based, Remotion compatible)
// ═══════════════════════════════════════════════════════════════

export const EasingSchema = z.object({
  /** First bezier control point, x is time (0-1), y is value (0-1). */
  controlPoint1: Vec2DSchema,
  /** Second bezier control point. */
  controlPoint2: Vec2DSchema,
});
export type Easing = z.infer<typeof EasingSchema>;

export const AnimationKeyframeSchema = z.object({
  /** Frame number in the global timeline. */
  frame: FrameNumberSchema,
  /** Animated value at this frame. */
  value: z.number(),
  /** Custom easing curve. null = use the track's interpolation type default. */
  easing: EasingSchema.nullable().default(null),
});
export type AnimationKeyframe = z.infer<typeof AnimationKeyframeSchema>;

export const AnimationTrackSchema = z.object({
  id: AnimationIdSchema,
  /** Dot-notation property path, e.g. "transform.position.x". */
  property: z.string().min(1),
  /** At least 2 keyframes define an animation segment. */
  keyframes: z.array(AnimationKeyframeSchema).min(2),
  interpolation: InterpolationTypeSchema.default('linear'),
});
export type AnimationTrack = z.infer<typeof AnimationTrackSchema>;


// ═══════════════════════════════════════════════════════════════
// 4. Composition Bounds
// ═══════════════════════════════════════════════════════════════

export const CompositionBoundsSchema = z.object({
  /** Output width in pixels. */
  width: z.number().int().positive(),
  /** Output height in pixels. */
  height: z.number().int().positive(),
  /** Pre-computed aspect ratio (width / height). */
  aspectRatio: z.number().positive(),
  /** Safe area insets (normalized 0-1). */
  safeArea: z.object({
    top: z.number().min(0).max(0.5).default(0),
    right: z.number().min(0).max(0.5).default(0),
    bottom: z.number().min(0).max(0.5).default(0),
    left: z.number().min(0).max(0.5).default(0),
  }).default({ top: 0, right: 0, bottom: 0, left: 0 }),
  responsiveLayoutHint: z.enum(['fill', 'fit', 'stretch', 'center']).default('fill'),
});
export type CompositionBounds = z.infer<typeof CompositionBoundsSchema>;


// ═══════════════════════════════════════════════════════════════
// 5. Effect System
// ═══════════════════════════════════════════════════════════════

export const BlurEffectConfigSchema = z.object({
  effectType: z.literal('blur'),
  radius: z.number().min(0).default(5),
});

export const BrightnessEffectConfigSchema = z.object({
  effectType: z.literal('brightness'),
  /** Positive = brighter, negative = darker. Range -1 to 1. */
  amount: z.number().min(-1).max(1).default(0.1),
});

export const ContrastEffectConfigSchema = z.object({
  effectType: z.literal('contrast'),
  /** 0 = gray, 1 = normal, >1 = increased contrast. */
  amount: z.number().min(0).max(3).default(1.1),
});

export const SaturationEffectConfigSchema = z.object({
  effectType: z.literal('saturation'),
  /** 0 = grayscale, 1 = normal, >1 = oversaturated. */
  amount: z.number().min(0).max(3).default(1),
});

export const DropShadowEffectConfigSchema = z.object({
  effectType: z.literal('dropShadow'),
  offsetX: z.number().default(2),
  offsetY: z.number().default(2),
  blurRadius: z.number().min(0).default(5),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#000000'),
  opacity: z.number().min(0).max(1).default(0.5),
});

export const GlowEffectConfigSchema = z.object({
  effectType: z.literal('glow'),
  intensity: z.number().min(0).max(1).default(0.5),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#FFFFFF'),
  radius: z.number().min(0).default(10),
});

export const ChromaKeyEffectConfigSchema = z.object({
  effectType: z.literal('chromaKey'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#00FF00'),
  tolerance: z.number().min(0).max(1).default(0.1),
  softness: z.number().min(0).max(1).default(0.1),
});

export const LUTEffectConfigSchema = z.object({
  effectType: z.literal('lut'),
  /** URL to a .cube LUT file. */
  lutUrl: z.string().min(1),
  /** Blend amount (0 = no effect, 1 = full LUT). */
  intensity: z.number().min(0).max(1).default(1),
});

export const CustomShaderEffectConfigSchema = z.object({
  effectType: z.literal('customShader'),
  /** GLSL fragment shader source. */
  fragmentShader: z.string().min(1),
  /** Uniform values to pass to the shader. */
  uniforms: z.record(z.string(), z.unknown()).default({}),
});

export const EffectConfigSchema = z.discriminatedUnion('effectType', [
  BlurEffectConfigSchema,
  BrightnessEffectConfigSchema,
  ContrastEffectConfigSchema,
  SaturationEffectConfigSchema,
  DropShadowEffectConfigSchema,
  GlowEffectConfigSchema,
  ChromaKeyEffectConfigSchema,
  LUTEffectConfigSchema,
  CustomShaderEffectConfigSchema,
]);
export type EffectConfig = z.infer<typeof EffectConfigSchema>;


// ═══════════════════════════════════════════════════════════════
// 6. Mask System
// ═══════════════════════════════════════════════════════════════

export const AlphaMaskConfigSchema = z.object({
  maskType: z.literal('alpha'),
  /** Node whose alpha channel is used as the mask. */
  sourceNodeId: NodeIdSchema,
});

export const ShapeMaskConfigSchema = z.object({
  maskType: z.literal('shape'),
  /** Node (typically ShapeNode) whose alpha is used as the mask shape. */
  sourceNodeId: NodeIdSchema,
  /** Whether to invert the mask. */
  inverted: z.boolean().default(false),
});

export const ImageMaskConfigSchema = z.object({
  maskType: z.literal('image'),
  /** Node (typically ImageNode) whose luminance is used as the mask. */
  sourceNodeId: NodeIdSchema,
});

export const InvertedMaskConfigSchema = z.object({
  maskType: z.literal('inverted'),
  /** The mask node to invert. */
  sourceMaskNodeId: NodeIdSchema,
});

export const MaskConfigSchema = z.discriminatedUnion('maskType', [
  AlphaMaskConfigSchema,
  ShapeMaskConfigSchema,
  ImageMaskConfigSchema,
  InvertedMaskConfigSchema,
]);
export type MaskConfig = z.infer<typeof MaskConfigSchema>;


// ═══════════════════════════════════════════════════════════════
// 7. Composition Node — Discriminated Union Base Fields
// ═══════════════════════════════════════════════════════════════

// Shared fields for all visual nodes (renderable content in the composition tree).
const visualNodeFields = {
  id: NodeIdSchema,
  parentId: NodeIdSchema.nullable().default(null),
  childrenIds: z.array(NodeIdSchema).default([]),
  transform: TransformSchema.default({}),
  animations: z.array(AnimationTrackSchema).default([]),
  visibility: NodeVisibilitySchema.default('visible'),
  lockState: NodeLockStateSchema.default('editable'),
  zIndex: z.number().int().default(0),
  renderLayer: RenderLayerSchema.default('content'),
  blendMode: BlendModeSchema.default('normal'),
} as const;

// ── 7a. GroupNode ────────────────────────────────────────────

export const GroupNodeSchema = z.object({
  type: z.literal('group'),
  ...visualNodeFields,
  /** Optional description of the group's purpose. */
  label: z.string().max(200).default(''),
  /** Whether to render children as a flattened single layer. */
  flatten: z.boolean().default(false),
});
export type GroupNode = z.infer<typeof GroupNodeSchema>;

// ── 7b. VideoNode ────────────────────────────────────────────

export const VideoNodeSchema = z.object({
  type: z.literal('video'),
  ...visualNodeFields,
  /** URL or workspace asset path to the video source. */
  assetUrl: z.string().min(1),
  /** Trim start in frames from the original video. */
  trimStart: FrameNumberSchema,
  /** Duration of the trimmed segment in frames. */
  trimDuration: DurationInFramesSchema,
  /** Playback speed multiplier (1 = normal). */
  playbackSpeed: z.number().positive().default(1),
  /** Whether to loop the video if the scene is longer. */
  loop: z.boolean().default(false),
});
export type VideoNode = z.infer<typeof VideoNodeSchema>;

// ── 7c. ImageNode ────────────────────────────────────────────

export const ImageNodeSchema = z.object({
  type: z.literal('image'),
  ...visualNodeFields,
  assetUrl: z.string().min(1),
  /** Fit mode for the image within its bounding box. */
  fit: z.enum(['fill', 'contain', 'cover', 'none']).default('contain'),
});
export type ImageNode = z.infer<typeof ImageNodeSchema>;

// ── 7d. TextNode ─────────────────────────────────────────────

export const TextNodeSchema = z.object({
  type: z.literal('text'),
  ...visualNodeFields,
  text: z.string().min(1),
  fontFamily: z.string().default('Arial'),
  fontSize: z.number().positive().default(32),
  fontWeight: z.enum(['normal', 'bold', '100', '200', '300', '400', '500', '600', '700', '800', '900']).default('normal'),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),
  color: z.string().regex(/^#[0-9a-fA-F]{6,8}$/).default('#FFFFFF'),
  letterSpacing: z.number().default(0),
  lineHeight: z.number().positive().default(1.2),
  /** Max width before text wraps. 0 = no wrap. */
  maxWidth: z.number().nonnegative().default(0),
});
export type TextNode = z.infer<typeof TextNodeSchema>;

// ── 7e. ShapeNode ────────────────────────────────────────────

export const ShapeNodeSchema = z.object({
  type: z.literal('shape'),
  ...visualNodeFields,
  shapeType: ShapeTypeSchema.default('rect'),
  /** Fill color. null = no fill. */
  fill: z.string().regex(/^#[0-9a-fA-F]{6,8}$/).nullable().default('#FFFFFF'),
  /** Stroke color. null = no stroke. */
  stroke: z.string().regex(/^#[0-9a-fA-F]{6,8}$/).nullable().default(null),
  strokeWidth: z.number().nonnegative().default(1),
  /** For 'polygon' type: number of sides. */
  polygonSides: z.number().int().min(3).default(6).optional(),
  /** For 'path' type: SVG path data. */
  svgPath: z.string().optional(),
  /** Corner radius for 'rect' type. */
  borderRadius: z.number().nonnegative().default(0),
});
export type ShapeNode = z.infer<typeof ShapeNodeSchema>;

// ── 7f. AudioNode ────────────────────────────────────────────

export const AudioNodeSchema = z.object({
  type: z.literal('audio'),
  ...visualNodeFields,
  assetUrl: z.string().min(1),
  trimStart: FrameNumberSchema,
  trimDuration: DurationInFramesSchema,
  volume: z.number().min(0).max(1).default(1),
  playbackSpeed: z.number().positive().default(1),
  fadeInFrames: DurationInFramesSchema.default(0),
  fadeOutFrames: DurationInFramesSchema.default(0),
});
export type AudioNode = z.infer<typeof AudioNodeSchema>;

// ── 7g. MaskNode ─────────────────────────────────────────────

export const MaskNodeSchema = z.object({
  type: z.literal('mask'),
  ...visualNodeFields,
  maskConfig: MaskConfigSchema,
});
export type MaskNode = z.infer<typeof MaskNodeSchema>;

// ── 7h. EffectNode ───────────────────────────────────────────

export const EffectNodeSchema = z.object({
  type: z.literal('effect'),
  id: NodeIdSchema,
  parentId: NodeIdSchema.nullable().default(null),
  childrenIds: z.array(NodeIdSchema).default([]),
  /** The actual effect configuration. */
  effectConfig: EffectConfigSchema,
  /** Whether this effect is currently applied. */
  enabled: z.boolean().default(true),
  visibility: NodeVisibilitySchema.default('visible'),
  lockState: NodeLockStateSchema.default('editable'),
});
export type EffectNode = z.infer<typeof EffectNodeSchema>;

// ── 7i. CompositionNode (discriminated union) ────────────────

export const CompositionNodeSchema = z.discriminatedUnion('type', [
  GroupNodeSchema,
  VideoNodeSchema,
  ImageNodeSchema,
  TextNodeSchema,
  ShapeNodeSchema,
  AudioNodeSchema,
  MaskNodeSchema,
  EffectNodeSchema,
]);
export type CompositionNode = z.infer<typeof CompositionNodeSchema>;

/** Node type discriminator values for runtime checks. */
export const COMPOSITION_NODE_TYPES = [
  'group',
  'video',
  'image',
  'text',
  'shape',
  'audio',
  'mask',
  'effect',
] as const;
export type CompositionNodeType = (typeof COMPOSITION_NODE_TYPES)[number];


// ═══════════════════════════════════════════════════════════════
// 8. SceneComposition (the top-level container)
// ═══════════════════════════════════════════════════════════════

export const RenderFingerprintSchema = z.object({
  /** Deterministic hash derived from all node properties + children. */
  nodeHash: z.string().min(1),
  /** Hash of the full dependency graph (all nodes in the composition). */
  graphHash: z.string().min(1),
  /** Frame range covered by this composition. */
  frameRange: z.object({
    start: FrameNumberSchema,
    end: FrameNumberSchema,
  }),
});
export type RenderFingerprint = z.infer<typeof RenderFingerprintSchema>;

export const SceneCompositionSchema = z.object({
  /** The composition's own ID (distinct from scene ID). */
  id: NodeIdSchema,
  /** ID of the root composition node. Must exist in the nodes map. */
  rootNodeId: NodeIdSchema,
  /** Flat map of all nodes in the composition tree. Key = node.id. */
  nodes: z.record(NodeIdSchema, CompositionNodeSchema),
  /** Composition output bounds. */
  bounds: CompositionBoundsSchema,
  /** Total duration in frames (computed from the scene or explicitly set). */
  durationInFrames: DurationInFramesSchema,
  /** Render fingerprint for deterministic cache. */
  fingerprint: RenderFingerprintSchema,
  /** Last modification timestamp. */
  updatedAt: TimestampMsSchema,
});
export type SceneComposition = z.infer<typeof SceneCompositionSchema>;


// ═══════════════════════════════════════════════════════════════
// 9. Cache & Partial Render Types
// ═══════════════════════════════════════════════════════════════

export const NodeCacheMetadataSchema = z.object({
  nodeId: NodeIdSchema,
  fingerprint: z.string().min(1),
  cachedAssetUrl: z.string(),
  createdAt: TimestampMsSchema,
  /** When the cached asset should be considered stale. */
  expiresAt: TimestampMsSchema,
  /** Duration of the cached segment in frames. */
  durationInFrames: DurationInFramesSchema,
});
export type NodeCacheMetadata = z.infer<typeof NodeCacheMetadataSchema>;

export const PartialSubtreeRenderConfigSchema = z.object({
  /** Root node ID of the subtree to re-render. */
  subtreeRootId: NodeIdSchema,
  /** When true, invalidate all cache entries within this subtree first. */
  invalidateSubtreeCache: z.boolean().default(false),
  /** Optional frame range within the subtree. null = full subtree. */
  frameRange: z
    .object({ start: FrameNumberSchema, end: FrameNumberSchema })
    .nullable()
    .default(null),
});
export type PartialSubtreeRenderConfig = z.infer<typeof PartialSubtreeRenderConfigSchema>;


// ═══════════════════════════════════════════════════════════════
// 10. Tree Traversal Utilities
// ═══════════════════════════════════════════════════════════════

/** Walks the tree depth-first from root, returning all nodes in order. */
export function flattenTree(
  nodes: Record<string, CompositionNode>,
  rootId: string,
): CompositionNode[] {
  const result: CompositionNode[] = [];
  const stack: string[] = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    const node = nodes[id];
    if (!node) continue;
    result.push(node);
    for (let i = node.childrenIds.length - 1; i >= 0; i--) {
      stack.push(node.childrenIds[i]);
    }
  }
  return result;
}

/** Returns only nodes of a specific type. */
export function findNodesByType<T extends CompositionNode['type']>(
  nodes: Record<string, CompositionNode>,
  rootId: string,
  type: T,
): Array<Extract<CompositionNode, { type: T }>> {
  return flattenTree(nodes, rootId).filter(
    (n): n is Extract<CompositionNode, { type: T }> => n.type === type,
  );
}

/** Finds the first ancestor of a node matching the given predicate. */
export function findAncestor(
  nodes: Record<string, CompositionNode>,
  nodeId: string,
  predicate: (node: CompositionNode) => boolean,
): CompositionNode | null {
  let current = nodes[nodeId];
  while (current) {
    if (predicate(current)) return current;
    if (!current.parentId) return null;
    current = nodes[current.parentId];
  }
  return null;
}

/** Extracts a subtree rooted at the given nodeId. Returns a new nodes map. */
export function extractSubtree(
  nodes: Record<string, CompositionNode>,
  rootId: string,
): Record<string, CompositionNode> {
  const subtree: Record<string, CompositionNode> = {};
  const root = nodes[rootId];
  if (!root) return subtree;

  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const node = nodes[id];
    if (!node) continue;
    subtree[id] = node;
    queue.push(...node.childrenIds);
  }
  return subtree;
}

/** Counts total nodes in the tree. */
export function countNodes(
  nodes: Record<string, CompositionNode>,
  rootId: string,
): number {
  let count = 0;
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (nodes[id]) {
      count++;
      stack.push(...nodes[id].childrenIds);
    }
  }
  return count;
}


// ═══════════════════════════════════════════════════════════════
// 11. Composition Validation Utilities
// ═══════════════════════════════════════════════════════════════

export interface ValidationError {
  path: string;
  message: string;
}

/** Validates that the composition tree is well-formed. */
export function validateCompositionTree(
  nodes: Record<string, CompositionNode>,
  rootId: string,
): ValidationError[] {
  const errors: ValidationError[] = [];

  // Root must exist
  if (!nodes[rootId]) {
    errors.push({ path: 'rootNodeId', message: `rootNodeId "${rootId}" not found in nodes map` });
    return errors;
  }

  // Root must have null parentId
  if (nodes[rootId].parentId !== null) {
    errors.push({ path: `${rootId}.parentId`, message: 'root node must have null parentId' });
  }

  const visited = new Set<string>();

  // Walk tree checking all references
  const walk = (nodeId: string, ancestors: Set<string>) => {
    if (visited.has(nodeId)) {
      errors.push({ path: nodeId, message: 'duplicate traversal (possible cycle)' });
      return;
    }
    if (ancestors.has(nodeId)) {
      errors.push({ path: nodeId, message: 'cycle detected' });
      return;
    }

    const node = nodes[nodeId];
    if (!node) {
      errors.push({ path: nodeId, message: `referenced node "${nodeId}" does not exist` });
      return;
    }

    visited.add(nodeId);
    const newAncestors = new Set(ancestors);
    newAncestors.add(nodeId);

    for (const childId of node.childrenIds) {
      const child = nodes[childId];
      if (child && child.parentId !== nodeId) {
        errors.push({
          path: `${childId}.parentId`,
          message: `child "${childId}" has parentId "${child?.parentId}" but is listed under "${nodeId}"`,
        });
      }
      walk(childId, newAncestors);
    }
  };

  walk(rootId, new Set());

  // Check for orphaned nodes (not reachable from root)
  for (const [id] of Object.entries(nodes)) {
    if (!visited.has(id)) {
      errors.push({ path: id, message: 'orphaned node (not reachable from root)' });
    }
  }

  return errors;
}


// ═══════════════════════════════════════════════════════════════
// 12. Render Fingerprint (deterministic cache key)
// ═══════════════════════════════════════════════════════════════

/** Simple string hash for consistency (not cryptographic). */
function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36).padStart(8, '0');
}

/** Computes the deterministic render fingerprint for a single node. */
export function computeNodeFingerprint(
  node: CompositionNode,
  nodes: Record<string, CompositionNode>,
): string {
  const childrenFingerprints = node.childrenIds
    .map((childId) => {
      const child = nodes[childId];
      return child ? computeNodeFingerprint(child, nodes) : '';
    })
    .join(',');

  // All properties that affect visual output
  const nodePayload: Record<string, unknown> = {
    type: node.type,
    visibility: node.visibility,
    blendMode: 'blendMode' in node ? node.blendMode : undefined,
    lockState: node.lockState,
  };

  // Type-specific data
  switch (node.type) {
    case 'effect':
      nodePayload.effectConfig = node.effectConfig;
      nodePayload.enabled = node.enabled;
      break;
    case 'mask':
      nodePayload.maskConfig = node.maskConfig;
      break;
    case 'video':
      nodePayload.assetUrl = node.assetUrl;
      nodePayload.trimStart = node.trimStart;
      nodePayload.trimDuration = node.trimDuration;
      nodePayload.playbackSpeed = node.playbackSpeed;
      break;
    case 'image':
      nodePayload.assetUrl = node.assetUrl;
      break;
    case 'text':
      nodePayload.text = node.text;
      nodePayload.fontFamily = node.fontFamily;
      nodePayload.fontSize = node.fontSize;
      nodePayload.color = node.color;
      break;
    case 'shape':
      nodePayload.fill = node.fill;
      nodePayload.stroke = node.stroke;
      nodePayload.strokeWidth = node.strokeWidth;
      nodePayload.shapeType = node.shapeType;
      break;
    case 'audio':
      nodePayload.assetUrl = node.assetUrl;
      nodePayload.trimStart = node.trimStart;
      nodePayload.trimDuration = node.trimDuration;
      break;
    default:
      break;
  }

  // Include transform for visual nodes
  if ('transform' in node) {
    nodePayload.transform = node.transform;
  }

  const serialized = JSON.stringify(nodePayload, Object.keys(nodePayload).sort());
  const hash = simpleHash(serialized + childrenFingerprints);
  return hash;
}

/** Computes the full composition graph hash (all nodes, deterministic). */
export function computeGraphHash(
  nodes: Record<string, CompositionNode>,
  rootId: string,
): string {
  const allFingerprints = flattenTree(nodes, rootId)
    .map((n) => `${n.id}:${computeNodeFingerprint(n, nodes)}`)
    .sort()
    .join('|');
  return simpleHash(allFingerprints);
}

/** Builds a complete RenderFingerprint for a composition. */
export function buildRenderFingerprint(
  nodes: Record<string, CompositionNode>,
  rootId: string,
  duration: { start: number; end: number },
): RenderFingerprint {
  return {
    nodeHash: computeNodeFingerprint(nodes[rootId], nodes),
    graphHash: computeGraphHash(nodes, rootId),
    frameRange: duration as { start: never; end: never },
  };
}


// ═══════════════════════════════════════════════════════════════
// 13. Remotion Mapping Example
// ═══════════════════════════════════════════════════════════════
//
// The composition tree maps to Remotion's React tree as follows:
//
//   SceneComposition
//    └── bounds → <Composition id="scene" width={bounds.width} height={bounds.height} fps={30} durationInFrames={...} />
//         └── rootNode → <Group> (or <AbsoluteFill>)
//              ├── VideoNode      → <Video src={assetUrl} startFrom={trimStart} endAt={trimStart + trimDuration} />
//              ├── ImageNode      → <Img src={assetUrl} style={{ transform: ..., opacity: ... }} />
//              ├── TextNode       → <span style={{ fontFamily, fontSize, color }}>{text}</span>
//              ├── ShapeNode      → <div style={{ width, height, backgroundColor: fill, borderRadius }} />
//              ├── GroupNode      → <div style={{ display: 'flex' }}> {children} </div>
//              ├── MaskNode       → <Composition> with compositing: mask
//              └── EffectNode     → wrapped via <Sequence> with CSS filter or <TransitionSeries>
//
// Transform mapping:
//   position  → transform: translate(position.x, position.y)
//   scale     → transform: scale(scale.x, scale.y)
//   rotation  → transform: rotate(rotation + 'deg')
//   opacity   → style: { opacity }
//   anchor    → transformOrigin: anchorPoint.x * 100 + '%' + anchorPoint.y * 100 + '%'
//   skew      → transform: skew(skew.x + 'deg', skew.y + 'deg')
//   crop      → clip-path: inset(crop.top + 'px' + crop.right + 'px' + ...)
//
// Animation mapping:
//   AnimationTrack.property = "transform.position.x"
//     → useCurrentFrame() inside <Sequence>
//     → interpolate(keyframes, frame) → produces animated value at current frame
//     → applied via style={{ transform: `translateX(${animatedX}px)` }}
//
// EffectNode mapping:
//   blur       → style={{ filter: `blur(${radius}px)` }} on parent
//   brightness → style={{ filter: `brightness(${1 + amount})` }}
//   dropShadow → style={{ filter: `drop-shadow(...)` }}
//   chromaKey  → <Img> with compositing: chroma-key via <Video> manual pixel processing
//   custom     → <Img> with canvas-based shader pass
//
// See: ../../../../apps/render/ for the actual Remotion composition components.

export const REMOTION_COMPATIBILITY = {
  fps: 30,
  frameBasedTiming: true,
  supportsSequences: true,
  supportsSpring: true,
  interpolateViaRemotion: true,
} as const;


// ═══════════════════════════════════════════════════════════════
// 14. Composition Factory
// ═══════════════════════════════════════════════════════════════

/** Creates a minimal valid SceneComposition with a single GroupNode as root. */
export function createEmptyComposition(
  bounds: Partial<z.infer<typeof CompositionBoundsSchema>>,
  durationInFrames: number,
): SceneComposition {
  const compId = createNodeId();
  const rootId = createNodeId();

  const boundsParsed = CompositionBoundsSchema.parse({
    width: bounds.width ?? 1920,
    height: bounds.height ?? 1080,
    aspectRatio: bounds.aspectRatio ?? ((bounds.width ?? 1920) / (bounds.height ?? 1080)),
    safeArea: bounds.safeArea,
    responsiveLayoutHint: bounds.responsiveLayoutHint,
  });

  const rootNode: GroupNode = {
    type: 'group',
    id: rootId,
    parentId: null,
    childrenIds: [],
    transform: { position: { x: 0, y: 0 }, scale: { x: 1, y: 1 }, rotation: 0, opacity: 1, anchorPoint: { x: 0.5, y: 0.5 }, skew: { x: 0, y: 0 }, crop: null },
    animations: [],
    visibility: 'visible',
    lockState: 'editable',
    zIndex: 0,
    renderLayer: 'content',
    blendMode: 'normal',
    label: 'Root',
    flatten: false,
  };

  const nodes: Record<string, CompositionNode> = { [rootId]: rootNode };

  const fingerprint = buildRenderFingerprint(nodes, rootId, { start: 0, end: durationInFrames });

  return SceneCompositionSchema.parse({
    id: compId,
    rootNodeId: rootId,
    nodes,
    bounds: boundsParsed,
    durationInFrames,
    fingerprint,
    updatedAt: Date.now(),
  });
}
