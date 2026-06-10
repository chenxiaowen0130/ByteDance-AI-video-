import type { SourceKind } from './refs';

/**
 * ResolutionPolicy — defines the ordered source preference and
 * fallback rules for materializing data.
 */
export interface ResolutionPolicy {
  /**
   * Ordered source preference.
   * The resolver MUST try sources in this order.
   * Default: ['cache', 'snapshot', 'replay', 'source']
   */
  readonly sourcePreference: readonly SourceKind[];

  /**
   * Whether stale (expired TTL) cache/snapshot data is acceptable.
   * When true, the resolver may return stale data rather than
   * falling through to the next source.
   */
  readonly allowStale: boolean;

  /**
   * Whether fallback to the next source is allowed when a source
   * returns a miss or fails.
   * When true, the resolver proceeds to the next source in the
   * preference order. When false, it stops and reports failure.
   */
  readonly allowFallback: boolean;
}

/**
 * Default resolution policy: cache → snapshot → replay → source,
 * stale data NOT allowed, fallback IS allowed.
 */
export const RESOLUTION_POLICY_DEFAULT: ResolutionPolicy = {
  sourcePreference: ['cache', 'snapshot', 'replay', 'source'],
  allowStale: false,
  allowFallback: true,
};
