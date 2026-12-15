// Inline 16px stroke glyphs for the overlay tools and header. Local assets only: the overlay
// bundle stays small and works offline.

const base = {
  viewBox: '0 0 16 16',
  width: 16,
  height: 16,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
}

export function IconAnswer(): React.JSX.Element {
  return (
    <svg {...base}>
      <path d="M8 1.8 9.3 6l4.2 1.3-4.2 1.3L8 12.8 6.7 8.6 2.5 7.3 6.7 6z" />
    </svg>
  )
}

export function IconAsk(): React.JSX.Element {
  return (
    <svg {...base}>
      <path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z" />
      <path d="M6.6 5.9a1.5 1.5 0 1 1 2 1.4c-.4.2-.6.5-.6.9M8 9.4v.1" />
    </svg>
  )
}

export function IconScreen(): React.JSX.Element {
  return (
    <svg {...base}>
      <rect x="1.8" y="2.5" width="12.4" height="8.5" rx="1.2" />
      <path d="M5.5 13.8h5M8 11v2.8" />
    </svg>
  )
}

export function IconContext(): React.JSX.Element {
  return (
    <svg {...base}>
      <path d="M4 1.8h5.5L12.5 5v9.2H4z" />
      <path d="M9.3 1.8V5h3.2M6 8h4.5M6 10.8h4.5" />
    </svg>
  )
}

export function IconGhost(): React.JSX.Element {
  return (
    <svg {...base}>
      <path d="M3.5 14V7a4.5 4.5 0 0 1 9 0v7l-1.5-1.2L9.5 14 8 12.8 6.5 14 5 12.8z" />
      <path d="M6.3 7v.1M9.7 7v.1" />
    </svg>
  )
}

export function IconMore(): React.JSX.Element {
  return (
    <svg {...base}>
      <path d="M3.5 8v.1M8 8v.1M12.5 8v.1" strokeWidth={2.2} />
    </svg>
  )
}

const paths = {
  window: 'M1 3h14v10H1zM1 6h14M3 4.5h1',
  region: 'M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4M5 8h6M8 5v6',
  warning: 'M8 2 15 14H1Z M8 6v3m0 2v.2',
  preferences: 'M2 4h3m3 0h6M2 8h7m3 0h2M2 12h2m3 0h7M5 2.5h3v3H5zM9 6.5h3v3H9zM4 10.5h3v3H4z',
  layers: 'M1 5 8 2l7 3-7 3zM1 8l7 3 7-3M1 11l7 3 7-3',
  image: 'M2 2h12v12H2zM2 11l4-4 3 3 2-2 3 3M10 5h1v1h-1z',
  paste: 'M5 3H3v11h10V3h-2M5 2h6v3H5zM6 8h4m-4 3h4',
  note: 'M3 2h10v8l-4 4H3zM9 14v-4h4M5 5h6M5 8h2',
  pin: 'M9 1l6 6-3 1-3 4-5-5 4-3zM6 10l-5 5',
  slide: 'M1 3h14M3 3v8h10V3M5 9l2-2 2 1 2-3M8 11v1l-3 2M8 12l3 2',
  send: 'M8 14V2M3 7l5-5 5 5',
  audience: 'M1 13a5 5 0 0 1 10 0M4 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M11 4a2 2 0 0 1 0 4m1 1q3 1 3 4',
  bolt: 'M9 1 3 9h4l-1 6 7-9H9Z',
}
export function Glyph({ name }: { name: keyof typeof paths }) {
  return (
    <svg {...base}>
      <path d={paths[name]} />
    </svg>
  )
}
