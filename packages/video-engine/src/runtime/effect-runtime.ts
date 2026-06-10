import type { EffectConfig } from 'shared';

/**
 * Converts an EffectConfig to CSS filter and style properties.
 * Returns an object with CSS properties to apply to the target element.
 *
 * Supported effects:
 *  - blur
 *  - brightness
 *  - contrast
 *  - saturation
 *  - dropShadow
 *  - glow (approximated with box-shadow + filter)
 *
 * Unsupported effects (chromaKey, lut, customShader) require
 * WebGL/canvas processing and are not implementable via CSS alone.
 * For those, a placeholder style is returned that marks the node
 * as requiring advanced processing.
 */
export function effectToCSS(
  effect: EffectConfig,
): Record<string, string | number> {
  switch (effect.effectType) {
    case 'blur': {
      if (effect.radius <= 0) return {};
      return {
        filter: `blur(${effect.radius}px)`,
      };
    }

    case 'brightness': {
      const val = 1 + effect.amount;
      return {
        filter: `brightness(${val})`,
      };
    }

    case 'contrast': {
      return {
        filter: `contrast(${effect.amount})`,
      };
    }

    case 'saturation': {
      return {
        filter: `saturate(${effect.amount})`,
      };
    }

    case 'dropShadow': {
      const shadow = `${effect.offsetX}px ${effect.offsetY}px ${effect.blurRadius}px ${effect.color}`;
      return {
        filter: `drop-shadow(${shadow})`,
      };
    }

    case 'glow': {
      // Glow approximated by a combination of box-shadow and blur
      const glowColor = effect.color;
      const glowRadius = effect.radius;
      const intensity = effect.intensity;
      return {
        boxShadow: `0 0 ${glowRadius}px ${glowColor}, 0 0 ${glowRadius * 2}px ${glowColor}`,
        filter: `brightness(${1 + intensity * 0.3})`,
      };
    }

    case 'chromaKey': {
      // Chroma key requires pixel-level processing (WebGL or canvas).
      // Mark the node so the actual compositor can apply it.
      return {
        dataChromaKey: `${effect.color}`,
        dataChromaKeyTolerance: `${effect.tolerance}`,
      };
    }

    case 'lut': {
      // LUT requires fragment shader processing.
      return {
        dataLutUrl: effect.lutUrl,
      };
    }

    case 'customShader': {
      return {
        dataShaderEffect: 'custom',
      };
    }

    default: {
      return {};
    }
  }
}

/**
 * Merges multiple effect styles into a single CSS filter string.
 * Multiple filters are concatenated with spaces.
 */
export function mergeEffectStyles(
  effects: Array<Record<string, string | number>>,
): Record<string, string | number> {
  const filterParts: string[] = [];
  const additional: Record<string, string | number> = {};

  for (const style of effects) {
    if (style.filter) {
      filterParts.push(String(style.filter));
    }
    for (const [key, value] of Object.entries(style)) {
      if (key !== 'filter') {
        additional[key] = value;
      }
    }
  }

  if (filterParts.length > 0) {
    additional.filter = filterParts.join(' ');
  }

  return additional;
}
