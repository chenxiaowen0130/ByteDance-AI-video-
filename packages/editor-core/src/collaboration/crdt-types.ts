/**
 * CRDT Types — foundational types for conflict-free collaborative editing.
 *
 * Uses a Lamport-clock-based CRDT approach where:
 *  - Each client has a unique ID and a monotonically increasing clock
 *  - Operations carry (clientId, clock) for causal ordering
 *  - The EditOperation set is designed to be commutative (applying A then B
 *    produces the same result as B then A for independent nodes)
 */

import type { EditOperation } from '../types/operation-types';

/** Unique client identifier (UUID or peer ID). */
export type ClientId = string;

/** Lamport logical clock — monotonically increasing integer per client. */
export type LamportClock = number;

/** Globally unique operation identifier. */
export interface OperationId {
  clientId: ClientId;
  clock: LamportClock;
}

/** A collaborative operation with causal ordering metadata. */
export interface CollaborativeOp {
  /** Globally unique operation ID for deduplication and ordering. */
  id: OperationId;
  /** The actual edit operation to apply. */
  operation: EditOperation;
  /** Lamport clocks this operation has seen (vector clock for causality). */
  dependencies: Record<ClientId, LamportClock>;
  /** When this operation was created (wall clock, for display only). */
  timestamp: number;
}

/** State of a collaboration peer. */
export interface PeerState {
  clientId: ClientId;
  clock: LamportClock;
  /** Vector clock representing all known operations. */
  vectorClock: Record<ClientId, LamportClock>;
  /** Operations queued for application (received but dependencies not met). */
  pendingOps: CollaborativeOp[];
}

/** Collaboration session metadata. */
export interface SessionInfo {
  sessionId: string;
  compositionId: string;
  clients: ClientId[];
  startedAt: number;
  lastActivityAt: number;
}
