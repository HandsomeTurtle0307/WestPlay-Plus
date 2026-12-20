import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCabin, useLive } from '../state/store'
import { CONNECTING_MS, SPLASH_MS } from '../state/power'
import { type MusicPlayer, pauseMusicWithGame } from './musicWithGame'

// These tests run in node: the cabin's stores expect a browser's window and storage as they load.
vi.hoisted(() => {
  const kept = new Map<string, string>()
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, String(value)),
    removeItem: (key: string) => void kept.delete(key),
    clear: () => kept.clear(),
  }
  Object.assign(globalThis, {
    window: globalThis,
    location: { origin: 'http://localhost', search: '', href: 'http://localhost/' },
    localStorage: storage,
    sessionStorage: { ...storage },
    document: {
      documentElement: { lang: '', dataset: {}, style: {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => null,
      hidden: false,
      visibilityState: 'visible',
    },
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  })
})

/** A player recording what was asked of it; `start()` as it sounds again. */
function player(playing = true) {
  const listeners = new Set<(started: boolean) => void>()
  const state = { playing, sent: [] as number[], pauses: 0, resumes: 0 }
  const it: MusicPlayer = {
    name: 'test player',
    playingHere: () => state.playing,
    pauseHere: () => {
      state.playing = false
      state.pauses += 1
    },
    resumeHere: () => {
      state.resumes += 1
      state.playing = true
      for (const listener of listeners) listener(true)
    },
    volume: () => 0.8,
    sendVolume: (share) => state.sent.push(share),
    setVolume: () => {},
    skip: () => {},
    subscribe: (changed) => {
      listeners.add(changed)
      return () => listeners.delete(changed)
    },
  }
  return { it, state }
}

/** The game's telemetry as the cabin sees it: running, or paused with its menu up. */
function telemetry(paused = false) {
  // Only the fields `isAway` reads matter here; the host sends the rest.
  useLive.setState({ telemetry: { paused } as never })
}

/** The electrics switched, and the screen's boot ticks through to `on`. */
function powerCycle(on: boolean) {
  useCabin.getState().powerEvent({ type: 'electrics', on: false, at: 0 })
  if (!on) return
  useCabin.getState().powerEvent({ type: 'electrics', on: true, at: 100, truckScreen: true })
  useCabin.getState().powerEvent({ type: 'tick', at: 100 + SPLASH_MS })
  useCabin.getState().powerEvent({ type: 'tick', at: 100 + SPLASH_MS + CONNECTING_MS })
}

describe('the music with the truck’s electrics', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useLive.setState({ telemetry: null, gameShown: true, menuGone: false })
    useCabin.setState({ power: { phase: 'on', since: 0, observed: true } })
    telemetry(false)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pauses at once as the electrics cut, and plays on where it left once the screen is back on', () => {
    const { it: music, state } = player(true)
    const stop = pauseMusicWithGame(music)
    powerCycle(false)
    expect(state.pauses).toBe(1)
    expect(state.playing).toBe(false)
    // Electrics on: its screen boots (splash, connecting); nothing sounds before it's on.
    useCabin.getState().powerEvent({ type: 'electrics', on: true, at: 100, truckScreen: true })
    expect(useCabin.getState().power.phase).toBe('splash')
    useCabin.getState().powerEvent({ type: 'tick', at: 100 + SPLASH_MS })
    expect(state.resumes).toBe(0)
    useCabin.getState().powerEvent({ type: 'tick', at: 100 + SPLASH_MS + CONNECTING_MS })
    expect(useCabin.getState().power.phase).toBe('on')
    expect(state.resumes).toBe(1)
    vi.advanceTimersByTime(400)
    expect(state.playing).toBe(true)
    stop()
  })

  it('leaves a pause the player chose as a pause', () => {
    const { it: music, state } = player(false)
    const stop = pauseMusicWithGame(music)
    powerCycle(true)
    expect(state.pauses).toBe(0)
    expect(state.resumes).toBe(0)
    expect(state.playing).toBe(false)
    stop()
  })

  it('does not resume a song when the game closed (its players went with it)', () => {
    const { it: music, state } = player(true)
    const stop = pauseMusicWithGame(music)
    // The game closing clears its telemetry before the screen goes off.
    useLive.setState({ telemetry: null })
    powerCycle(true)
    expect(state.pauses).toBe(1)
    expect(state.resumes).toBe(0)
    stop()
  })

  it('waits while the game is paused, and plays on when it runs again', () => {
    const { it: music, state } = player(true)
    const stop = pauseMusicWithGame(music)
    powerCycle(false)
    telemetry(true)
    powerCycle(true)
    expect(useCabin.getState().power.phase).toBe('on')
    expect(state.resumes).toBe(0)
    telemetry(false)
    expect(state.resumes).toBe(1)
    stop()
  })
})
