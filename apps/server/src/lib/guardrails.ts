/**
 * Content safety guardrails — prompt injection detection, PII redaction,
 * input sanitization, and output validation.
 *
 * Applied at every LLM call boundary to prevent:
 *  - Prompt injection / jailbreak attacks
 *  - PII leakage to external LLM providers
 *  - Malformed LLM output entering the database
 */

import type { ZodSchema } from 'zod';

// ── Prompt injection patterns ───────────────────────────────

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|above|prior)\s+instructions/i,
  /system:\s*/i,
  /\[INST\].*\[\/INST\]/i,
  /<\|im_start\|>/i,
  /<\|im_end\|>/i,
  /DAN\s+mode/i,
  /jailbreak/i,
  /pretend\s+you\s+are/i,
  /you\s+are\s+now\s+(DAN|GPT|Claude|free)/i,
  /act\s+as\s+if/i,
];

// ── PII patterns ────────────────────────────────────────────

const PII_PATTERNS = [
  { pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, replacement: '[EMAIL]' },
  { pattern: /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, replacement: '[PHONE]' },
  { pattern: /\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b/g, replacement: '[SSN]' },
  { pattern: /\b(?:\d[ -]*?){13,16}\b/g, replacement: '[CREDIT_CARD]' },
];

// ── Sanitization ────────────────────────────────────────────

export function sanitizeInput(input: string): string {
  // Strip null bytes and other control characters
  // eslint-disable-next-line no-control-regex -- intentional control-character detection for input sanitization
  let cleaned = input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  // Normalize unicode
  cleaned = cleaned.normalize('NFC');

  // Trim excessively long inputs (prevent DoS via prompt length)
  if (cleaned.length > 100_000) {
    cleaned = cleaned.slice(0, 100_000);
  }

  return cleaned.trim();
}

// ── Injection detection ─────────────────────────────────────

export interface InjectionResult {
  isInjection: boolean;
  score: number;        // 0–1, higher = more likely injection
  matches: string[];    // Which patterns matched
}

export function detectInjection(input: string): InjectionResult {
  const matches: string[] = [];

  for (const pattern of INJECTION_PATTERNS) {
    const match = input.match(pattern);
    if (match) {
      matches.push(pattern.source);
    }
  }

  // Score based on match count and density
  const score = Math.min(1, matches.length / INJECTION_PATTERNS.length);
  const isInjection = score > 0.3 || matches.length >= 3;

  return { isInjection, score, matches };
}

// ── PII redaction ───────────────────────────────────────────

export function redactPII(input: string): string {
  let cleaned = input;
  for (const { pattern, replacement } of PII_PATTERNS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  return cleaned;
}

// ── Output validation ───────────────────────────────────────

export interface OutputValidationResult {
  valid: boolean;
  issues: string[];
  data?: unknown;
}

export function validateOutput(output: string, schema: ZodSchema): OutputValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return { valid: false, issues: ['Failed to parse output as JSON'] };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    return {
      valid: false,
      issues: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }

  return { valid: true, issues: [], data: result.data };
}

// ── Full guardrail pipeline ─────────────────────────────────

export interface GuardrailResult {
  sanitized: string;
  blocked: boolean;
  reason?: string;
  piiRedacted: boolean;
}

export function applyGuardrails(rawInput: string): GuardrailResult {
  // 1. Sanitize
  const sanitized = sanitizeInput(rawInput);

  // 2. Detect injection
  const injection = detectInjection(sanitized);
  if (injection.isInjection) {
    return { sanitized, blocked: true, reason: `Prompt injection detected (score: ${injection.score.toFixed(2)})`, piiRedacted: false };
  }

  // 3. Redact PII
  const redacted = redactPII(sanitized);
  const piiRedacted = redacted !== sanitized;

  return { sanitized: redacted, blocked: false, piiRedacted };
}
