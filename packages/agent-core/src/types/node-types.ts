import { z } from 'zod';

// ── Node Output Schemas ──────────────────────────────────────

export const ScriptGenerationOutputSchema = z.object({
  title: z.string(),
  hook: z.string(),
  body: z.string(),
  callToAction: z.string(),
  estimatedDuration: z.number().positive(),
  tone: z.string(),
  scenes: z.array(z.object({
    index: z.number().int().nonnegative(),
    title: z.string(),
    description: z.string(),
    estimatedDurationFrames: z.number().int().positive(),
    keyVisual: z.string(),
  })),
});
export type ScriptGenerationOutput = z.infer<typeof ScriptGenerationOutputSchema>;

export const StoryboardGenerationOutputSchema = z.object({
  scenes: z.array(z.object({
    index: z.number().int().nonnegative(),
    title: z.string(),
    description: z.string(),
    durationInFrames: z.number().int().positive(),
    promptText: z.string(),
    cameraMotion: z.string(),
    transition: z.string(),
    narration: z.string().optional(),
  })),
});
export type StoryboardGenerationOutput = z.infer<typeof StoryboardGenerationOutputSchema>;

export const CompositionGenerationOutputSchema = z.object({
  compositions: z.array(z.object({
    sceneIndex: z.number().int().nonnegative(),
    nodeTree: z.string(),
    nodeCount: z.number().int().positive(),
  })),
});
export type CompositionGenerationOutput = z.infer<typeof CompositionGenerationOutputSchema>;

export const RenderPlanningOutputSchema = z.object({
  scenes: z.array(z.object({
    sceneIndex: z.number().int().nonnegative(),
    outputFormat: z.string(),
    quality: z.string(),
    cachePolicy: z.string(),
  })),
  estimatedTotalDurationFrames: z.number().int().positive(),
  renderFormat: z.string().optional(),
  resolution: z.string().optional(),
});
export type RenderPlanningOutput = z.infer<typeof RenderPlanningOutputSchema>;

export const RenderExecutionOutputSchema = z.object({
  outputPath: z.string(),
  renderDurationMs: z.number().positive(),
  success: z.boolean(),
});
export type RenderExecutionOutput = z.infer<typeof RenderExecutionOutputSchema>;

// ── Node Type Registry ───────────────────────────────────────

export const NODE_TYPES = [
  'scriptGeneration',
  'storyboardGeneration',
  'compositionGeneration',
  'renderPlanning',
  'renderExecution',
] as const;
export type NodeType = (typeof NODE_TYPES)[number];
