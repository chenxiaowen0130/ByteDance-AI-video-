/**
 * memory-fabric — Immutable memory/materialization contracts.
 *
 * Defines branded references for snapshots, replays, caches, and canonical
 * sources. Everything here is a pure contract — no I/O, no data payloads,
 * no actual materialization.
 */

declare const SnapshotRefBrand: unique symbol;
/** Immutable snapshot material identifier. */
export type SnapshotRef = string & { [SnapshotRefBrand]: true };

declare const ReplayRefBrand: unique symbol;
/** Replay source identifier. */
export type ReplayRef = string & { [ReplayRefBrand]: true };

declare const CacheRefBrand: unique symbol;
/** Cached materialized data identifier. */
export type CacheRef = string & { [CacheRefBrand]: true };

declare const SourceRefBrand: unique symbol;
/** Canonical source identifier. */
export type SourceRef = string & { [SourceRefBrand]: true };

/** The kind of data source in the materialization chain. */
export const SOURCE_KINDS = ['cache', 'snapshot', 'replay', 'source'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
