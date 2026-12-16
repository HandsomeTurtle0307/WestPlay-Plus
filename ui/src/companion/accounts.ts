import { useEffect, useState } from 'react'
import { type HostStatus, appleMusicCheck, qqMusicCheck, spotifyCheck, youtubeCheck } from './useHostStatus'

/**
 * Whether each service is signed in, as the companion last knew: shown at once when it opens, kept up to date
 * by every status that says (a sign-in or out here, or the service run in the cab). Only whether, nothing
 * else of the account, in the companion's own storage (gone with WestPlay Plus when it's uninstalled). A service
 * never known is asked once, as the companion opens: run hidden to say.
 */
export interface SignedIn {
  youtube: boolean | null
  spotify: boolean | null
  appleMusic: boolean | null
  qqMusic: boolean | null
  kugouMusic: boolean | null
}

export type Service = keyof SignedIn

const SERVICES: Service[] = ['youtube', 'spotify', 'appleMusic', 'qqMusic', 'kugouMusic']

const KEY = 'westplay.companion.signedIn'

function kept(): SignedIn {
  let value: Partial<Record<Service, unknown>> | null = null
  try {
    value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Record<Service, unknown>> | null
  } catch {
    // Nothing kept: each is asked.
  }
  const known = (service: Service) => (typeof value?.[service] === 'boolean' ? (value[service] as boolean) : null)
  return {
    youtube: known('youtube'),
    spotify: known('spotify'),
    appleMusic: known('appleMusic'),
    qqMusic: known('qqMusic'),
    kugouMusic: known('kugouMusic'),
  }
}

function keep(value: SignedIn) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Not kept: known again next time a service says.
  }
}

/** What's known now: the status's, else what was kept (saved again whenever a status says). */
export function useSignedIn(status: HostStatus | null): SignedIn {
  const [known] = useState(kept)
  const now: SignedIn = {
    youtube: status?.youtubeSignedIn ?? null,
    spotify: status?.spotifySignedIn ?? null,
    appleMusic: status?.appleMusicSignedIn ?? null,
    qqMusic: status?.qqMusicSignedIn ?? null,
    kugouMusic: status?.kugouMusicSignedIn ?? null,
  }
  useEffect(() => {
    if (SERVICES.every((service) => now[service] === null)) return
    const before = kept()
    keep({
      youtube: now.youtube ?? before.youtube,
      spotify: now.spotify ?? before.spotify,
      appleMusic: now.appleMusic ?? before.appleMusic,
      qqMusic: now.qqMusic ?? before.qqMusic,
      kugouMusic: now.kugouMusic ?? before.kugouMusic,
    })
    // Keyed by the answers (`now` itself is new at every render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now.youtube, now.spotify, now.appleMusic, now.qqMusic, now.kugouMusic])
  return {
    youtube: now.youtube ?? known.youtube,
    spotify: now.spotify ?? known.spotify,
    appleMusic: now.appleMusic ?? known.appleMusic,
    qqMusic: now.qqMusic ?? known.qqMusic,
    kugouMusic: now.kugouMusic ?? known.kugouMusic,
  }
}

/** How far apart the checks are asked: each runs a browser of its own (`kugou_music.rs`, `qq_music.rs`…), and
 * four of them at once — as the companion opens, while the map may be building — is more than the machine can
 * hold (measured: the companion's own page crashed with STATUS_BREAKPOINT). */
const STAGGER_MS = 2500

/** As the companion opens: each service never known yet is run, hidden, to say. */
export function useAskOnce(): void {
  useEffect(() => {
    const known = kept()
    const asks: (() => Promise<void>)[] = []
    if (known.youtube === null) asks.push(youtubeCheck)
    if (known.spotify === null) asks.push(spotifyCheck)
    if (known.appleMusic === null) asks.push(appleMusicCheck)
    if (known.qqMusic === null) asks.push(qqMusicCheck)
    // KuGou Music's is not among them: its page is heavy, and it's a browser of its own too. Whether it's
    // signed in is said when the app itself is opened (its page tells the host then), and the Accounts page
    // has its Sign In either way.
    const timers = asks.map((ask, at) => setTimeout(() => ask().catch(() => {}), at * STAGGER_MS))
    return () => {
      for (const timer of timers) clearTimeout(timer)
    }
  }, [])
}
