/**
 * Queue adapter interface — abstracts the underlying queue implementation.
 *
 * - BullMQAdapter: production queue backed by Redis + BullMQ
 * - InMemoryAdapter: development fallback using setImmediate (no Redis needed)
 */

export interface QueueAdapter {
  /**
   * Enqueue a job — returns immediately, work happens in background.
   *
   * @param opts.jobId  Unique job identifier used for deduplication.
   *                     BullMQ natively deduplicates by jobId.
   *                     InMemoryAdapter uses it to avoid concurrent duplicate execution.
   * @param opts.attempts  Max retry attempts (default: 1).
   */
  enqueue(queueName: string, data: unknown, opts?: { jobId?: string; attempts?: number }): Promise<string>;

  /** Register a processor for a given queue */
  register(queueName: string, handler: (data: unknown) => Promise<void>): void;

  /** Shut down gracefully */
  shutdown(): Promise<void>;
}
