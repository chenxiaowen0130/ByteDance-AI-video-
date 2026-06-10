export type { LifecycleState } from './contracts/lifecycle-state';
export { LIFECYCLE_STATES } from './contracts/lifecycle-state';
export type { Checkpoint } from './contracts/checkpoint';
export type { FreezeRequest, ThawRequest, CheckpointMode } from './contracts/freeze-thaw';
export { CHECKPOINT_MODES } from './contracts/freeze-thaw';
export type { RecoveryPlan, RecoveryStrategy } from './contracts/recovery-plan';
export { RECOVERY_STRATEGIES } from './contracts/recovery-plan';

export type { ValidationResult } from './validators/validation-result';
export { ok, fail } from './validators/validation-result';

export { isLifecycleState, isTerminalState, isActiveLifecycleState, isRecoverableLifecycleState, classifyLifecycleState, type LifecycleStateCategory } from './validators/lifecycle-state';
export { validateCheckpoint } from './validators/checkpoint';
export { validateFreezeRequest, validateThawRequest } from './validators/freeze-thaw';
export { validateRecoveryPlan, requiresCheckpointForRecovery } from './validators/recovery-plan';
export { canTransition } from './state-machine/transitions';

// ── Shutdown / Drain protocol ────────────────────────────────
export type { ShutdownStep, ShutdownPlan } from './shutdown/shutdown-plan';
export type { ShutdownState, ShutdownStepState, ShutdownStepResult, ShutdownTrace } from './shutdown/shutdown-state';
export { createShutdownTrace, validateShutdownPlan, validateShutdownTrace, getNextShutdownStep, recordShutdownStepResult, isShutdownComplete, isShutdownFailed } from './shutdown/shutdown-machine';
