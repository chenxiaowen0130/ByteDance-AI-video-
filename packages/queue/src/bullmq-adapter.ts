/**
 * BullMQ adapter — production queue backed by Redis.
 *
 * Requires REDIS_URL environment variable. Falls back to InMemoryAdapter
 * if bullmq/ioredis are not installed (development without Redis).
 */

import { randomUUID } from 'crypto';
import type { QueueAdapter } from './adapter';

// BullMQ Queue.id can be string | undefined — we use this looser internal type
interface BullMQLibs {
  Queue: new (name: string, opts: { connection: import('ioredis').Redis }) => {
    add(name: string, data: unknown, opts?: unknown): Promise<{ id?: string }>;
    close(): Promise<void>;
  };
  Worker: new (
    name: string,
    handler: (job: { data: unknown }) => Promise<void>,
    opts?: { connection: import('ioredis').Redis; concurrency?: number },
  ) => {
    close(): Promise<void>;
    on(event: 'failed', cb: (job: unknown, err: Error) => void): void;
    on(event: 'error', cb: (err: Error) => void): void;
  };
  // Single-node or Sentinel: new Redis(url | options)
  Redis: new (urlOrOptions: string | object) => import('ioredis').Redis;
  // Cluster: new Cluster(nodes, options?)
  Cluster: new (
    nodes: Array<{ host: string; port: number }>,
    options?: object,
  ) => import('ioredis').Redis; // Cluster implements same interface for BullMQ
}

export class BullMQAdapter implements QueueAdapter {
  private queues = new Map<string, InstanceType<BullMQLibs['Queue']>>();
  private workers: InstanceType<BullMQLibs['Worker']>[] = [];
  private redisUrl: string;
  private lib: BullMQLibs | null = null;
  /** Single shared ioredis connection used by all Queues/Workers */
  private _redisConn: import('ioredis').Redis | null = null;

  constructor(redisUrl?: string) {
    this.redisUrl = redisUrl ?? process.env.REDIS_URL ?? 'redis://localhost:6379';
  }

  private async loadLib(): Promise<BullMQLibs> {
    if (this.lib) return this.lib;
    try {
      const [bullmq, ioredis] = await Promise.all([
        import('bullmq'),
        import('ioredis'),
      ]);
      this.lib = {
        Queue: bullmq.Queue as unknown as BullMQLibs['Queue'],
        Worker: bullmq.Worker as unknown as BullMQLibs['Worker'],
        Redis: ioredis.default as unknown as BullMQLibs['Redis'],
        Cluster: (ioredis.Cluster ?? (ioredis.default as unknown as { Cluster: unknown }).Cluster) as unknown as BullMQLibs['Cluster'],
      };
      return this.lib;
    } catch {
      throw new Error('BullMQ not installed. Run: pnpm add bullmq ioredis');
    }
  }

  /**
   * Build a Redis connection based on environment variables:
   *
   *  REDIS_CLUSTER_NODES=host1:6379,host2:6379   → ioredis Cluster
   *  REDIS_SENTINEL_HOSTS=host1:26379,host2:26379 → ioredis Sentinel (with REDIS_SENTINEL_MASTER)
   *  REDIS_URL (default)                          → single-node ioredis
   *
   * Additional env vars:
   *  REDIS_PASSWORD         — auth password for Redis nodes
   *  REDIS_SENTINEL_MASTER  — sentinel master name (default: "mymaster")
   *  REDIS_SENTINEL_PASSWORD — sentinel-specific auth password
   */
  private async getRedisConn(): Promise<import('ioredis').Redis> {
    if (this._redisConn) return this._redisConn;
    const lib = await this.loadLib();

    const clusterNodes = process.env.REDIS_CLUSTER_NODES;
    const sentinelHosts = process.env.REDIS_SENTINEL_HOSTS;

    if (clusterNodes) {
      // Redis Cluster mode
      // Note: BullMQ v5+ supports Cluster natively. All queue keys must share
      // the same hash slot — use a consistent queue name prefix if needed.
      const nodes = clusterNodes.split(',').map((n) => {
        const [host = 'localhost', portStr = '6379'] = n.trim().split(':');
        return { host, port: parseInt(portStr, 10) };
      });
      console.info(`[BullMQ] Redis Cluster mode: ${nodes.length} nodes`);
      this._redisConn = new lib.Cluster(nodes, {
        redisOptions: { password: process.env.REDIS_PASSWORD },
        enableOfflineQueue: true,
      }) as unknown as import('ioredis').Redis;
    } else if (sentinelHosts) {
      // Redis Sentinel mode (high availability)
      const sentinels = sentinelHosts.split(',').map((n) => {
        const [host = 'localhost', portStr = '26379'] = n.trim().split(':');
        return { host, port: parseInt(portStr, 10) };
      });
      const masterName = process.env.REDIS_SENTINEL_MASTER ?? 'mymaster';
      console.info(`[BullMQ] Redis Sentinel mode: master="${masterName}", ${sentinels.length} sentinels`);
      this._redisConn = new lib.Redis({
        sentinels,
        name: masterName,
        password: process.env.REDIS_PASSWORD,
        sentinelPassword: process.env.REDIS_SENTINEL_PASSWORD,
      });
    } else {
      // Single-node (default)
      this._redisConn = new lib.Redis(this.redisUrl);
    }

    return this._redisConn;
  }

  async enqueue(
    queueName: string,
    data: unknown,
    opts?: { jobId?: string; attempts?: number },
  ): Promise<string> {
    const connection = await this.getRedisConn();
    let queue = this.queues.get(queueName);
    if (!queue) {
      const lib = await this.loadLib();
      queue = new lib.Queue(queueName, { connection });
      this.queues.set(queueName, queue);
    }

    const job = await queue.add('process', data, {
      jobId: opts?.jobId,
      attempts: opts?.attempts ?? 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: { age: 3600 * 24 },
    });

    // BullMQ Job.id is string | undefined; fall back to a generated UUID
    return job.id ?? opts?.jobId ?? randomUUID();
  }

  async register(
    queueName: string,
    handler: (data: unknown) => Promise<void>,
  ): Promise<void> {
    const [lib, connection] = await Promise.all([this.loadLib(), this.getRedisConn()]);
    const worker = new lib.Worker(
      queueName,
      async (job) => { await handler(job.data); },
      { connection, concurrency: 2 },
    );
    worker.on('failed', (job, err) => {
      console.error(`[BullMQ] Job failed in queue "${queueName}":`, err?.message ?? err, job);
    });
    worker.on('error', (err) => {
      console.error(`[BullMQ] Worker error in queue "${queueName}":`, err?.message ?? err);
    });
    this.workers.push(worker);
  }

  async shutdown(): Promise<void> {
    for (const worker of this.workers) {
      await worker.close();
    }
    for (const queue of this.queues.values()) {
      await queue.close();
    }
    if (this._redisConn) {
      this._redisConn.disconnect();
      this._redisConn = null;
    }
    this.workers = [];
    this.queues.clear();
  }
}
