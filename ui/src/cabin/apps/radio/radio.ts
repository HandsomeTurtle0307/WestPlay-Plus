import Hls from 'hls.js'
import { useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'

import {
  isInHost,
  postToHost,
  type RadioAnswer,
  type RadioCommand,
  type RadioQuestion,
  type RadioRegion,
  type RadioStation,
} from '../../../shared/host'
import type { MediaSource } from '../../../shared/media'
import { createAsking } from '../asking'
import { previewAnswer } from './preview'

/**
 * Radio: internet stations from Radio Browser (radio-browser.info), by country or region and by search. No
 * account, nothing to sign in to. The catalogue is read by the host (`crates/host/src/radio.rs`), which also
 * watches the way to the stream playing (latency, loss); the sound is this page's own audio element, playing
 * a station's public stream address straight.
 */

export interface Playback {
  station: RadioStation
  /** Asked to play (the sound may still be on its way: `loading`). */
  playing: boolean
  /** Buffering (starting, or waiting for more of the stream). */
  loading: boolean
  /** Why it won't play (`unplayable`: the stream refused or failed), said, not hidden. */
  said: string | null
}

/** The way to the stream now, as the host measured it. */
export interface Network {
  latencyMs: number | null
  /** Percent of the last probes that couldn't connect. */
  loss: number
  samples: number
}

export type Tab = 'home' | 'search' | 'favorites'

/** A page opened over the tab's (Back goes through them). */
export type View = { type: 'region'; region: RadioRegion } | { type: 'results'; query: string }

interface RadioState {
  tab: Tab
  views: View[]
  /** Now Playing over all of it. */
  nowPlaying: boolean
  playback: Playback | null
  /** The level chosen (0 to 100): kept for the next station and the next run. */
  volume: number
  network: Network | null
  /** The relay's port on 127.0.0.1 (`null` until the host says; `relayPortFailed` no such state: null is also
   * what a host that couldn't start it says). */
  relayPort: number | null
  /** The stations kept on this computer (the newest first): no account, just the cab's own storage. */
  favorites: RadioStation[]
}

const VOLUME_KEY = 'westplay.radio.volume'
const FAVORITES_KEY = 'westplay.radio.favorites'

function keptVolume(): number {
  try {
    const stored = localStorage.getItem(VOLUME_KEY)
    if (stored !== null) {
      const volume = Number(stored)
      if (Number.isFinite(volume)) return Math.min(100, Math.max(0, volume))
    }
  } catch {
    // Storage may be unavailable in the cabin's WebView.
  }
  return 80
}

/** The favorites as they were kept (whatever was in the storage): the stations that make sense, each once. */
export function favoritesIn(raw: unknown): RadioStation[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const favorites: RadioStation[] = []
  for (const each of raw) {
    if (!each || typeof each !== 'object') continue
    const station = each as Partial<RadioStation>
    if (typeof station.id !== 'string' || !station.id || typeof station.name !== 'string' || !station.name) continue
    if (typeof station.url !== 'string' || !/^https?:\/\//i.test(station.url)) continue
    if (seen.has(station.id)) continue
    seen.add(station.id)
    favorites.push({
      id: station.id,
      name: station.name,
      url: station.url,
      favicon: typeof station.favicon === 'string' ? station.favicon : null,
      country: typeof station.country === 'string' ? station.country : '',
      countryCode: typeof station.countryCode === 'string' ? station.countryCode : '',
      tags: Array.isArray(station.tags) ? station.tags.filter((tag): tag is string => typeof tag === 'string') : [],
      codec: typeof station.codec === 'string' ? station.codec : '',
      bitrate: typeof station.bitrate === 'number' && Number.isFinite(station.bitrate) ? station.bitrate : 0,
      language: typeof station.language === 'string' ? station.language : '',
      votes: typeof station.votes === 'number' && Number.isFinite(station.votes) ? station.votes : 0,
    })
  }
  return favorites
}

function keptFavorites(): RadioStation[] {
  try {
    const stored = localStorage.getItem(FAVORITES_KEY)
    return stored ? favoritesIn(JSON.parse(stored)) : []
  } catch {
    return []
  }
}

export const useRadio = create<RadioState>()(() => ({
  tab: 'home',
  views: [],
  nowPlaying: false,
  playback: null,
  volume: keptVolume(),
  network: null,
  relayPort: null,
  favorites: keptFavorites(),
}))

/** A command for the radio's host side (`crates/host/src/radio.rs`). */
function radio(command: RadioCommand): void {
  postToHost({ type: 'radio', command })
}

/** Asks the host for its relay's port (the page is served over HTTPS: the relay on 127.0.0.1 is how it
 * reaches plain-HTTP stations and HLS playlists). Asked by the app as it opens. */
export function requestRelay(): void {
  if (isInHost()) radio({ action: 'relay' })
}

/** The relay's port (`radioRelay`), from the host. */
export function receiveRelay(port: number | null): void {
  useRadio.setState({ relayPort: port })
}

// --- The sound: one audio element for the app, alive while the app is closed (as the other players) ---------

let audio: HTMLAudioElement | null = null
/** The station address the audio element was last given: its events are ignored once another took over. */
let activeUrl: string | null = null
/** hls.js's player for an HLS station (`.m3u8`) while one plays: the WebView's own media element can't play a
 * playlist by itself, and most Chinese stations are HLS. */
let hls: Hls | null = null

function stopHls(): void {
  if (!hls) return
  const player = hls
  hls = null
  player.destroy()
}

/** Whether a station's address is an HLS playlist (played by hls.js). */
export function isHlsUrl(url: string): boolean {
  return url.split(/[?#]/)[0].toLowerCase().endsWith('.m3u8')
}

/** Where the page reaches `url`: an HTTPS stream straight; a plain-HTTP one, or an HLS playlist (its parts
 * included), through the host's relay on 127.0.0.1 (a browser blocks plain HTTP on an HTTPS page as mixed
 * content; loopback is excepted). Without a relay's port, the address is left as it is. */
function relayed(url: string, kind: 'stream' | 'hls'): string {
  const port = useRadio.getState().relayPort
  if (port === null) return url
  if (kind === 'hls' || url.toLowerCase().startsWith('http://')) {
    return `http://127.0.0.1:${port}/${kind}?url=${encodeURIComponent(url)}`
  }
  return url
}

/** A station's logo as the page can load it (a plain-HTTP one through the relay), `null` where it can't. */
export function imageUrl(url: string | null, port: number | null): string | null {
  if (!url) return null
  const lower = url.toLowerCase()
  if (lower.startsWith('https://') || lower.startsWith('data:')) return url
  if (lower.startsWith('http://')) {
    return port === null ? null : `http://127.0.0.1:${port}/stream?url=${encodeURIComponent(url)}`
  }
  return url
}

function element(): HTMLAudioElement {
  if (audio) return audio
  const made = new Audio()
  made.preload = 'none'
  made.volume = levelOf(useRadio.getState().volume)
  const current = () => {
    const playback = useRadio.getState().playback
    return playback && playback.station.url === activeUrl ? playback : null
  }
  made.addEventListener('playing', () => {
    const playback = current()
    if (!playback) return
    useRadio.setState({ playback: { ...playback, playing: true, loading: false, said: null } })
  })
  const buffering = () => {
    const playback = current()
    if (!playback || !playback.playing || playback.loading) return
    useRadio.setState({ playback: { ...playback, loading: true } })
  }
  made.addEventListener('waiting', buffering)
  made.addEventListener('stalled', buffering)
  made.addEventListener('pause', () => {
    const playback = current()
    if (!playback || !playback.playing) return
    useRadio.setState({ playback: { ...playback, playing: false, loading: false } })
    stopProbe()
  })
  made.addEventListener('error', () => {
    if (!current()) return
    stopHls()
    failed()
  })
  audio = made
  return made
}

function levelOf(percent: number): number {
  return Math.min(1, Math.max(0, percent / 100))
}

function startProbe(url: string): void {
  if (isInHost()) radio({ action: 'probe', url })
}

function stopProbe(): void {
  if (isInHost()) radio({ action: 'probeStop' })
}

/** This station can't play: said so (with a way to try again), the probing stopped. */
function failed(): void {
  const playback = useRadio.getState().playback
  if (!playback) return
  useRadio.setState({ playback: { ...playback, playing: false, loading: false, said: 'unplayable' } })
  stopProbe()
}

function begin(made: HTMLAudioElement): void {
  const played = made.play()
  if (!played) return
  played.catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'AbortError') return
    const playback = useRadio.getState().playback
    if (!playback || playback.station.url !== activeUrl) return
    stopHls()
    failed()
  })
}

/** Starts the station at `url` from the top (it's live): an HLS playlist by hls.js, anything else straight in
 * the audio element (through the relay where the page couldn't reach it itself). */
function start(made: HTMLAudioElement, url: string): void {
  if (isHlsUrl(url)) {
    if (!Hls.isSupported()) {
      failed()
      return
    }
    const source = relayed(url, 'hls')
    const player = new Hls({ backBufferLength: 30 })
    hls = player
    player.on(Hls.Events.MEDIA_ATTACHED, () => player.loadSource(source))
    player.on(Hls.Events.MANIFEST_PARSED, () => {
      if (hls === player) begin(made)
    })
    player.on(Hls.Events.ERROR, (_event, data) => {
      if (!data.fatal || hls !== player) return
      // hls.js has done its own retries (a part that failed, a playlist that didn't answer): given up.
      stopHls()
      failed()
    })
    player.attachMedia(made)
    return
  }
  made.src = relayed(url, 'stream')
  made.load()
  begin(made)
}

/** Play a station: its stream from the top (live), Now Playing up. */
export function playStation(station: RadioStation, reload = false): void {
  const made = element()
  activeUrl = station.url
  stopHls()
  const before = useRadio.getState().playback
  const same = before?.station.url === station.url && !reload
  useRadio.setState({
    nowPlaying: true,
    network: same ? useRadio.getState().network : null,
    playback: { station, playing: true, loading: true, said: null },
  })
  made.volume = levelOf(useRadio.getState().volume)
  startProbe(station.url)
  start(made, station.url)
}

/** Play again a station that failed (a fresh connection). */
export function reconnect(): void {
  const { playback } = useRadio.getState()
  if (playback) playStation(playback.station, true)
}

export function pause(): void {
  const made = audio
  const playback = useRadio.getState().playback
  if (made && !made.paused) made.pause()
  stopHls()
  if (playback) useRadio.setState({ playback: { ...playback, playing: false, loading: false } })
  stopProbe()
}

export function resume(): void {
  const { playback } = useRadio.getState()
  if (!playback) return
  // A live stream has nothing to carry on with: back at its live edge, from the top.
  playStation(playback.station, true)
}

export function playOrPause(): void {
  if (useRadio.getState().playback?.playing) pause()
  else resume()
}

/** The stream's level, 0 to 1 (`make`: the player's choice, kept for the next station and the fade's own
 * steps leave the choice as it was). */
export function setVolume(share: number, make = false): void {
  const level = Math.min(1, Math.max(0, share))
  const percent = Math.round(level * 100)
  if (audio) audio.volume = level
  if (make) {
    try {
      localStorage.setItem(VOLUME_KEY, String(percent))
    } catch {
      // Storage may be unavailable.
    }
    useRadio.setState({ volume: percent })
  }
}

// --- Its questions ----------------------------------------------------------------------------------------

/** What each question is answered with (`westplay_host::radio::Answer`, by the field it answers in). */
interface Answers {
  regions: RadioRegion[]
  stations: RadioStation[]
  search: RadioStation[]
}

const asking = createAsking<RadioQuestion, Answers>(
  (id, question) => radio({ action: 'ask', id, question }),
  previewAnswer,
  isInHost,
)

/** A question's answer: as known this session, or (`fresh`, or not known) asked of Radio Browser. */
export const ask = asking.ask
/** A question's answer once it comes (`null` until then), whether it failed, and asking again. */
export const useAsked = asking.useAsked

/** The radio's answer (`radioAnswer`), for the question asked with its id. */
export function receiveAnswer(answer: RadioAnswer): void {
  asking.receive({
    id: answer.id,
    failed: Boolean(answer.said),
    error: answer.said,
    regions: answer.regions,
    stations: answer.stations,
    search: answer.search,
  })
}

/** The way to the stream now (`radioNetwork`), from the host's probe. */
export function receiveNetwork(network: Network): void {
  useRadio.setState({ network })
}

// --- The app's own pages ----------------------------------------------------------------------------------

/** Whether `station` is among the favorites. */
export function isFavorite(station: RadioStation): boolean {
  return useRadio.getState().favorites.some((each) => each.id === station.id)
}

/** Adds `station` to the favorites, or takes it out: kept on this computer (no account), the newest first. */
export function toggleFavorite(station: RadioStation): void {
  const { favorites } = useRadio.getState()
  const saved = favorites.some((each) => each.id === station.id)
  const next = saved ? favorites.filter((each) => each.id !== station.id) : [station, ...favorites]
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next))
  } catch {
    // Storage may be unavailable in the cabin's WebView: kept for this run at least.
  }
  useRadio.setState({ favorites: next })
}

/** A tab: its pages put away. */
export function openTab(tab: Tab): void {
  useRadio.setState({ tab, views: [], nowPlaying: false })
}

/** A country's or region's stations, opened over Home. */
export function openRegion(region: RadioRegion): void {
  useRadio.setState((state) => ({ views: [...state.views, { type: 'region', region }], nowPlaying: false }))
}

/** Back: a page put away, or the tab's own shown again. `false`: nothing left to put away. */
export function goBack(): boolean {
  const { views } = useRadio.getState()
  if (views.length) {
    useRadio.setState({ views: views.slice(0, -1) })
    return true
  }
  return false
}

/** Search: its stations as asked (names or frequencies, and genres). */
export function searchFor(query: string): void {
  const wanted = query.trim()
  if (!wanted) return
  useRadio.setState({ tab: 'search', views: [{ type: 'results', query: wanted }], nowPlaying: false })
}

// --- For the shell (`musicWithGame.ts`, `oneAtATime.ts`, `keybinds.ts`) --------------------------------

/** Whether it's playing here (the sound really there: not buffering). */
export function playingNow(): boolean {
  const { playback } = useRadio.getState()
  return Boolean(playback?.playing && !playback.loading)
}

/** Whether it means to play here (asked, even while buffering): a station that was on as the power cut comes
 * back after it. */
export function wantsPlaying(): boolean {
  return Boolean(useRadio.getState().playback?.playing)
}

export function pauseHere(): void {
  pause()
}

export function resumeHere(): void {
  resume()
}

/** A tick every 250 ms while `running` (the live marker like the players' clocks). */
export function useNow(running: boolean): number {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setTick((tick) => tick + 1), 250)
    return () => clearInterval(timer)
  }, [running])
  return performance.now()
}

/** What Radio plays, as the Dashboard's Now Playing shows it. */
export function useRadioSource(): { source: MediaSource; artwork: string | null } | null {
  const playback = useRadio((state) => state.playback)
  return useMemo(() => {
    if (!playback) return null
    const station = playback.station
    return {
      source: {
        id: 'westplay-radio',
        service: 'radio',
        title: station.name,
        artist: station.country || station.countryCode,
        album: 'Radio',
        artwork: null,
        status: playback.playing && !playback.loading ? 'playing' : 'paused',
        positionMs: 0,
        positionAt: Math.round(performance.timeOrigin),
        durationMs: 0,
        controls: { playPause: true, next: false, previous: false, shuffle: false, repeat: false },
        shuffle: null,
        repeat: null,
      },
      artwork: station.favicon,
    }
  }, [playback])
}
