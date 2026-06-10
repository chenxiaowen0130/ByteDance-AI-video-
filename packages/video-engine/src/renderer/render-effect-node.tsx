// Effect config type is imported inline below.
// effectToCSS is imported at the call site.

/**
 * Merges an array of effect CSS styles into a single style object.
 * Effect styles include CSS filter functions, box-shadow, and data attributes
 * for effects that cannot be expressed purely in CSS.
 */
export function applyEffectsToStyle(
  effectStyles: Array<Record<string, string | number>>,
): Record<string, string | number> {
  const filterParts: string[] = [];
  const result: Record<string, string | number> = {};

  for (const style of effectStyles) {
    if (!style) continue;

    if (style.filter) {
      filterParts.push(String(style.filter));
    }
    if (style.boxShadow) {
      // Combine box-shadows with comma separation
      if (result.boxShadow) {
        result.boxShadow = `${result.boxShadow}, ${style.boxShadow}`;
      } else {
        result.boxShadow = style.boxShadow;
      }
    }
    // Pass through data attributes for advanced effects
    for (const [key, value] of Object.entries(style)) {
      if (key !== 'filter' && key !== 'boxShadow') {
        result[key] = value;
      }
    }
  }

  if (filterParts.length > 0) {
    result.filter = filterParts.join(' ');
  }

  return result;
}
