import { z } from 'zod';
import type { WorkflowNode } from '../workflow/workflow-node';
import type { WorkflowContext } from '../workflow/workflow-context';
import type { LLMProviderInterface } from '../llm/llm-client';
import { parseStructuredOutput } from '../llm/structured-output';
import { buildPromptMessages } from '../llm/prompt-template';
import { ScriptGenerationOutputSchema } from '../types/node-types';
import { UserInputSchema } from '../types/workflow-types';
import {
  SCRIPT_GENERATION_SYSTEM_PROMPT,
  SCRIPT_GENERATION_USER_PROMPT,
} from '../prompts/script-prompt';

/**
 * ScriptGenerationNode: Takes user input → generates a structured video script.
 */
export function createScriptGenerationNode(llm: LLMProviderInterface): WorkflowNode {
  const inputSchema = UserInputSchema;

  return {
    id: 'script-generation',
    type: 'scriptGeneration',
    description: 'Generates a structured video script from user input',
    inputSchema,
    outputSchema: ScriptGenerationOutputSchema,
    inputKey: 'userInput',
    outputKey: 'scriptOutput',

    async execute(input: z.infer<typeof inputSchema>, _context: WorkflowContext) {
      const messages = buildPromptMessages(
        SCRIPT_GENERATION_SYSTEM_PROMPT,
        SCRIPT_GENERATION_USER_PROMPT,
        {
          prompt: input.prompt,
          durationTarget: String(input.durationTarget),
          tone: input.tone,
          productCategory: input.productCategory,
          targetAudience: input.targetAudience,
          stylePreset: input.stylePreset,
          sceneCount: String(input.sceneCount),
        },
      );

      const response = await llm.complete({
        messages,
        responseFormat: 'json_object',
        temperature: 0.7,
      });

      const output = parseStructuredOutput(response.content, ScriptGenerationOutputSchema);
      return output;
    },
  };
}
