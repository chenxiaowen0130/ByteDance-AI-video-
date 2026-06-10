/**
 * CRDT Engine — manages collaborative editing state for a single peer.
 *
 * Responsibilities:
 *  1. Generate locally-ordered operations with Lamport timestamps
 *  2. Apply remote operations in causal order
 *  3. Buffer out-of-order operations until dependencies are met
 *  4. Detect and notify about conflicts
 */

import type { SceneComposition } from 'shared';
import type { EditOperation, ApplyOperationResult } from '../types/operation-types';
import { applyEditOperation } from '../editing/edit-operation';
import type {
  ClientId,
  CollaborativeOp,
  PeerState,
} from './crdt-types';

export interface CRDTEngineConfig {
  clientId: ClientId;
  /** Called when a local operation is ready to broadcast */
  onBroadcast: (op: CollaborativeOp) => void;
  /** Called when the composition changes (local or remote) */
  onCompositionChange: (composition: SceneComposition, result: ApplyOperationResult) => void;
  /** Called when a conflict is detected */
  onConflict?: (local: CollaborativeOp, remote: CollaborativeOp, resolution: string) => void;
}

export class CRDTEngine {
  private peer: PeerState;
  private config: CRDTEngineConfig;
  private composition: SceneComposition;

  constructor(composition: SceneComposition, config: CRDTEngineConfig) {
    this.composition = composition;
    this.config = config;
    this.peer = {
      clientId: config.clientId,
      clock: 0,
      vectorClock: { [config.clientId]: 0 },
      pendingOps: [],
    };
  }

  /** Get the current peer state (for serialization). */
  getPeerState(): PeerState {
    return { ...this.peer, pendingOps: [...this.peer.pendingOps] };
  }

  /** Get the current composition. */
  getComposition(): SceneComposition {
    return this.composition;
  }

  /**
   * Apply a local edit operation and prepare it for broadcast.
   * This is the primary API for local edits.
   */
  applyLocal(operation: EditOperation): CollaborativeOp {
    // Increment local clock
    this.peer.clock++;
    this.peer.vectorClock[this.peer.clientId] = this.peer.clock;

    const collaborativeOp: CollaborativeOp = {
      id: {
        clientId: this.peer.clientId,
        clock: this.peer.clock,
      },
      operation,
      dependencies: { ...this.peer.vectorClock },
      timestamp: Date.now(),
    };

    // Apply locally
    const result = applyEditOperation(this.composition, operation);
    this.composition = result.composition;
    this.config.onCompositionChange(this.composition, result);

    // Broadcast
    this.config.onBroadcast(collaborativeOp);

    return collaborativeOp;
  }

  /**
   * Receive and apply a remote operation.
   * If dependencies are not met, buffer it for later.
   */
  receiveRemote(remoteOp: CollaborativeOp): 'applied' | 'buffered' | 'duplicate' {
    // Deduplicate: already seen this exact operation
    const seen = this.peer.vectorClock[remoteOp.id.clientId] ?? 0;
    if (seen >= remoteOp.id.clock) {
      return 'duplicate';
    }

    // Check if all dependencies are met
    if (!this.dependenciesMet(remoteOp)) {
      this.peer.pendingOps.push(remoteOp);
      // Sort pending ops by Lamport clock for deterministic ordering
      this.peer.pendingOps.sort((a, b) => {
        if (a.id.clientId === b.id.clientId) return a.id.clock - b.id.clock;
        return (a.dependencies[a.id.clientId] ?? 0) - (b.dependencies[b.id.clientId] ?? 0);
      });
      return 'buffered';
    }

    this.applyRemote(remoteOp);

    // Process any pending ops that are now unblocked
    this.drainPending();

    return 'applied';
  }

  /**
   * Merge a batch of remote operations (e.g., on session join).
   */
  receiveRemoteBatch(ops: CollaborativeOp[]): void {
    // Sort by causal order
    const sorted = [...ops].sort((a, b) => {
      const aClock = a.id.clock;
      const bClock = b.id.clock;
      if (a.id.clientId === b.id.clientId) return aClock - bClock;
      return aClock - bClock;
    });

    for (const op of sorted) {
      this.receiveRemote(op);
    }
  }

  private applyRemote(remoteOp: CollaborativeOp): void {
    const result = applyEditOperation(this.composition, remoteOp.operation);

    if (result.status === 'error') {
      this.config.onConflict?.(
        remoteOp,
        remoteOp,
        `Remote operation failed: ${result.error}. Operation skipped.`,
      );
      // Update vector clock even for failed ops to prevent re-processing
      this.updateVectorClock(remoteOp);
      return;
    }

    this.composition = result.composition;
    this.updateVectorClock(remoteOp);
    this.config.onCompositionChange(this.composition, result);
  }

  private drainPending(): void {
    let applied: boolean;
    do {
      applied = false;
      const remaining: CollaborativeOp[] = [];

      for (const op of this.peer.pendingOps) {
        if (this.dependenciesMet(op)) {
          this.applyRemote(op);
          applied = true;
        } else {
          remaining.push(op);
        }
      }

      this.peer.pendingOps = remaining;
    } while (applied && this.peer.pendingOps.length > 0);
  }

  private dependenciesMet(op: CollaborativeOp): boolean {
    for (const [clientId, requiredClock] of Object.entries(op.dependencies)) {
      const localClock = this.peer.vectorClock[clientId] ?? 0;
      if (localClock < requiredClock) return false;
    }
    return true;
  }

  private updateVectorClock(op: CollaborativeOp): void {
    const current = this.peer.vectorClock[op.id.clientId] ?? 0;
    if (op.id.clock > current) {
      this.peer.vectorClock[op.id.clientId] = op.id.clock;
    }
  }
}
