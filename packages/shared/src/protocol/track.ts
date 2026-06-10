import { z } from 'zod';
import {
  TrackIdSchema,
  ClipIdSchema,
  SceneIdSchema,
  AssetIdSchema,
} from './id';
import { FrameNumberSchema, DurationInFramesSchema, FrameRangeSchema } from './time';
import { Position2DSchema } from './asset';

// ═══════════════════════════════════════════════════════════════
// TimelineTrack
// ═══════════════════════════════════════════════════════════════

export const TrackTypeSchema = z.enum(['video', 'audio', 'subtitle', 'overlay']);
export type TrackType = z.infer<typeof TrackTypeSchema>;

export const TimelineClipSchema = z.object({
  id: ClipIdSchema,
  trackId: TrackIdSchema,
  sceneId: SceneIdSchema,
  assetId: AssetIdSchema,

  startFrame: FrameNumberSchema,
  durationInFrames: DurationInFramesSchema,

  /** When non-null only this sub-range of the clip is rendered. */
  renderRange: FrameRangeSchema.nullable().default(null),
});
export type TimelineClip = z.infer<typeof TimelineClipSchema>;

export const TimelineTrackSchema = z.object({
  id: TrackIdSchema,
  name: z.string().min(1),
  type: TrackTypeSchema,
  isLocked: z.boolean().default(false),
  isVisible: z.boolean().default(true),
  clips: z.array(TimelineClipSchema),
});
export type TimelineTrack = z.infer<typeof TimelineTrackSchema>;

// ═══════════════════════════════════════════════════════════════
// SubtitleTrack
// ═══════════════════════════════════════════════════════════════

export const SubtitleStyleSchema = z.object({
  fontSize: z.number().int().positive().default(24),
  fontFamily: z.string().default('Arial'),
  /** Hex color (#RRGGBB). */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#FFFFFF'),
  /** Hex color with alpha (#RRGGBBAA). */
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{8}$/).default('#00000000'),
  alignment: z.enum(['left', 'center', 'right']).default('center'),
  /** Normalized position on screen. */
  position: Position2DSchema.default({ x: 0.5, y: 0.9 }),
});
export type SubtitleStyle = z.infer<typeof SubtitleStyleSchema>;

export const SubtitleSegmentSchema = z.object({
  id: ClipIdSchema,
  startFrame: FrameNumberSchema,
  durationInFrames: DurationInFramesSchema,
  text: z.string().min(1),
  style: SubtitleStyleSchema,
});
export type SubtitleSegment = z.infer<typeof SubtitleSegmentSchema>;

export const SubtitleTrackSchema = z.object({
  segments: z.array(SubtitleSegmentSchema),
});
export type SubtitleTrack = z.infer<typeof SubtitleTrackSchema>;

// ═══════════════════════════════════════════════════════════════
// AudioTrack
// ═══════════════════════════════════════════════════════════════

export const AudioClipTypeSchema = z.enum(['voiceover', 'backgroundMusic', 'soundEffect']);
export type AudioClipType = z.infer<typeof AudioClipTypeSchema>;

export const AudioClipSchema = z.object({
  id: ClipIdSchema,
  type: AudioClipTypeSchema,
  /** URL to the audio asset. */
  assetUrl: z.string(),

  startFrame: FrameNumberSchema,
  durationInFrames: DurationInFramesSchema,

  /** Normalized volume (0 = silent, 1 = full). */
  volume: z.number().min(0).max(1).default(1),
  /** Fade-in duration in frames. */
  fadeInFrames: DurationInFramesSchema.default(0),
  /** Fade-out duration in frames. */
  fadeOutFrames: DurationInFramesSchema.default(0),
});
export type AudioClip = z.infer<typeof AudioClipSchema>;

export const AudioTrackSchema = z.object({
  clips: z.array(AudioClipSchema),
});
export type AudioTrack = z.infer<typeof AudioTrackSchema>;
