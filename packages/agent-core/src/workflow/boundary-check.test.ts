/**
 * Boundary guard: agent-core must NOT import queue or video-engine.
 *
 * Runs as part of `pnpm --filter agent-core test` to prevent accidental
 * re-introduction of runtime-heavy workspace dependencies.
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const AGENT_CORE_SRC = path.resolve(__dirname, '..');

const FORBIDDEN = [
  "import('queue')",
  "import('video-engine')",
  'import("queue")',
  'import("video-engine")',
  "from 'queue'",
  "from 'video-engine'",
  'from "queue"',
  'from "video-engine"',
  'renderCompositionToVideo',
  'enqueueRenderExecution',
];

const ALLOWLIST = new Set([
  'boundary-check.test.ts',
  'workflow-integration.test.ts',
  'workflow-executor.test.ts',
]);

function* walkFiles(dir: string): Generator<string> {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'dist') {
      yield* walkFiles(fullPath);
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      yield fullPath;
    }
  }
}

function collectViolations(): string[] {
  const violations: string[] = [];
  for (const filePath of walkFiles(AGENT_CORE_SRC)) {
    const basename = path.basename(filePath);
    if (ALLOWLIST.has(basename)) continue;

    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');

    for (const pattern of FORBIDDEN) {
      for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i]!.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
        if (lines[i]!.includes(pattern)) {
          violations.push(
            `${path.relative(AGENT_CORE_SRC, filePath)}:${i + 1}: "${pattern}"`,
          );
        }
      }
    }
  }
  return violations;
}

describe('agent-core boundary check', () => {
  it('must not import queue or video-engine', () => {
    const violations = collectViolations();
    if (violations.length > 0) {
      console.error('\n❌ BOUNDARY VIOLATIONS:');
      violations.forEach((v) => console.error(' ', v));
    }
    expect(violations).toEqual([]);
  });
});
