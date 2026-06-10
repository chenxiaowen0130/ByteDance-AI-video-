import { z } from 'zod';
import type { WorkflowNode } from '../workflow/workflow-node';
import type { WorkflowContext } from '../workflow/workflow-context';
import type { LLMProviderInterface } from '../llm/llm-client';
import { parseStructuredOutput } from '../llm/structured-output';
import { buildPromptMessages } from '../llm/prompt-template';
import { CompositionGenerationOutputSchema, StoryboardGenerationOutputSchema } from '../types/node-types';
import {
  COMPOSITION_GENERATION_SYSTEM_PROMPT,
  COMPOSITION_GENERATION_USER_PROMPT,
} from '../prompts/composition-prompt';

/**
 * CompositionGenerationNode: Takes storyboard → generates composition tree plans.
 */
export function createCompositionGenerationNode(llm: LLMProviderInterface): WorkflowNode {
  const inputSchema = StoryboardGenerationOutputSchema;

  return {
    id: 'composition-generation',
    type: 'compositionGeneration',
    description: 'Generates composition tree plans for each storyboard scene',
    inputSchema,
    outputSchema: CompositionGenerationOutputSchema,
    inputKey: 'storyboardOutput',
    outputKey: 'compositionOutput',

    async execute(input: z.infer<typeof inputSchema>, _context: WorkflowContext) {
      const storyboardJSON = JSON.stringify(input.scenes, null, 2);

      const messages = buildPromptMessages(
        COMPOSITION_GENERATION_SYSTEM_PROMPT,
        COMPOSITION_GENERATION_USER_PROMPT,
        { storyboardJSON },
      );

      const response = await llm.complete({
        messages,
        responseFormat: 'json_object',
        temperature: 0.7,
      });

      const output = parseStructuredOutput(response.content, CompositionGenerationOutputSchema);
      return output;
    },
  };
}
