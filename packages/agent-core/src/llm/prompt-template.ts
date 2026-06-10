/**
 * Simple prompt template engine.
 * Supports variable injection via {{variableName}} syntax.
 */

export interface PromptTemplateVariables {
  [key: string]: string | number | boolean;
}

/**
 * Renders a prompt template by replacing {{variable}} placeholders.
 * Throws if a required variable is missing (unless `allowMissing` is true).
 */
export function renderPromptTemplate(
  template: string,
  variables: PromptTemplateVariables,
  allowMissing = false,
): string {
  let result = template;

  for (const [key, value] of Object.entries(variables)) {
    const placeholder = `{{${key}}}`;
    result = result.replaceAll(placeholder, String(value));
  }

  if (!allowMissing) {
    const missing = result.match(/\{\{(\w+)\}\}/g);
    if (missing) {
      throw new Error(
        `Prompt template has unresolved variables: ${missing.join(', ')}`,
      );
    }
  }

  return result;
}

/**
 * Builds an LLM message array from system and user prompt templates.
 */
export function buildPromptMessages(
  systemTemplate: string,
  userTemplate: string,
  variables: PromptTemplateVariables,
): Array<{ role: 'system' | 'user'; content: string }> {
  return [
    {
      role: 'system',
      content: renderPromptTemplate(systemTemplate, variables),
    },
    {
      role: 'user',
      content: renderPromptTemplate(userTemplate, variables),
    },
  ];
}
