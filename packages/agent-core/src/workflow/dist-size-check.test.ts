/**
 * Dist size guard — prevents agent-core from accidentally ballooning
 * back to MB-scale when runtime-heavy packages are re-introduced.
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const DIST_DIR = path.resolve(__dirname, '..', '..', 'dist');

// Max total size across all JS bundles (index + client, CJS + ESM)
const MAX_TOTAL_KB = 500;

describe('agent-core dist size', () => {
  it('must be under the size threshold', () => {
    const files = ['index.js', 'index.mjs', 'client.js', 'client.mjs'];
    let total = 0;
    const sizes: string[] = [];

    for (const f of files) {
      const p = path.join(DIST_DIR, f);
      if (!fs.existsSync(p)) continue;
      const size = fs.statSync(p).size;
      total += size;
      sizes.push(`${f}: ${(size / 1024).toFixed(1)} KB`);
    }

    const totalKb = total / 1024;
    console.log('Dist sizes:', sizes.join(', '), `| Total: ${totalKb.toFixed(1)} KB`);

    // Threshold check — prevents accidental re-introduction of
    // heavy deps like @remotion/renderer (was ~14MB).
    expect(totalKb).toBeLessThan(MAX_TOTAL_KB);
  });
});
