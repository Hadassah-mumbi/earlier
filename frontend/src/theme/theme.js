// JS side of the palette tokens. Colours are read from the CSS variables in tokens.css, so there is one source of truth.
const NAMES = {
  bgDeep: '--bg-deep', bgPanel: '--bg-panel', textPrimary: '--text-primary', textMuted: '--text-muted',
  accentWarm: '--accent-warm', accentCool: '--accent-cool', accentAlert: '--accent-alert', grid: '--grid',
};

export function readTheme(el = document.documentElement) {
  const styles = getComputedStyle(el);
  const theme = {};
  for (const [key, cssVar] of Object.entries(NAMES)) {
    theme[key] = styles.getPropertyValue(cssVar).trim();
    if (!theme[key]) throw new Error(`Missing colour token ${cssVar}. Is theme/tokens.css loaded?`);
  }
  return theme;
}

/** "#rrggbb" (or "rgb(...)") plus an opacity -> "rgba(...)" */
export function withAlpha(color, alpha) {
  const hex = /^#?([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  const rgb = /rgba?\(([^)]+)\)/.exec(color);
  if (rgb) {
    const [r, g, b] = rgb[1].split(',').map((x) => parseFloat(x));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  throw new Error(`Cannot parse colour: ${color}`);
}
