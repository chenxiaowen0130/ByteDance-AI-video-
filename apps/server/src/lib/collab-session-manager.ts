/**
 * Collaboration session manager for real-time CRDT editing.
 *
 * Maintains in-process WebSocket sessions keyed by compositionId.
 * When REDIS_URL is configured, uses Redis pub/sub to broadcast
 * operations across multiple server instances.
 *
 * Op log: keeps the last MAX_OPS_PER_SESSION ops in memory per session
 * for reconnecting clients to replay missed operations.
 */

import type { WSContext } from 'hono/ws';

interface CollabClient {
  clientId: string;
  ws: WSContext;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRedis = any;

export class CollabSessionManager {
  /** compositionId → Map<clientId, CollabClient> */
  private readonly sessions = new Map<string, Map<string, CollabClient>>();
  /** compositionId → recent op log (capped at MAX_OPS) */
  private readonly opLogs = new Map<string, unknown[]>();

  private static readonly MAX_OPS = 500;

  private redisPub: AnyRedis = null;
  private redisSub: AnyRedis = null;

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    if (redisUrl) {
      void this.initRedis(redisUrl);
    }
  }

  private async initRedis(redisUrl: string): Promise<void> {
    try {
      const { default: Redis } = await import('ioredis') as { default: new (url: string) => AnyRedis };
      this.redisPub = new Redis(redisUrl);
      this.redisSub = new Redis(redisUrl);
      (this.redisSub as { on(event: string, cb: (...args: unknown[]) => void): void }).on(
        'message',
        (channel: unknown, message: unknown) => {
          if (typeof channel !== 'string' || typeof message !== 'string') return;
          const compositionId = channel.slice('collab:'.length);
          try {
            const { senderClientId, payload } = JSON.parse(message) as {
              senderClientId: string;
              payload: unknown;
            };
            this.deliverLocal(compositionId, senderClientId, payload);
          } catch { /* ignore malformed messages */ }
        },
      );
    } catch {
      // ioredis not available — single-instance pub/sub only
      console.info('[CollabSessionManager] Redis not available; using in-process pub/sub only');
    }
  }

  /**
   * Register a client and return the backlog of ops + current peer list.
   * Must be called from within the WebSocket `onOpen` handler.
   */
  join(
    compositionId: string,
    clientId: string,
    ws: WSContext,
  ): { ops: unknown[]; peers: string[] } {
    let session = this.sessions.get(compositionId);
    if (!session) {
      session = new Map();
      this.sessions.set(compositionId, session);
      this.opLogs.set(compositionId, []);
      void this.subscribeRedis(compositionId);
    }

    session.set(clientId, { clientId, ws });

    // Notify existing peers that a new client joined
    this.deliverLocal(compositionId, clientId, {
      type: 'peers',
      peers: [...session.keys()],
    });

    const ops = this.opLogs.get(compositionId) ?? [];
    const peers = [...session.keys()].filter((id) => id !== clientId);
    return { ops, peers };
  }

  /** Remove a client from its session. Call from `onClose` / `onError`. */
  leave(compositionId: string, clientId: string): void {
    const session = this.sessions.get(compositionId);
    if (!session) return;
    session.delete(clientId);

    if (session.size === 0) {
      this.sessions.delete(compositionId);
      this.opLogs.delete(compositionId);
      void this.unsubscribeRedis(compositionId);
    } else {
      // Notify remaining peers
      this.deliverLocal(compositionId, clientId, { type: 'leave', clientId });
    }
  }

  /**
   * Persist an op and fan it out to all other clients.
   * Also publishes to Redis for multi-instance delivery.
   */
  async broadcast(compositionId: string, senderClientId: string, op: unknown): Promise<void> {
    // Append to in-memory op log
    const ops = this.opLogs.get(compositionId);
    if (ops) {
      ops.push(op);
      if (ops.length > CollabSessionManager.MAX_OPS) ops.shift();
    }

    const payload = { type: 'op', op };

    // Deliver to local WebSocket clients
    this.deliverLocal(compositionId, senderClientId, payload);

    // Cross-instance delivery via Redis pub/sub
    if (this.redisPub) {
      try {
        await (this.redisPub as { publish(ch: string, msg: string): Promise<void> }).publish(
          `collab:${compositionId}`,
          JSON.stringify({ senderClientId, payload }),
        );
      } catch (err) {
        console.error('[CollabSessionManager] Redis publish error:', err);
      }
    }
  }

  /** Returns IDs of all clients currently in a session. */
  getPeers(compositionId: string): string[] {
    return [...(this.sessions.get(compositionId)?.keys() ?? [])];
  }

  /** Clean up Redis connections on server shutdown. */
  shutdown(): void {
    if (this.redisPub) {
      try { (this.redisPub as { disconnect(): void }).disconnect(); } catch { /* ignore */ }
    }
    if (this.redisSub) {
      try { (this.redisSub as { disconnect(): void }).disconnect(); } catch { /* ignore */ }
    }
  }

  // ── Private helpers ──────────────────────────────────────────

  private deliverLocal(
    compositionId: string,
    senderClientId: string,
    payload: unknown,
  ): void {
    const session = this.sessions.get(compositionId);
    if (!session) return;
    const msg = JSON.stringify(payload);
    for (const [clientId, client] of session) {
      if (clientId === senderClientId) continue;
      try {
        client.ws.send(msg);
      } catch { /* client may have disconnected; leave() will clean it up */ }
    }
  }

  private async subscribeRedis(compositionId: string): Promise<void> {
    if (!this.redisSub) return;
    try {
      await (this.redisSub as { subscribe(ch: string): Promise<void> }).subscribe(
        `collab:${compositionId}`,
      );
    } catch (err) {
      console.error(`[CollabSessionManager] subscribe error for ${compositionId}:`, err);
    }
  }

  private async unsubscribeRedis(compositionId: string): Promise<void> {
    if (!this.redisSub) return;
    try {
      await (this.redisSub as { unsubscribe(ch: string): Promise<void> }).unsubscribe(
        `collab:${compositionId}`,
      );
    } catch { /* ignore */ }
  }
}

/** Singleton session manager — shared across all WebSocket connections. */
export const collabSessionManager = new CollabSessionManager();
