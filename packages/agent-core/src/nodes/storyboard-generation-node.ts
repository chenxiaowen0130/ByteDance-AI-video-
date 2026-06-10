import { z } from 'zod';
import type { WorkflowNode } from '../workflow/workflow-node';
import type { WorkflowContext } from '../workflow/workflow-context';
import type { LLMProviderInterface } from '../llm/llm-client';
import { parseStructuredOutput } from '../llm/structured-output';
import { buildPromptMessages } from '../llm/prompt-template';
import { StoryboardGenerationOutputSchema, ScriptGenerationOutputSchema } from '../types/node-types';
import {
  STORYBOARD_GENERATION_SYSTEM_PROMPT,
  STORYBOARD_GENERATION_USER_PROMPT,
} from '../prompts/storyboard-prompt';

/**
 * StoryboardGenerationNode: Takes script → generates detailed visual storyboard.
 */
export function createStoryboardGenerationNode(llm: LLMProviderInterface): WorkflowNode {
  const inputSchema = ScriptGenerationOutputSchema;

  return {
    id: 'storyboard-generation',
    type: 'storyboardGeneration',
    description: 'Converts script into detailed visual storyboard scenes',
    inputSchema,
    outputSchema: StoryboardGenerationOutputSchema,
    inputKey: 'scriptOutput',
    outputKey: 'storyboardOutput',

    async execute(input: z.infer<typeof inputSchema>, _context: WorkflowContext) {
      const scenesJSON = JSON.stringify(input.scenes, null, 2);

      const messages = buildPromptMessages(
        STORYBOARD_GENERATION_SYSTEM_PROMPT,
        STORYBOARD_GENERATION_USER_PROMPT,
        {
          scriptTitle: input.title,
          hook: input.hook,
          body: input.body,
          callToAction: input.callToAction,
          tone: input.tone,
          scenesJSON,
        },
      );

      const response = await llm.complete({
        messages,
        responseFormat: 'json_object',
        temperature: 0.7,
      });

      const output = parseStructuredOutput(response.content, StoryboardGenerationOutputSchema);
      return output;
    },
  };
}
