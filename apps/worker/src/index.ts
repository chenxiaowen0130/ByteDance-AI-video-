/**
 * Background worker — processes jobs from the task queue.
 *
 * In development, runs with InMemoryAdapter (no Redis needed).
 * In production, connects to BullMQ via REDIS_URL.
 *
 * Start: tsx src/index.ts
 */

import { getQueueAdapter, setQueueAdapter, Queues, BullMQAdapter } from 'queue';
import {
  processScriptGen,
  processRender,
  processCompliance,
  processTTS,
} from './processors/index';

async function main() {
  const adapter = process.env.REDIS_URL
    ? new BullMQAdapter(process.env.REDIS_URL)
    : getQueueAdapter();

  if (process.env.REDIS_URL) {
    setQueueAdapter(adapter);
    console.log(`[Worker] Using BullMQ (Redis: ${process.env.REDIS_URL})`);
  } else {
    console.log('[Worker] Using InMemoryAdapter (development mode)');
  }

  // ── Register processors based on WORKER_TYPE ──────────────
  const workerType = process.env.WORKER_TYPE;

  if (workerType === 'render') {
    // Heavy render worker — low concurrency, isolated from light jobs
    adapter.register(
      Queues.RENDER_EXECUTION_HEAVY,
      (d: unknown) => processRender(d as Parameters<typeof processRender>[0]),
    );
    console.log('[Worker] Registered render-only queues:', Queues.RENDER_EXECUTION_HEAVY);
  } else {
    // Light worker — handles all queues except heavy renders
    adapter.register(Queues.SCRIPT_GENERATION, (d: unknown) => processScriptGen(d as Parameters<typeof processScriptGen>[0]));
    adapter.register(Queues.RENDER_EXECUTION, (d: unknown) => processRender(d as Parameters<typeof processRender>[0]));
    adapter.register(Queues.COMPLIANCE_CHECK, (d: unknown) => processCompliance(d as Parameters<typeof processCompliance>[0]));
    adapter.register(Queues.TTS_SYNTHESIS, (d: unknown) => processTTS(d as Parameters<typeof processTTS>[0]));

    console.log('[Worker] Registered queues:', [
      Queues.SCRIPT_GENERATION,
      Queues.RENDER_EXECUTION,
      Queues.COMPLIANCE_CHECK,
      Queues.TTS_SYNTHESIS,
    ].join(', '));
  }

  console.log('[Worker] Ready — waiting for jobs...');

  // ── Graceful shutdown ────────────────────────────────────
  const shutdown = async () => {
    console.log('\n[Worker] Shutting down...');
    await adapter.shutdown();
    console.log('[Worker] Stopped');
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('[Worker] Fatal error:', err);
  process.exit(1);
});
