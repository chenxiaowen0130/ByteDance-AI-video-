/**
 * Type-safe JSON field accessors for the database.
 *
 * Every TEXT column that stores JSON goes through a typed parse/serialize pair
 * here. This prevents `JSON.parse()` scattered across route files and gives us
 * a single place to add validation (Zod) and migration logic.
 */

// ── Script JSON ──────────────────────────────────────────────

export interface ScriptGenerationOutput {
  scenes: Array<{
    index: number;
    narration: string;
    visual: string;
    durationSeconds: number;
    emotion: string;
    camera: string;
  }>;
  hook: string;
  cta: string;
}

export function parseScriptJson(raw: string | null): ScriptGenerationOutput | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ScriptGenerationOutput;
  } catch {
    return null;
  }
}

export function serializeScriptJson(val: ScriptGenerationOutput): string {
  return JSON.stringify(val);
}

// ── Storyboard JSON ──────────────────────────────────────────

export interface StoryboardFrame {
  sceneIndex: number;
  visualDescription: string;
  camera: string;
  durationFrames: number;
}

export interface StoryboardGenerationOutput {
  frames: StoryboardFrame[];
  styleNotes: string;
}

export function parseStoryboardJson(raw: string | null): StoryboardGenerationOutput | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoryboardGenerationOutput;
  } catch {
    return null;
  }
}

export function serializeStoryboardJson(val: StoryboardGenerationOutput): string {
  return JSON.stringify(val);
}

// ── Composition JSON (SceneComposition[]) ────────────────────

export function parseCompositionsJson(raw: string | null): unknown[] | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown[];
  } catch {
    return null;
  }
}

// ── Compliance Issues JSON ───────────────────────────────────

export interface ComplianceIssue {
  category: string;
  severity: 'low' | 'medium' | 'high';
  description: string;
  suggestion: string;
}

export function parseComplianceIssues(raw: string | null): ComplianceIssue[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ComplianceIssue[];
  } catch {
    return [];
  }
}

export function serializeComplianceIssues(issues: ComplianceIssue[]): string {
  return JSON.stringify(issues);
}

// ── Generic helpers ──────────────────────────────────────────

export function parseJsonSafe<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function serializeJsonSafe<T>(val: T): string {
  return JSON.stringify(val);
}
