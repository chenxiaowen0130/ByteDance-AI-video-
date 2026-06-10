import { z } from 'zod';

// ── Branded IDs ──────────────────────────────────────────────
// Every entity gets a UUID-v4 identifier. The brand prevents
// accidental cross-type ID assignments at compile time.

export const SceneIdSchema = z.string().uuid().brand<'SceneId'>('SceneId');
export type SceneId = z.infer<typeof SceneIdSchema>;

export const AssetIdSchema = z.string().uuid().brand<'AssetId'>('AssetId');
export type AssetId = z.infer<typeof AssetIdSchema>;

export const TrackIdSchema = z.string().uuid().brand<'TrackId'>('TrackId');
export type TrackId = z.infer<typeof TrackIdSchema>;

export const ClipIdSchema = z.string().uuid().brand<'ClipId'>('ClipId');
export type ClipId = z.infer<typeof ClipIdSchema>;

export const VersionIdSchema = z.string().uuid().brand<'VersionId'>('VersionId');
export type VersionId = z.infer<typeof VersionIdSchema>;

export const RenderIdSchema = z.string().uuid().brand<'RenderId'>('RenderId');
export type RenderId = z.infer<typeof RenderIdSchema>;

export const StoryboardIdSchema = z.string().uuid().brand<'StoryboardId'>('StoryboardId');
export type StoryboardId = z.infer<typeof StoryboardIdSchema>;

// ── Factories ────────────────────────────────────────────────

export function createSceneId(): SceneId {
  return SceneIdSchema.parse(crypto.randomUUID());
}

export function createAssetId(): AssetId {
  return AssetIdSchema.parse(crypto.randomUUID());
}

export function createTrackId(): TrackId {
  return TrackIdSchema.parse(crypto.randomUUID());
}

export function createClipId(): ClipId {
  return ClipIdSchema.parse(crypto.randomUUID());
}

export function createVersionId(): VersionId {
  return VersionIdSchema.parse(crypto.randomUUID());
}

export function createRenderId(): RenderId {
  return RenderIdSchema.parse(crypto.randomUUID());
}

export function createStoryboardId(): StoryboardId {
  return StoryboardIdSchema.parse(crypto.randomUUID());
}
