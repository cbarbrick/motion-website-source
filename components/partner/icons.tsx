// Line icons for the partner portal (inline SVG paths, 24px grid). No emoji anywhere.
const PATHS = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  blueprint: 'M9 4l-6 2v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  shop: 'M6 8h12l1 12H5L6 8zM9 8V6a3 3 0 0 1 6 0v2',
  links: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  sales: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  team: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  payouts: 'M3 7h18v12H3zM3 7l2-3h12l2 3M16 13h2',
  resources: 'M3 6h6l2 2h10v11H3z',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  share: 'M8 11l8-5M8 13l8 5M8 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0M22 4a3 3 0 1 0-6 0 3 3 0 0 0 6 0M22 20a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  check: 'M20 6 9 17l-5-5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
  tree: 'M12 3v6M5 21v-6h14v6M12 9v6M3 21h4M10 21h4M17 21h4M9 3h6',
  flag: 'M5 21V4M5 4h12l-2 4 2 4H5',
  report: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  key: 'M14 10a4 4 0 1 0-4 4l-6 6v-3h3v-3h3l1-1',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M9 7h6',
  signout: 'M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M9 3l10 3v12l-10 3V3zM13 12h.01',
} as const

export type IconName = keyof typeof PATHS

export default function Icon({ name, size = 22, stroke = 2 }: { name: IconName; size?: number; stroke?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}
