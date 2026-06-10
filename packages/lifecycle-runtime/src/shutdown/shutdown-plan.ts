/**
 * ShutdownStep — a single ordered step in a shutdown plan.
 *
 * Each step has an explicit order (lower = earlier), a required flag,
 * and optional dependencies on other step IDs. Dependencies must complete
 * before this step can execute.
 *
 * This is a PURE contract — no I/O, no callbacks, no timers.
 */
export interface ShutdownStep {
  /** Unique identifier for this step. */
  readonly id: string;

  /**
   * Execution order. Steps are sorted by order ascending.
   * Steps with the same order may execute in any sequence
   * (parallel if the runtime supports it).
   */
  readonly order: number;

  /** Whether this step must succeed for shutdown to be considered successful. */
  readonly required: boolean;

  /**
   * Optional IDs of steps that must complete before this step can run.
   * The machine validates that all dependencies exist and are not cyclic.
   */
  readonly dependsOn?: readonly string[];
}

/**
 * ShutdownPlan — a declarative description of what must happen
 * during a graceful shutdown.
 *
 * This is a PURE contract. No executable operations, no process
 * control, no I/O — just the structural description.
 */
export interface ShutdownPlan {
  /** All steps in the shutdown sequence. */
  readonly steps: readonly ShutdownStep[];

  /**
   * When true, a failure in an optional step does not prevent
   * subsequent steps from executing. When false, any failure
   * (required or optional) halts shutdown immediately.
   */
  readonly continueOnOptionalFailure: boolean;
}
