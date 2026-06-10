import { z } from 'zod';

// ── Playhead ─────────────────────────────────────────────────

export const PlayheadStateSchema = z.object({
  currentFrame: z.number().int().nonnegative().default(0),
  isPlaying: z.boolean().default(false),
  playbackSpeed: z.number().positive().default(1),
});
export type PlayheadState = z.infer<typeof PlayheadStateSchema>;

// ── Selection ────────────────────────────────────────────────

export const SelectionTypeSchema = z.enum(['none', 'single', 'range', 'multiple']);
export type SelectionType = z.infer<typeof SelectionTypeSchema>;

export const SelectionStateSchema = z.object({
  type: SelectionTypeSchema.default('none'),
  selectedNodeIds: z.array(z.string()).default([]),
  selectedClipIds: z.array(z.string()).default([]),
  frameRange: z
    .object({ start: z.number(), end: z.number() })
    .nullable()
    .default(null),
});
export type SelectionState = z.infer<typeof SelectionStateSchema>;

// ── Viewport ─────────────────────────────────────────────────

export const ViewportStateSchema = z.object({
  zoom: z.number().positive().default(1),
  scrollX: z.number().default(0),
  scrollY: z.number().default(0),
  visibleFrameRange: z
    .object({ start: z.number(), end: z.number() })
    .nullable()
    .default(null),
});
export type ViewportState = z.infer<typeof ViewportStateSchema>;

// ── Snap ─────────────────────────────────────────────────────

export const SnapGuideSchema = z.object({
  frame: z.number().int().nonnegative(),
  label: z.string().default(''),
});
export type SnapGuide = z.infer<typeof SnapGuideSchema>;

// ── Track visibility ─────────────────────────────────────────

export const TrackVisibilitySchema = z.object({
  isVisible: z.boolean().default(true),
  isLocked: z.boolean().default(false),
  isSolo: z.boolean().default(false),
});
export type TrackVisibility = z.infer<typeof TrackVisibilitySchema>;
