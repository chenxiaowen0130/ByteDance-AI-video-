/**
 * Edit Intent Parser — converts natural language editing commands
 * into structured edit intents that can be resolved to EditOperations.
 *
 * Intent types are designed to cover the most common editing scenarios
 * in video composition without requiring explicit node IDs from the user.
 */

import type { CompositionNode, SceneComposition } from 'shared';

// ── Intent Types ────────────────────────────────────────────────

export type EditAction =
  | 'move'
  | 'resize'
  | 'changeText'
  | 'changeFont'
  | 'changeColor'
  | 'changeOpacity'
  | 'changeSpeed'
  | 'replace'
  | 'delete'
  | 'duplicate'
  | 'addEffect'
  | 'removeEffect'
  | 'reorder'
  | 'align';

export type TargetDescriptor =
  | { kind: 'selected'; nodeIds: string[] }
  | { kind: 'byType'; nodeType: CompositionNode['type'] }
  | { kind: 'byText'; contains: string }
  | { kind: 'byLabel'; label: string }
  | { kind: 'byPosition'; position: 'top' | 'bottom' | 'left' | 'right' | 'center' }
  | { kind: 'byId'; nodeId: string };

export interface ParsedEditIntent {
  action: EditAction;
  target: TargetDescriptor;
  params: Record<string, unknown>;
  confidence: number; // 0-1, how confident the parser is
  rawCommand: string;
}

// ── Intent Parser ───────────────────────────────────────────────

interface IntentPattern {
  pattern: RegExp;
  action: EditAction;
  extractParams: (match: RegExpMatchArray) => Record<string, unknown>;
  extractTarget: (match: RegExpMatchArray) => TargetDescriptor;
}

const INTENT_PATTERNS: IntentPattern[] = [
  // Move: "move the text to the top", "move this left"
  {
    pattern: /move\s+(the\s+)?(\w+)\s+(to\s+(the\s+)?)?(top|bottom|left|right|center)/i,
    action: 'move',
    extractParams: (m) => ({ direction: m[5]!.toLowerCase() }),
    extractTarget: (m) => ({ kind: 'byType', nodeType: mapWordToNodeType(m[2]!) }),
  },
  // Resize: "make it bigger", "make the image smaller", "scale to 150%"
  {
    pattern: /(?:make|scale)\s+(it|the\s+(\w+))\s+(bigger|smaller|larger|(?:to\s+)?(\d+)%)/i,
    action: 'resize',
    extractParams: (m) => {
      const pct = m[4] ? parseInt(m[4]) / 100 : (m[3] === 'bigger' || m[3] === 'larger' ? 1.2 : 0.8);
      return { scale: pct };
    },
    extractTarget: (m) => m[2] ? { kind: 'byType', nodeType: mapWordToNodeType(m[2]) } : { kind: 'selected', nodeIds: [] },
  },
  // Change text: "change the text to 'Buy Now'"
  {
    pattern: /change\s+(the\s+)?text\s+to\s+['"](.+?)['"]/i,
    action: 'changeText',
    extractParams: (m) => ({ text: m[2]! }),
    extractTarget: () => ({ kind: 'byType', nodeType: 'text' }),
  },
  // Change font: "change font to Arial"
  {
    pattern: /(?:change\s+)?font\s+(?:to\s+)?(.+)/i,
    action: 'changeFont',
    extractParams: (m) => ({ fontFamily: m[1]!.trim() }),
    extractTarget: () => ({ kind: 'byType', nodeType: 'text' }),
  },
  // Change color: "make this red", "change color to #FF0000"
  {
    pattern: /(?:make|change)\s+(it|this|the\s+\w+)\s+(red|blue|green|yellow|white|black|purple|orange|pink|gray|#[\da-fA-F]{3,6})/i,
    action: 'changeColor',
    extractParams: (m) => ({ color: normalizeColor(m[2]!) }),
    extractTarget: () => ({ kind: 'selected', nodeIds: [] }),
  },
  // Change opacity: "make it more transparent", "opacity to 50%"
  {
    pattern: /(?:opacity|transparen)\w*\s+(?:to\s+)?(\d+)%?|make\s+it\s+(more|less)\s+transparent/i,
    action: 'changeOpacity',
    extractParams: (m) => {
      if (m[1]) return { opacity: parseInt(m[1]) / 100 };
      return { opacity: m[2] === 'more' ? 0.5 : 1.0 };
    },
    extractTarget: () => ({ kind: 'selected', nodeIds: [] }),
  },
  // Change speed: "speed up 2x", "play at half speed"
  {
    pattern: /speed\s+(up|down)\s*(\d*\.?\d*)x?|play\s+at\s+(half|double|(\d+)%)\s+speed/i,
    action: 'changeSpeed',
    extractParams: (m) => {
      if (m[1] === 'up') return { speed: parseFloat(m[2] || '2') };
      if (m[1] === 'down') return { speed: 1 / parseFloat(m[2] || '2') };
      if (m[3] === 'half') return { speed: 0.5 };
      if (m[3] === 'double') return { speed: 2 };
      if (m[4]) return { speed: parseInt(m[4]) / 100 };
      return { speed: 1 };
    },
    extractTarget: () => ({ kind: 'selected', nodeIds: [] }),
  },
  // Delete: "delete this", "remove the image"
  {
    pattern: /(?:delete|remove)\s+(the\s+)?(\w+)/i,
    action: 'delete',
    extractParams: () => ({}),
    extractTarget: (m) => ({ kind: 'byType', nodeType: mapWordToNodeType(m[2]!) }),
  },
  // Duplicate: "duplicate this", "copy the text"
  {
    pattern: /(?:duplicate|copy|clone)\s+(the\s+)?(\w*)/i,
    action: 'duplicate',
    extractParams: () => ({}),
    extractTarget: (m) => m[2] ? { kind: 'byType', nodeType: mapWordToNodeType(m[2]) } : { kind: 'selected', nodeIds: [] },
  },
  // Add effect: "add a blur", "apply shadow effect"
  {
    pattern: /(?:add|apply)\s+(?:a\s+)?(\w+)\s+effect/i,
    action: 'addEffect',
    extractParams: (m) => ({ effectType: m[1]!.toLowerCase() }),
    extractTarget: () => ({ kind: 'selected', nodeIds: [] }),
  },
  // Reorder: "bring to front", "send to back"
  {
    pattern: /(?:bring|move)\s+(?:to\s+)?(front|forward|back|backward)/i,
    action: 'reorder',
    extractParams: (m) => ({ direction: m[1]!.toLowerCase() }),
    extractTarget: () => ({ kind: 'selected', nodeIds: [] }),
  },
  // Align: "align center", "align left"
  {
    pattern: /align\s+(left|center|right|top|bottom|middle)/i,
    action: 'align',
    extractParams: (m) => ({ alignment: m[1]!.toLowerCase() }),
    extractTarget: () => ({ kind: 'selected', nodeIds: [] }),
  },
];

function mapWordToNodeType(word: string): CompositionNode['type'] {
  const lower = word.toLowerCase();
  if (/(video|clip|footage|movie)/.test(lower)) return 'video';
  if (/(image|photo|picture|img)/.test(lower)) return 'image';
  if (/(text|title|caption|subtitle|label)/.test(lower)) return 'text';
  if (/(shape|rect|circle|box)/.test(lower)) return 'shape';
  if (/(audio|sound|music)/.test(lower)) return 'audio';
  if (/(group|container)/.test(lower)) return 'group';
  return 'text'; // default
}

function normalizeColor(color: string): string {
  const colorMap: Record<string, string> = {
    red: '#FF0000', blue: '#0000FF', green: '#00FF00',
    yellow: '#FFFF00', white: '#FFFFFF', black: '#000000',
    purple: '#800080', orange: '#FFA500', pink: '#FFC0CB', gray: '#808080',
  };
  return colorMap[color.toLowerCase()] ?? color;
}

// ── Public API ──────────────────────────────────────────────────

/**
 * Parse a natural language editing command into a structured intent.
 * Returns an array of possible intents sorted by confidence.
 */
export function parseEditCommand(
  command: string,
  _composition?: SceneComposition,
): ParsedEditIntent[] {
  const results: ParsedEditIntent[] = [];

  for (const { pattern, action, extractParams, extractTarget } of INTENT_PATTERNS) {
    const match = command.match(pattern);
    if (match) {
      results.push({
        action,
        target: extractTarget(match),
        params: extractParams(match),
        confidence: computeConfidence(match),
        rawCommand: command,
      });
    }
  }

  return results.sort((a, b) => b.confidence - a.confidence);
}

function computeConfidence(match: RegExpMatchArray): number {
  // Longer matches = higher confidence
  const matchLength = match[0].length;
  const totalLength = match.input?.length ?? matchLength;
  const coverage = matchLength / Math.max(totalLength, 1);

  // Number of captured groups that matched
  const capturedGroups = match.slice(1).filter((g) => g !== undefined).length;
  const groupBonus = capturedGroups * 0.1;

  return Math.min(1, coverage * 0.6 + groupBonus + 0.2);
}
