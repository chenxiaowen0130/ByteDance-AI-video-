import { z } from 'zod';
import { AssetIdSchema, SceneIdSchema } from './id';
import { FrameNumberSchema, DurationInFramesSchema } from './time';

// ── Screen geometry ──────────────────────────────────────────

export const Position2DSchema = z.object({
  /** Normalized X coordinate (0 = left, 1 = right edge). */
  x: z.number().min(0).max(1),
  /** Normalized Y coordinate (0 = top, 1 = bottom edge). */
  y: z.number().min(0).max(1),
});
export type Position2D = z.infer<typeof Position2DSchema>;

export const Size2DSchema = z.object({
  /** Normalized width (0-1 as fraction of viewport). */
  width: z.number().min(0).max(1),
  /** Normalized height (0-1 as fraction of viewport). */
  height: z.number().min(0).max(1),
});
export type Size2D = z.infer<typeof Size2DSchema>;

// ── Asset type ───────────────────────────────────────────────

export const AssetTypeSchema = z.enum([
  'video',
  'image',
  'text',
  'shape',
  'lottie',
  'solid',
]);
export type AssetType = z.infer<typeof AssetTypeSchema>;

// ── Animation keyframe ───────────────────────────────────────

export const KeyframeSchema = z.object({
  frame: FrameNumberSchema,
  properties: z.object({
    x: z.number().optional(),
    y: z.number().optional(),
    scale: z.number().positive().optional(),
    rotation: z.number().optional(),
    opacity: z.number().min(0).max(1).optional(),
  }),
});
export type Keyframe = z.infer<typeof KeyframeSchema>;

// ── SceneAssetBinding ────────────────────────────────────────

export const SceneAssetBindingSchema = z.object({
  id: AssetIdSchema,
  sceneId: SceneIdSchema,

  assetType: AssetTypeSchema,
  /** URL or data-URI of the asset. */
  assetUrl: z.string(),

  // ── Timeline placement within the scene ──────────────────
  startFrame: FrameNumberSchema,
  durationInFrames: DurationInFramesSchema,

  // ── Visual ───────────────────────────────────────────────
  /** Z-layer index (higher = in front). */
  layer: z.number().int().min(0).default(0),
  opacity: z.number().min(0).max(1).default(1),
  position: Position2DSchema,
  size: Size2DSchema,

  // ── Animation ────────────────────────────────────────────
  keyframes: z.array(KeyframeSchema).default([]),
});
export type SceneAssetBinding = z.infer<typeof SceneAssetBindingSchema>;
