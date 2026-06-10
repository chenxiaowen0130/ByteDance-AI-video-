/**
 * Trace writer for the worker process.
 * Mirrors apps/server/src/lib/trace.ts — writes execution spans to the
 * job_traces table via the shared db package.
 */

import { db, jobTraces } from 'db';
import { randomUUID } from 'crypto';

type TraceStatus = 'started' | 'completed' | 'failed';

interface TraceOptions {
  inputJson?: string;
  outputJson?: string;
  errorMessage?: string;
  latencyMs?: number;
}

export async function writeTrace(
  jobId: string,
  step: string,
  status: TraceStatus,
  opts: TraceOptions = {},
): Promise<void> {
  try {
    await db.insert(jobTraces).values({
      id: randomUUID(),
      jobId,
      step,
      status,
      inputJson: opts.inputJson ?? null,
      outputJson: opts.outputJson ?? null,
      errorMessage: opts.errorMessage ?? null,
      latencyMs: opts.latencyMs ?? null,
      createdAt: Date.now(),
    });
  } catch (err) {
    // Traces are best-effort — never let a write failure bubble up
    console.error('[worker:trace] write failed:', err instanceof Error ? err.message : err);
  }
}
