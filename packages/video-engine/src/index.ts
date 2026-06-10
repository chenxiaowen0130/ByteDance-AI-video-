// ═══════════════════════════════════════════════════════════════
// Video Engine v1
// ═══════════════════════════════════════════════════════════════
// Remotion-based render runtime.
// Takes a SceneComposition (from shared/protocol) → Remotion React
// tree → renderMedia() → MP4 output.
// ═══════════════════════════════════════════════════════════════

// ── Render pipeline ──────────────────────────────────────────
export { CompositionFromScene } from './renderer/render-composition';
export { renderCompositionToVideo } from './renderer/remotion-renderer';
export { RenderNode } from './renderer/render-node';
export { RenderContextProvider, useRenderContext } from './renderer/render-context';

// ── Node renderers (public for custom composition usage) ──────
export { RenderGroupNode } from './renderer/render-group-node';
export { RenderVideoNode } from './renderer/render-video-node';
export { RenderImageNode } from './renderer/render-image-node';
export { RenderTextNode } from './renderer/render-text-node';
export { RenderShapeNode } from './renderer/render-shape-node';
export { RenderAudioNode } from './renderer/render-audio-node';
export { applyEffectsToStyle } from './renderer/render-effect-node';
export { RenderMaskNode } from './renderer/render-mask-node';

// ── Animation ────────────────────────────────────────────────
export { evaluateAnimationTrack, evaluateAllTracks, applyAnimation } from './runtime/animation-runtime';
export { useTrackValue, useAnimatedValues } from './renderer/render-animation';

// ── Transform ────────────────────────────────────────────────
export { computeAnimatedTransform, transformToAnimatedCSS } from './runtime/transform-runtime';

// ── Effects ──────────────────────────────────────────────────
export { effectToCSS, mergeEffectStyles } from './runtime/effect-runtime';

// ── Mask ─────────────────────────────────────────────────────
export { maskToStyle } from './runtime/mask-runtime';

// ── Fingerprint ──────────────────────────────────────────────
export { nodeFingerprint, graphFingerprint, verifyFingerprint } from './runtime/fingerprint-runtime';

// ── Cache ────────────────────────────────────────────────────
export { getCachedNodeFingerprint, getCachedGraphFingerprint, verifyAndRefreshCache } from './cache/fingerprint-cache';
export { renderCacheStore, renderCacheAsStore } from './cache/render-cache';

// ── Utils ────────────────────────────────────────────────────
export { transformToCSS, mergeStyles, absoluteFillStyle, layerStyle } from './utils/style-utils';
export { getRootNode, getChildNodes, getVisibleChildNodes, getEnabledEffects, validateCompositionForRender } from './utils/tree-utils';
export { boundsToRemotionParams } from './utils/remotion-utils';
export type { RemotionCompositionParams } from './utils/remotion-utils';
