/**
 * WebSocket route for real-time collaborative composition editing.
 *
 * Endpoint: GET /api/collab/ws/:compositionId
 * Auth: Bearer JWT via Authorization header (handled by authMiddleware on /api/*)
 */
import { Hono } from 'hono';
import type { WSContext } from 'hono/ws';
import { randomUUID } from 'crypto';
import { collabSessionManager } from '../lib/collab-session-manager';
import type { upgradeWebSocket as UpgradeWsFn } from '@hono/node-server';

export function createCollabRoute(upgradeWebSocket: typeof UpgradeWsFn): Hono {
  const app = new Hono();

  app.get('/ws/:compositionId', upgradeWebSocket((c) => {
    const compositionId = c.req.param('compositionId') ?? 'default';
    const clientId = c.req.query('clientId') ?? randomUUID();
    let joined = false;

    return {
      onOpen(_event: Event, ws: WSContext) {
        const { ops, peers } = collabSessionManager.join(compositionId, clientId, ws);
        joined = true;
        ws.send(JSON.stringify({ type: 'sync', ops, peers, clientId }));
      },

      onMessage(event: MessageEvent, ws: WSContext) {
        const raw = typeof event.data === 'string' ? event.data : '';
        let msg: { type: string; op?: { id?: string } };
        try {
          msg = JSON.parse(raw) as { type: string; op?: { id?: string } };
        } catch {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
          return;
        }

        if (msg.type === 'op' && msg.op !== undefined) {
          const op = msg.op;
          void (async () => {
            try {
              await collabSessionManager.broadcast(compositionId, clientId, op);
              ws.send(JSON.stringify({ type: 'ack', opId: op.id }));
            } catch (err) {
              console.error(`[collabRoute] broadcast error ${compositionId}/${clientId}:`, err);
            }
          })();
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      },

      onClose() {
        if (joined) collabSessionManager.leave(compositionId, clientId);
      },

      onError(event: Event) {
        console.error(`[collabRoute] WS error for ${compositionId}/${clientId}:`, event);
        if (joined) {
          collabSessionManager.leave(compositionId, clientId);
          joined = false;
        }
      },
    };
  }));

  return app;
}
