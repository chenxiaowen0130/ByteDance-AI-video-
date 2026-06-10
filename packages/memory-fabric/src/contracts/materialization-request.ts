import type { SourceKind } from './refs';

/**
 * MaterializationRequest — describes what data is needed and which
 * sources are acceptable for resolving it.
 */
export interface MaterializationRequest {
  /** Stable key identifying the data to materialize. */
  readonly targetKey: string;

  /**
   * Ordered list of acceptable source kinds.
   * The resolver SHOULD try sources in this order.
   * Default: ['cache', 'snapshot', 'replay', 'source']
   */
  readonly acceptableSources?: readonly SourceKind[];

  /**
   * Consistency requirement for the materialized data.
   *  - 'strong':    must return the latest committed value
   *  - 'eventual':  may return a slightly stale value
   *  - 'read-your-writes': must reflect this caller's prior writes
   */
  readonly consistency?: 'strong' | 'eventual' | 'read-your-writes';

  /**
   * Optional freshness requirement in milliseconds.
   * Data older than this is considered stale.
   */
  readonly freshnessMs?: number;

  /**
   * Optional tenant or context key for multi-tenant isolation.
   */
  readonly tenantKey?: string;
}
