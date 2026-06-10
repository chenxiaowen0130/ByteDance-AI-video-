# lifecycle-runtime

## What this package owns

- **Canonical lifecycle states:** `LifecycleState` — `initialized`, `running`, `freezing`, `frozen`, `thawing`, `recovering`, `failed`, `completed`, `terminated`
- **Checkpoint contracts:** `Checkpoint` with monotonic sequence, optional schema/causal/replay metadata
- **Freeze/Thaw contracts:** `FreezeRequest`, `ThawRequest` with checkpoint modes
- **Recovery contracts:** `RecoveryPlan` with strategies: `restart`, `resume-from-checkpoint`, `replay`, `manual`
- **State machine:** `canTransition` — validates transitions between lifecycle states
- **Pure validators:** state validation, checkpoint validation, freeze/thaw validation, recovery plan validation
- **Helpers:** `isTerminalState`, `requiresCheckpointForRecovery`

## What this package explicitly does NOT own

- Process control (signals, fork, exec)
- Actual checkpoint creation or storage
- Freeze/thaw execution
- Recovery orchestration
- Any I/O (network, filesystem, DB)

## Dependency rules

- **MUST NOT** depend on any app, server, worker, queue, DB, video-engine, agent-core, or job-processors packages
- **MUST NOT** depend on other substrate packages
- Only dependency: `typescript` (dev), `vitest` (dev)
- Zero runtime dependencies

## Example usage

```typescript
import {
  isTerminalState,
  canTransition,
  validateCheckpoint,
  validateFreezeRequest,
  validateRecoveryPlan,
  requiresCheckpointForRecovery,
} from 'lifecycle-runtime';

// Check state machine
if (canTransition('running', 'freezing')) {
  const freezeReq = { targetId: 'wf-1', reason: 'maintenance', checkpointMode: 'full' as const };
  if (validateFreezeRequest(freezeReq).ok) {
    // Proceed with freeze...
  }
}

// Recovery
const plan = {
  targetId: 'wf-1',
  failureState: 'failed' as const,
  strategy: 'resume-from-checkpoint' as const,
  checkpointId: 'ckpt-5',
  allowDataLoss: false,
};

if (validateRecoveryPlan(plan).ok && requiresCheckpointForRecovery(plan)) {
  console.log('Recovery plan valid — checkpoint required');
}
```

## Invariants

1. `completed` and `terminated` are terminal states — no transitions out.
2. `frozen → thawing` is the ONLY outbound transition from `frozen` (no direct `frozen → running`).
3. `canTransition` returns `false` for any invalid state values.
4. `resume-from-checkpoint` and `replay` strategies REQUIRE a `checkpointId`.
5. All validators are deterministic and stateless.

## Non-goals

- Process lifecycle management
- Health checking
- Leader election
- Distributed consensus
- Graceful shutdown implementation (defined in server/worker)
