import { useState } from 'react'

import type { RadioStation } from '../../../shared/host'
import { useRegionName } from './names'
import { imageUrl, playStation, toggleFavorite, useRadio } from './radio'
import { FavoriteGlyph, PauseGlyph, PlayGlyph, TowerGlyph } from './glyphs'
import { useRadioWords } from './words'

/**
 * The pieces Radio's pages are made of: a station's mark (its logo, or a tinted tower), its row in a list, and
 * the waiting / empty states. One row everywhere, so pressing a station does the same wherever it's found.
 */

/** A colour from what a station is (its id, its name), for one without a logo: never a grey square. */
function tint(seed: string): string {
  let hash = 0
  for (const letter of seed) hash = (hash * 31 + letter.charCodeAt(0)) % 360
  return `linear-gradient(140deg, hsl(${hash} 58% 46%), hsl(${(hash + 40) % 360} 52% 28%))`
}

/** A station's mark: its logo where it has one that loads, a tinted broadcast tower otherwise. */
export function StationMark({
  station,
  size = 'card',
}: {
  station: RadioStation
  size?: 'row' | 'card' | 'big'
}) {
  const [broken, setBroken] = useState(false)
  const relayPort = useRadio((state) => state.relayPort)
  const logo = imageUrl(station.favicon, relayPort)
  const show = Boolean(logo) && !broken
  return (
    <span className={`rd-mark rd-mark-${size}`} style={{ background: tint(station.id || station.name) }}>
      {show ? (
        <img src={logo ?? undefined} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <span className="rd-mark-glyph">
          <TowerGlyph size={size === 'big' ? 64 : size === 'card' ? 34 : 24} />
        </span>
      )}
    </span>
  )
}

/** A station in a list: pressed, it plays (Now Playing up); beside it, the heart keeps it in the favorites.
 * While it's the one playing, its mark says so. */
export function StationRow({ station }: { station: RadioStation }) {
  const words = useRadioWords()
  const regionName = useRegionName()
  const playing = useRadio((state) => state.playback?.station.id === station.id)
  const sounding = useRadio((state) => state.playback?.station.id === station.id && state.playback.playing)
  const saved = useRadio((state) => state.favorites.some((each) => each.id === station.id))
  const where = regionName(station.countryCode, station.country)
  const meta = [where, ...station.tags.slice(0, 3)].filter(Boolean).join(' · ')
  return (
    <div className={`rd-station-row${playing ? ' rd-station-on' : ''}`}>
      <button
        className="rd-station"
        aria-label={`${words.play}: ${station.name}`}
        onClick={() => playStation(station)}
      >
        <span className="rd-station-mark">
          <StationMark station={station} size="row" />
          {playing && (
            <span className="rd-station-live" aria-hidden="true">
              {sounding ? <PauseGlyph size={11} /> : <PlayGlyph size={11} />}
            </span>
          )}
        </span>
        <span className="rd-station-words">
          <span className="rd-station-name">{station.name}</span>
          {meta && <span className="rd-station-meta">{meta}</span>}
        </span>
        {station.bitrate > 0 && <span className="rd-station-bitrate">{station.bitrate} kbps</span>}
      </button>
      <button
        className={`rd-fav${saved ? ' rd-fav-on' : ''}`}
        aria-label={saved ? words.removeFavorite : words.addFavorite}
        aria-pressed={saved}
        onClick={() => toggleFavorite(station)}
      >
        <FavoriteGlyph size={24} active={saved} />
      </button>
    </div>
  )
}

/** A page waiting for its answer (or saying it couldn't have one). */
export function Waiting({ failed, retry }: { failed: boolean; retry: () => void }) {
  const words = useRadioWords()
  return (
    <div className="rd-none">
      {failed ? (
        <>
          <p>{words.didNotLoad}</p>
          <button className="rd-retry" onClick={retry}>
            {words.retry}
          </button>
        </>
      ) : (
        <p>{words.loading}</p>
      )}
    </div>
  )
}
