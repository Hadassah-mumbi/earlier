// Original mark: two figures walking, each carrying a bag. Colours come from the palette tokens.
export default function Logo({ size = 34, title = 'EARLIER logo' }) {
  return (
    <svg width={size * 1.25} height={size} viewBox="0 0 50 40" role="img" aria-label={title} focusable="false">
      <title>{title}</title>
      <g style={{ stroke: 'var(--accent-warm)', fill: 'none', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' }}>
        {/* walker 1 (front) */}
        <path d="M14 14 L14 24 M14 17 L9 22 M14 17 L19 20 M14 24 L10 35 M14 24 L19 35" />
        {/* walker 2 (behind, a little smaller) */}
        <path d="M34 15 L34 24 M34 18 L30 22 M34 18 L39 21 M34 24 L31 34 M34 24 L38 34" style={{ stroke: 'var(--text-primary)' }} />
      </g>
      <circle cx="14" cy="8.5" r="3.6" style={{ fill: 'var(--accent-warm)' }} />
      <circle cx="34" cy="9.5" r="3.4" style={{ fill: 'var(--text-primary)' }} />
      {/* bags */}
      <rect x="4.5" y="19" width="6.5" height="9" rx="1.6" style={{ fill: 'var(--accent-alert)' }} />
      <rect x="39.5" y="19" width="6" height="8.5" rx="1.6" style={{ fill: 'var(--accent-alert)' }} />
    </svg>
  );
}
