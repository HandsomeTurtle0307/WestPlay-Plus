import { useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'

import {
  isInHost,
  postToHost,
  type KugouMusicAnswer,
  type KugouMusicCollection,
  type KugouMusicCommand,
  type KugouMusicItem,
  type KugouMusicLine,
  type KugouMusicPlayback,
  type KugouMusicQuestion,
  type KugouMusicRepeat,
  type KugouMusicResults,
  type KugouMusicSections,
  type KugouMusicTrack,
} from '../../../shared/host'
import type { MediaSource } from '../../../shared/media'
import { createAsking } from '../asking'
import { levelOf } from '../fade'
import { positionOf } from '../music/time'
import { previewAnswer } from './preview'

/**
 * KuGou Music: its own web player (kugou.com), in a hidden WebView (`crates/host/src/kugou_music.rs`). Its
 * answers are read by the host — KuGou's API gives no CORS header and takes no JSONP callback, so a script in
 * the page can't ask it anything — and its playing is the page's own: KuGou signs a song's address, so no
 * player of the app's can ask for one. The app is the cab's alone, as the other players'.
 *
 * Signing in is KuGou's own page, in a window on the PC. Nothing of the account is kept.
 */

/** A song of a list, as KuGou sent it. */
export type Track = KugouMusicTrack
export type Item = KugouMusicItem

/** What plays, and where in it: `position` at `at` (`performance.now()`), so the time goes on between reports. */
export interface Playback {
  track: Track | null
  playing: boolean
  /** Asked to play, its sound not yet there: the time is held. */
  loading: boolean
  position: number
  at: number
  duration: number
  /** The playing element's volume, 0 to 100 (`null`: not said). */
  volume: number | null
  shuffle: boolean
  repeat: KugouMusicRepeat
  queue: number
  index: number
  /** Why the song asked for can't play, told by its page: said, not hidden. */
  said: string | null
}

const VOLUME_KEY = 'westplay.kugouMusic.volume'

function keptVolume(): number | null {
  try {
    const stored = localStorage.getItem(VOLUME_KEY)
    if (stored === null) return null
    const volume = Number(stored)
    return Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : null
  } catch {
    return null
  }
}

/** A page of the app's own, opened over its tab. */
export type View =
  /** A chart's page. */
  | { type: 'chart'; item: Item }
  /** A search's results, as asked. */
  | { type: 'results'; query: string }
  /** The account's songs for today (KuGou's daily recommendations). */
  | { type: 'daily' }

export type Tab = 'home' | 'search' | 'favorites'

interface KugouMusicState {
  /** Whether KuGou Music is signed in (`null`: not said yet, or not running). */
  signedIn: boolean | null
  favoriteTracks: KugouMusicTrack[]
  favoritesLoading: boolean
  favoriteSavingIds: string[]
  favoritesSaid: string | null
  playback: Playback | null
  /** Its sign-in window is open on the PC. */
  signingIn: boolean
  tab: Tab
  /** The pages opened over the tab (Back goes through them). */
  views: View[]
  /** Now Playing over all of it. */
  nowPlaying: boolean
  /** What KuGou said when it couldn't answer the last question. */
  said: string | null
}

export const useKugouMusic = create<KugouMusicState>()(() => ({
  signedIn: isInHost() ? null : false,
  favoriteTracks: [],
  favoritesLoading: false,
  favoriteSavingIds: [],
  favoritesSaid: null,
  playback: null,
  signingIn: false,
  tab: 'home',
  views: [],
  nowPlaying: false,
  said: null,
}))

/** A command for KuGou Music's web player. */
export function kugouMusic(command: KugouMusicCommand): void {
  postToHost({ type: 'kugouMusic', command })
}

/** KuGou Music's own page, started (hidden): the app opened. */
export function startKugouMusic(): void {
  kugouMusic({ action: 'start' })
}

/** How long the app may stay closed with nothing playing before its page is put away: KuGou's own page is
 * heavy (carousels, a video player, a stream of recommendations), and it runs whether the app is open or not. */
const PUT_AWAY_MS = 5 * 60_000

let putAway: ReturnType<typeof setTimeout> | null = null

/** The app opened: its page kept as it is. */
export function keepKugouMusic(): void {
  if (putAway) clearTimeout(putAway)
  putAway = null
}

/** The app closed: its page put away once a while has passed with nothing playing. */
export function putKugouMusicAwayWhenIdle(): void {
  keepKugouMusic()
  putAway = setTimeout(() => {
    putAway = null
    if (!playingNow()) kugouMusic({ action: 'stop' })
  }, PUT_AWAY_MS)
}

/** Whether it's signed in, as the host last said (`null`: not running). */
export function receiveState(signedIn: boolean | null): void {
  const before = useKugouMusic.getState().signedIn
  useKugouMusic.setState({ signedIn })
  // Signed in or out: nothing's kept of what the account had (its answers asked again, for the other).
  if (before !== signedIn && before !== null) {
    asking.clear()
    useKugouMusic.setState({
      views: [],
      tab: 'home',
      favoriteTracks: [],
      favoritesLoading: false,
      favoriteSavingIds: [],
      favoritesSaid: null,
    })
  }
}

/** When the app last sent its level to the page: a report that still says another level (the page's own, set
 * before the app's reached it) is answered with the app's again, at most this often (not a round of them). */
let levelSentAt = 0
const LEVEL_RESEND_MS = 700

/** What it plays, as its page last said (the host reads it: `kugou_music.js`). */
export function receivePlayback(playback: KugouMusicPlayback | null): void {
  if (!playback) {
    useKugouMusic.setState({ playback: null })
    return
  }
  const now = performance.now()
  const duration = playback.duration > 0 ? playback.duration : (playback.track?.duration ?? 0)
  const savedVolume = keptVolume()
  const volume = savedVolume ?? playback.volume
  useKugouMusic.setState({
    playback: {
      track: playback.track,
      playing: playback.playing,
      loading: Boolean(playback.loading),
      position: playback.position,
      at: now,
      duration,
      volume,
      shuffle: Boolean(playback.shuffle),
      repeat: playback.repeat ?? 'off',
      queue: playback.queue,
      index: playback.index,
      said: playback.said ?? null,
    },
  })
  // The app's level is the one that counts: a new song's page starts its element at KuGou's own level (and
  // the level the app sent while that page loaded reached no element), so a report that says another level is
  // answered with the app's. Not while a fade with the game is running: that level is the fade's, and the
  // player's own comes back when it ends.
  const nowMs = performance.now()
  if (
    savedVolume !== null &&
    playback.volume !== savedVolume &&
    levelOf('kugou music') === undefined &&
    nowMs - levelSentAt >= LEVEL_RESEND_MS
  ) {
    levelSentAt = nowMs
    kugouMusic({ action: 'volume', percent: savedVolume })
  }
}

// --- Its questions ----------------------------------------------------------------------------------------

/** What each question is answered with (`westplay_host::kugou_music::Answer`, by the field it answers in). */
interface Answers {
  search: KugouMusicResults
  chart: KugouMusicCollection
  home: KugouMusicSections
  lyrics: KugouMusicLine[]
  favorites: KugouMusicTrack[]
  favorite: KugouMusicTrack[]
  daily: KugouMusicTrack[]
}

const asking = createAsking<KugouMusicQuestion, Answers>(
  (id, question) => kugouMusic({ action: 'ask', id, question }),
  previewAnswer,
  isInHost,
)

/** A question's answer: as known this session, or (`fresh`, or not known) asked of KuGou. */
export const ask = asking.ask
/** A question's answer once it comes (`null` until then), whether KuGou failed to answer, and asking again. */
export const useAsked = asking.useAsked

/** Loads the account's cloud "I like" songs. */
export async function refreshFavorites(): Promise<void> {
  if (useKugouMusic.getState().signedIn !== true) return
  useKugouMusic.setState({ favoritesLoading: true, favoritesSaid: null })
  try {
    const tracks = await asking.ask({ ask: 'favorites' }, true)
    useKugouMusic.setState({ favoriteTracks: tracks, favoritesLoading: false, favoritesSaid: null })
  } catch (error) {
    useKugouMusic.setState({
      favoritesLoading: false,
      favoritesSaid: typeof error === 'string' && error ? error : '收藏加载失败，请重试。',
    })
  }
}

/** Adds or removes a song in KuGou's account list. */
export async function saveFavorite(track: Track, saved: boolean): Promise<void> {
  if (useKugouMusic.getState().signedIn !== true) {
    signIn()
    return
  }
  useKugouMusic.setState((state) => ({
    favoriteSavingIds: state.favoriteSavingIds.includes(track.id)
      ? state.favoriteSavingIds
      : [...state.favoriteSavingIds, track.id],
    favoritesSaid: null,
  }))
  try {
    const tracks = await asking.ask({ ask: 'favorite', track, saved }, true)
    useKugouMusic.setState({ favoriteTracks: tracks, favoritesSaid: null })
  } catch (error) {
    useKugouMusic.setState({
      favoritesSaid: typeof error === 'string' && error ? error : '收藏操作失败，请重试。',
    })
  } finally {
    useKugouMusic.setState((state) => ({
      favoriteSavingIds: state.favoriteSavingIds.filter((id) => id !== track.id),
    }))
  }
}

/** KuGou's answer (`kugouMusicAnswer`), for the question asked with its id: a chart's page is an answer. */
export function receiveAnswer(answer: KugouMusicAnswer): void {
  const favoriteTracks = answer.favorites ?? answer.favorite
  useKugouMusic.setState({
    said: answer.said ?? null,
    ...(favoriteTracks ? { favoriteTracks, favoritesLoading: false, favoritesSaid: null } : {}),
  })
  asking.receive({
    id: answer.id,
    failed: Boolean(answer.said),
    error: answer.said,
    search: answer.search,
    chart: answer.chart,
    home: answer.home,
    lyrics: answer.lyrics,
    favorites: answer.favorites,
    favorite: answer.favorite,
    daily: answer.daily,
  })
}

// --- What it plays ----------------------------------------------------------------------------------------

/** Play a list of songs (a chart's, a search's), from the one at `at`: its own page, at once. */
export function playSongs(tracks: Track[], at = 0): void {
  if (!tracks.length) return
  const index = Math.max(0, Math.min(at, tracks.length - 1))
  const track = tracks[index]
  const before = useKugouMusic.getState().playback
  // Shown at once, as the page is asked: a press plays, not a wait for the page to say so.
  useKugouMusic.setState({
    nowPlaying: true,
    playback: {
      track,
      playing: true,
      loading: true,
      position: 0,
      at: performance.now(),
      duration: track.duration,
      volume: before?.volume ?? null,
      shuffle: before?.shuffle ?? false,
      repeat: before?.repeat ?? 'off',
      queue: tracks.length,
      index,
      said: null,
    },
  })
  kugouMusic({ action: 'play', songs: tracks, at: index })
}

/** A song on its own (a search's row): its page's songs, from it. */
export function playFrom(tracks: Track[], song: Track): void {
  playSongs(tracks, Math.max(0, tracks.findIndex((each) => each.id === song.id)))
}

export function pause(): void {
  kugouMusic({ action: 'pause' })
}

export function resume(): void {
  kugouMusic({ action: 'play' })
}

export function playOrPause(): void {
  if (useKugouMusic.getState().playback?.playing) pause()
  else resume()
}

export function next(): void {
  kugouMusic({ action: 'next' })
}

export function previous(): void {
  kugouMusic({ action: 'previous' })
}

export function seek(seconds: number): void {
  const { playback } = useKugouMusic.getState()
  if (playback) {
    useKugouMusic.setState({ playback: { ...playback, position: Math.max(0, seconds), at: performance.now() } })
  }
  kugouMusic({ action: 'seek', seconds: Math.max(0, seconds) })
}

/** The playing element's volume, 0 to 1 (`make`: the player's choice, kept for the keybinds and the fades). */
export function setVolume(share: number, make = false): void {
  const percent = Math.round(Math.max(0, Math.min(1, share)) * 100)
  if (make) {
    try {
      localStorage.setItem(VOLUME_KEY, String(percent))
    } catch {
      // Storage may be unavailable in the cabin's WebView.
    }
    useKugouMusic.setState((state) => (state.playback ? { playback: { ...state.playback, volume: percent } } : {}))
  }
  levelSentAt = performance.now()
  kugouMusic({ action: 'volume', percent })
}

export function setShuffle(on: boolean): void {
  useKugouMusic.setState((state) => (state.playback ? { playback: { ...state.playback, shuffle: on } } : {}))
  kugouMusic({ action: 'shuffle', on })
}

export function setRepeat(mode: KugouMusicRepeat): void {
  useKugouMusic.setState((state) => (state.playback ? { playback: { ...state.playback, repeat: mode } } : {}))
  kugouMusic({ action: 'repeat', mode })
}

export function signIn(): void {
  useKugouMusic.setState({ signingIn: true })
  if (isInHost()) {
    kugouMusic({ action: 'signIn' })
    return
  }
  useKugouMusic.setState({ signedIn: true, signingIn: false })
}

export function signOut(): void {
  if (isInHost()) kugouMusic({ action: 'signOut' })
  useKugouMusic.setState({ signedIn: false, views: [], tab: 'home' })
}

// --- The app's own pages ----------------------------------------------------------------------------------

/** A tab: its pages put away (Back, then the tab again, comes home). */
export function openTab(tab: Tab): void {
  useKugouMusic.setState({ tab, views: [], nowPlaying: false })
  if (tab === 'favorites') void refreshFavorites()
}

/** A page opened over the tab's. */
export function openView(view: View): void {
  useKugouMusic.setState((state) => ({ views: [...state.views, view], nowPlaying: false }))
}

/** Back: a page put away, or the tab's own shown again. `false`: nothing left to put away. */
export function goBack(): boolean {
  const { views } = useKugouMusic.getState()
  if (views.length) {
    useKugouMusic.setState({ views: views.slice(0, -1) })
    return true
  }
  return false
}

/** Search: its results as asked. */
export function searchFor(query: string): void {
  const wanted = query.trim()
  if (!wanted) return
  useKugouMusic.setState({ tab: 'search', views: [{ type: 'results', query: wanted }] })
}

// --- For the shell (`musicWithGame.ts`, `oneAtATime.ts`, `keybinds.ts`) --------------------------------

/** Whether it plays here now (the sound really there: not a song asked for and still loading). */
export function playingNow(): boolean {
  const { playback } = useKugouMusic.getState()
  return Boolean(playback?.playing && !playback.loading)
}

export function pauseHere(): void {
  pause()
}

export function resumeHere(): void {
  resume()
}

/** Its own Back: past a song's first seconds, the song starts again. */
export function skip(direction: 1 | -1): void {
  if (direction === 1) {
    next()
    return
  }
  const { playback } = useKugouMusic.getState()
  if (playback && positionOf({ ...playback, playing: false, loading: false }) > 3) seek(0)
  else previous()
}

/** A tick every 250 ms while `running`, for the time to go by between the page's reports. */
export function useNow(running: boolean): number {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setTick((tick) => tick + 1), 250)
    return () => clearInterval(timer)
  }, [running])
  return performance.now()
}

/** What KuGou Music plays, as the Dashboard's Now Playing shows it (and the Equalizer's track row). */
export function useKugouMusicSource(): { source: MediaSource; artwork: string | null } | null {
  const playback = useKugouMusic((state) => state.playback)
  return useMemo(() => {
    const track = playback?.track
    if (!playback || !track) return null
    return {
      source: {
        id: 'westplay-kugou-music',
        service: 'kugouMusic',
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: null,
        status: playback.playing && !playback.loading ? 'playing' : 'paused',
        positionMs: playback.position * 1000,
        positionAt: Math.round(performance.timeOrigin + playback.at),
        durationMs: (playback.duration || track.duration) * 1000,
        controls: { playPause: true, next: true, previous: true, shuffle: true, repeat: true },
        shuffle: playback.shuffle,
        repeat: playback.repeat === 'one' ? 'track' : playback.repeat === 'all' ? 'list' : 'off',
      },
      artwork: track.cover,
    }
  }, [playback])
}
