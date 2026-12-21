import { VolumeSlider } from '../VolumeSlider'
import { positionOf } from '../music/time'
import { ChevronDownGlyph, NextGlyph, PauseGlyph, PlayGlyph, PreviousGlyph, RepeatGlyph, RepeatOneGlyph, ShuffleGlyph } from './glyphs'
import { Cover, clock } from './parts'
import {
  next,
  playOrPause,
  previous,
  resume,
  seek,
  setVolume,
  setRepeat,
  setShuffle,
  useKugouMusic,
  useNow,
} from './kugouMusic'
import { useKugouMusicWords } from './words'

/**
 * Now Playing, over the app's pages: the song as large as the cab has room for, its time, and its controls
 * (shuffle, back, play, next, repeat). Put away, what was under it.
 */
export function NowPlaying() {
  const words = useKugouMusicWords()
  const playback = useKugouMusic((state) => state.playback)
  const now = useNow(Boolean(playback?.playing && !playback.loading))
  const close = () => useKugouMusic.setState({ nowPlaying: false })
  if (!playback?.track) {
    return (
      <section className="kg-now-playing">
        <header className="kg-now-bar">
          <button className="kg-now-down" aria-label={words.collapse} onClick={close}>
            <ChevronDownGlyph size={20} />
          </button>
          <span className="kg-now-heading">{words.nowPlaying}</span>
        </header>
        <div className="kg-none kg-now-empty">
          <p>{words.nothingPlaying}</p>
          <p className="kg-hint">{words.pickSomething}</p>
        </div>
      </section>
    )
  }
  const track = playback.track
  const position = positionOf(playback, now)
  const share = playback.duration > 0 ? Math.min(1, position / playback.duration) : 0
  const repeat = playback.repeat
  return (
    <section className="kg-now-playing">
      <header className="kg-now-bar">
        <button className="kg-now-down" aria-label={words.collapse} onClick={close}>
          <ChevronDownGlyph size={20} />
        </button>
        <span className="kg-now-heading">{words.nowPlaying}</span>
      </header>

      <div className="kg-now-body">
        <Cover src={track.cover} seed={track.id || track.title} size="big" />
        <div className="kg-words">
          <div className="kg-title">{track.title}</div>
          <div className="kg-artist">
            {track.artist}
            {track.album ? ` — ${track.album}` : ''}
          </div>
        </div>

        <div
          className="kg-progress"
          role="slider"
          aria-label={words.position}
          aria-valuemin={0}
          aria-valuemax={Math.round(playback.duration)}
          aria-valuenow={Math.round(position)}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            seek(((event.clientX - box.left) / box.width) * playback.duration)
          }}
        >
          <div className="kg-progress-fill" style={{ width: `${share * 100}%` }} />
        </div>
        <div className="kg-times">
          <span>{clock(position)}</span>
          <span>{playback.duration > 0 ? clock(playback.duration) : '--:--'}</span>
        </div>

        <div className="kg-controls">
          <button
            className={`kg-button kg-button-small${playback.shuffle ? ' kg-on' : ''}`}
            aria-label={words.shuffle}
            aria-pressed={playback.shuffle}
            onClick={() => setShuffle(!playback.shuffle)}
          >
            <ShuffleGlyph size={18} />
          </button>
          <button className="kg-button" aria-label={words.previous} onClick={() => previous()}>
            <PreviousGlyph size={22} />
          </button>
          <button
            className="kg-button kg-button-main"
            aria-label={playback.playing ? words.pause : words.play}
            onClick={() => playOrPause()}
          >
            {playback.playing ? <PauseGlyph size={30} /> : <PlayGlyph size={30} />}
          </button>
          <button className="kg-button" aria-label={words.next} onClick={() => next()}>
            <NextGlyph size={22} />
          </button>
          <button
            className={`kg-button kg-button-small${repeat !== 'off' ? ' kg-on' : ''}`}
            aria-label={repeat === 'one' ? words.repeatOne : repeat === 'all' ? words.repeatAll : words.repeatOff}
            onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}
          >
            {repeat === 'one' ? <RepeatOneGlyph size={18} /> : <RepeatGlyph size={18} />}
          </button>
        </div>
        <div className="kg-volume">
          <span>{words.volume}</span>
          <VolumeSlider
            volume={(playback.volume ?? 100) / 100}
            onChange={(share) => setVolume(share, true)}
            label={words.volume}
            muteLabel={words.mute}
            unmuteLabel={words.unmute}
          />
          <output>{playback.volume ?? 100}%</output>
        </div>
        {playback.queue > 1 && (
          <div className="kg-queue-note">
            {playback.index + 1} / {playback.queue}
            {playback.shuffle ? ` · ${words.shuffled}` : ''}
          </div>
        )}
        {!playback.playing && (
          <button className="kg-resume" onClick={() => resume()}>
            {words.resume}
          </button>
        )}
      </div>
    </section>
  )
}
