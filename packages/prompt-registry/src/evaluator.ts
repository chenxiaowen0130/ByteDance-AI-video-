/**
 * LLM-as-Judge evaluator — scores generated outputs for automated quality regression testing.
 *
 * When a prompt is updated, this evaluator can run the old and new prompts
 * against a set of test inputs and compare scores (relevance, creativity, compliance)
 * to detect regressions before deployment.
 */

export interface EvaluationScore {
  relevance: number;    // 0-1: how relevant to the input
  creativity: number;   // 0-1: novelty and engagement
  compliance: number;   // 0-1: adherence to platform policies
  overall: number;      // 0-1: weighted average
}

export interface EvaluationResult {
  promptName: string;
  version: number;
  input: string;
  output: string;
  score: EvaluationScore;
  passed: boolean;
}

const DEFAULT_THRESHOLD = 0.6;

/**
 * Simple rule-based evaluator (no LLM call needed for basic checks).
 * For production, replace with a real LLM-as-judge call.
 */
export function evaluateOutput(
  promptName: string,
  version: number,
  input: string,
  output: string,
  threshold = DEFAULT_THRESHOLD,
): EvaluationResult {
  // Relevance: output mentions key terms from input
  const inputTerms = input.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const matchCount = inputTerms.filter((t) => output.toLowerCase().includes(t)).length;
  const relevance = inputTerms.length > 0 ? matchCount / inputTerms.length : 0.5;
  const relevanceScore = Math.min(1, Math.max(0, relevance));

  // Creativity: output length vs input length ratio (very rough heuristic)
  const creativityRatio = Math.min(output.length / Math.max(input.length, 1), 3);
  const creativityScore = Math.min(1, creativityRatio / 2);

  // Compliance: check for common prohibited terms
  const prohibitedTerms = ['guaranteed', '100%', 'cure', 'best in the world', 'free money'];
  const violationCount = prohibitedTerms.filter((t) => output.toLowerCase().includes(t)).length;
  const complianceScore = Math.max(0, 1 - violationCount * 0.3);

  const overall = relevanceScore * 0.4 + creativityScore * 0.3 + complianceScore * 0.3;

  return {
    promptName,
    version,
    input,
    output: output.slice(0, 200),
    score: {
      relevance: Math.round(relevanceScore * 100) / 100,
      creativity: Math.round(creativityScore * 100) / 100,
      compliance: Math.round(complianceScore * 100) / 100,
      overall: Math.round(overall * 100) / 100,
    },
    passed: overall >= threshold,
  };
}
