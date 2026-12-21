import { type CSSProperties, type KeyboardEvent, useRef, useState } from 'react'
import './volumeSlider.css'

/** Where the pointer is along the bar, 0 to 1. */
function shareAt(bar: HTMLElement, event: { clientX: number }): number {
  const box = bar.getBoundingClientRect()
  return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
}

/** The volume a step key takes it (`VOLUME_STEP`, the keybinds'): onto the step (a volume between two goes to the
 * next one), as `keybinds.ts` steps it. */
function stepped(volume: number, direction: 1 | -1, step: number): number {
  const steps = Math.round(1 / step)
  const at = volume * steps
  const on = Math.abs(at - Math.round(at)) < 0.01 ? Math.round(at) : null
  const next = on !== null ? on + direction : direction > 0 ? Math.ceil(at) : Math.floor(at)
  return Math.min(steps, Math.max(0, next)) / steps
}

/**
 * The cab's volume control, one for every player: the speaker (pressed, it mutes, or plays again as loud as it
 * was) and a bar dragged to a level. The player brings its own colours (`--vol-fg`, `--vol-fill`, `--vol-track`);
 * with none set, the text's own.
 */
export function VolumeSlider({
  volume,
  onChange,
  label,
  muteLabel,
  unmuteLabel,
  className = '',
  step = 0.05,
  onGrab,
  restore,
}: {
  /** 0 to 1. */
  volume: number
  /** A new level (`done`: the drag or press let go — the player's own choice, kept for next time). */
  onChange(share: number, done?: boolean): void
  /** What the bar is, for a reader ("Volume"). */
  label: string
  /** What the speaker does now: mute a volume above none, or bring the last one back. */
  muteLabel: string
  unmuteLabel: string
  className?: string
  /** How far a step key (the arrows) moves it; 5% as the keybinds do. */
  step?: number
  /** The bar taken hold of (true) and let go (false): where it sits in something that goes away by itself (the
   * video widget's controls), it stays while it's dragged. */
  onGrab?(grabbed: boolean): void
  /** A level above none the player still keeps while it's muted (muted from its own controls): where the speaker
   * brings it back to, over what was last set here. */
  restore?: number
}) {
  const bar = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  // The last level above none: the speaker puts it back as it unmutes.
  const before = useRef(volume > 0 ? volume : 0.5)
  if (volume > 0) before.current = volume
  else if (restore !== undefined && restore > 0) before.current = restore
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = stepped(volume, 1, step)
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = stepped(volume, -1, step)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = 1
    if (next === null) return
    event.preventDefault()
    onChange(next, true)
  }
  return (
    <div className={`volume-slider${dragging ? ' dragging' : ''}${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className="volume-slider-mute"
        aria-label={volume === 0 ? unmuteLabel : muteLabel}
        aria-pressed={volume === 0}
        onClick={() => {
          if (volume > 0) before.current = volume
          onChange(volume > 0 ? 0 : before.current, true)
        }}
      >
        <SpeakerGlyph volume={volume} />
      </button>
      <div
        ref={bar}
        className="volume-slider-bar"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(volume * 100)}
        style={{ '--share': volume } as CSSProperties}
        onKeyDown={keys}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          setDragging(true)
          onGrab?.(true)
          onChange(shareAt(bar.current!, event))
        }}
        onPointerMove={(event) => {
          if (!dragging) return
          onChange(shareAt(bar.current!, event))
        }}
        onPointerUp={(event) => {
          if (!dragging) return
          onChange(shareAt(bar.current!, event), true)
          setDragging(false)
          onGrab?.(false)
        }}
        onPointerCancel={() => {
          setDragging(false)
          onGrab?.(false)
        }}
      >
        <span className="volume-slider-fill" />
      </div>
    </div>
  )
}

/** A speaker: quiet (no waves, crossed out at none) to loud (three). */
function SpeakerGlyph({ volume }: { volume: number }) {
  const waves = volume === 0 ? 0 : volume < 0.34 ? 1 : volume < 0.67 ? 2 : 3
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9.2h3.6L11.5 5v14l-4.9-4.2H3z" fill="currentColor" strokeLinejoin="round" />
      {waves === 0 && <path d="m15.5 9.5 5 5m0-5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
      {waves >= 1 && (
        <path d="M14.5 9.6a3.4 3.4 0 0 1 0 4.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
      {waves >= 2 && (
        <path d="M16.9 7.3a6.6 6.6 0 0 1 0 9.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
      {waves >= 3 && (
        <path d="M19.3 5a9.8 9.8 0 0 1 0 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  )
}
