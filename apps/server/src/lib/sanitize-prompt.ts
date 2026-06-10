/**
 * Prompt injection sanitization utilities.
 *
 * Strips common injection patterns from user-supplied strings before they are
 * interpolated into LLM system/user prompts.  Not a silver bullet — defense in
 * depth: this runs alongside output validation (Zod schemas) and the LLM
 * system prompt's own instructions.
 *
 * Patterns neutralized:
 *  - Instruction override attempts  ("ignore previous instructions", "new system prompt", etc.)
 *  - Role-spoofing markers          ("SYSTEM:", "USER:", "ASSISTANT:")
 *  - Delimiter injection            (triple backticks, ===, ---, repeated -/*)
 *  - Control characters             (null bytes, BOM)
 */

const INJECTION_PATTERNS: RegExp[] = [
  // Instruction override phrases (case-insensitive)
  /ignore\s+(all\s+)?(previous|above|prior|earlier)\s+(instructions?|prompts?|context|rules?)/gi,
  /disregard\s+(all\s+)?(previous|above|prior|earlier)\s+(instructions?|prompts?)/gi,
  /forget\s+(everything|all|what)\s+(you('ve)?\s+been\s+(told|instructed)|above)/gi,
  /new\s+(system\s+)?prompt[:：]/gi,
  /you\s+(are\s+now|must\s+now|will\s+now)\s+(act|pretend|behave|respond)/gi,
  /act\s+as\s+(if\s+you\s+(are|were)|an?\s+)/gi,
  /pretend\s+(you\s+are|to\s+be)/gi,
  /jailbreak|do\s+anything\s+now|DAN\s+mode/gi,

  // Role-spoofing markers at start of content (must be first non-space chars)
  /^\s*(SYSTEM|USER|ASSISTANT|HUMAN|AI|GPT|CLAUDE)\s*:/gim,

  // Delimiter injection — sequences used to break prompt structure
  /`{3,}/g,        // triple+ backticks
  /={5,}/g,        // 5+ equals signs
  /-{5,}/g,        // 5+ dashes
  /\*{5,}/g,       // 5+ asterisks
  /<\|im_(start|end)\|>/gi,  // OpenAI special tokens
  /\[INST\]|\[\/INST\]/gi,   // Llama instruction tokens
];

// eslint-disable-next-line no-control-regex -- intentional control-character detection for sanitization
const CONTROL_CHAR_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFEFF]/g;

/**
 * Sanitize a user-supplied string for safe inclusion in an LLM prompt.
 *
 * @param input   Raw user input.
 * @param maxLen  Maximum allowed length after sanitization (default: 500).
 * @returns       Cleaned string, truncated if necessary.
 */
export function sanitizePromptInput(input: string, maxLen = 500): string {
  if (typeof input !== 'string') return '';

  let out = input
    // Strip control characters (including null bytes)
    .replace(CONTROL_CHAR_RE, '')
    // Neutralize injection phrases
    .replace(INJECTION_PATTERNS[0], '[REDACTED]')
    .replace(INJECTION_PATTERNS[1], '[REDACTED]')
    .replace(INJECTION_PATTERNS[2], '[REDACTED]')
    .replace(INJECTION_PATTERNS[3], '[REDACTED]')
    .replace(INJECTION_PATTERNS[4], '[REDACTED]')
    .replace(INJECTION_PATTERNS[5], '[REDACTED]')
    .replace(INJECTION_PATTERNS[6], '[REDACTED]')
    .replace(INJECTION_PATTERNS[7], '[REDACTED]')
    .replace(INJECTION_PATTERNS[8], '[role]')
    .replace(INJECTION_PATTERNS[9], '```')
    .replace(INJECTION_PATTERNS[10], '=====')
    .replace(INJECTION_PATTERNS[11], '-----')
    .replace(INJECTION_PATTERNS[12], '*****')
    .replace(INJECTION_PATTERNS[13], '')
    .replace(INJECTION_PATTERNS[14], '')
    .trim();

  // Hard length cap — prevents context window flooding
  if (out.length > maxLen) {
    out = out.slice(0, maxLen).trimEnd() + '…';
  }

  return out;
}

/**
 * Sanitize an object's string fields in-place using the provided field→maxLen map.
 * Returns a new object; the original is not mutated.
 */
export function sanitizeFields<T extends Record<string, unknown>>(
  obj: T,
  fields: Partial<Record<keyof T, number>>,
): T {
  const result = { ...obj };
  for (const [field, maxLen] of Object.entries(fields)) {
    const val = result[field as keyof T];
    if (typeof val === 'string') {
      (result as Record<string, unknown>)[field] = sanitizePromptInput(val, maxLen ?? 500);
    }
  }
  return result;
}
