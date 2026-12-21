import { type CSSProperties, useState } from 'react'

import type { Lyrics, QqMusicLine } from '../../../shared/host'
import { LyricsLines } from '../Lyrics'
import { VolumeSlider } from '../VolumeSlider'
import { positionOf } from '../music/time'
import {
  ChevronDownGlyph,
  LyricsGlyph,
  NextGlyph,
  PauseGlyph,
  PlayGlyph,
  PreviousGlyph,
  RepeatGlyph,
  RepeatOneGlyph,
  ShuffleGlyph,
} from './glyphs'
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
  useAsked,
  useNow,
  useQqMusic,
} from './qqMusic'
import { useQqMusicWords } from './words'

/**
 * QQ Music's words (a line's second, and what it says) as the shared lyrics component takes them: each line
 * lasts until the next begins, the last a few seconds on. Empty lines dropped — QQ Music's own have them
 * between verses.
 */
function toLyrics(lines: QqMusicLine[]): Lyrics {
  const sung = lines.filter((line) => line.text.trim())
  return {
    synced: sung.length > 0,
    lines: sung.map((line, at) => ({
      start: line.at,
      end: sung[at + 1]?.at ?? line.at + 4,
      text: line.text,
    })),
  }
}

/**
 * Now Playing, over the app's pages: the song as large as the cab has room for, its time, and its controls
 * (shuffle, back, play, next, repeat). The button at the top turns the cover into the song's words, where
 * QQ Music has them. Pressed anywhere on the song, its page. Put away, what was under it.
 */
export function NowPlaying() {
  const words = useQqMusicWords()
  const playback = useQqMusic((state) => state.playback)
  const now = useNow(Boolean(playback?.playing && !playback.loading))
  const [showLyrics, setShowLyrics] = useState(false)
  // Asked only while they're shown (and of the song playing): a page's worth of lines, not the app's start.
  const song = playback?.track?.id ?? ''
  const asked = useAsked(showLyrics && song ? { ask: 'lyrics', id: song } : null)
  const close = () => useQqMusic.setState({ nowPlaying: false })
  if (!playback?.track) {
    return (
      <section className="qm-now-playing">
        <header className="qm-now-bar">
          <button className="qm-now-down" aria-label={words.collapse} onClick={close}>
            <ChevronDownGlyph size={16} />
          </button>
          <span className="qm-now-heading">{words.nowPlaying}</span>
        </header>
        <div className="qm-none qm-now-empty">
          <p>{words.nothingPlaying}</p>
          <p className="qm-hint">{words.pickSomething}</p>
        </div>
      </section>
    )
  }
  const track = playback.track
  const position = positionOf(playback, now)
  const share = playback.duration > 0 ? Math.min(1, position / playback.duration) : 0
  const repeat = playback.repeat
  // The cover's own colour behind the song, when the page could read one (`qq_music.js`).
  const tint = track.color ? ({ '--qm-tint': track.color } as CSSProperties) : undefined
  return (
    <section className="qm-now-playing" style={tint}>
      <header className="qm-now-bar">
        <button className="qm-now-down" aria-label={words.collapse} onClick={close}>
          <ChevronDownGlyph size={16} />
        </button>
        <span className="qm-now-heading">{words.nowPlaying}</span>
        <button
          className={`qm-now-lyrics${showLyrics ? ' qm-on' : ''}`}
          aria-label={words.lyrics}
          aria-pressed={showLyrics}
          onClick={() => setShowLyrics((shown) => !shown)}
        >
          <LyricsGlyph size={16} />
        </button>
      </header>

      <div className="qm-now-body">
        {showLyrics ? (
          <div className="qm-lyrics-box">
            {asked.answer?.length ? (
              <LyricsLines
                className="qm-lyrics"
                lyrics={toLyrics(asked.answer)}
                position={position}
                onSeek={seek}
              />
            ) : (
              <p className="qm-none">{asked.failed ? words.noLyrics : words.loading}</p>
            )}
          </div>
        ) : (
          <Cover src={track.cover} seed={track.id || track.title} size="big" />
        )}
        <div className="qm-words">
          <div className="qm-title">{track.title}</div>
          <div className="qm-artist">
            {track.artist}
            {track.album ? ` — ${track.album}` : ''}
          </div>
        </div>

        <div
          className="qm-progress"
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
          <div className="qm-progress-fill" style={{ width: `${share * 100}%` }} />
        </div>
        <div className="qm-times">
          <span>{clock(position)}</span>
          <span>{playback.duration > 0 ? clock(playback.duration) : '--:--'}</span>
        </div>

        <div className="qm-controls">
          <button
            className={`qm-button qm-button-small${playback.shuffle ? ' qm-on' : ''}`}
            aria-label={words.shuffle}
            aria-pressed={playback.shuffle}
            onClick={() => setShuffle(!playback.shuffle)}
          >
            <ShuffleGlyph size={15} />
          </button>
          <button className="qm-button" aria-label={words.previous} onClick={() => previous()}>
            <PreviousGlyph size={18} />
          </button>
          <button
            className="qm-button qm-button-main"
            aria-label={playback.playing ? words.pause : words.play}
            onClick={() => playOrPause()}
          >
            {playback.playing ? <PauseGlyph size={24} /> : <PlayGlyph size={24} />}
          </button>
          <button className="qm-button" aria-label={words.next} onClick={() => next()}>
            <NextGlyph size={18} />
          </button>
          <button
            className={`qm-button qm-button-small${repeat !== 'off' ? ' qm-on' : ''}`}
            aria-label={repeat === 'one' ? words.repeatOne : repeat === 'all' ? words.repeatAll : words.repeatOff}
            onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}
          >
            {repeat === 'one' ? <RepeatOneGlyph size={15} /> : <RepeatGlyph size={15} />}
          </button>
        </div>
        <div className="qm-volume">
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
          <div className="qm-queue-note">
            {playback.index + 1} / {playback.queue}
            {playback.shuffle ? ` · ${words.shuffled}` : ''}
          </div>
        )}
        {!playback.playing && (
          <button className="qm-resume" onClick={() => resume()}>
            {words.resume}
          </button>
        )}
      </div>
    </section>
  )
}
