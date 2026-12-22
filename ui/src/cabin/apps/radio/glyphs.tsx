import type { ReactNode } from 'react'

/**
 * Radio's glyphs: the app's own, SVG like the other players' (a broadcast tower for stations without a logo,
 * and the playback glyphs). Filled shapes for the buttons, line glyphs for the smaller ones.
 */

interface GlyphProps {
  size: number
}

function Filled({ size, children }: GlyphProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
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

export function BackGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="M14.6 5.4 8 12l6.6 6.6" />
    </Line>
  )
}

export function ChevronDownGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <path d="m5.4 9.4 6.6 6.6 6.6-6.6" />
    </Line>
  )
}

/** The heart: a station favorite (filled when it is one). */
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

/** A broadcast tower: the mark of a station with no logo of its own. */
export function TowerGlyph({ size }: GlyphProps) {
  return (
    <Line size={size}>
      <circle cx="12" cy="10" r="1.6" fill="currentColor" stroke="none" />
      <path d="M8.4 6.4a5 5 0 0 0 0 7.2M15.6 6.4a5 5 0 0 1 0 7.2" />
      <path d="M5.8 3.8a8.6 8.6 0 0 0 0 12.4M18.2 3.8a8.6 8.6 0 0 1 0 12.4" opacity=".55" />
      <path d="M12 11.6 9.4 20m2.6-8.4L14.6 20" />
    </Line>
  )
}
