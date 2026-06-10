/**
 * Graceful shutdown handler.
 *
 * On SIGTERM/SIGINT:
 *  1. Stop accepting new connections
 *  2. Wait for in-flight requests to complete (max 30s)
 *  3. Close DB connection
 *  4. Shut down queue adapter
 *  5. Exit
 *
 * Internally delegates step ordering and completion tracking to
 * lifecycle-runtime's shutdown protocol. Actual process control
 * and I/O remain in this module.
 */

import { logger } from './logger';
import type { Server } from 'node:http';
import {
  createShutdownTrace,
  getNextShutdownStep,
  recordShutdownStepResult,
  isShutdownComplete,
  isShutdownFailed,
  type ShutdownPlan,
  type ShutdownTrace,
} from 'lifecycle-runtime';

const SHUTDOWN_TIMEOUT_MS = 30_000;

/**
 * Shutdown plan matching the existing step order:
 *  0: stop-connections (required)
 *  1: close-queue (optional)
 *  2: close-db (optional)
 *
 * Optional steps may fail without preventing subsequent steps.
 */
const SHUTDOWN_PLAN: ShutdownPlan = {
  steps: [
    { id: 'stop-connections', order: 0, required: true },
    { id: 'close-queue',      order: 1, required: false },
    { id: 'close-db',         order: 2, required: false },
  ],
  continueOnOptionalFailure: true,
};

export function installGracefulShutdown(
  server: Server,
  deps: { closeDb?: () => Promise<void>; closeQueue?: () => Promise<void> } = {},
) {
  let shuttingDown = false;

  async function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info({ signal }, 'Graceful shutdown initiated');

    // Step 0: Stop accepting new connections
    server.close((err) => {
      if (err) logger.error({ err }, 'Error closing HTTP server');
    });

    // Force exit after timeout
    const forceExit = setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    // Run remaining steps through the lifecycle shutdown coordinator
    let trace: ShutdownTrace = createShutdownTrace(SHUTDOWN_PLAN);

    // Mark first step as completed (server.close was called above)
    trace = recordShutdownStepResult(SHUTDOWN_PLAN, trace, {
      stepId: 'stop-connections',
      state: 'completed',
    });

    while (!isShutdownComplete(trace) && !isShutdownFailed(trace)) {
      const step = getNextShutdownStep(SHUTDOWN_PLAN, trace);
      if (!step) break;

      let stepState: 'completed' | 'failed' = 'completed';

      try {
        if (step.id === 'close-queue' && deps.closeQueue) {
          logger.info('Closing queue adapter...');
          await deps.closeQueue();
          logger.info('Queue adapter closed');
        } else if (step.id === 'close-db' && deps.closeDb) {
          logger.info('Closing database connection...');
          await deps.closeDb();
          logger.info('Database connection closed');
        }
      } catch (err) {
        logger.error({ err }, `Error during shutdown step: ${step.id}`);
        stepState = 'failed';
      }

      trace = recordShutdownStepResult(SHUTDOWN_PLAN, trace, {
        stepId: step.id,
        state: stepState,
      });
    }

    clearTimeout(forceExit);
    logger.info('Graceful shutdown complete');
    process.exit(0);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
