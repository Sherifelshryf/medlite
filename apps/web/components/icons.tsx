/**
 * Inline strokes rather than an icon package: a handful of glyphs is not worth
 * a dependency, and these inherit currentColor so they follow status colours.
 */
const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/**
 * Size classes land on the <svg> itself. Wrapping it in an inline element
 * would leave the SVG unconstrained, because inline boxes ignore width and
 * height.
 */
const wrap = (children: React.ReactNode) =>
  function Glyph({ className }: { className?: string }) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...base}>
        {children}
      </svg>
    );
  };

export const Icons = {
  pulse: wrap(<path d="M3 12h4l3-8 4 16 3-8h4" />),
  grid: wrap(<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>),
  calendar: wrap(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></>),
  users: wrap(<><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0M17 11a3 3 0 1 0 0-6M18 20a5.5 5.5 0 0 0-2-4.3" /></>),
  stethoscope: wrap(<><path d="M6 3v5a4 4 0 0 0 8 0V3" /><path d="M10 12v2a5 5 0 0 0 10 0v-1" /><circle cx="20" cy="10" r="2" /></>),
  package: wrap(<><path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></>),
  box: wrap(<><path d="M4 7h16v13H4zM4 7l2-3h12l2 3" /><path d="M9 11h6" /></>),
  chart: wrap(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  shield: wrap(<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" />),
  clock: wrap(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>),
  bell: wrap(<><path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6Z" /><path d="M10.5 20a2 2 0 0 0 3 0" /></>),
  building: wrap(<><rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h6v6" /></>),
  globe: wrap(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18" /></>),
  power: wrap(<><path d="M12 4v8" /><path d="M7.5 6.5a7 7 0 1 0 9 0" /></>),
  plus: wrap(<path d="M12 5v14M5 12h14" />),
  search: wrap(<><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></>),
  play: wrap(<path d="M8 5.5v13l11-6.5-11-6.5Z" />),
  check: wrap(<path d="m5 12.5 4.5 4.5L19 7" />),
  arrow: wrap(<path d="M5 12h14M13 6l6 6-6 6" />),
  warning: wrap(<><path d="M12 4 2.5 20h19L12 4Z" /><path d="M12 10v4M12 17.5v.5" /></>),
  trend: wrap(<><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>),
  /** Banknotes, for cash. */
  cash: wrap(<><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9.5v5M18 9.5v5" /></>),
  /** A payment card, with the magnetic stripe that makes it read as one. */
  card: wrap(<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 9.5h20M5.5 14.5h3" /></>),
  wallet: wrap(<><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18a2 2 0 0 1 2 2v1" /><rect x="3" y="7.5" width="18" height="11.5" rx="2" /><path d="M16.5 13.5h1.5" /></>),
  door: wrap(<><path d="M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17" /><path d="M3 21h18M11.5 12v1.5" /></>),
};

export type IconName = keyof typeof Icons;

export function Icon({ name, className = 'h-4 w-4' }: { name: IconName; className?: string }) {
  const Glyph = Icons[name];
  return <Glyph className={`${className} shrink-0`} />;
}
