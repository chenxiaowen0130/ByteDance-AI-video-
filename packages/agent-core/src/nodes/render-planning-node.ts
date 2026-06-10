import { z } from 'zod';
import type { WorkflowNode } from '../workflow/workflow-node';
import type { WorkflowContext } from '../workflow/workflow-context';
import type { LLMProviderInterface } from '../llm/llm-client';
import { parseStructuredOutput } from '../llm/structured-output';
import { buildPromptMessages } from '../llm/prompt-template';
import { RenderPlanningOutputSchema, CompositionGenerationOutputSchema } from '../types/node-types';
import {
  RENDER_PLANNING_SYSTEM_PROMPT,
  RENDER_PLANNING_USER_PROMPT,
} from '../prompts/render-prompt';

/**
 * RenderPlanningNode: Takes composition plans → generates render instructions.
 */
export function createRenderPlanningNode(llm: LLMProviderInterface): WorkflowNode {
  const inputSchema = CompositionGenerationOutputSchema;

  return {
    id: 'render-planning',
    type: 'renderPlanning',
    description: 'Plans render instructions for each composition',
    inputSchema,
    outputSchema: RenderPlanningOutputSchema,
    inputKey: 'compositionOutput',
    outputKey: 'renderPlanOutput',

    async execute(input: z.infer<typeof inputSchema>, _context: WorkflowContext) {
      const compositionJSON = JSON.stringify(input.compositions, null, 2);

      const messages = buildPromptMessages(
        RENDER_PLANNING_SYSTEM_PROMPT,
        RENDER_PLANNING_USER_PROMPT,
        { compositionJSON },
      );

      const response = await llm.complete({
        messages,
        responseFormat: 'json_object',
        temperature: 0.5,
      });

      const output = parseStructuredOutput(response.content, RenderPlanningOutputSchema);
      return output;
    },
  };
}
