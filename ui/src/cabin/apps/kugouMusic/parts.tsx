import type { ReactNode } from 'react'

import { type Item, type Track, openView, playFrom, playSongs, saveFavorite, useKugouMusic } from './kugouMusic'
import { FavoriteGlyph } from './glyphs'
import { useKugouMusicWords } from './words'

/**
 * The pieces KuGou Music's pages are made of: its covers, its rows of songs and its cards. Shared by every
 * page, so a song row (and what pressing it does) is the same wherever it's found.
 */

/** 1:05 for 65 seconds. */
export function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00'
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** A colour from what a cover is (its id, its name), for those KuGou sent none for: never a grey square. */
function tint(seed: string): string {
  let hash = 0
  for (const letter of seed) hash = (hash * 31 + letter.charCodeAt(0)) % 360
  return `linear-gradient(140deg, hsl(${hash} 42% 46%), hsl(${(hash + 48) % 360} 38% 28%))`
}

/** A cover: KuGou's own image, or a tint of what it is when it sent none. */
export function Cover({ src, seed, size = 'card' }: { src?: string | null; seed: string; size?: 'card' | 'row' | 'big' }) {
  return (
    <div className={`kg-cover kg-cover-${size}`} style={{ background: tint(seed) }}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="kg-cover-glyph">♪</span>}
    </div>
  )
}

/** A page's title over what it is (a chart's), with its cover. */
export function PageHead({ item, note }: { item: Item; note?: string }) {
  const words = useKugouMusicWords()
  return (
    <header className="kg-head">
      <Cover src={item.image} seed={item.id || item.title} size="big" />
      <div className="kg-head-words">
        <div className="kg-head-kind">{words.chart}</div>
        <h1 className="kg-head-title">{item.title || words.charts}</h1>
        {note && <div className="kg-head-note">{note}</div>}
      </div>
    </header>
  )
}

/** A chart, as a card in a shelf: pressed, its page. */
export function Card({ item }: { item: Item }) {
  return (
    <button className="kg-card" onClick={() => openView({ type: 'chart', item })}>
      <Cover src={item.image} seed={item.id || item.title} />
      <div className="kg-card-title">{item.title}</div>
      {item.subtitle && <div className="kg-card-by">{item.subtitle}</div>}
    </button>
  )
}

/** A feature tile on Home (the daily songs, the account's favorites): a coloured card that opens a page. */
export function Feature({
  tone,
  title,
  by,
  glyph,
  onClick,
}: {
  tone: 'daily' | 'favorites'
  title: string
  by: string
  glyph: ReactNode
  onClick: () => void
}) {
  return (
    <button className={`kg-feature kg-feature-${tone}`} onClick={onClick}>
      <span className="kg-feature-glyph" aria-hidden="true">
        {glyph}
      </span>
      <span className="kg-feature-title">{title}</span>
      <span className="kg-feature-by">{by}</span>
    </button>
  )
}

/** A row of cards under what it is, or a row of songs (a chart's own), played from it. */
export function Shelf({ title, items, tracks }: { title: string; items: Item[]; tracks?: Track[] }) {
  const songs = tracks ?? []
  if (!items.length && !songs.length) return null
  return (
    <section className="kg-shelf">
      {title && <h2 className="kg-shelf-title">{title}</h2>}
      {items.length > 0 && (
        <div className="kg-shelf-row">
          {items.map((item) => (
            <Card key={item.id} item={item} />
          ))}
        </div>
      )}
      {songs.length > 0 && (
        <div className="kg-songs">
          {songs.map((track, at) => (
            <TrackRow key={`${track.id}:${at}`} track={track} tracks={songs} at={at} />
          ))}
        </div>
      )}
    </section>
  )
}

/** A song in a list: pressed, it plays (from where it is in the list). A chart's (`ranked`) show where they
 * stand in gold, silver and bronze. */
export function TrackRow({
  track,
  tracks,
  at,
  ranked = false,
}: {
  track: Track
  tracks: Track[]
  at: number
  ranked?: boolean
}) {
  const words = useKugouMusicWords()
  const saved = useKugouMusic((state) => state.favoriteTracks.some((song) => song.id === track.id))
  const saving = useKugouMusic((state) => state.favoriteSavingIds.includes(track.id))
  const place = ranked && at < 3 ? ` kg-song-at-${at + 1}` : ''
  return (
    <div className="kg-song-row">
      <button className="kg-song" onClick={() => playFrom(tracks, track)}>
        <span className={`kg-song-at${place}`}>{at + 1}</span>
        <span className="kg-song-words">
          <span className="kg-song-title">
            {track.title}
            {track.vip && <span className="kg-song-vip">VIP</span>}
          </span>
          <span className="kg-song-by">
            {track.artist}
            {track.album ? ` · ${track.album}` : ''}
          </span>
        </span>
        <span className="kg-song-time">{clock(track.duration)}</span>
      </button>
      <button
        className={`kg-favorite${saved ? ' kg-favorite-on' : ''}`}
        aria-label={saved ? words.removeFavorite : words.addFavorite}
        aria-pressed={saved}
        disabled={saving}
        onClick={() => void saveFavorite(track, !saved)}
      >
        <FavoriteGlyph size={18} active={saved} />
      </button>
    </div>
  )
}

/** A shelf of songs (a search's), as rows. */
export function SongShelf({ title, tracks }: { title: string; tracks: Track[] }) {
  if (!tracks.length) return null
  return (
    <section className="kg-shelf">
      <h2 className="kg-shelf-title">{title}</h2>
      <div className="kg-songs">
        {tracks.map((track, at) => (
          <TrackRow key={`${track.id}:${at}`} track={track} tracks={tracks} at={at} />
        ))}
      </div>
    </section>
  )
}

/** A page waiting for its answer (or saying it couldn't have one). */
export function Waiting({ failed, retry }: { failed: boolean; retry: () => void }) {
  const words = useKugouMusicWords()
  return (
    <div className="kg-none">
      {failed ? (
        <>
          <p>{words.didNotLoad}</p>
          <button className="kg-retry" onClick={retry}>
            {words.retry}
          </button>
        </>
      ) : (
        <p>{words.loading}</p>
      )}
    </div>
  )
}

/** Play every song of a list, from its top. */
export function PlayAll({ tracks }: { tracks: Track[] }) {
  const words = useKugouMusicWords()
  if (!tracks.length) return null
  return (
    <button className="kg-play-all" onClick={() => playSongs(tracks, 0)}>
      {words.playAll} · {words.songs(tracks.length)}
    </button>
  )
}
