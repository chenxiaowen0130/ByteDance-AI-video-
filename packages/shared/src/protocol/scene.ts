import { z } from 'zod';
import {
  SceneIdSchema,
  VersionIdSchema,
  AssetIdSchema,
} from './id';
import { FrameNumberSchema, DurationInFramesSchema, TimestampMsSchema } from './time';
import { CreativeStateSchema } from './creative';

// ── CameraMotion ─────────────────────────────────────────────

export const CameraMotionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('static'),
  }),
  z.object({
    type: z.literal('pan'),
    direction: z.enum(['left', 'right', 'up', 'down']),
    speed: z.number().positive().describe('normalized speed 0-1'),
  }),
  z.object({
    type: z.literal('zoom'),
    startScale: z.number().positive().default(1),
    endScale: z.number().positive(),
  }),
  z.object({
    type: z.literal('track'),
    startX: z.number(),
    startY: z.number(),
    endX: z.number(),
    endY: z.number(),
  }),
]);
export type CameraMotion = z.infer<typeof CameraMotionSchema>;

// ── SceneTransition ──────────────────────────────────────────

export const SceneTransitionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('cut'),
    durationInFrames: z.literal(0).default(0),
  }),
  z.object({
    type: z.literal('fade'),
    durationInFrames: DurationInFramesSchema,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#000000'),
  }),
  z.object({
    type: z.literal('dissolve'),
    durationInFrames: DurationInFramesSchema,
  }),
  z.object({
    type: z.literal('wipe'),
    durationInFrames: DurationInFramesSchema,
    direction: z.enum(['left', 'right', 'up', 'down']),
  }),
  z.object({
    type: z.literal('slide'),
    durationInFrames: DurationInFramesSchema,
    direction: z.enum(['left', 'right', 'up', 'down']),
  }),
]);
export type SceneTransition = z.infer<typeof SceneTransitionSchema>;

// ── SceneVersion ─────────────────────────────────────────────

export const SceneVersionSchema = z.object({
  id: VersionIdSchema,
  sceneId: SceneIdSchema,
  versionNumber: z.number().int().positive(),
  /** JSON-serialized full scene snapshot at this version. */
  snapshot: z.string().min(1),
  generatedBy: z.string().min(1),
  prompt: z.string().min(1),
  createdAt: TimestampMsSchema,
  /** Links to the version this was regenerated from, or null for the first version. */
  parentVersionId: VersionIdSchema.nullable(),
  changeDescription: z.string().max(500),
});
export type SceneVersion = z.infer<typeof SceneVersionSchema>;

// ── StoryboardScene ──────────────────────────────────────────

export const StoryboardSceneSchema = z.object({
  id: SceneIdSchema,
  title: z.string().min(1).max(200),
  description: z.string().max(2000).default(''),

  // ── Timeline ────────────────────────────────────────────
  startFrame: FrameNumberSchema,
  durationInFrames: DurationInFramesSchema,

  // ── AI generation ───────────────────────────────────────
  promptText: z.string().min(1),
  negativePrompt: z.string().default(''),

  // ── Camera & transition ─────────────────────────────────
  cameraMotion: CameraMotionSchema,
  transition: SceneTransitionSchema.nullable().default({ type: 'cut', durationInFrames: 0 }),

  // ── Versioning ──────────────────────────────────────────
  currentVersionId: VersionIdSchema,
  versions: z.array(SceneVersionSchema),

  // ── Asset bindings (by ID) ──────────────────────────────
  assetBindingIds: z.array(AssetIdSchema).default([]),

  // ── Creative state embedded ─────────────────────────────
  creativeState: CreativeStateSchema,

  // ── Meta ────────────────────────────────────────────────
  seed: z.number().int().default(42),
  createdAt: TimestampMsSchema,
  updatedAt: TimestampMsSchema,
});
export type StoryboardScene = z.infer<typeof StoryboardSceneSchema>;

// ── Factory ──────────────────────────────────────────────────

export function createSceneVersionNumber(
  existingVersions: Array<{ versionNumber: number }>,
): number {
  if (existingVersions.length === 0) return 1;
  return Math.max(...existingVersions.map((v) => v.versionNumber)) + 1;
}
