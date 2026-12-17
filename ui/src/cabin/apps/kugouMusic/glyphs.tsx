import type { ReactNode } from 'react'

/**
 * KuGou Music's playback glyphs: the app's own, so its buttons are SVG like the other players' (the emoji they
 * were — ❚❚ ▶ ⏮ — take the system font's own colours and shape, and change with it). Filled shapes for the
 * buttons, line glyphs for the smaller ones.
 */

interface GlyphProps {
  size: number
}

function Filled({ size, children }: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

function Line({ size, children }: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

export function PlayGlyph({ size }: GlyphProps) {
  return (
    <Filled size={size}>
      <path d="M7 4.8v14.4a.9.9 0 0 0 1.37.77l11.3-7.2a.9.9 0 0 0 0-1.54l-11.3-7.2A.9.9 0 0 0 7 4.8Z" />
    </Filled>
  )
}

export function PauseGlyph({ size }: GlyphProps) {
  return (
    <Filled size={size}>
      <rect x="5.6" y="4.6" width="4.2" height="14.8" rx="1.2" />
      <rect x="14.2" y="4.6" width="4.2" height="14.8" rx="1.2" />
    </Filled>
  )
}

export function NextGlyph({ size }: GlyphProps) {
  return (
    <Filled size={size}>
      <path d="M2.6 6.8v10.4a.8.8 0 0 0 1.23.67L11.6 12.7a.8.8 0 0 0 0-1.4L3.83 6.13a.8.8 0 0 0-1.23.67Z" />
      <path d="M12.4 6.8v10.4a.8.8 0 0 0 1.23.67l7.77-5.17a.8.8 0 0 0 0-1.4l-7.77-5.17a.8.8 0 0 0-1.23.67Z" />
    </Filled>
  )
}

export function PreviousGlyph({ size }: GlyphProps) {
  return (
    <span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}>
      <NextGlyph size={size} />
    </span>
  )
}

export function ShuffleGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="M3 7h3.5c4 0 6 10 10 10H21M3 17h3.5c1.6 0 2.8-1.6 3.8-3.6M13.7 9.6c1-2 2.2-3.6 3.8-3.6H21" />
      <path d="m18.5 3.5 2.5 2.5-2.5 2.5M18.5 14.5l2.5 2.5-2.5 2.5" />
    </Line>
  )
}

export function RepeatGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4" />
      <path d="m17 3 3 3-3 3M7 15l-3 3 3 3" />
    </Line>
  )
}

export function RepeatOneGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4" />
      <path d="m17 3 3 3-3 3M7 15l-3 3 3 3" />
      <path d="M11 10.5 12.4 9.6v4.6" strokeWidth={1.8} />
    </Line>
  )
}

/** The top row's Back (a page's, the app's). */
export function BackGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="M14.5 5 7.5 12l7 7" />
    </Line>
  )
}

/** Now Playing, put away (its own bar). */
export function ChevronDownGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="m6 9.5 6 6 6-6" />
    </Line>
  )
}

/** The Library's refresh: a circle with its arrow. */
export function RefreshGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4v4h-4" />
    </Line>
  )
}

/** The lyrics: lines of a song's words, one shorter than the rest. */
export function LyricsGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="M4 6.5h16M4 11h12M4 15.5h9M4 20h6" />
    </Line>
  )
}

export function FavoriteGlyph({ size, active }: GlyphProps & { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M20.8 8.7c0 4.1-8.8 10.1-8.8 10.1S3.2 12.8 3.2 8.7a4.4 4.4 0 0 1 8.8-1.1 4.4 4.4 0 0 1 8.8 1.1Z" />
    </svg>
  )
}
