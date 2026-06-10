import { z } from 'zod';

// ── Composition-specific branded IDs ─────────────────────────

export const NodeIdSchema = z.string().uuid().brand<'NodeId'>('NodeId');
export type NodeId = z.infer<typeof NodeIdSchema>;

export const EffectIdSchema = z.string().uuid().brand<'EffectId'>('EffectId');
export type EffectId = z.infer<typeof EffectIdSchema>;

export const AnimationIdSchema = z.string().uuid().brand<'AnimationId'>('AnimationId');
export type AnimationId = z.infer<typeof AnimationIdSchema>;

// ── Factories ────────────────────────────────────────────────

export function createNodeId(): NodeId {
  return NodeIdSchema.parse(crypto.randomUUID());
}

export function createEffectId(): EffectId {
  return EffectIdSchema.parse(crypto.randomUUID());
}

export function createAnimationId(): AnimationId {
  return AnimationIdSchema.parse(crypto.randomUUID());
}
