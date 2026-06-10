/**
 * topology-runtime — Immutable topology contracts.
 *
 * Defines the foundational types for execution domains, placement intents,
 * shard keys, topology routing, and resource affinity. Everything here is
 * a pure contract — no scheduling, no network discovery, no cluster management.
 */

// ── Branded Types ────────────────────────────────────────────

declare const ExecutionDomainBrand: unique symbol;
/** Identifies a logical execution domain (local, worker, gpu, region, tenant, cluster, etc.) */
export type ExecutionDomain = string & { [ExecutionDomainBrand]: true };

declare const ShardKeyBrand: unique symbol;
/** Stable partition key for sharded routing. */
export type ShardKey = string & { [ShardKeyBrand]: true };
