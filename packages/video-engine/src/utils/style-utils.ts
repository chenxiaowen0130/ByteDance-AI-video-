import type { Transform } from 'shared';

/**
 * Builds a CSS transform string from a Transform object.
 * Returns a flat style object compatible with React/Remotion.
 *
 * Remotion integration: all values are static (not frame-dependent).
 * For animated transforms use the animation runtime which calls
 * this function per frame.
 */
export function transformToCSS(transform: Transform): Record<string, string | number> {
  const transforms: string[] = [];

  // translate
  if (transform.position.x !== 0 || transform.position.y !== 0) {
    transforms.push(`translate(${transform.position.x}px, ${transform.position.y}px)`);
  }

  // scale
  if (transform.scale.x !== 1 || transform.scale.y !== 1) {
    transforms.push(`scale(${transform.scale.x}, ${transform.scale.y})`);
  }

  // rotation
  if (transform.rotation !== 0) {
    transforms.push(`rotate(${transform.rotation}deg)`);
  }

  // skew
  if (transform.skew.x !== 0 || transform.skew.y !== 0) {
    transforms.push(`skew(${transform.skew.x}deg, ${transform.skew.y}deg)`);
  }

  // transform-origin (anchor point as percentage)
  const originX = transform.anchorPoint.x * 100;
  const originY = transform.anchorPoint.y * 100;

  const style: Record<string, string | number> = {
    opacity: transform.opacity,
    transformOrigin: `${originX}% ${originY}%`,
  };

  if (transforms.length > 0) {
    style.transform = transforms.join(' ');
  }

  // clip-path from crop rect
  if (transform.crop) {
    const { top, right, bottom, left } = transform.crop;
    if (top > 0 || right > 0 || bottom > 0 || left > 0) {
      style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px)`;
    }
  }

  return style;
}

/**
 * Merges multiple CSS style objects, with later ones overriding earlier ones.
 */
export function mergeStyles(
  ...styles: Array<Record<string, string | number | undefined | null>>
): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const style of styles) {
    if (!style) continue;
    for (const [key, value] of Object.entries(style)) {
      if (value !== null && value !== undefined) {
        result[key] = value;
      }
    }
  }
  return result;
}

/**
 * Returns absolute fill position styles for Remotion's <AbsoluteFill>.
 */
export function absoluteFillStyle(): Record<string, string | number> {
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column' as const,
  };
}

/**
 * Returns common style properties for a layer node (positioned inside the composition).
 */
export function layerStyle(
  zIndex: number,
  renderLayer: string,
): Record<string, string | number> {
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    zIndex,
    pointerEvents: 'none',
    // The renderLayer hint can be used by a compositor to reorder layers
    // beyond simple zIndex. For Remotion we rely on zIndex + tree order.
    dataRenderLayer: renderLayer,
  };
}
