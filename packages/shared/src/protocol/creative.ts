import { z } from 'zod';
import { SceneIdSchema, VersionIdSchema } from './id';
import { TimestampMsSchema } from './time';

/**
 * Tracks the AI's creative generation state for a single scene.
 * Each scene has one CreativeState that is updated every time the AI
 * generates or regenerates content.
 */
export const CreativeStateSchema = z.object({
  sceneId: SceneIdSchema,

  /** The AI model used for generation (e.g. 'stable-diffusion-3', 'gpt-4o'). */
  modelName: z.string().min(1),

  /** Integer seed for deterministic reproduction. */
  seed: z.number().int(),

  /** When this state was produced by a regeneration, points to the previous version. */
  parentVersionId: VersionIdSchema.nullable().default(null),

  /** Human-readable reason the regeneration was triggered. */
  regenerationReason: z.string().nullable().default(null),

  /** The prompt as entered by the user. */
  originalPrompt: z.string().min(1),

  /** The prompt after AI refinement (enriched with style, framing, etc.). */
  refinedPrompt: z.string().min(1),

  /** AI's confidence in the generation result (0 = low, 1 = high). */
  confidenceScore: z.number().min(0).max(1).default(0.5),

  /** Whether the user has approved this generation. */
  isUserApproved: z.boolean().default(false),

  /** Flag set by the editor or AI when the scene should be re-generated. */
  needsRegeneration: z.boolean().default(false),

  createdAt: TimestampMsSchema,
  updatedAt: TimestampMsSchema,
});
export type CreativeState = z.infer<typeof CreativeStateSchema>;
