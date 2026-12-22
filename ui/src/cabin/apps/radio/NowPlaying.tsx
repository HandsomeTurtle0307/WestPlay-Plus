import { VolumeSlider } from '../VolumeSlider'
import { ChevronDownGlyph, FavoriteGlyph, PauseGlyph, PlayGlyph, TowerGlyph } from './glyphs'
import { useRegionName } from './names'
import { formatLatency, formatLoss } from './network'
import { StationMark } from './parts'
import { playOrPause, reconnect, setVolume, toggleFavorite, useRadio } from './radio'
import { useRadioWords } from './words'

/**
 * Now Playing, over the app's pages: the station as large as the cab has room for, how the network to it is
 * (latency and packet loss, measured by the host), the volume, and play / pause. A live stream has no time to
 * seek, no next or previous, no shuffle or repeat: none of those are here.
 */
export function NowPlaying() {
  const words = useRadioWords()
  const regionName = useRegionName()
  const playback = useRadio((state) => state.playback)
  const volume = useRadio((state) => state.volume)
  const network = useRadio((state) => state.network)
  const favorites = useRadio((state) => state.favorites)
  const close = () => useRadio.setState({ nowPlaying: false })

  if (!playback) {
    return (
      <section className="rd-now-playing">
        <header className="rd-now-bar">
          <button className="rd-now-down" aria-label={words.collapse} onClick={close}>
            <ChevronDownGlyph size={28} />
          </button>
          <span className="rd-now-heading">{words.nowPlaying}</span>
        </header>
        <div className="rd-none rd-now-empty">
          <span className="rd-now-empty-glyph">
            <TowerGlyph size={54} />
          </span>
          <p>{words.nothingPlaying}</p>
          <p className="rd-hint">{words.pickSomething}</p>
        </div>
      </section>
    )
  }

  const station = playback.station
  const where = regionName(station.countryCode, station.country)
  const facts = [where, station.bitrate > 0 ? `${station.bitrate} kbps` : '', station.codec].filter(Boolean)
  const sounding = playback.playing && !playback.loading
  const saved = favorites.some((each) => each.id === station.id)
  return (
    <section className="rd-now-playing">
      <header className="rd-now-bar">
        <button className="rd-now-down" aria-label={words.collapse} onClick={close}>
          <ChevronDownGlyph size={28} />
        </button>
        <span className="rd-now-heading">{words.nowPlaying}</span>
        {sounding && (
          <span className="rd-live" role="status">
            <span className="rd-live-dot" aria-hidden="true" />
            {words.live}
          </span>
        )}
      </header>

      <div className="rd-now-body">
        <StationMark station={station} size="big" />

        <div className="rd-now-words">
          <div className="rd-now-title">{station.name}</div>
          {facts.length > 0 && <div className="rd-now-facts">{facts.join(' · ')}</div>}
          {station.tags.length > 0 && (
            <div className="rd-now-tags">
              {station.tags.slice(0, 4).map((tag) => (
                <span key={tag} className="rd-tag">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rd-network" aria-label={words.network}>
          <div className="rd-stat">
            <span className="rd-stat-label">{words.latency}</span>
            <span className="rd-stat-value">{formatLatency(network?.latencyMs ?? null)}</span>
          </div>
          <div className="rd-stat">
            <span className="rd-stat-label">{words.loss}</span>
            <span className="rd-stat-value">{formatLoss(network?.loss ?? null)}</span>
          </div>
        </div>

        <div className="rd-now-controls">
          <button
            className="rd-button rd-button-main"
            aria-label={playback.playing ? words.pause : words.play}
            onClick={() => playOrPause()}
          >
            {playback.playing ? <PauseGlyph size={30} /> : <PlayGlyph size={30} />}
          </button>
          <button
            className={`rd-button rd-fav-now${saved ? ' rd-fav-on' : ''}`}
            aria-label={saved ? words.removeFavorite : words.addFavorite}
            aria-pressed={saved}
            onClick={() => toggleFavorite(station)}
          >
            <FavoriteGlyph size={26} active={saved} />
          </button>
        </div>

        {playback.playing && playback.loading && <div className="rd-now-note">{words.buffering}</div>}
        {playback.said && (
          <div className="rd-now-said" role="status">
            <span>{words.cannotPlay}</span>
            <button className="rd-retry" onClick={() => reconnect()}>
              {words.reconnect}
            </button>
          </div>
        )}
        {!playback.playing && !playback.said && (
          <button className="rd-resume" onClick={() => playOrPause()}>
            {words.resume}
          </button>
        )}

        <div className="rd-volume">
          <span>{words.volume}</span>
          <VolumeSlider
            volume={volume / 100}
            onChange={(share) => setVolume(share, true)}
            label={words.volume}
            muteLabel={words.mute}
            unmuteLabel={words.unmute}
          />
          <output>{volume}%</output>
        </div>
      </div>
    </section>
  )
}
