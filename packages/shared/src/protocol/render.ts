import { z } from 'zod';
import {
  RenderIdSchema,
  SceneIdSchema,
  VersionIdSchema,
  StoryboardIdSchema,
} from './id';
import { FrameRangeSchema, TimestampMsSchema } from './time';

// ── Output ───────────────────────────────────────────────────

export const OutputFormatSchema = z.enum(['mp4', 'webm', 'gif', 'pngSequence']);
export type OutputFormat = z.infer<typeof OutputFormatSchema>;

export const RenderQualitySchema = z.enum(['draft', 'preview', 'production']);
export type RenderQuality = z.infer<typeof RenderQualitySchema>;

// ── Cache policy ─────────────────────────────────────────────

export const CachePolicySchema = z.enum(['useCache', 'forceRender', 'invalidateCache']);
export type CachePolicy = z.infer<typeof CachePolicySchema>;

// ── PartialRenderConfig ──────────────────────────────────────
// Describes which subset of the storyboard to re-render.

export const PartialRenderConfigSchema = z
  .object({
    /** Specific scenes to include in this render. */
    sceneIds: z.array(SceneIdSchema),
    /** Optional sub-frame-range within each scene. */
    frameRange: FrameRangeSchema.nullable().default(null),
    /** When true the existing cache entries for those scenes are discarded first. */
    invalidateCache: z.boolean().default(false),
  })
  .refine((c: { sceneIds: string[] }) => c.sceneIds.length > 0, {
    message: 'at least one sceneId is required for partial render',
  });
export type PartialRenderConfig = z.infer<typeof PartialRenderConfigSchema>;

// ── RenderInstruction ────────────────────────────────────────
// The complete description of what the render engine should produce.

export const RenderInstructionSchema = z.object({
  id: RenderIdSchema,
  storyboardId: StoryboardIdSchema,

  /** Which scenes to render. When empty ALL scenes are rendered. */
  sceneIds: z.array(SceneIdSchema).default([]),

  outputFormat: OutputFormatSchema.default('mp4'),
  quality: RenderQualitySchema.default('preview'),

  /** When non-null only the specified scenes/range are rendered. */
  partialRender: PartialRenderConfigSchema.nullable().default(null),

  cachePolicy: CachePolicySchema.default('useCache'),

  /** Optional webhook called when rendering completes. */
  webhookUrl: z.string().url().nullable().default(null),

  /** Overrides the seed for deterministic renders. */
  seedOverride: z.number().int().nullable().default(null),

  createdAt: TimestampMsSchema,
});
export type RenderInstruction = z.infer<typeof RenderInstructionSchema>;

// ── RenderCacheMetadata ──────────────────────────────────────
// Tracks what has already been rendered so the engine can skip
// unchanged scenes (partial render / deterministic cache).

export const RenderCacheMetadataSchema = z.object({
  renderId: RenderIdSchema,
  sceneId: SceneIdSchema,
  versionId: VersionIdSchema,

  /**
   * Deterministic cache key: a hash derived from:
   *  - scene version id
   *  - prompt text
   *  - asset URLs
   *  - camera motion
   *  - seed
   * Two renders with the same cache key MUST produce identical output.
   */
  cacheKey: z.string().min(1),

  /** URL to the cached rendered asset (video segment, frame sequence, etc.). */
  cachedAssetUrl: z.string(),

  createdAt: TimestampMsSchema,
  expiresAt: TimestampMsSchema,

  /** How long the actual render took (wall-clock ms). */
  renderDurationMs: z.number().int().positive(),

  outputFormat: OutputFormatSchema,
  quality: RenderQualitySchema,

  /** Which scene version snapshot was used for this cache entry. */
  sceneVersionNumber: z.number().int().positive(),
});
export type RenderCacheMetadata = z.infer<typeof RenderCacheMetadataSchema>;
