/**
 * Structured JSON logger backed by Pino.
 *
 * In development: pretty-printed via pino-pretty.
 * In production:  newline-delimited JSON for ELK / Datadog / CloudWatch ingestion.
 *
 * Each request can obtain a child logger with the requestId bound so every log
 * line emitted during a request carries the trace identifier.
 */

import pino from 'pino';

const isProduction = process.env.NODE_ENV === 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isProduction ? 'info' : 'debug'),
  ...(isProduction
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
        },
      }),
});

/** Create a child logger that automatically includes the requestId. */
export function createRequestLogger(requestId: string): pino.Logger {
  return logger.child({ requestId });
}
