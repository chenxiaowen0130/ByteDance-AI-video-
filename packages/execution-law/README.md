# execution-law

## What this package owns

- **Branded key types:** `CausalKey`, `ReplayToken`, `IdempotencyKey`
- **Execution contracts:** `ExecutionContract`, `RetryLaw`, `FairnessPolicy`
- **Pure validators:** retry law validation, execution contract validation, causal monotonicity checks, idempotency key validation, replay safety predicates
- **Default policies:** `RETRY_LAW_NONE`, `RETRY_LAW_DEFAULT`

## What this package explicitly does NOT own

- Scheduling or timer execution
- Actual retry loops with wall-clock delays
- Random jitter generation
- Queue implementation
- Workflow orchestration
- Any I/O (network, filesystem, DB)
- Runtime execution of any kind

## Dependency rules

- **MUST NOT** depend on any app, server, worker, queue, DB, video-engine, agent-core, or job-processors packages
- **MUST NOT** depend on `runtime-schema`
- Only dependency: `typescript` (dev), `vitest` (dev)
- Zero runtime dependencies

## Example usage

```typescript
import {
  createCausalKey,
  createIdempotencyKey,
  createReplayToken,
  validateExecutionContract,
  isReplaySafe,
  isCausalOrderMonotonic,
  RETRY_LAW_DEFAULT,
} from 'execution-law';

const contract = {
  causalKey: createCausalKey('batch-42'),
  idempotencyKey: createIdempotencyKey('op-7'),
  replayToken: createReplayToken('attempt-2'),
  maxAttempts: 3,
  retryLaw: RETRY_LAW_DEFAULT,
  fairnessPolicy: {
    priorityClass: 'high',
    tenantFairnessKey: 'tenant-1',
  },
};

const validation = validateExecutionContract(contract);
if (!validation.ok) {
  console.error('Invalid contract:', validation.errors);
}

if (isReplaySafe(contract)) {
  console.log('This execution is replay-safe');
}
```

## Invariants

1. Branded keys always have a three-character prefix (`ck_`, `rt_`, `ik_`) followed by a non-empty body.
2. `validateRetryLaw` and `validateExecutionContract` never throw — they return `ValidationResult`.
3. `createCausalKey`, `createReplayToken`, and `createIdempotencyKey` throw on empty input (construction-time invariant).
4. `isCausalOrderMonotonic` is a pure function: same inputs always produce same output.
5. All validators are deterministic and stateless.

## Non-goals

- Real scheduling algorithms
- Distributed consensus
- Clock synchronization
- Runtime metrics collection
- Any side-effectful execution
