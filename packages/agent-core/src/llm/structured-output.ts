import { z } from 'zod';

/**
 * Utility to extract structured JSON from LLM responses
 * and validate against a zod schema.
 *
 * Handles:
 *  - JSON extraction from markdown code blocks
 *  - Trimming and basic sanitization
 *  - Zod schema validation with descriptive error messages
 */
export function parseStructuredOutput<T>(
  rawContent: string,
  schema: z.ZodType<T>,
): T {
  let jsonStr = rawContent.trim();

  // Extract JSON from markdown code blocks if present
  const jsonBlockMatch = jsonStr.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (jsonBlockMatch) {
    jsonStr = jsonBlockMatch[1].trim();
  }

  // Try to parse as JSON
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    // If the raw content is already valid JSON, it would have been parsed above.
    // If not, it might be wrapped in other text.
    throw new Error(
      `Failed to parse LLM output as JSON. Raw output:\n${rawContent.slice(0, 500)}`,
    );
  }

  // Validate against schema
  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(
      `LLM output failed schema validation:\n${issues}\n\nReceived:\n${JSON.stringify(parsed, null, 2).slice(0, 500)}`,
    );
  }

  return result.data;
}
