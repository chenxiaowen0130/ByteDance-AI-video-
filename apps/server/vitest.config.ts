import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
  },
  resolve: {
    alias: {
      db: path.resolve(__dirname, '../../packages/db/src'),
      shared: path.resolve(__dirname, '../../packages/shared/src'),
      types: path.resolve(__dirname, '../../packages/types/src'),
      'agent-core': path.resolve(__dirname, '../../packages/agent-core/src'),
    },
  },
});
