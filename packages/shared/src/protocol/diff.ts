import { z } from 'zod';
import { SceneIdSchema, VersionIdSchema } from './id';
import { FrameNumberSchema } from './time';

// ── Diff type ────────────────────────────────────────────────

export const DiffTypeSchema = z.enum(['added', 'removed', 'modified', 'unchanged']);
export type DiffType = z.infer<typeof DiffTypeSchema>;

/** Dot-notation path to a scene property, e.g. "cameraMotion.type" or "promptText". */
export const ScenePropertyPathSchema = z.string();
export type ScenePropertyPath = z.infer<typeof ScenePropertyPathSchema>;

// ── Diff entry ───────────────────────────────────────────────

export const SceneDiffEntrySchema = z.object({
  propertyPath: ScenePropertyPathSchema,
  diffType: DiffTypeSchema,
  /** value is unknown because scene properties can be strings, numbers, objects, etc. */
  oldValue: z.unknown(),
  newValue: z.unknown(),
});
export type SceneDiffEntry = z.infer<typeof SceneDiffEntrySchema>;

// ── SceneDiff ────────────────────────────────────────────────
// Produced when comparing two SceneVersions of the same scene.
// The render engine uses SceneDiff to decide whether a partial
// re-render is possible.

export const SceneDiffSchema = z.object({
  sceneId: SceneIdSchema,
  /** The version being diffed FROM. */
  baseVersionId: VersionIdSchema,
  /** The version being diffed TO. */
  targetVersionId: VersionIdSchema,

  /** List of individual property changes. */
  entries: z.array(SceneDiffEntrySchema),

  /** The frame range that is affected by these changes. */
  affectedFrameRange: z.object({
    start: FrameNumberSchema,
    end: FrameNumberSchema,
  }),

  /** When true the engine can re-render only the affected range instead of the full scene. */
  canPartialRender: z.boolean(),

  /** Total number of property changes. */
  changeCount: z.number().int().nonnegative(),

  /** Whether any of the changes affect visual output (pixels). */
  hasVisualChange: z.boolean(),

  /** Whether any of the changes affect text/transcript. */
  hasTextChange: z.boolean(),
});
export type SceneDiff = z.infer<typeof SceneDiffSchema>;
