/**
 * Unit tests for InMemoryAdapter — token-bucket dedup and job lifecycle.
 */

import { describe, it, expect, vi } from 'vitest';
import { InMemoryAdapter } from '../inmemory-adapter';

describe('InMemoryAdapter', () => {
  it('should execute a job via a registered handler', async () => {
    const adapter = new InMemoryAdapter();
    const handler = vi.fn().mockResolvedValue(undefined);

    adapter.register('test-queue', handler);
    const jobId = await adapter.enqueue('test-queue', { foo: 'bar' });

    expect(jobId).toMatch(/^test-queue-/);
    // Handler runs asynchronously — wait briefly
    await new Promise((r) => setTimeout(r, 50));
    expect(handler).toHaveBeenCalledWith({ foo: 'bar' });
  });

  it('should deduplicate jobs with the same jobId', async () => {
    const adapter = new InMemoryAdapter();
    let executions = 0;
    const handler = vi.fn().mockImplementation(async () => {
      executions++;
      await new Promise((r) => setTimeout(r, 50));
    });

    adapter.register('dedup-queue', handler);

    // Enqueue the same jobId twice concurrently
    const [id1, id2] = await Promise.all([
      adapter.enqueue('dedup-queue', { x: 1 }, { jobId: 'unique-job' }),
      adapter.enqueue('dedup-queue', { x: 1 }, { jobId: 'unique-job' }),
    ]);

    expect(id1).toBe('unique-job');
    expect(id2).toBe('unique-job');

    // Wait for execution to complete
    await new Promise((r) => setTimeout(r, 100));

    // Should only execute once due to dedup
    expect(executions).toBe(1);
  });

  it('should allow different jobIds to execute independently', async () => {
    const adapter = new InMemoryAdapter();
    let executions = 0;
    const handler = vi.fn().mockImplementation(async () => {
      executions++;
      await new Promise((r) => setTimeout(r, 30));
    });

    adapter.register('multi-queue', handler);

    await Promise.all([
      adapter.enqueue('multi-queue', { n: 1 }, { jobId: 'job-1' }),
      adapter.enqueue('multi-queue', { n: 2 }, { jobId: 'job-2' }),
    ]);

    await new Promise((r) => setTimeout(r, 100));
    expect(executions).toBe(2);
  });

  it('should retry failed jobs with exponential backoff', async () => {
    const adapter = new InMemoryAdapter();
    let attempts = 0;
    const handler = vi.fn().mockImplementation(async () => {
      attempts++;
      if (attempts < 2) throw new Error('Temporary error');
    });

    adapter.register('retry-queue', handler);

    await adapter.enqueue('retry-queue', {}, { jobId: 'retry-job', attempts: 2 });

    // First retry delay is 1000ms; wait enough for retry + execution
    await new Promise((r) => setTimeout(r, 1500));
    expect(attempts).toBe(2);
  });

  it('should throw when no handler is registered', async () => {
    const adapter = new InMemoryAdapter();

    await expect(
      adapter.enqueue('nonexistent', {}),
    ).rejects.toThrow('No handler registered');
  });

  it('should clear handlers on shutdown and wait for in-flight jobs', async () => {
    const adapter = new InMemoryAdapter();
    let completed = false;
    const handler = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 30));
      completed = true;
    });

    adapter.register('shutdown-queue', handler);
    void adapter.enqueue('shutdown-queue', {}, { jobId: 'shutdown-job' });

    await adapter.shutdown();
    expect(completed).toBe(true);
  });
});
