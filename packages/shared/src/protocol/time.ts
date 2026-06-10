import { z } from 'zod';

// ── Frame-based timing ───────────────────────────────────────
// All temporal values are measured in frames at 30 FPS.
// This is directly compatible with Remotion's frame model.
// 1 frame = 1/30 second ≈ 33.33 ms

export const FPS = 30 as const;

/** 0-based frame position in the global timeline. */
export const FrameNumberSchema = z.number().int().min(0).brand<'FrameNumber'>('FrameNumber');
export type FrameNumber = z.infer<typeof FrameNumberSchema>;

/** Duration expressed as a count of frames. Must be >= 1. */
export const DurationInFramesSchema = z
  .number()
  .int()
  .positive()
  .brand<'DurationInFrames'>('DurationInFrames');
export type DurationInFrames = z.infer<typeof DurationInFramesSchema>;

/** Inclusive [start, end) frame range. End MUST be > start. */
export const FrameRangeSchema = z
  .object({
    start: FrameNumberSchema,
    end: FrameNumberSchema,
  })
  .refine((r: { start: number; end: number }) => r.end > r.start, {
    message: 'end frame must be greater than start frame',
  });
export type FrameRange = z.infer<typeof FrameRangeSchema>;

/** Absolute Unix-millisecond timestamp. */
export const TimestampMsSchema = z.number().int().positive().brand<'TimestampMs'>('TimestampMs');
export type TimestampMs = z.infer<typeof TimestampMsSchema>;

// ── Frame ↔ ms conversion ────────────────────────────────────

export function framesToMs(frames: number): number {
  return Math.round((frames / FPS) * 1000);
}

export function msToFrames(ms: number): number {
  return Math.round((ms / 1000) * FPS);
}

/** Total duration of a range in frames. */
export function rangeDuration(range: FrameRange): number {
  return range.end - range.start;
}

/** Whether a frame lies inside a range. */
export function isInRange(frame: FrameNumber, range: FrameRange): boolean {
  return frame >= range.start && frame < range.end;
}
