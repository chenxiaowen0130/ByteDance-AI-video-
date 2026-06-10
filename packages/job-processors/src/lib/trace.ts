/**
 * Shared database trace writer — used by all job processors.
 */

import { db, jobTraces } from 'db';

export async function writeTrace(
  jobId: string,
  step: string,
  status: 'started' | 'completed' | 'failed',
  details?: {
    inputJson?: string;
    outputJson?: string;
    errorMessage?: string;
    latencyMs?: number;
  },
): Promise<void> {
  const id = `trace-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(jobTraces).values({
    id,
    jobId,
    step,
    status,
    inputJson: details?.inputJson ?? null,
    outputJson: details?.outputJson ?? null,
    errorMessage: details?.errorMessage ?? null,
    latencyMs: details?.latencyMs ?? null,
    createdAt: Date.now(),
  } as never);
}
