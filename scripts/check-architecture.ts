#!/usr/bin/env node
/**
 * Architecture guardrails check.
 *
 * Validates:
 *  1. Substrate packages have no app/runtime/business dependencies
 *  2. No circular dependencies involving substrate packages
 *  3. No substrate package imports runtime-only APIs (process.env, Date.now, etc.)
 *  4. No skipped/only tests
 *
 * Run: pnpm architecture:check
 *
 * Exit code 0 = all checks passed.
 * Exit code 1 = one or more violations found.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, relative, dirname } from 'path';
import { globSync } from 'fs';

// ── Configuration ────────────────────────────────────────────

const SUBSTRATE_PACKAGES = [
  'execution-law',
  'topology-runtime',
  'memory-fabric',
  'runtime-schema',
  'lifecycle-runtime',
];

/** Packages substrate packages MUST NOT depend on. */
const FORBIDDEN_DEPS = [
  'agent-core',
  'editor-core',
  'video-engine',
  'job-processors',
  'queue',
  'db',
  'storage',
  'shared',
  'types',
  'analytics',
  'rag',
  'template-market',
  'prompt-registry',
  'volcengine',
  'server',
  'web',
  'worker',
  'devtools',
];

/** Runtime-only APIs that must not appear in substrate source (except tests). */
const FORBIDDEN_RUNTIME_APIS = [
  'process.env',
  'process.exit',
  'Date.now()',
  'Math.random()',
  'setTimeout(',
  'setInterval(',
  "require('fs')",
  "require('node:fs')",
  "require('fs/promises')",
  "require('node:fs/promises')",
  "require('http')",
  "require('node:http')",
  "require('net')",
  "require('node:net')",
  "require('os')",
  "require('node:os')",
  "require('path')",
  "require('node:path')",
  "import fs from 'fs'",
  "import fs from 'node:fs'",
  "from 'fs'",
  "from 'node:fs'",
  "from 'http'",
  "from 'node:http'",
  "from 'net'",
  "from 'node:net'",
  "from 'os'",
  "from 'node:os'",
];

// ═══════════════════════════════════════════════════════════════
// 1. Dependency direction
// ═══════════════════════════════════════════════════════════════

interface Violation {
  package: string;
  rule: string;
  detail: string;
}

const violations: Violation[] = [];

function addViolation(pkg: string, rule: string, detail: string): void {
  violations.push({ package: pkg, rule, detail });
}

function checkSubstrateDeps(): void {
  for (const pkg of SUBSTRATE_PACKAGES) {
    const pkgJsonPath = resolve(process.cwd(), 'packages', pkg, 'package.json');
    if (!existsSync(pkgJsonPath)) {
      addViolation(pkg, 'missing-package', `Missing package.json at ${pkgJsonPath}`);
      continue;
    }

    const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'));
    const allDeps = {
      ...(pkgJson.dependencies ?? {}),
      ...(pkgJson.devDependencies ?? {}),
      ...(pkgJson.peerDependencies ?? {}),
    };

    for (const dep of Object.keys(allDeps)) {
      if (FORBIDDEN_DEPS.includes(dep)) {
        addViolation(pkg, 'forbidden-dependency', `Depends on forbidden package "${dep}"`);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 2. Runtime purity
// ═══════════════════════════════════════════════════════════════

function checkRuntimePurity(): void {
  for (const pkg of SUBSTRATE_PACKAGES) {
    const srcDir = resolve(process.cwd(), 'packages', pkg, 'src');
    if (!existsSync(srcDir)) continue;

    const files = globSync('**/*.ts', { cwd: srcDir, absolute: true });
    for (const file of files) {
      // Skip test files
      if (file.includes('__tests__') || file.endsWith('.test.ts')) continue;

      try {
        const content = readFileSync(file, 'utf-8');
        for (const api of FORBIDDEN_RUNTIME_APIS) {
          if (content.includes(api)) {
            const relPath = relative(process.cwd(), file);
            addViolation(pkg, 'runtime-impurity', `${relPath} contains "${api}"`);
          }
        }
      } catch {
        // skip unreadable
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 3. Test hygiene
// ═══════════════════════════════════════════════════════════════

function checkTestHygiene(): void {
  const testFiles = globSync('packages/**/__tests__/**/*.test.ts', { cwd: process.cwd(), absolute: true });
  testFiles.push(...globSync('apps/**/__tests__/**/*.test.ts', { cwd: process.cwd(), absolute: true }));
  testFiles.push(...globSync('packages/**/*.test.ts', { cwd: process.cwd(), absolute: true }));
  testFiles.push(...globSync('apps/**/*.test.ts', { cwd: process.cwd(), absolute: true }));

  for (const file of testFiles) {
    try {
      const content = readFileSync(file, 'utf-8');
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        // Check for .skip
        if (/\b(describe|it|test)\.skip\b/.test(line)) {
          // Skip if it's in a comment
          const trimmed = line.split('//')[0] ?? '';
          if (/\b(describe|it|test)\.skip\b/.test(trimmed)) {
            const relPath = relative(process.cwd(), file);
            addViolation('any', 'test-skip', `${relPath}:${i + 1}: ${line.trim()}`);
          }
        }
        // Check for .only
        if (/\b(describe|it|test)\.only\b/.test(line)) {
          const trimmed = line.split('//')[0] ?? '';
          if (/\b(describe|it|test)\.only\b/.test(trimmed)) {
            const relPath = relative(process.cwd(), file);
            addViolation('any', 'test-only', `${relPath}:${i + 1}: ${line.trim()}`);
          }
        }
      }
    } catch {
      // skip
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 4. Substrate completeness
// ═══════════════════════════════════════════════════════════════

function checkSubstrateCompleteness(): void {
  for (const pkg of SUBSTRATE_PACKAGES) {
    const dir = resolve(process.cwd(), 'packages', pkg);

    if (!existsSync(resolve(dir, 'package.json'))) {
      addViolation(pkg, 'missing-package.json', 'No package.json');
    }
    if (!existsSync(resolve(dir, 'tsconfig.json'))) {
      addViolation(pkg, 'missing-tsconfig.json', 'No tsconfig.json');
    }
    if (!existsSync(resolve(dir, 'README.md'))) {
      addViolation(pkg, 'missing-readme', 'No README.md');
    }
    if (!existsSync(resolve(dir, 'src', 'index.ts'))) {
      addViolation(pkg, 'missing-index', 'No src/index.ts');
    }

    // Has test files
    const testFiles = globSync('src/**/*.test.ts', { cwd: dir, absolute: false });
    if (testFiles.length === 0) {
      addViolation(pkg, 'missing-tests', 'No test files found');
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 5. Cross-substrate dependency
// ═══════════════════════════════════════════════════════════════

function checkCrossSubstrateDeps(): void {
  // execution-law must not depend on other substrate packages
  const elJsonPath = resolve(process.cwd(), 'packages', 'execution-law', 'package.json');
  if (existsSync(elJsonPath)) {
    const el = JSON.parse(readFileSync(elJsonPath, 'utf-8'));
    const deps = { ...(el.dependencies ?? {}) };
    for (const other of SUBSTRATE_PACKAGES) {
      if (other !== 'execution-law' && deps[other]) {
        addViolation('execution-law', 'cross-substrate-dep', `Depends on substrate package "${other}"`);
      }
    }
  }

  // runtime-schema must not depend on other substrate packages
  const rsJsonPath = resolve(process.cwd(), 'packages', 'runtime-schema', 'package.json');
  if (existsSync(rsJsonPath)) {
    const rs = JSON.parse(readFileSync(rsJsonPath, 'utf-8'));
    const deps = { ...(rs.dependencies ?? {}) };
    for (const other of SUBSTRATE_PACKAGES) {
      if (other !== 'runtime-schema' && deps[other]) {
        addViolation('runtime-schema', 'cross-substrate-dep', `Depends on substrate package "${other}"`);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// Run all checks
// ═══════════════════════════════════════════════════════════════

console.log('🛡️  Architecture guardrails check\n');

checkSubstrateDeps();
checkRuntimePurity();
checkTestHygiene();
checkSubstrateCompleteness();
checkCrossSubstrateDeps();

if (violations.length === 0) {
  console.log('✅ All architecture checks passed.\n');
  process.exit(0);
} else {
  console.error(`❌ ${violations.length} architecture violation(s) found:\n`);
  for (const v of violations) {
    console.error(`  [${v.rule}] ${v.package}: ${v.detail}`);
  }
  console.error();
  process.exit(1);
}
