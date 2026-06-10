import { z } from 'zod';

// ── Workflow ID ──────────────────────────────────────────────

export const WorkflowIdSchema = z.string().uuid();
export type WorkflowId = z.infer<typeof WorkflowIdSchema>;

export const NodeInstanceIdSchema = z.string().uuid();
export type NodeInstanceId = z.infer<typeof NodeInstanceIdSchema>;

// ── Workflow Status ──────────────────────────────────────────

export const WorkflowStatusSchema = z.enum([
  'pending',
  'running',
  'paused',
  'completed',
  'failed',
]);
export type WorkflowStatus = z.infer<typeof WorkflowStatusSchema>;

export const NodeStatusSchema = z.enum([
  'idle',
  'running',
  'completed',
  'failed',
  'skipped',
]);
export type NodeStatus = z.infer<typeof NodeStatusSchema>;

// ── User Input ───────────────────────────────────────────────

export const UserInputSchema = z.object({
  prompt: z.string().min(1).max(5000),
  sceneCount: z.number().int().min(1).max(20).default(5),
  durationTarget: z.number().int().positive().default(15),
  stylePreset: z.string().default('cinematic'),
  productCategory: z.string().default('generic'),
  tone: z.string().default('professional'),
  targetAudience: z.string().default('general'),
});
export type UserInput = z.infer<typeof UserInputSchema>;

// ── Generated Artifacts ──────────────────────────────────────

export const GeneratedScriptSchema = z.object({
  title: z.string(),
  hook: z.string(),
  body: z.string(),
  callToAction: z.string(),
  estimatedDuration: z.number().positive(),
  tone: z.string(),
});
export type GeneratedScript = z.infer<typeof GeneratedScriptSchema>;

export const CompositionPlanSchema = z.object({
  sceneIndex: z.number().int().nonnegative(),
  compositionDescription: z.string(),
  nodeCount: z.number().int().positive(),
  suggestedBounds: z.object({
    width: z.number().int().positive().default(1920),
    height: z.number().int().positive().default(1080),
  }),
});
export type CompositionPlan = z.infer<typeof CompositionPlanSchema>;
